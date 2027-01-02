/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/selection/canvas-gestures.ts
 * Purpose: The canvas's gestures (ui_spec §8): which gesture a press starts,
 *          and what each one does. A press on a handle resizes; on an element
 *          it moves; on empty canvas it draws a marquee; a click selects,
 *          repeated clicks cycle down through overlaps, Esc clears, and the
 *          arrow keys nudge the selection. Pointer events arrive far faster
 *          than frames and must never pass through React, so this is a plain
 *          class the canvas panel attaches to its frame element.
 * Description: Gesture ownership, decided at pointer-down:
 *              - on a vertex of a single selected line, triangle or polygon: a
 *                drag of that **vertex** alone. A polygon's is also chosen:
 *                Delete removes it, an arrow moves it, and Esc lets it go;
 *              - on the hollow handle on a polygon's edge: a new **corner**
 *                there, dragged (`corners.ts`);
 *              - on an end of a single selected hline or vline: a drag of that
 *                **end** alone, along the line's axis;
 *              - on an end of a single selected arc: a drag of that end's
 *                **angle** around the arc (`arc-angles.ts`); an arc keeps its
 *                box handles too, which resize its centre and radius;
 *              round handles (vertices or ends) are hit before a box's, and a
 *              single selected line-shaped element (`line-ends.ts`) has no box
 *              handles at all, only its two ends;
 *              - on a selected element's handle: a **resize** by that handle
 *                (Shift keeps the ratio);
 *              - with Shift elsewhere: a toggle on click and an adding marquee
 *                on drag; Shift never moves;
 *              - on an element that is selected, or in a stack that holds a
 *                selected element: a **move** of the selection;
 *              - on an unselected element: it is selected (the click cycle's
 *                next element there), and the press moves it;
 *              - with Alt, a move is a **duplicate**: the drag moves copies of
 *                the selection, which are selected when it ends;
 *              - on empty canvas: a **marquee**.
 *              A press is a click until it travels {@link MARQUEE_THRESHOLD}
 *              screen pixels; a click on a selected element cycles the
 *              selection down the stack, as plain clicks do.
 *
 *              A locked element (`design-locked.ts`) is passed over by all of
 *              them, as if it were not there, and has no handles; a move or a
 *              nudge of a selection that holds one leaves it and says so. An
 *              element inside a container is picked after the container
 *              (`hit-test.ts`), and a move of both moves only the container,
 *              which takes the element along.
 *
 *              A move or a resize is a {@link DragEdit}: snapped to guides,
 *              rounded to integers and written through the edit path as one
 *              undo stop. The guides it lies on are drawn on the overlay, and
 *              an axis that refuses (an expression, a binding) says why in a
 *              tip at the pointer while the other axis still follows. Arrow
 *              keys nudge (1 px, Shift 8 px), grouped by the editor; ⌘Z and the
 *              other command keys (`edit-keys.ts`) run theirs; Delete or
 *              Backspace deletes the selection as one undo stop. While the
 *              document is not well-formed (`canvasEditing` false, §3.8)
 *              nothing writes: the press still selects, and the cursor and the
 *              tip say why.
 *
 *              A Palette tag dropped on the canvas is inserted there: the host
 *              plans it (`insert-element.ts`), the editor writes it as one undo
 *              stop, and the new element is selected, its XML revealed without
 *              taking focus. A refused drop writes nothing; the reason is shown
 *              at the drop point and in Output. A drop whose plan declares a
 *              font (a label in a project with none) has the host declare it in
 *              globals.xml first, its own undo stop there, then is written.
 *
 *              Pointer positions become device pixels through the frame
 *              canvas's on-screen box, so the answer is right at every zoom.
 *
 *              The round handles follow the frame: after every run and every
 *              selection change, the single selected element's vertices or
 *              ends (`endPoints()`), or an arc's two ends (`arcEndPoints()`),
 *              are handed to the overlay, which redraws only when they moved.
 *
 * Exports:
 * - MARQUEE_THRESHOLD:   Screen pixels a press must move to become a drag
 * - MarqueeSink:         Where the marquee is shown while it is dragged
 * - GestureHost:         What the gestures read and write
 * - CanvasGestures:      The gestures on one canvas
 *
 *     - deselect():         Clear the selection and take the keyboard, as a click on empty canvas
 *     - aim():              Select what a right-click is on, as a click would
 *     - menuPoint():        Where the selection's menu opens from the keyboard
 *     - pressing:           Whether a press is in progress, when no command runs
 *     - dispose():          Remove the listeners
 */

