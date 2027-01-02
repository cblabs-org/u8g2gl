/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/drag-edit.ts
 * Purpose: One drag of the selection or of a handle, from the pointer's delta
 *          to the text: snapped to guides, rounded to integers, clamped so a
 *          resize never collapses its element, planned by the placement rules
 *          and written through one {@link EditGesture} — one undo stop. The
 *          canvas gestures decide that a drag happens; this decides what it
 *          writes, so that can be tested without a pointer.
 * Description: Everything a drag depends on is taken when it begins: the
 *              rectangles drawn then (the box being dragged and the guides of
 *              everything else), the placements, and — at its first write —
 *              the plans, from the text then. Each `to()` turns the pointer's
 *              unrounded device delta into an integer delta per axis
 *              (`snapping.ts`), and writes only when that differs from the last
 *              one written, so the many pointer events of one frame cost one
 *              edit. A resize with Shift keeps the box's ratio: the axis that
 *              changed more leads, and the other follows; a side handle grows
 *              the other axis from its end edge.
 *
 *              An Alt-drag duplicates: its first write inserts a copy of each
 *              selected element after it (`structure-edits.ts`), and every
 *              write then moves the copies, planned from their originals'
 *              attributes, which they share — so the originals stay, a copy's
 *              axis refuses where its original's would, and the whole gesture,
 *              copies and moves, is the one undo stop.
 *
 *              A resize is planned by `planHandleResize()`, which writes a box's
 *              attributes as before and scales a line's or triangle's points,
 *              or changes a circle's or ellipse's radii, as its box's edge
 *              moves (`shape-resize-rules.ts`). A vertex drag moves one point
 *              of a line or triangle, snapped as a move is, by a box one pixel
 *              square at the vertex. An end drag moves one end of a span, an
 *              hline or a vline (`line-ends.ts`): a resize by that edge of its
 *              own axis alone, snapped and clamped as a resize is, and never
 *              given Shift's ratio, since a line has no other axis to keep.
 *              With Alt a handle or a span's end resizes from the middle
 *              (`centre-resize.ts`). Alt may come and go during the drag, so
 *              both plans are made at the first write, and each write also puts
 *              back what only the other one had changed.
 *              An angle drag moves one end of an arc around its circle
 *              (`arc-angles.ts`): the pointer's position, unsnapped, sets the
 *              end's angle in whole degrees, written only when it changes.
 *
 * Exports:
 * - DragKind:       A move of the selection, a resize by one handle, one vertex, a new corner, one end, or an arc's angle
 * - DragFrame:      What one pointer position shows: guides and refusals
 * - DragStart:      What a drag reads when it begins
 * - DragEdit:       One drag
 *
 *     - to():         Write the drag at a pointer delta
 *     - copies():     A duplicate's copies' names, once written
 *     - end():        Close its undo stop
 */

