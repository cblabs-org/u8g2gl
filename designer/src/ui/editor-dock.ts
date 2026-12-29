/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/editor-dock.ts
 * Purpose: Puts the editor area's layout (`editor-layout.ts`) on screen and
 *          keeps it: builds it at the start, opens each file where files
 *          belong, remembers what the author rearranges, and resets it. It is
 *          the one place that knows Dockview's own form of a layout, which is
 *          never stored: that form names every open file, counts in pixels,
 *          and is Dockview's to change.
 * Description: Only what the author does is remembered: a tab or group
 *              dragged somewhere, or a divider dragged. Opening or closing a
 *              tab and resizing the window are not, so a small window that
 *              squeezes the panels does not become the layout, and a closed
 *              tab keeps its place.
 *
 *              A layout is loaded with Dockview's `reuseExistingPanels`, which
 *              moves the panels that are there rather than making them again:
 *              an open file keeps its buffer, its caret and its unsaved edits.
 *
 * Exports:
 * - FILE_PANEL, SOURCE_PANEL:  The prefixes of an open file's panel id
 * - FilePanel:                 A file's panel, to be opened
 * - EditorDock:                The editor area
 *     - start():               Build it, as remembered or as on a first visit
 *     - openFile():            Open a file's panel where files open
 *     - resetLayout():         Back to the first visit's layout
 *     - dispose():             Stop listening
 */

import type { DockviewApi, IDockviewPanel, SerializedDockview } from 'dockview-react';
import { BOTTOM_HEIGHT, defaultLayout, forgetLayout, only, PANEL_IDS, placeOf, readLayout, split, withMissing, writeLayout, type LayoutNode, type LayoutPart, type PanelId } from './editor-layout';

/** An open document's panel id is this and its path. */
export const FILE_PANEL = 'file:';
/** A read-only source tab's, a prefix of its own, so closing one never closes a document. */
export const SOURCE_PANEL = 'source:';

/** Dockview's form of a tree's node. */
type GridNode = SerializedDockview['grid']['root'];

/** The panels that are always there: their Dockview component has the panel's id for its name. */
const FIXED = { canvas: 'Canvas', problems: 'Problems', output: 'Output' } as const;

/** Every fixed panel. */
const ALL_FIXED: readonly PanelId[] = PANEL_IDS.filter((id) => id !== 'files');

/** What Dockview marks a divider with. */
const DIVIDER = '.dv-sash';

/** A file's panel, to be opened. */
export interface FilePanel {
  readonly id: string;
  readonly component: string;
  readonly title: string;
  readonly params: Record<string, unknown>;
}

/** The editor area: Dockview, arranged and remembered. */
export class EditorDock {
  private readonly api: DockviewApi;
  private readonly area: HTMLElement;
  /** The whole layout: what is on screen, and the place of everything that is not. */
  private layout: LayoutNode;
  /** Whether a layout is being loaded, whose moves are not the author's. */
  private loading = false;
  /** Whether the author has just moved a tab or a group. */
  private moved = false;
  /** A divider being dragged, and whether it has moved anything yet. */
  private divider: 'idle' | 'held' | 'dragged' = 'idle';
  private readonly stops: Array<() => void> = [];

  /**
   * @param api  Dockview, ready and empty.
   * @param area The element it fills.
   */
  constructor(api: DockviewApi, area: HTMLElement) {
    this.api = api;
    this.area = area;
    this.layout = defaultLayout(area.clientHeight);
  }

  /** @brief Builds the area: as it was left, or as on a first visit, and begins to remember changes. */
  start(): void {
    const kept = readLayout();
    if (kept === undefined || !this.loadKept(kept)) this.buildDefault();
    this.listen();
  }

