/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/editor-layout.ts
 * Purpose: How the editor area is arranged (ui_spec §6): which of its panels
 *          are beside, above or tabbed with which, and each one's share of
 *          the room. It is remembered in this browser, so an author who works
 *          with the canvas above the XML finds it that way after a restart.
 *          `editor-dock.ts` puts a layout on screen and reads one back; what a
 *          layout is, and when a stored one can be trusted, is here, where a
 *          unit test needs no browser.
 * Description: A tree of splits whose leaves are groups of tabs. It always
 *              holds four things: the three fixed panels, and `files`, the
 *              place where files open. No file is ever named, so it is about
 *              the window and not a project. A panel that is not on screen (a
 *              closed tab, or `files` while none is open) keeps the place it
 *              last had: `withMissing()` finds it from what was beside it.
 *              Sizes are shares, never pixels, so a layout from a large window
 *              fits a small one. A stored value that is not exactly such a
 *              tree is the default layout: nothing is repaired, because a
 *              guess at half a layout is worse than the one the manual shows.
 *
 * Exports:
 * - EDITOR_LAYOUT_KEY:   The storage key
 * - LAYOUT_VERSION:      The stored form's version
 * - PANEL_IDS, PanelId:  What a layout places
 * - LayoutTabs, LayoutSplit, LayoutPart, LayoutNode: The tree
 * - Place:               Where something goes, relative to what is there
 * - BOTTOM_HEIGHT:       Problems' and Output's height on a first visit
 * - defaultLayout():     The layout of a first visit
 * - panelsIn():          The panels a tree holds
 * - split():             A split in its one normal form
 * - only():              A tree with some of its panels alone
 * - placeOf():           Where a panel goes among those on screen
 * - withMissing():       A tree completed with the panels it lacks
 * - readLayout():        The remembered layout, if there is a sound one
 * - writeLayout():       Remember a layout
 * - forgetLayout():      Forget it
 */

import { browserStorage, type SettingStorage } from '../state/setting-storage';

/** The storage key. */
export const EDITOR_LAYOUT_KEY = 'u8g2gl.editor-layout';

/** The stored form's version; another one's value is not read. */
export const LAYOUT_VERSION = 1;

/** What a layout places: the three fixed panels, and the group files open in. */
export const PANEL_IDS = ['canvas', 'files', 'problems', 'output'] as const;
export type PanelId = (typeof PANEL_IDS)[number];

/** A group of tabs, in tab order. */
export interface LayoutTabs {
  readonly tabs: readonly PanelId[];
}

/** One side of a split, and its share of the split's room; a split's shares add up to 1. */
export interface LayoutPart {
  readonly share: number;
  readonly node: LayoutNode;
}

/** Two parts or more, side by side in a row or one above the other in a column. */
export interface LayoutSplit {
  readonly split: 'row' | 'column';
  readonly parts: readonly LayoutPart[];
}

export type LayoutNode = LayoutTabs | LayoutSplit;

/** Where something goes, relative to panels that are on screen. */
export type Place =
  /** A tab of the group that holds `panel`. */
  | { readonly kind: 'tab'; readonly panel: PanelId; readonly index: number }
  /** Beside the parts that hold `panels`, taking `share` of their room. */
  | {
      readonly kind: 'beside';
      readonly panels: readonly PanelId[];
      readonly side: 'left' | 'right' | 'above' | 'below';
      readonly share: number;
      /** Whether the two of them share their room with nothing else, so that no other part's size is at stake. */
      readonly alone: boolean;
    };

/** Problems' and Output's height on a first visit, in CSS pixels. */
export const BOTTOM_HEIGHT = 170;

/** The share they get where the area's height is not known or too small for that. */
const BOTTOM_SHARE = 0.25;

/** Shares are kept to this many places: finer than a pixel on any screen. */
const SHARE_PLACES = 5;

/**
 * @brief The layout of a first visit: the canvas beside the files, with
 *        Problems and Output tabbed beneath both.
 * @param height The editor area's height in CSS pixels, 0 if not known.
 */
export function defaultLayout(height: number): LayoutNode {
  const bottom = height > 2 * BOTTOM_HEIGHT ? BOTTOM_HEIGHT / height : BOTTOM_SHARE;
  return split('column', [
    { share: 1 - bottom, node: split('row', [{ share: 0.5, node: { tabs: ['canvas'] } }, { share: 0.5, node: { tabs: ['files'] } }]) },
    { share: bottom, node: { tabs: ['problems', 'output'] } },
  ]);
}

/** @brief The panels a tree holds, in document order. */
export function panelsIn(node: LayoutNode): readonly PanelId[] {
  return 'tabs' in node ? node.tabs : node.parts.flatMap((part) => panelsIn(part.node));
}

/**
 * @brief A split in its one normal form: a lone part is that part, a row
 *        directly inside a row is part of it, and the shares add up to 1.
 * @param parts At least one, each with a positive share.
 */