import { parseCst } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { allowed, type Allowed } from '../canvas/design-locked';
import { MIN_CORNERS } from '@u8g2gl/core/schema/points.js';
import { EDGE_HANDLE_SIZE, HANDLE_SIZE, VERTEX_SIZE, type GuideLine, type ShapeCorners } from '../canvas/canvas-view';
import { ancestorsOf, outermost, type ElementNode } from '../documents/element-tree';
import { EDITING_OFF_REASON } from '../editing/canvas-commands';
import type { CanvasEditor } from '../editing/canvas-editor';
import { editKeyOf, type EditKey } from '../editing/edit-keys';
import type { InsertPlan } from '../editing/insert-element';
import { PALETTE_DRAG_TYPE } from '../palette/palette-entries';
import { DragEdit } from '../editing/drag-edit';
import { signalDragMove } from '../perf/drag-stamp';
import { moveEdits, planMove, refusals, type MovePlan } from '../editing/placement-rules';
import type { Handle } from '../editing/resize-rules';
import { arcEndPoints, type ArcEnd } from '../editing/arc-angles';
import { cornerAttribute, cornerEdits, edgeHandles, type EdgeHandle } from '../editing/corners';
import { endPoints, lineShape } from '../editing/line-ends';
import { planVertex, vertexPoints, type Point } from '../editing/shape-resize-rules';
import type { DrawnTargets } from '../pipeline/edit-loop';
import type { Rect } from '../pipeline/live-pipeline';
import type { Observable } from '../state/observable';
import { IS_MAC } from '../ui/platform';
import { ClickCycler, clickOrder, hitsAt, marqueeHits, type HitTarget } from './hit-test';
import type { SelectionModel } from './selection-model';

/**
 * Screen pixels a press must travel before it is a drag rather than a click.
 * Screen pixels, not device pixels, so a click at 8× is not mistaken for a drag
 * by a hand that moved one device pixel's worth (ui_spec §8 measures its snap
 * threshold the same way).
 */
export const MARQUEE_THRESHOLD = 3;

/** Where the marquee is drawn while a drag is in progress; undefined hides it. */
export type MarqueeSink = (rect: Rect | undefined) => void;

/** What the gestures read and write, all owned elsewhere. */
export interface GestureHost {
  /** The element that receives the pointer and key events; made focusable so keys reach it. */
  readonly element: HTMLElement;
  /** The frame canvas, whose on-screen box maps pointers to device pixels. */
  readonly frame: HTMLCanvasElement;
  /** The drawn frame's hit targets. */
  readonly targets: Observable<DrawnTargets>;
  /** The drawn elements' rectangles by name. */
  readonly bounds: Observable<ReadonlyMap<string, Rect>>;
  /** The drawn elements' placements by name, as of the frame on the canvas. */
  readonly placements: () => ReadonlyMap<string, Placement>;
  /** The display's size, for its guides. */
  readonly display: () => { readonly width: number; readonly height: number } | undefined;
  /** Whether the canvas may write the text (false while it is not well-formed). */
  readonly canvasEditing: Observable<boolean>;
  /** The selection the gestures set and move. */
  readonly selection: SelectionModel;
  /** The edit path every write goes through. */
  readonly editor: CanvasEditor;
  /** Runs a command that has a key: undo or redo (`canvas-commands.ts`). */
  readonly runCommand: (key: EditKey) => void;
  /** Draws the marquee while it is dragged. */
  readonly showMarquee: MarqueeSink;
  /** Draws the guides a drag lies on; empty hides them. */
  readonly showGuides: (lines: readonly GuideLine[]) => void;
  /** Draws the round handles of the single selected element: its vertices, or an hline's or vline's ends; empty hides them. */
  readonly showVertices: (points: readonly Point[], shape?: ShapeCorners) => void;
  /** Plans the insert of `tag` at device pixel (x, y) of the drawn screen; undefined before the first run. */
  readonly planInsert: (tag: string, file: string, x: number, y: number) => InsertPlan | undefined;
  /**
   * Declares a U8G2 built-in font in globals.xml, creating the file if need
   * be, as its own undo stop there: what an insert's `declareFonts` asks for
   * before the insert itself is written. Resolves to whether it was declared.
   */
  readonly declareFont: (name: string) => Promise<boolean>;
  /** Appends a line to Output. */
  readonly log: (line: string) => void;
  /** Every name the project uses now, which a duplicate's copies must avoid. */
  readonly takenNames: () => ReadonlySet<string>;
  /** Deletes the selected elements (`canvas-commands.ts`). */
  readonly remove: () => void;
  /** A file's element rows, which say what is inside what. */
  readonly tree: (file: string) => readonly ElementNode[];
  /** Every locked name in a file, those inside a locked element included. */
  readonly locked: (file: string) => ReadonlySet<string>;
  /** Tells when a lock changes, which takes handles away or gives them back. */
  readonly onLocksChanged: (listener: () => void) => () => void;
  /** Says which elements a nudge left alone. */
  readonly tellLeft: (reasons: readonly string[]) => void;
}

/** What a press does if it becomes a drag, decided at pointer-down. */
type Owner =
  | { readonly kind: 'move'; readonly duplicate: boolean }
  | { readonly kind: 'marquee' }
  | { readonly kind: 'resize'; readonly name: string; readonly handle: Handle }
  | { readonly kind: 'vertex'; readonly name: string; readonly index: number }
  | { readonly kind: 'corner'; readonly name: string; readonly edge: EdgeHandle }
  | { readonly kind: 'end'; readonly name: string; readonly end: 'start' | 'end' }
  | { readonly kind: 'angle'; readonly name: string; readonly end: ArcEnd };