  /**
   * @brief Opens a file's panel among the open files, or, as the first of
   *        them, in the place files have in the layout.
   */
  openFile(panel: FilePanel): void {
    const open = this.filePanel();
    if (open !== undefined) {
      this.api.addPanel({ ...panel, position: { referencePanel: open.id, direction: 'within' } });
      return;
    }
    const shown = this.shown();
    const place = shown && placeOf(this.layout, 'files', shown);
    if (shown === undefined || place === undefined) {
      this.api.addPanel({ ...panel, position: { direction: 'right' } });
      return;
    }
    if (place.kind === 'tab') {
      this.api.addPanel({ ...panel, position: { referencePanel: place.panel, index: place.index } });
      return;
    }
    const [first] = place.panels;
    const group = first && this.api.getPanel(first)?.group;
    if (place.alone && group !== undefined && place.panels.every((id) => this.api.getPanel(id)?.group === group)) {
      // Beside one group that has their whole room: it gives up a share, and nothing else moves.
      const across = place.side === 'left' || place.side === 'right';
      const size = across ? { initialWidth: Math.round(group.api.width * place.share) } : { initialHeight: Math.round(group.api.height * place.share) };
      this.api.addPanel({ ...panel, ...size, position: { referenceGroup: group, direction: place.side } });
      return;
    }
    // Beside several groups, which Dockview cannot be asked for, or in a row or
    // column of more than two, where it would share the room out its own way:
    // opened anywhere, then everything is put at its place and size.
    this.api.addPanel({ ...panel, position: { direction: 'right' } });
    this.load(PANEL_IDS.filter((id) => id !== 'files' && this.api.getPanel(id) !== undefined));
  }

  /**
   * @brief Puts the first visit's layout back at once and forgets the
   *        remembered one. Open files stay open, all in one group; Canvas,
   *        Problems and Output come back if they were closed.
   */
  resetLayout(): void {
    forgetLayout();
    this.layout = defaultLayout(this.area.clientHeight);
    this.load();
  }

  /** @brief Stops listening; Dockview disposes of itself. */
  dispose(): void {
    for (const stop of this.stops.splice(0)) stop();
  }

  // loadKept
  // Puts a remembered layout on screen; false, with the area empty again, if
  // Dockview will not have it, so that nothing stored can stop the designer.
  private loadKept(kept: LayoutNode): boolean {
    const first = this.layout;
    this.layout = kept;
    try {
      this.load();
      return true;
    } catch {
      this.layout = first;
      this.api.clear();
      return false;
    }
  }

  // buildDefault
  // A first visit's panels, Problems and Output at their height in pixels.
  private buildDefault(): void {
    const { api } = this;
    api.addPanel({ id: 'canvas', component: 'canvas', title: FIXED.canvas });
    api.addPanel({ id: 'problems', component: 'problems', title: FIXED.problems, position: { referencePanel: 'canvas', direction: 'below' }, initialHeight: BOTTOM_HEIGHT });
    api.addPanel({ id: 'output', component: 'output', title: FIXED.output, position: { referencePanel: 'problems', direction: 'within' }, inactive: true });
  }