import { parseCst, type CstDocument, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import type { GuideLine } from '../canvas/canvas-view';
import type { Rect } from '../pipeline/live-pipeline';
import type { CanvasEditor, EditGesture } from './canvas-editor';
import { findElement, moveEdits, planMove, refusals, termEdits, type MovePlan } from './placement-rules';
import { centreRefusals, centreTerms, clampGrowth, planCentreResize, type CentrePlan } from './centre-resize';
import { cornerAttribute, cornerEdits, type EdgeHandle } from './corners';
import { arcAngleEdits, arcEndPoints, planArcAngle, type ArcAnglePlan, type ArcEnd } from './arc-angles';
import { lineShape, planLineEnd } from './line-ends';
import { clampResize, type Edge, type Handle } from './resize-rules';
import { planHandleResize, planVertex, resizeRefusals, resizeTerms, vertexPoints, type ResizePlan } from './shape-resize-rules';
import { guidesFor, snapAxis, type Guides } from './snapping';
import { duplicateEdits } from './structure-edits';

/**
 * What is dragged: the selection; a copy of it (an Alt-drag), given the names
 * the project already uses; one element's handle; one vertex of a line or
 * triangle, by its index in `vertexPoints()` order; one end of a span (an
 * hline or vline), `start` or `end` along its axis; or one end of an arc's
 * sweep, its start or end angle.
 */
export type DragKind =
  | { readonly kind: 'move' }
  | { readonly kind: 'duplicate'; readonly taken: () => ReadonlySet<string> }
  | { readonly kind: 'resize'; readonly name: string; readonly handle: Handle }
  | { readonly kind: 'vertex'; readonly name: string; readonly index: number }
  /** An edge's handle (`edgeHandles()`): a corner added there, then dragged as a vertex. */
  | { readonly kind: 'corner'; readonly name: string; readonly edge: EdgeHandle }
  | { readonly kind: 'end'; readonly name: string; readonly end: 'start' | 'end' }
  | { readonly kind: 'angle'; readonly name: string; readonly end: ArcEnd };

/** What one pointer position shows besides the text: the guides it lies on and why an axis does not follow. */
export interface DragFrame {
  readonly guides: readonly GuideLine[];
  readonly refusals: readonly string[];
}

/** Everything a drag reads when it begins. */
export interface DragStart {
  /** The document the selection is in. */
  readonly file: string;
  /** The selected names; a resize's element is one of them. */
  readonly names: readonly string[];
  /** The drawn rectangles by name. */
  readonly bounds: ReadonlyMap<string, Rect>;
  /** The drawn elements' placements by name. */
  readonly placements: ReadonlyMap<string, Placement>;
  /** The display's size, for its edge and centre guides. */
  readonly display: { readonly width: number; readonly height: number } | undefined;
}

/** No guides and no refusals: a frame that shows nothing extra. */
const NOTHING: DragFrame = { guides: [], refusals: [] };

// union
// The box around every one of `rects`; undefined for none.
function union(rects: readonly Rect[]): Rect | undefined {
  const [first, ...rest] = rects;
  if (first === undefined) return undefined;
  let left = first.x;
  let top = first.y;
  let right = first.x + first.width;
  let bottom = first.y + first.height;
  for (const rect of rest) {
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// edgeLines
// The lines of `box` on one axis that a drag offers to the guides: all three
// for a move, the moving edge alone for a resize, none for an axis it leaves.
//   start, size — the box's start and size on the axis
//   edge        — 'move', or the resize's edge on this axis
function edgeLines(start: number, size: number, edge: 'move' | Edge): number[] {
  if (edge === 'move') return [start, start + size / 2, start + size];
  if (edge === 'start') return [start];
  if (edge === 'end') return [start + size];
  return [];
}

/** One drag: from pointer deltas to edits, as one undo stop. */
export class DragEdit {
  private readonly editor: CanvasEditor;
  private readonly start: DragStart;
  private readonly kind: DragKind;
  /** The box dragged: the selection's, or the resized element's. */
  private readonly box: Rect | undefined;
  private readonly guides: Guides;
  private gesture: EditGesture | undefined;
  private plans: readonly MovePlan[] | undefined;
  /** A resize's plan, once its first write made it. */
  private resize: ResizePlan | undefined;
  /** The same resize from the element's middle, for while Alt is held. */
  private centred: CentrePlan | undefined;
  /** An angle drag's plan, once its first write made it. */
  private angle: ArcAnglePlan | undefined;
  /** An angle drag's handle, where the press began, in device pixels. */
  private readonly anchor: { readonly x: number; readonly y: number } | undefined;
  /** The last edit list an angle drag wrote, serialised; an identical list is not written again. */
  private writtenAngle: string | undefined;
  /** A duplicate's copies by original name, once its first write made them. */
  private copied: ReadonlyMap<string, string> | undefined;
  private written: { dx: number; dy: number; centre: boolean } | undefined;
  private frame: DragFrame = NOTHING;

  /**
   * @param editor The edit path.
   * @param start  What the drag reads when it begins.
   * @param kind   A move, or a resize by a handle.
   */
  constructor(editor: CanvasEditor, start: DragStart, kind: DragKind) {
    this.editor = editor;
    this.start = start;
    this.kind = kind;
    const dragged = kind.kind === 'resize' || kind.kind === 'vertex' || kind.kind === 'corner' || kind.kind === 'end' || kind.kind === 'angle' ? [kind.name] : start.names;
    const handle = kind.kind === 'angle' ? arcEndPoints(start.placements.get(kind.name))[kind.end === 'start' ? 0 : 1] : undefined;
    // A handle is drawn on its pixel's middle; the drag measures from there.
    this.anchor = handle === undefined ? undefined : { x: handle.x + 0.5, y: handle.y + 0.5 };
    if (kind.kind === 'corner') {
      this.box = { x: kind.edge.x, y: kind.edge.y, width: 1, height: 1 };
    } else if (kind.kind === 'vertex') {
      // A vertex snaps as a move of a one-pixel box at the vertex.
      const vertex = vertexPoints(start.placements.get(kind.name))[kind.index];
      this.box = vertex === undefined ? undefined : { x: vertex.x, y: vertex.y, width: 1, height: 1 };
    } else {
      this.box = union(dragged.map((name) => start.bounds.get(name)).filter((rect): rect is Rect => rect !== undefined));
    }
    this.guides = guidesFor(start.bounds, dragged, start.display);
  }

  /**
   * @brief Writes the drag at a pointer delta.
   *
   * @param rawX, rawY The pointer's delta since the press, in device pixels, unrounded.
   * @param zoom       Screen pixels per device pixel, for the snap threshold.
   * @param shift      Shift held: a resize keeps its ratio.
   * @param alt        Alt held: a resize is from the element's middle.
   * @return The guides and refusals to show for this position.
   */
  to(rawX: number, rawY: number, zoom: number, shift: boolean, alt = false): DragFrame {
    if (this.kind.kind === 'angle') return this.toAngle(this.kind, rawX, rawY);

    // --- Step 1: Integer deltas, snapped, and the guides they lie on ---
    const centre = alt && (this.kind.kind === 'resize' || this.kind.kind === 'end');
    const { dx, dy, guides } = centre ? this.growths(rawX, rawY, zoom, shift) : this.deltas(rawX, rawY, zoom, shift);
    if (this.written !== undefined && this.written.dx === dx && this.written.dy === dy && this.written.centre === centre) return this.frame;

    // --- Step 2: The first write opens the undo stop (and makes a duplicate's copies) and plans the drag ---
    this.gesture ??= this.editor.begin(this.start.file);
    const kind = this.kind;
    if (kind.kind === 'duplicate' && this.copied === undefined) {
      this.gesture?.update((text) => {
        const duplication = duplicateEdits(parseCst(text, this.start.file).cst, this.start.names, new Set(kind.taken()));
        this.copied = duplication.copies;
        return duplication.edits;
      });
    }
    if (kind.kind === 'corner' && this.written === undefined) this.addCorner(kind.name, kind.edge);
    this.gesture?.update((text) => {
      const cst = parseCst(text, this.start.file).cst;
      if (kind.kind === 'resize' || kind.kind === 'end') {
        if (this.written === undefined) {
          this.resize = kind.kind === 'resize' ? this.planResize(cst, kind.name, kind.handle) : this.planEnd(cst, kind.name, kind.end);
          this.centred = planCentreResize(cst, kind.name, this.handle(), this.start.placements.get(kind.name));
        }
        return this.resizeWrite(cst, kind.name, dx, dy, centre);
      }
      this.plans ??= this.plan(cst);
      return moveEdits(cst, this.plans, dx, dy);
    });
    this.written = { dx, dy, centre };

    // --- Step 3: What the canvas shows beside the text ---
    const reasons =
      centre && this.centred !== undefined
        ? centreRefusals(this.centred, dx, dy)
        : this.resize !== undefined
          ? resizeRefusals(this.resize, dx, dy)
          : refusals(this.plans ?? [], dx, dy);
    this.frame = { guides, refusals: reasons };
    return this.frame;
  }

  // toAngle
  // An angle drag at a pointer delta: the pointer's position about the arc's
  // centre sets the end's angle; nothing snaps, and a position that gives the
  // degree already written writes nothing.
  //   kind       — the angle drag
  //   rawX, rawY — the pointer's delta since the press, in device pixels
  private toAngle(kind: Extract<DragKind, { kind: 'angle' }>, rawX: number, rawY: number): DragFrame {
    const anchor = this.anchor;
    if (anchor === undefined) return NOTHING;
    const pointer = { x: anchor.x + rawX, y: anchor.y + rawY };
    this.gesture ??= this.editor.begin(this.start.file);
    let key: string | undefined;
    this.gesture?.update((text) => {
      const cst = parseCst(text, this.start.file).cst;
      this.angle ??= planArcAngle(cst, kind.name, kind.end, this.start.placements.get(kind.name));
      const edits = this.angle === undefined ? [] : arcAngleEdits(cst, this.angle, pointer);
      key = JSON.stringify(edits);
      // Unchanged since the last write: the same text, so nothing to apply.
      return key === this.writtenAngle ? [] : edits;
    });
    this.writtenAngle = key;
    this.frame = { guides: [], refusals: this.angle?.kind === 'refused' ? [this.angle.reason] : [] };
    return this.frame;
  }

  /** @brief A duplicate's copies' names, in the selection's document order; empty until written, or for a move or resize. */
  copies(): string[] {
    return [...(this.copied?.values() ?? [])];
  }

  /** @brief Closes the drag's undo stop. */
  end(): void {
    this.gesture?.end();
  }

  // resizeWrite
  // A resize's edits at a delta: what this way of resizing writes, and every
  // attribute only the other way does at its value when the drag began.
  //   cst    — the current text's
  //   name   — the resized element
  //   dx, dy — the moving edge's delta, or each edge's growth from the middle
  //   centre — whether it is from the middle
  private resizeWrite(cst: CstDocument, name: string, dx: number, dy: number, centre: boolean): TextEdit[] {
    const element = findElement(cst, name);
    if (element === undefined) return [];
    const edge = this.resize === undefined ? [] : resizeTerms(this.resize, centre ? 0 : dx, centre ? 0 : dy);
    const middle = this.centred === undefined ? [] : centreTerms(this.centred, centre ? dx : 0, centre ? dy : 0);
    const [now, other] = centre ? [middle, edge] : [edge, middle];
    return termEdits(cst, element, [...now, ...other.filter(({ term }) => !now.some((entry) => entry.term.attribute === term.attribute))]);
  }

  // handle
  // The edges a resize or an end drag moves; none for any other drag.
  private handle(): Handle {
    const kind = this.kind;
    if (kind.kind === 'resize') return kind.handle;
    const shape = kind.kind === 'end' ? lineShape(this.start.placements.get(kind.name)) : undefined;
    if (kind.kind !== 'end' || shape?.kind !== 'span') return { horizontal: undefined, vertical: undefined };
    return shape.axis === 'horizontal' ? { horizontal: kind.end, vertical: undefined } : { horizontal: undefined, vertical: kind.end };
  }

  // growths
  // A resize from the middle: how far each edge moves out on each axis. The
  // dragged edge alone is snapped; the other mirrors it. With Shift the ratio
  // is kept, except for a span's end, which has no other axis to keep.
  private growths(rawX: number, rawY: number, zoom: number, shift: boolean): { dx: number; dy: number; guides: GuideLine[] } {
    const box = this.box;
    if (box === undefined) return { dx: 0, dy: 0, guides: [] };

    // --- Step 1: The dragged edges, snapped, as growth, and kept from meeting ---
    const { horizontal, vertical } = this.handle();
    const x = snapAxis(edgeLines(box.x, box.width, horizontal), rawX, this.guides.vertical, zoom);
    const y = snapAxis(edgeLines(box.y, box.height, vertical), rawY, this.guides.horizontal, zoom);
    const outward = (delta: number, edge: Edge): number => (edge === undefined ? 0 : edge === 'start' ? -delta : delta);
    const wantX = outward(x.delta, horizontal);
    const wantY = outward(y.delta, vertical);
    const dx = clampGrowth(wantX, box.width);
    const dy = clampGrowth(wantY, box.height);
    if (!shift || this.kind.kind === 'end') {
      // A clamped edge no longer lies on the guide it snapped to.
      return { dx, dy, guides: lines(horizontal !== undefined && dx === wantX ? x.lines : [], vertical !== undefined && dy === wantY ? y.lines : []) };
    }

    // --- Step 2: With Shift, the axis that changed more leads and the other follows ---
    const leadsX = vertical === undefined || (horizontal !== undefined && Math.abs(dx / box.width) >= Math.abs(dy / box.height));
    return leadsX
      ? { dx, dy: clampGrowth(Math.round((dx * box.height) / box.width), box.height), guides: [] }
      : { dx: clampGrowth(Math.round((dy * box.width) / box.height), box.width), dy, guides: [] };
  }

  // deltas
  // The integer delta per axis for a pointer delta: snapped to the nearest
  // guide in reach, a resize's clamped to keep its element, and with Shift
  // its ratio kept.
  private deltas(rawX: number, rawY: number, zoom: number, shift: boolean): { dx: number; dy: number; guides: GuideLine[] } {
    const box = this.box;
    if (box === undefined) return { dx: Math.round(rawX), dy: Math.round(rawY), guides: [] };
    const kind = this.kind;

    // --- Step 1: An end of a span: its own axis's edge, snapped and clamped; the other axis stays ---
    if (kind.kind === 'end') return this.endDeltas(box, kind.name, kind.end, rawX, rawY, zoom);

    // --- Step 2: A move, a duplicate or a vertex: each axis snapped on its own, and that is all ---
    if (kind.kind !== 'resize') {
      const x = snapAxis(edgeLines(box.x, box.width, 'move'), rawX, this.guides.vertical, zoom);
      const y = snapAxis(edgeLines(box.y, box.height, 'move'), rawY, this.guides.horizontal, zoom);
      return { dx: x.delta, dy: y.delta, guides: lines(x.lines, y.lines) };
    }

    // --- Step 3: A resize: the moving edges snapped, then kept at least a pixel ---
    const edgeX = kind.handle.horizontal;
    const edgeY = kind.handle.vertical;
    const x = snapAxis(edgeLines(box.x, box.width, edgeX), rawX, this.guides.vertical, zoom);
    const y = snapAxis(edgeLines(box.y, box.height, edgeY), rawY, this.guides.horizontal, zoom);
    let dx = edgeX === undefined ? 0 : x.delta;
    let dy = edgeY === undefined ? 0 : y.delta;
    dx = clampResize(dx, edgeX, box.width);
    dy = clampResize(dy, edgeY, box.height);
    // A clamped edge no longer lies on the guide it snapped to.
    if (!shift) return { dx, dy, guides: lines(edgeX !== undefined && dx === x.delta ? x.lines : [], edgeY !== undefined && dy === y.delta ? y.lines : []) };

    // --- Step 4: With Shift, the axis that changed more leads and the other follows ---
    const grow = (delta: number, edge: Edge): number => (edge === 'start' ? -delta : edge === 'end' ? delta : 0);
    let width = box.width + grow(dx, edgeX);
    let height = box.height + grow(dy, edgeY);
    const leadsX = edgeY === undefined || (edgeX !== undefined && Math.abs(width / box.width - 1) >= Math.abs(height / box.height - 1));
    if (leadsX) height = Math.max(1, Math.round((width * box.height) / box.width));
    else width = Math.max(1, Math.round((height * box.width) / box.height));
    // A side handle grows the other axis from its end edge.
    const ratioX: Edge = edgeX ?? 'end';
    const ratioY: Edge = edgeY ?? 'end';
    dx = ratioX === 'start' ? box.width - width : width - box.width;
    dy = ratioY === 'start' ? box.height - height : height - box.height;
    return { dx, dy, guides: [] };
  }

  // endDeltas
  // An end drag's delta: the end's edge on the span's own axis, snapped to a
  // guide and clamped so the span keeps at least one pixel, which also keeps
  // the end from passing the other one. The other axis is always 0.
  //   box        — the span's drawn box
  //   name, end  — the span and the end dragged
  //   rawX, rawY — the pointer's delta; zoom — for the snap threshold
  private endDeltas(box: Rect, name: string, end: 'start' | 'end', rawX: number, rawY: number, zoom: number): { dx: number; dy: number; guides: GuideLine[] } {
    const shape = lineShape(this.start.placements.get(name));
    if (shape?.kind !== 'span') return { dx: 0, dy: 0, guides: [] };
    if (shape.axis === 'horizontal') {
      const x = snapAxis(edgeLines(box.x, box.width, end), rawX, this.guides.vertical, zoom);
      const dx = clampResize(x.delta, end, box.width);
      return { dx, dy: 0, guides: lines(dx === x.delta ? x.lines : [], []) };
    }
    const y = snapAxis(edgeLines(box.y, box.height, end), rawY, this.guides.horizontal, zoom);
    const dy = clampResize(y.delta, end, box.height);
    return { dx: 0, dy, guides: lines([], dy === y.delta ? y.lines : []) };
  }

  // addCorner
  // The new corner of an edge's drag, where the edge's handle is; the drag then
  // moves it, in the same undo stop.
  private addCorner(name: string, edge: EdgeHandle): void {
    const placement = this.start.placements.get(name);
    const attribute = cornerAttribute(placement);
    const x = placement?.absolute.geometry.x?.value;
    const y = placement?.absolute.geometry.y?.value;
    if (attribute === undefined || x === undefined || y === undefined) return;
    const at = { x: edge.x - x, y: edge.y - y };
    this.gesture?.update((text) => cornerEdits(parseCst(text, this.start.file).cst, name, attribute, { kind: 'add', after: edge.after, at }));
  }

  // plan
  // A move's, a duplicate's or a vertex's plans from the text it starts from
  // (a duplicate's, from the text with its copies).
  private plan(cst: CstDocument): MovePlan[] {
    const placements = this.start.placements;
    const kind = this.kind;
    if (kind.kind === 'move') {
      return this.start.names.map((name) => planMove(cst, name, placements.get(name))).filter((plan): plan is MovePlan => plan !== undefined);
    }
    if (kind.kind === 'duplicate') {
      // A copy is not drawn yet; it shares its original's attributes, so its
      // original's placement says where a default puts it.
      return [...(this.copied ?? new Map<string, string>())]
        .map(([original, copy]) => planMove(cst, copy, placements.get(original)))
        .filter((plan): plan is MovePlan => plan !== undefined);
    }
    if (kind.kind === 'vertex' || kind.kind === 'corner') {
      const index = kind.kind === 'vertex' ? kind.index : kind.edge.after + 1;
      const plan = planVertex(cst, kind.name, index, placements.get(kind.name));
      return plan === undefined ? [] : [plan];
    }
    return [];
  }

  // planEnd
  // A span's end's plan from the text it starts from.
  private planEnd(cst: CstDocument, name: string, end: 'start' | 'end'): ResizePlan | undefined {
    const plan = planLineEnd(cst, name, end, this.start.placements.get(name));
    return plan === undefined ? undefined : { kind: 'box', plan };
  }

  // planResize
  // A resize's plan from the text it starts from. A side handle also plans the
  // other axis's end edge, which only Shift's ratio moves.
  //   cst    — the text the gesture starts from
  //   name   — the resized element
  //   handle — the handle dragged
  private planResize(cst: CstDocument, name: string, handle: Handle): ResizePlan | undefined {
    const both: Handle = {
      horizontal: handle.horizontal ?? (handle.vertical === undefined ? undefined : 'end'),
      vertical: handle.vertical ?? (handle.horizontal === undefined ? undefined : 'end'),
    };
    return planHandleResize(cst, name, both, this.start.placements.get(name));
  }
}

// lines
// Guide positions on each axis as the lines the overlay draws.
function lines(vertical: readonly number[], horizontal: readonly number[]): GuideLine[] {
  return [...vertical.map((at) => ({ axis: 'vertical' as const, at })), ...horizontal.map((at) => ({ axis: 'horizontal' as const, at }))];
}