/** A handle under the pointer: a box handle, a vertex by its index, an edge's that adds a corner, a span's end, or an arc's end; and the cursor it shows. */
type HandleHit =
  | { readonly kind: 'resize'; readonly name: string; readonly handle: Handle; readonly cursor: string }
  | { readonly kind: 'vertex'; readonly name: string; readonly index: number; readonly cursor: string }
  | { readonly kind: 'corner'; readonly name: string; readonly edge: EdgeHandle; readonly cursor: string }
  | { readonly kind: 'end'; readonly name: string; readonly end: 'start' | 'end'; readonly cursor: string }
  | { readonly kind: 'angle'; readonly name: string; readonly end: ArcEnd; readonly cursor: string };

/** Where a drag's pointer is, and the keys held with it. */
type DragPoint = Pick<PointerEvent, 'clientX' | 'clientY' | 'shiftKey' | 'altKey' | 'timeStamp'>;

/** A press in progress. */
interface Press {
  readonly pointer: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly shift: boolean;
  readonly owner: Owner;
  /** The file the press's names are in. */
  readonly file: string | undefined;
  /** True when a release without a drag should run the click cycle (the press selected nothing itself). */
  readonly clickOnRelease: boolean;
  /** Past the threshold: a drag. */
  dragging: boolean;
  /** The move or resize, once the drag has begun. */
  drag: DragEdit | undefined;
  /** Where the pointer last was in the drag. */
  last?: { readonly clientX: number; readonly clientY: number };
}

/** Arrow keys and the delta each nudges by, in device pixels, before Shift's ×8. */
const NUDGES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Shift's nudge: one 8-pixel tile (ui_spec §8). */
const SHIFT_NUDGE = 8;

/** Screen pixels around a handle's square that still grab it. */
const HANDLE_SLOP = 2;

/** The eight handles: each one's place along the box (0, ½, 1) and the edges it moves. */
const HANDLES: readonly { readonly fx: number; readonly fy: number; readonly handle: Handle; readonly cursor: string }[] = [
  { fx: 0, fy: 0, handle: { horizontal: 'start', vertical: 'start' }, cursor: 'nwse-resize' },
  { fx: 0.5, fy: 0, handle: { horizontal: undefined, vertical: 'start' }, cursor: 'ns-resize' },
  { fx: 1, fy: 0, handle: { horizontal: 'end', vertical: 'start' }, cursor: 'nesw-resize' },
  { fx: 1, fy: 0.5, handle: { horizontal: 'end', vertical: undefined }, cursor: 'ew-resize' },
  { fx: 1, fy: 1, handle: { horizontal: 'end', vertical: 'end' }, cursor: 'nwse-resize' },
  { fx: 0.5, fy: 1, handle: { horizontal: undefined, vertical: 'end' }, cursor: 'ns-resize' },
  { fx: 0, fy: 1, handle: { horizontal: 'start', vertical: 'end' }, cursor: 'nesw-resize' },
  { fx: 0, fy: 0.5, handle: { horizontal: 'start', vertical: undefined }, cursor: 'ew-resize' },
];

/** The gestures on one canvas. */
export class CanvasGestures {
  private readonly host: GestureHost;
  private readonly cycler = new ClickCycler();
  private readonly tip: HTMLDivElement;
  private press: Press | undefined;
  /** The chosen corner of a shape that lists them, which Delete removes and an arrow moves. */
  private corner: { readonly name: string; readonly index: number } | undefined;
  /** True while the tip shows a refused drop's reason, until the pointer moves. */
  private dropTip = false;
  private readonly listeners: Array<[keyof HTMLElementEventMap, (event: never) => void]>;
  private readonly unsubscribe: Array<() => void>;

  /** @param host What the gestures read and write. */
  constructor(host: GestureHost) {
    this.host = host;
    host.element.tabIndex = 0;
    this.tip = document.createElement('div');
    this.tip.className = 'canvas-tip';
    this.tip.hidden = true;
    host.element.append(this.tip);
    this.listeners = [
      ['pointerdown', (event: PointerEvent) => this.down(event)],
      ['pointermove', (event: PointerEvent) => this.move(event)],
      ['pointerup', (event: PointerEvent) => this.up(event)],
      ['pointercancel', () => this.cancel()],
      ['pointerleave', () => this.hover(undefined)],
      ['keydown', (event: KeyboardEvent) => this.key(event)],
      ['keyup', (event: KeyboardEvent) => this.modifier(event)],
      ['dragover', (event: DragEvent) => this.dragOver(event)],
      ['drop', (event: DragEvent) => this.drop(event)],
      ['blur', () => host.editor.closeGroup()],
    ];
    for (const [type, listener] of this.listeners) host.element.addEventListener(type, listener as EventListener);
    // A run moves the vertices with the text; a selection change chooses whose.
    const vertices = (): void => this.showVertices();
    this.unsubscribe = [host.bounds.subscribe(vertices), host.selection.current.subscribe(vertices), host.onLocksChanged(vertices)];
    vertices();
  }

  /**
   * @brief Clears the selection and gives the canvas the keyboard, as a click
   *        on empty canvas does: what a click on the dark area round the
   *        display asks for (`stage-clicks.ts`).
   */
  deselect(): void {
    this.cycler.reset();
    this.host.selection.clear();
    this.host.element.focus({ preventScroll: true });
  }