  // listen
  // Follows what the author rearranges. Dockview reports a finished move, and
  // the layout's change just after; a divider's drag it reports only as
  // changes, like those of a resized window, so the pointer says which it is.
  private listen(): void {
    const { api, area } = this;
    const moves = api.onDidMovePanel(() => {
      if (!this.loading) this.moved = true;
    });
    const changes = api.onDidLayoutChange(() => {
      if (this.divider !== 'idle') this.divider = 'dragged';
      else if (this.moved) this.remember();
      this.moved = false;
    });
    const down = (event: PointerEvent): void => {
      if (event.target instanceof Element && event.target.closest(DIVIDER) !== null) this.divider = 'held';
    };
    const up = (): void => {
      const { divider } = this;
      this.divider = 'idle';
      if (divider === 'dragged') this.remember();
    };
    area.addEventListener('pointerdown', down, { capture: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.stops.push(
      () => moves.dispose(),
      () => changes.dispose(),
      () => area.removeEventListener('pointerdown', down, { capture: true }),
      () => window.removeEventListener('pointerup', up),
      () => window.removeEventListener('pointercancel', up),
    );
  }

  // remember
  // Takes what is on screen as the layout, with the places of what is not.
  private remember(): void {
    const shown = this.shown();
    if (shown === undefined) return;
    this.layout = withMissing(shown, this.layout);
    writeLayout(this.layout);
  }

  // filePanel
  // The open file beside which the next one opens: the earliest opened, one
  // docked in the area before one floating over it.
  private filePanel(): IDockviewPanel | undefined {
    const files = this.api.panels.filter(isFile);
    return files.find((panel) => panel.api.location.type === 'grid') ?? files[0];
  }

  // shown
  // The layout on screen: the docked fixed panels, and the group the next file
  // would open in as `files`. Undefined when there is none of them.
  private shown(): LayoutNode | undefined {
    const { grid } = this.api.toJSON();
    const file = this.filePanel()?.id;
    const read = (node: GridNode, row: boolean): LayoutNode | undefined => {
      if (!Array.isArray(node.data)) {
        const tabs = node.data.views.flatMap((id) => (id === file ? ['files' as const] : isFixed(id) ? [id] : []));
        return tabs.length === 0 ? undefined : { tabs };
      }
      const parts = node.data.flatMap((child): LayoutPart[] => {
        const inner = read(child, !row);
        // A part can be squeezed to nothing; it still has a place.
        return inner === undefined ? [] : [{ share: Math.max(child.size ?? 0, 1), node: inner }];
      });
      return parts.length === 0 ? undefined : split(row ? 'row' : 'column', parts);
    };
    return read(grid.root, String(grid.orientation) === 'HORIZONTAL');
  }

  // load
  // Puts the layout on screen, moving the panels that are there and making the
  // fixed ones that are not. What was in front stays in front.
  //   fixed — the fixed panels to show: all of them, or those not closed
  private load(fixed: readonly PanelId[] = ALL_FIXED): void {
    const { api, area } = this;
    const files = api.panels.filter(isFile);
    const tree = only(this.layout, new Set<PanelId>(files.length > 0 ? [...fixed, 'files'] : fixed));
    if (tree === undefined) return;
    const inFront = new Set(api.groups.flatMap((group) => group.activePanel?.id ?? []));
    const active = api.activePanel?.id ?? 'canvas';

    // --- Step 1: The tree in Dockview's form ---
    const { panels } = api.toJSON();
    for (const id of fixed.filter(isFixed)) panels[id] ??= { id, contentComponent: id, title: FIXED[id] };
    let groups = 0;
    // A part's size is along the split it is in; width and height are the room it has.
    const write = (node: LayoutNode, inRow: boolean, width: number, height: number): GridNode => {
      const size = inRow ? width : height;
      if ('split' in node) {
        const isRow = node.split === 'row';
        const data = node.parts.map(({ share, node: part }) => (isRow ? write(part, true, width * share, height) : write(part, false, width, height * share)));
        return { type: 'branch', size, data };
      }
      const views = node.tabs.flatMap((tab) => (tab === 'files' ? files.map((panel) => panel.id) : [tab]));
      const front = [active, ...inFront, 'canvas'].find((id) => views.includes(id)) ?? views[0] ?? '';
      return { type: 'leaf', size, data: { id: `layout-${++groups}`, views, activeView: front } };
    };
    const { clientWidth: width, clientHeight: height } = area;
    // Dockview's outermost node is always a split, even of one group.
    const isRow = !('split' in tree) || tree.split === 'row';
    const root: GridNode = 'split' in tree ? write(tree, !isRow, width, height) : { type: 'branch', size: height, data: [write(tree, true, width, height)] as GridNode[] };
    const orientation = (isRow ? 'HORIZONTAL' : 'VERTICAL') as SerializedDockview['grid']['orientation'];

    // --- Step 2: Load it ---
    this.loading = true;
    try {
      api.fromJSON({ grid: { root, orientation, width, height }, panels }, { reuseExistingPanels: true });
    } finally {
      this.loading = false;
    }

    // --- Step 3: The panel in use, as it was ---
    api.getPanel(active)?.api.setActive();
  }
}

// isFile
// Whether a panel shows a file, in an editor or read-only.
function isFile(panel: IDockviewPanel): boolean {
  return panel.id.startsWith(FILE_PANEL) || panel.id.startsWith(SOURCE_PANEL);
}

// isFixed
// Whether a panel id is one of those that are always there.
function isFixed(id: string): id is keyof typeof FIXED {
  return Object.hasOwn(FIXED, id);
}