export function split(direction: LayoutSplit['split'], parts: readonly LayoutPart[]): LayoutNode {
  const flat = parts.flatMap(({ share, node }) =>
    'split' in node && node.split === direction ? node.parts.map((inner) => ({ share: share * inner.share, node: inner.node })) : [{ share, node }],
  );
  const [first] = flat;
  if (first !== undefined && flat.length === 1) return first.node;
  const total = flat.reduce((sum, part) => sum + part.share, 0);
  return { split: direction, parts: flat.map((part) => ({ ...part, share: part.share / total })) };
}

/**
 * @brief A tree with only the panels asked for. Each part that empties gives
 *        its room to the one it would be put back beside, so taking a panel
 *        out and putting it back changes no size.
 * @return Undefined when the tree holds none of them.
 */
export function only(node: LayoutNode, wanted: ReadonlySet<PanelId>): LayoutNode | undefined {
  const unwanted = PANEL_IDS.filter((panel) => !wanted.has(panel));
  return unwanted.reduceRight<LayoutNode | undefined>((tree, panel) => tree && without(tree, panel), node);
}

/**
 * @brief Where a panel goes among those on screen, as near as can be to the
 *        place it has in a whole layout.
 *
 * The nearest thing it was tabbed with, or beside, that is still on screen
 * decides: first its own group, then the parts next to it, then the parts next
 * to whatever held them both, and so on outwards.
 *
 * @param whole  A layout that holds the panel.
 * @param panel  The panel.
 * @param shown  The tree on screen, without the panel.
 * @return Undefined when nothing on screen is in the layout.
 */
export function placeOf(whole: LayoutNode, panel: PanelId, shown: LayoutNode): Place | undefined {
  const present = new Set(panelsIn(shown));
  if ('tabs' in whole) {
    const at = whole.tabs.indexOf(panel);
    // The tab nearest before it, else the nearest after.
    const before = whole.tabs.slice(0, at).findLast((tab) => present.has(tab));
    const mate = before ?? whole.tabs.slice(at + 1).find((tab) => present.has(tab));
    if (at < 0 || mate === undefined) return undefined;
    const group = tabsWith(shown, mate);
    return { kind: 'tab', panel: mate, index: group.indexOf(mate) + (before === undefined ? 0 : 1) };
  }

  // --- Step 1: Further in first: what is nearest there is nearest of all ---
  const at = whole.parts.findIndex((part) => panelsIn(part.node).includes(panel));
  const own = whole.parts[at];
  if (own === undefined) return undefined;
  const inner = placeOf(own.node, panel, shown);
  if (inner !== undefined) return inner;

  // --- Step 2: The nearest part of this split with anything on screen; the one before wins a tie ---
  const beside = whole.parts
    .map((part, index) => ({ share: part.share, index, panels: panelsIn(part.node).filter((other) => present.has(other)) }))
    .filter(({ index, panels }) => index !== at && panels.length > 0)
    .sort((a, b) => Math.abs(a.index - at) - Math.abs(b.index - at) || a.index - b.index)[0];
  if (beside === undefined) return undefined;
  const after = beside.index < at;
  const side = whole.split === 'row' ? (after ? 'right' : 'left') : after ? 'below' : 'above';
  return { kind: 'beside', panels: beside.panels, side, share: own.share / (own.share + beside.share), alone: whole.parts.length === 2 };
}

/**
 * @brief The tree on screen, completed with every panel it lacks in the place
 *        a whole layout gives it.
 * @param shown The tree on screen; undefined for an empty editor area.
 * @param whole A layout that holds every panel.
 */
export function withMissing(shown: LayoutNode | undefined, whole: LayoutNode): LayoutNode {
  if (shown === undefined) return whole;
  const present = panelsIn(shown);
  return PANEL_IDS.filter((panel) => !present.includes(panel)).reduce((tree, panel) => {
    const place = placeOf(whole, panel, tree);
    // Every panel is in the whole layout, so something on screen always is.
    return place === undefined ? tree : put(tree, { tabs: [panel] }, place);
  }, shown);
}

/**
 * @brief The remembered layout, if there is one and it can be trusted.
 * @param storage Where it is kept; the browser's `localStorage` by default.
 * @return Undefined for nothing stored, another version, or anything that is
 *         not a tree holding each panel exactly once.
 */