  /**
   * @brief Selects what is under a right-click, unless it is selected already;
   *        nothing there clears the selection, as a click does.
   *
   * @param clientX,clientY The pointer, in viewport pixels.
   * @return False on empty canvas.
   */
  aim(clientX: number, clientY: number): boolean {
    const { file, targets } = this.reachable();
    const { x, y } = this.toDevice(clientX, clientY);
    const selected = file === undefined ? [] : this.current(file);
    if (hitsAt(targets, x, y).some((name) => selected.includes(name))) return true;
    const name = file === undefined ? undefined : this.cycler.click(targets, x, y, this.host.tree(file), selected);
    if (file === undefined || name === undefined) {
      this.cycler.reset();
      this.host.selection.clear();
      return false;
    }
    this.host.selection.select(file, [name], 'canvas');
    return true;
  }

  /**
   * @brief Where the selection's menu opens from the keyboard: the middle of
   *        the first selected element drawn, or the display's corner.
   */
  menuPoint(): { readonly x: number; readonly y: number; readonly empty: boolean } {
    const { file } = this.host.targets.get();
    const names = file === undefined ? [] : this.current(file);
    const frame = this.host.frame.getBoundingClientRect();
    const scale = this.scale();
    const bounds = this.host.bounds.get();
    const rect = names.map((name) => bounds.get(name)).find((found) => found !== undefined);
    if (rect === undefined) return { x: frame.left, y: frame.top, empty: names.length === 0 };
    return { x: frame.left + (rect.x + rect.width / 2) * scale.x, y: frame.top + (rect.y + rect.height / 2) * scale.y, empty: false };
  }

  /** Whether a press is in progress: a drag would go on from a text a command changed. */
  get pressing(): boolean {
    return this.press !== undefined;
  }

  /** @brief Removes every listener and the tip, and ends any gesture. */
  dispose(): void {
    for (const [type, listener] of this.listeners) this.host.element.removeEventListener(type, listener as EventListener);
    for (const off of this.unsubscribe) off();
    this.host.showVertices([]);
    this.cancel();
    this.tip.remove();
  }

  // down
  // A press with the primary button: decide which gesture it owns.
  // The pointer is captured so a drag off the canvas still ends here.
  private down(event: PointerEvent): void {
    // On a Mac Control with a click is a right-click, which opens the menu.
    if (event.button !== 0 || (IS_MAC && event.ctrlKey)) return;
    const { file, targets } = this.reachable();
    const { x, y } = this.toDevice(event.clientX, event.clientY);

    // --- Step 1: A vertex or an end drags alone; a selected element's handle resizes, Shift or not ---
    let owner: Owner = { kind: 'marquee' };
    let clickOnRelease = true;
    const handle = file === undefined ? undefined : this.handleAt(file, event.clientX, event.clientY);
    if (handle !== undefined) {
      owner =
        handle.kind === 'vertex'
          ? { kind: 'vertex', name: handle.name, index: handle.index }
          : handle.kind === 'corner'
            ? { kind: 'corner', name: handle.name, edge: handle.edge }
          : handle.kind === 'end'
            ? { kind: 'end', name: handle.name, end: handle.end }
            : handle.kind === 'angle'
              ? { kind: 'angle', name: handle.name, end: handle.end }
              : { kind: 'resize', name: handle.name, handle: handle.handle };
      clickOnRelease = false;
    } else if (!event.shiftKey && file !== undefined) {
      // --- Step 2: An element moves; an unselected one is selected first ---
      const stack = hitsAt(targets, x, y);
      if (stack.length > 0) {
        owner = { kind: 'move', duplicate: event.altKey };
        const selected = this.current(file);
        if (!stack.some((name) => selected.includes(name))) {
          const name = this.cycler.click(targets, x, y, this.host.tree(file), selected);
          if (name !== undefined) this.host.selection.select(file, [name], 'canvas');
          clickOnRelease = false;
        }
      }
    }

    this.choose(handle?.kind === 'vertex' ? { name: handle.name, index: handle.index } : undefined);

    // --- Step 3: Record the press (a marquee or a toggle is decided on release) and capture the pointer ---
    this.press = {
      pointer: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      shift: event.shiftKey,
      owner,
      file,
      clickOnRelease,
      dragging: false,
      drag: undefined,
    };
    this.host.element.setPointerCapture?.(event.pointerId);
    this.host.element.focus({ preventScroll: true });
  }