export function readLayout(storage: SettingStorage = browserStorage()): LayoutNode | undefined {
  try {
    const kept = JSON.parse(storage?.getItem(EDITOR_LAYOUT_KEY) ?? 'null') as { readonly version?: unknown; readonly layout?: unknown } | null;
    if (kept?.version !== LAYOUT_VERSION) return undefined;
    const layout = nodeFrom(kept.layout, PANEL_IDS.length);
    if (layout === undefined) return undefined;
    const panels = panelsIn(layout);
    return panels.length === PANEL_IDS.length && PANEL_IDS.every((panel) => panels.includes(panel)) ? layout : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @brief Remembers a layout; storage that refuses it only loses the memory.
 * @param layout  The layout, holding every panel.
 * @param storage Where it is kept; the browser's `localStorage` by default.
 */
export function writeLayout(layout: LayoutNode, storage: SettingStorage = browserStorage()): void {
  try {
    const round = (key: string, value: unknown): unknown => (key === 'share' ? Number((value as number).toFixed(SHARE_PLACES)) : value);
    storage?.setItem(EDITOR_LAYOUT_KEY, JSON.stringify({ version: LAYOUT_VERSION, layout }, round));
  } catch {
    // Not remembered: the arrangement lasts the page.
  }
}

/**
 * @brief Forgets the remembered layout, so that the next start is a first visit's.
 * @param storage Where it is kept; the browser's `localStorage` by default.
 */
export function forgetLayout(storage: Pick<Storage, 'removeItem'> | null = browserStorage()): void {
  try {
    storage?.removeItem(EDITOR_LAYOUT_KEY);
  } catch {
    // Storage that refuses this refused the layout too.
  }
}

// tabsWith
// The tabs of the group that holds a panel; none if the tree does not hold it.
function tabsWith(node: LayoutNode, panel: PanelId): readonly PanelId[] {
  if ('tabs' in node) return node.tabs.includes(panel) ? node.tabs : [];
  return node.parts.map((part) => tabsWith(part.node, panel)).find((tabs) => tabs.length > 0) ?? [];
}

// without
// A tree with one panel fewer; undefined if it was the last.
function without(node: LayoutNode, panel: PanelId): LayoutNode | undefined {
  if ('tabs' in node) {
    const tabs = node.tabs.filter((tab) => tab !== panel);
    return tabs.length === 0 ? undefined : { tabs };
  }
  const at = node.parts.findIndex((part) => panelsIn(part.node).includes(panel));
  const own = node.parts[at];
  if (own === undefined) return node;
  const left = without(own.node, panel);
  if (left !== undefined) return split(node.split, node.parts.with(at, { ...own, node: left }));
  // The one before takes the room, as it is the one `placeOf` looks at first.
  const heir = at === 0 ? 1 : at - 1;
  return split(node.split, node.parts.map((part, index) => (index === heir ? { ...part, share: part.share + own.share } : part)).toSpliced(at, 1));
}

// put
// A tree with one more group in it.
//   tree  — the tree, which holds every panel the place names
//   added — the group to add
//   place — where
function put(tree: LayoutNode, added: LayoutTabs, place: Place): LayoutNode {
  if (place.kind === 'tab') {
    if ('tabs' in tree) return tree.tabs.includes(place.panel) ? { tabs: tree.tabs.toSpliced(place.index, 0, ...added.tabs) } : tree;
    return { ...tree, parts: tree.parts.map((part) => ({ ...part, node: put(part.node, added, place) })) };
  }
  // --- The parts from the first that holds one of them to the last, if that is not every part ---
  // Several can stand for what was one: a column that loses what was beside it
  // becomes part of the column around it.
  const { panels, side, share } = place;
  if ('split' in tree) {
    const holds = tree.parts.map((part) => panelsIn(part.node).some((panel) => panels.includes(panel)));
    const [from, to] = [holds.indexOf(true), holds.lastIndexOf(true) + 1];
    const run = tree.parts.slice(from, to);
    if (run.length > 0 && run.length < tree.parts.length) {
      const room = run.reduce((sum, part) => sum + part.share, 0);
      return split(tree.split, tree.parts.toSpliced(from, run.length, { share: room, node: put(split(tree.split, run), added, place) }));
    }
  }
  const [there, here] = [{ share: 1 - share, node: tree }, { share, node: added }];
  return split(side === 'left' || side === 'right' ? 'row' : 'column', side === 'left' || side === 'above' ? [here, there] : [there, here]);
}

// nodeFrom
// A stored value as a tree in normal form, or undefined if any of it is not one.
//   value — what was stored
//   depth — how many levels it may still have; a sound tree needs no more than it has panels
function nodeFrom(value: unknown, depth: number): LayoutNode | undefined {
  if (typeof value !== 'object' || value === null || depth === 0) return undefined;
  const { tabs, split: direction, parts } = value as { readonly tabs?: unknown; readonly split?: unknown; readonly parts?: unknown };
  if (Array.isArray(tabs)) {
    return tabs.length > 0 && tabs.every((tab): tab is PanelId => (PANEL_IDS as readonly unknown[]).includes(tab)) ? { tabs } : undefined;
  }
  if ((direction !== 'row' && direction !== 'column') || !Array.isArray(parts) || parts.length < 2) return undefined;
  const read: LayoutPart[] = [];
  for (const part of parts as readonly unknown[]) {
    const { share, node } = (part ?? {}) as { readonly share?: unknown; readonly node?: unknown };
    const inner = nodeFrom(node, depth - 1);
    if (typeof share !== 'number' || !(share > 0 && share < 1) || inner === undefined) return undefined;
    read.push({ share, node: inner });
  }
  return split(direction, read);
}