  // move
  // Past the threshold the press is a drag: a marquee is shown, a move or a
  // resize writes. With no press, the cursor says what a press here would do.
  private move(event: PointerEvent): void {
    const press = this.press;
    if (press === undefined) {
      if (this.dropTip) {
        this.dropTip = false;
        this.showTip(undefined, event);
      }
      this.hover(event);
      return;
    }
    if (event.pointerId !== press.pointer) return;
    if (!press.dragging && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) >= MARQUEE_THRESHOLD) {
      press.dragging = true;
    }
    if (!press.dragging) return;
    if (press.owner.kind === 'marquee') {
      this.host.showMarquee(this.area(press, event));
      return;
    }
    this.drag(press, event);
  }

  // drag
  // One pointer event of a move or a resize: written through its DragEdit,
  // which writes only when the integer delta changes.
  //   press — the drag
  //   event — the pointer now, and the keys held
  private drag(press: Press, event: DragPoint): void {
    press.last = { clientX: event.clientX, clientY: event.clientY };
    // --- Step 1: Editing off — nothing writes, and the tip says why ---
    const file = press.file;
    if (!this.host.canvasEditing.get() || file === undefined) {
      this.host.element.style.cursor = 'not-allowed';
      this.showTip(EDITING_OFF_REASON, event);
      return;
    }

    // --- Step 2: The drag begins with what is drawn now ---
    const owner = press.owner;
    const { names, reasons } = this.movable(file);
    if (press.drag === undefined) {
      press.drag = new DragEdit(
        this.host.editor,
        { file, names, bounds: this.host.bounds.get(), placements: this.host.placements(), display: this.host.display() },
        owner.kind === 'resize' || owner.kind === 'vertex' || owner.kind === 'corner' || owner.kind === 'end' || owner.kind === 'angle'
          ? owner
          : owner.kind === 'move' && owner.duplicate
            ? { kind: 'duplicate', taken: this.host.takenNames }
            : { kind: 'move' },
      );
    }

    // --- Step 3: The pointer's delta, unrounded, in device pixels ---
    const scale = this.scale();
    // The new corner is the chosen one from the frame that first draws it.
    if (owner.kind === 'corner') this.corner = { name: owner.name, index: owner.edge.after + 1 };
    const frame = press.drag.to((event.clientX - press.clientX) / scale.x, (event.clientY - press.clientY) / scale.y, scale.x, event.shiftKey, event.altKey);
    // Processed, whether it wrote or the element was already there: the drag
    // probe of the test build measures a frame from the latest such move.
    signalDragMove(event.timeStamp);

    // --- Step 4: The guides it lies on, and why an axis does not follow ---
    this.host.showGuides(frame.guides);
    const told = [...frame.refusals, ...(owner.kind === 'move' ? reasons : [])];
    this.showTip(told.length === 0 ? undefined : told.join('; '), event);
  }

  // up
  // The release ends the gesture: a drag's undo stop closes; a marquee
  // selects what it touches; a click runs the click cycle.
  private up(event: PointerEvent): void {
    const press = this.press;
    if (press === undefined || event.pointerId !== press.pointer) return;
    this.press = undefined;
    this.host.element.releasePointerCapture?.(event.pointerId);
    this.showTip(undefined, event);
    this.host.showGuides([]);
    const { file, targets } = this.reachable();

    // --- Step 1: A move or a resize: close its one undo stop; a duplicate's copies become the selection ---
    if (press.owner.kind !== 'marquee' && press.dragging) {
      press.drag?.end();
      const copies = press.drag?.copies() ?? [];
      if (copies.length > 0 && press.file !== undefined) this.host.selection.select(press.file, copies, 'canvas');
      return;
    }
    if (file === undefined) return;

    // --- Step 2: A marquee selects what it touches; Shift adds it ---
    if (press.dragging) {
      this.host.showMarquee(undefined);
      this.cycler.reset();
      const names = marqueeHits(targets, this.area(press, event), this.host.tree(file), press.shift ? this.open(file) : undefined);
      this.host.selection.select(file, press.shift ? [...this.current(file), ...names] : names, 'canvas');
      return;
    }
    if (!press.clickOnRelease) return;

    // --- Step 3: Shift toggles the topmost element there in the selection ---
    // Never the next one down: a second Shift+click takes the first back.
    const { x, y } = this.toDevice(event.clientX, event.clientY);
    const current = this.current(file);
    if (press.shift) {
      const name = clickOrder(targets, x, y, this.host.tree(file), this.open(file))[0];
      this.cycler.reset();
      if (name !== undefined) {
        this.host.selection.select(file, current.includes(name) ? current.filter((n) => n !== name) : [...current, name], 'canvas');
      }
      return;
    }

    // --- Step 4: A plain click selects the next element down at its pixel ---
    const name = this.cycler.click(targets, x, y, this.host.tree(file), current);
    if (name === undefined) {
      this.host.selection.clear();
    } else {
      this.host.selection.select(file, [name], 'canvas');
    }
  }

  // cancel
  // The browser took the pointer (a touch scroll, say): a drag keeps what it
  // wrote, as one stop the user can undo; a marquee is dropped.
  private cancel(): void {
    this.press?.drag?.end();
    this.press = undefined;
    this.host.showMarquee(undefined);
    this.host.showGuides([]);
    this.tip.hidden = true;
  }

  // key
  // Esc clears the selection, and any marquee in progress; an arrow nudges it;
  // Delete or Backspace deletes it; a command's key runs it, except during a
  // press, whose drag would go on from a text it did not begin with.
  private key(event: KeyboardEvent): void {
    if (this.modifier(event)) return;
    const command = editKeyOf(event);
    if (command !== undefined) {
      event.preventDefault();
      if (this.press !== undefined) return;
      this.cycler.reset();
      this.host.runCommand(command);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      // A chosen corner is let go first, and its shape stays selected.
      if (this.corner !== undefined && this.press === undefined) {
        this.choose(undefined);
        return;
      }
      this.cancel();
      this.cycler.reset();
      this.host.selection.clear();
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      if (!this.removeCorner()) this.remove();
      return;
    }
    const step = NUDGES[event.key];
    if (step === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const factor = event.shiftKey ? SHIFT_NUDGE : 1;
    this.nudge(step[0] * factor, step[1] * factor);
  }

  // modifier
  // Alt or Shift pressed or let go in a drag: the drag again where the pointer
  // is, so a resize changes at once. Whether the key was one of them, in one.
  private modifier(event: KeyboardEvent): boolean {
    const press = this.press;
    if (press === undefined || (event.key !== 'Alt' && event.key !== 'Shift')) return false;
    // On Windows, Alt let go alone would move the keyboard to the browser's menu.
    event.preventDefault();
    if (press.last !== undefined && press.owner.kind !== 'marquee') {
      this.drag(press, { ...press.last, shiftKey: event.shiftKey, altKey: event.altKey, timeStamp: event.timeStamp });
    }
    return true;
  }

  // nudge
  // Moves the selection by (dx, dy) device pixels from where the text has it
  // now, through the editor, which groups nudges into undo stops.
  //   dx, dy — the step
  private nudge(dx: number, dy: number): void {
    const { file, names: selected } = this.host.selection.current.get();
    if (file === undefined || selected.length === 0 || this.press !== undefined) return;
    if (!this.host.canvasEditing.get()) {
      this.host.element.title = EDITING_OFF_REASON;
      return;
    }
    const { names, reasons: left } = this.movable(file);
    let reasons: string[] = [];
    const placements = this.host.placements();
    this.host.editor.nudge(file, names.join('\n'), (text) => {
      const cst = parseCst(text, file).cst;
      const corner = names.length === 1 && this.corner?.name === names[0] ? this.corner : undefined;
      const plan = (name: string): MovePlan | undefined =>
        corner === undefined ? planMove(cst, name, placements.get(name)) : planVertex(cst, name, corner.index, placements.get(name));
      const plans = names.map(plan).filter((planned): planned is MovePlan => planned !== undefined);
      reasons = refusals(plans, dx, dy);
      return moveEdits(cst, plans, dx, dy);
    });
    // No pointer to put a tip at: the canvas's title says why an axis did not move.
    this.host.element.title = reasons.join('; ');
    this.host.tellLeft(left);
  }

  // dragOver
  // A Palette tag over the canvas: accept it, so the drop event fires.
  private dragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes(PALETTE_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  // drop
  // A Palette tag dropped: insert it at the device pixel under the drop, as
  // one undo stop, and select it; or say why not.
  private drop(event: DragEvent): void {
    const tag = event.dataTransfer?.getData(PALETTE_DRAG_TYPE) ?? '';
    if (tag === '') return;
    event.preventDefault();

    // --- Step 1: Nothing writes while editing is off, or with no screen drawn ---
    const { file } = this.host.targets.get();
    const refuse = (reason: string): void => {
      this.showTip(reason, event);
      this.dropTip = true;
      this.host.log(`Not inserted <${tag}>: ${reason}`);
    };
    if (!this.host.canvasEditing.get()) return refuse(EDITING_OFF_REASON);
    if (file === undefined) return refuse('no screen is drawn on the canvas');

    // --- Step 2: Plan it at the drop point, then write it as one stop ---
    const { x, y } = this.toDevice(event.clientX, event.clientY);
    const plan = this.host.planInsert(tag, file, x, y);
    if (plan === undefined) return refuse('the canvas has not drawn a frame yet');
    if (plan.kind === 'refused') return refuse(plan.reason);
    this.showTip(undefined, event);
    if (plan.declareFonts.length === 0) {
      this.insert(file, plan);
      return;
    }
    // Fonts the project does not declare yet: their <builtin>s first, in
    // globals.xml, then the insert, each its own undo stop in its own document.
    void (async () => {
      for (const font of plan.declareFonts) {
        if (!(await this.host.declareFont(font))) return this.host.log(`Not inserted <${tag}>: ${font} could not be declared in globals.xml`);
      }
      this.insert(file, plan);
    })();
  }

  // insert
  // Writes a planned insert as one undo stop and selects the new element. The
  // plan was made against the text then; anything else now means it is stale,
  // and nothing is written.
  //   file — the drawn screen or manifest
  //   plan — the insert
  private insert(file: string, plan: InsertPlan & { readonly kind: 'insert' }): void {
    this.host.editor.apply(file, (text) => (text === plan.text ? plan.edits : []));

    // --- Step 3: The new element is the selection ---
    this.cycler.reset();
    this.host.selection.select(file, [plan.name], 'canvas');
    this.host.element.focus({ preventScroll: true });
  }

  // remove
  // Deletes the selected elements (`CanvasCommands.remove()`), or says on the
  // canvas's title that editing is off.
  private remove(): void {
    if (this.host.selection.current.get().names.length === 0 || this.press !== undefined) return;
    if (!this.host.canvasEditing.get()) {
      this.host.element.title = EDITING_OFF_REASON;
      return;
    }
    this.cycler.reset();
    this.host.remove();
  }

  // hover
  // With no press, the cursor says what a press here would do: resize over a
  // handle, move over an element, and not-allowed (with the reason as its
  // title) while editing is off.
  //   event — the pointer, or undefined when it left the canvas
  private hover(event: PointerEvent | undefined): void {
    let cursor = '';
    let title = '';
    if (event !== undefined) {
      const { file, targets } = this.reachable();
      const handle = file === undefined ? undefined : this.handleAt(file, event.clientX, event.clientY);
      const { x, y } = this.toDevice(event.clientX, event.clientY);
      const editing = this.host.canvasEditing.get();
      if (handle !== undefined || hitsAt(targets, x, y).length > 0) {
        cursor = !editing ? 'not-allowed' : (handle?.cursor ?? 'move');
        title = editing ? '' : EDITING_OFF_REASON;
      }
    }
    if (this.host.element.style.cursor !== cursor) this.host.element.style.cursor = cursor;
    if (this.host.element.title !== title) this.host.element.title = title;
  }

  // showVertices
  // Draws the round handles, with a shape's edge handles and chosen corner. A
  // corner that is no longer there, or whose shape is not the one selected, is
  // let go.
  private showVertices(): void {
    const points = this.vertices();
    const { file } = this.host.targets.get();
    const [name] = file === undefined ? [] : this.current(file);
    const lists = points.length > 0 && name !== undefined && cornerAttribute(this.host.placements().get(name)) !== undefined;
    // A corner being added is not drawn yet, so a press keeps its choice.
    if (this.corner !== undefined && this.press === undefined && (!lists || this.corner.name !== name || this.corner.index >= points.length)) this.corner = undefined;
    if (lists) this.host.showVertices(points, { chosen: this.corner?.index });
    else this.host.showVertices(points);
  }

  // choose
  // Chooses a corner of a shape that lists them, or none.
  private choose(corner: { readonly name: string; readonly index: number } | undefined): void {
    const lists = corner !== undefined && cornerAttribute(this.host.placements().get(corner.name)) !== undefined;
    if (!lists && this.corner === undefined) return;
    this.corner = lists ? corner : undefined;
    this.showVertices();
  }

  // removeCorner
  // Delete with a corner chosen: removes it, as one undo stop, and chooses the
  // one before it, so pressing Delete again never takes the whole shape. At
  // three corners it says why not, beside the corner. Whether a corner was
  // chosen, which is then all that Delete acts on.
  private removeCorner(): boolean {
    const corner = this.corner;
    const { file } = this.host.targets.get();
    if (corner === undefined || file === undefined) return false;
    if (this.press !== undefined) return true;
    if (!this.host.canvasEditing.get()) {
      this.host.element.title = EDITING_OFF_REASON;
      return true;
    }
    const placement = this.host.placements().get(corner.name);
    const attribute = cornerAttribute(placement);
    const points = vertexPoints(placement);
    if (attribute === undefined) return false;
    const at = points[corner.index];
    if (points.length <= MIN_CORNERS && at !== undefined) {
      const frame = this.host.frame.getBoundingClientRect();
      const scale = this.scale();
      this.showTip(`A shape needs at least ${MIN_CORNERS} corners. Press Esc, then Delete, to delete the whole shape.`, { clientX: frame.left + at.x * scale.x, clientY: frame.top + at.y * scale.y });
      this.dropTip = true;
      return true;
    }
    this.corner = { name: corner.name, index: corner.index === 0 ? Math.max(0, points.length - 2) : corner.index - 1 };
    this.host.editor.apply(file, (text) => cornerEdits(parseCst(text, file).cst, corner.name, attribute, { kind: 'remove', index: corner.index }));
    return true;
  }

  // vertices
  // The round handles to show: the vertices or ends of the one selected
  // element, if it is a line, triangle, polygon, hline or vline on the drawn screen, or
  // an arc's two ends; none for several, or for anything else.
  private vertices(): Point[] {
    const { file } = this.host.targets.get();
    const names = file === undefined ? [] : this.current(file);
    const [name] = names;
    if (file !== undefined && name !== undefined && this.host.locked(file).has(name)) return [];
    if (names.length !== 1 || name === undefined) return [];
    const placement = this.host.placements().get(name);
    const arc = arcEndPoints(placement);
    return arc.length > 0 ? arc : endPoints(placement);
  }

  // handleAt
  // The selected element's handle under a client position, if any: first a
  // vertex's or an end's circle, then the box's squares, as the overlay draws
  // them, in screen pixels, with a little slop. A single selected line-shaped
  // element has no box handles, so its circles are the only handles it has.
  //   file             — the drawn screen's file
  //   clientX, clientY — the pointer
  private handleAt(file: string, clientX: number, clientY: number): HandleHit | undefined {
    // As the overlay draws them: a line among several has its box's handles,
    // even when the others are locked and have none.
    const selected = this.current(file);
    const locked = this.host.locked(file);
    const names = selected.filter((name) => !locked.has(name));
    if (names.length === 0) return undefined;
    const box = this.host.frame.getBoundingClientRect();
    const scale = this.scale();
    const px = clientX - box.left;
    const py = clientY - box.top;

    // --- Step 1: A vertex or an end of the one selected element, before the box's handles ---
    const [only] = names;
    if (selected.length === 1 && only !== undefined) {
      const reach = VERTEX_SIZE / 2 + HANDLE_SLOP;
      const placement = this.host.placements().get(only);
      // An arc's ends, before its box's handles: the end is the later handle,
      // so where the two coincide (a whole ring) a press takes the end.
      const ends = arcEndPoints(placement);
      for (let index = ends.length - 1; index >= 0; index--) {
        const point = ends[index];
        if (point === undefined || Math.hypot(px - (point.x + 0.5) * scale.x, py - (point.y + 0.5) * scale.y) > reach) continue;
        return { kind: 'angle', name: only, end: index === 0 ? 'start' : 'end', cursor: 'crosshair' };
      }
      const shape = lineShape(placement);
      const points = shape?.kind === 'span' ? endPoints(placement) : vertexPoints(placement);
      for (const [index, point] of points.entries()) {
        if (Math.hypot(px - (point.x + 0.5) * scale.x, py - (point.y + 0.5) * scale.y) > reach) continue;
        if (shape?.kind !== 'span') return { kind: 'vertex', name: only, index, cursor: 'crosshair' };
        return { kind: 'end', name: only, end: index === 0 ? 'start' : 'end', cursor: shape.axis === 'horizontal' ? 'ew-resize' : 'ns-resize' };
      }
      // A shape's edges, which add a corner, before its box's handles.
      if (cornerAttribute(placement) !== undefined) {
        for (const edge of edgeHandles(points, scale.x)) {
          if (Math.hypot(px - (edge.x + 0.5) * scale.x, py - (edge.y + 0.5) * scale.y) > EDGE_HANDLE_SIZE / 2 + HANDLE_SLOP) continue;
          return { kind: 'corner', name: only, edge, cursor: 'copy' };
        }
      }
      // A single line has its ends and nothing else: no box handles.
      if (shape !== undefined) return undefined;
    }

    // --- Step 2: The box's eight handles ---
    const reach = HANDLE_SIZE / 2 + HANDLE_SLOP;
    const bounds = this.host.bounds.get();
    for (let i = names.length - 1; i >= 0; i--) {
      const name = names[i];
      const rect = name === undefined ? undefined : bounds.get(name);
      if (name === undefined || rect === undefined) continue;
      // The outline's box: one screen pixel outside the element (canvas-view.ts).
      const left = rect.x * scale.x - 1;
      const top = rect.y * scale.y - 1;
      const width = rect.width * scale.x + 2;
      const height = rect.height * scale.y + 2;
      for (const { fx, fy, handle, cursor } of HANDLES) {
        if (Math.abs(px - (left + fx * width)) <= reach && Math.abs(py - (top + fy * height)) <= reach) return { kind: 'resize', name, handle, cursor };
      }
    }
    return undefined;
  }

  // showTip
  // Shows a sentence beside the pointer, or hides it (undefined).
  //   text  — what to say
  //   event — where the pointer is
  private showTip(text: string | undefined, event: Pick<MouseEvent, 'clientX' | 'clientY'>): void {
    if (text === undefined) {
      if (!this.tip.hidden) this.tip.hidden = true;
      return;
    }
    const box = this.host.element.getBoundingClientRect();
    if (this.tip.textContent !== text) this.tip.textContent = text;
    this.tip.style.left = `${Math.round(event.clientX - box.left + 14)}px`;
    this.tip.style.top = `${Math.round(event.clientY - box.top + 14)}px`;
    this.tip.hidden = false;
  }

  // current
  // The selected names, if they are in `file`; Shift adds only within one file.
  private current(file: string): readonly string[] {
    const selection = this.host.selection.current.get();
    return selection.file === file ? selection.names : [];
  }

  // reachable
  // The drawn elements a press can reach: all but the locked ones.
  private reachable(): { readonly file: string | undefined; readonly targets: readonly HitTarget[] } {
    const { file, targets } = this.host.targets.get();
    const locked = file === undefined ? undefined : this.host.locked(file);
    return { file, targets: locked === undefined || locked.size === 0 ? targets : targets.filter((target) => !locked.has(target.name)) };
  }

  // movable
  // The selected elements a move acts on: none that is locked, nor one inside
  // another of them, which that one takes along; and why the locked ones stay.
  private movable(file: string): Allowed {
    const tree = this.host.tree(file);
    return allowed(tree, this.host.locked(file), outermost(tree, this.current(file)), false);
  }

  // open
  // The containers the selected elements are in, whose contents Shift adds directly.
  private open(file: string): Set<string> {
    const tree = this.host.tree(file);
    return new Set(this.current(file).flatMap((name) => ancestorsOf(tree, name)));
  }

  // area
  // The device pixels between a press and the pointer now, both included.
  private area(press: Press, event: PointerEvent): Rect {
    const a = this.toDevice(press.clientX, press.clientY);
    const b = this.toDevice(event.clientX, event.clientY);
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return { x, y, width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 };
  }

  // scale
  // Screen pixels per device pixel, from the frame canvas's on-screen box.
  private scale(): { x: number; y: number } {
    const frame = this.host.frame;
    const box = frame.getBoundingClientRect();
    return { x: box.width / (frame.width || 1) || 1, y: box.height / (frame.height || 1) || 1 };
  }

  // toDevice
  // The device pixel under a client position: right at any zoom, and negative
  // or past the edge outside the frame.
  private toDevice(clientX: number, clientY: number): { x: number; y: number } {
    const box = this.host.frame.getBoundingClientRect();
    const scale = this.scale();
    return { x: Math.floor((clientX - box.left) / scale.x), y: Math.floor((clientY - box.top) / scale.y) };
  }
}
