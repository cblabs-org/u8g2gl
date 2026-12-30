/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/element-tree-view.tsx
 * Purpose: One screen's element rows in the Explorer (ui_spec §6), so every
 *          element is visible and clickable even where elements are layered
 *          on top of each other on the canvas. A row selects its element,
 *          exactly as a click on the canvas does, and a selection made on the
 *          canvas or in the XML lights its rows. Selecting is never an edit.
 *          Under a widget the same tree says how the widget is built: a
 *          *Layout* group of its `<view>`'s elements and a *Source* group of
 *          the files in its folder, so a C++ widget shows its `.hpp` and
 *          `.cpp` rather than an empty list.
 * Description: A WAI-ARIA tree: `role="tree"` per screen, a `treeitem` per
 *              element with `aria-level`, `aria-selected` and, on a row with
 *              children, `aria-expanded`. Rows are in document order, which is
 *              draw order: a later row draws over an earlier one. A row shows
 *              the tag's Palette icon, the element's name and the tag.
 *
 *              One row at a time is in the tab order (a roving tabindex): the
 *              first selected row, else the row last focused, else the first.
 *              Up and Down move between visible rows, Home and End to the ends,
 *              Right expands a row or enters it, Left collapses it or goes to
 *              its parent, and Enter selects. A click selects; Shift-, Cmd- or
 *              Ctrl-click adds or removes the row within this screen, as on the
 *              canvas. The canvas's command keys, such as ⌘Z, work here too
 *              (`editing/edit-keys.ts`), and its copy, cut and paste
 *              (`editing/clipboard-events.ts`). Which element rows are collapsed is this view's own
 *              state: it is not remembered, and every row starts expanded.
 *
 *              At the right of every row is an eye, which hides the element in
 *              the designer only (`design-hidden.ts`): never an edit, never the
 *              device's `hidden`, and it never changes the selection. A hidden
 *              row is dimmed with the eye shut; a row inside one is dimmed,
 *              hidden by its parent, its eye disabled. Separately, a row the
 *              frame left out by the runtime's own rules with the current
 *              sample data carries a quiet "hidden by data" mark, which is not
 *              the eye: the two kinds of hidden never mix. When the loaded
 *              editor Wasm cannot hide (a project build older than the CLI),
 *              every eye is disabled and says why. A focus ring member's row
 *              is marked with its stop number (◎2, §12.2), from the ring as
 *              written.
 *
 *              Beside the eye is a padlock, which locks the element against the
 *              canvas (`design-locked.ts`): never an edit either, and it works
 *              the same way, a row inside a locked one being locked by its
 *              parent. A locked row still selects.
 *
 *              A row can be dragged to another place in the tree, which moves
 *              the element's text there: between two rows, or onto a container
 *              to put it inside, in front of what it holds. A selected row
 *              takes the whole selection along. The keyboard does the same with
 *              the order keys, group and ungroup.
 *
 *              Given `groups` (a widget, or a shared code folder), the rows sit
 *              under up to two group rows at level 1, in the same tree and
 *              with the same keys: **Layout**, the element rows (absent for a
 *              widget with no `<view>`), and **Source**, a row per file that
 *              a click or Enter opens read-only (ui_spec §10) and whose context
 *              menu the caller supplies. Which groups are open is the caller's,
 *              so it is remembered with the screens'. A widget with neither
 *              says so in one quiet line.
 *
 *              The view subscribes to the selection itself, and only to this
 *              screen's part of it, so a selection change re-renders the tree
 *              that shows it and not the Explorer around it; nothing here
 *              changes per frame. A selection the tree did not make scrolls its
 *              first row into view, without taking focus.
 *
 * Exports:
 * - HIDDEN_BY_DATA:        The "hidden by data" mark's explanation
 * - HIDING_NEEDS_REBUILD:  Why every eye is disabled on a Wasm that cannot hide
 * - WidgetGroups:          A widget's Layout and Source groups, for the tree
 * - ElementTreeView:       The component
 */

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { effectiveHidden, type DesignHiddenModel } from '../canvas/design-hidden';
import type { DesignLockedModel } from '../canvas/design-locked';
import { descendantNames, findNode, outermost, type ElementNode } from '../documents/element-tree';
import type { RowPlace } from '../editing/canvas-commands';
import { CANVAS_KEYS } from '../editing/clipboard-events';
import { editKeyOf, type EditKey } from '../editing/edit-keys';
import { GROUP_TAG } from '../editing/group';
import { Icon } from '../icons/icon';
import { countRender } from '../perf/render-count';
import type { RuntimeHidden } from '../pipeline/edit-loop';
import { NO_SELECTION, type Selection } from '../selection/selection-model';
import type { Observable } from '../state/observable';
import type { EditorModule } from '@u8g2gl/core/canvas/editor-module.js';
import { isCppSource } from './file-actions';

/** The {@link ElementTreeView}'s properties. */
interface ElementTreeViewProps {
  /** The screen's project path. */
  readonly file: string;
  /** The screen's label in the Explorer, for the tree's accessible name. */
  readonly label: string;
  /** Its element rows. */
  readonly nodes: readonly ElementNode[];
  /** The selection; the view shows it when it is in this screen. */
  readonly selection: Observable<Selection>;
  /** The elements hidden in the designer; the eyes read and change this screen's. */
  readonly designHidden: DesignHiddenModel;
  /** The elements locked against the canvas; the padlocks read and change this screen's. */
  readonly designLocked: DesignLockedModel;
  /** Puts dragged rows where they were dropped. */
  readonly onMove: (names: readonly string[], place: RowPlace) => void;
  /** What the drawn frame left out by the runtime's rules; shown when it is this screen. */
  readonly runtimeHidden: Observable<RuntimeHidden>;
  /** The loaded editor Wasm, which says whether hiding is possible. */
  readonly module: Observable<EditorModule | undefined>;
  /** A tag's icon name. */
  readonly iconOf: (tag: string) => string;
  /**
   * Selects `name` in this screen; `toggle` adds or removes it from the
   * selection rather than replacing it.
   */
  readonly onSelect: (name: string, toggle: boolean) => void;
  /** Runs a canvas command its key asked for (`editing/edit-keys.ts`). */
  readonly onCommand: (key: EditKey | 'remove') => void;
  /** A widget's or a shared code folder's groups; absent for a screen, whose rows are its elements. */
  readonly groups?: WidgetGroups;
}

/** The two groups a widget's tree is made of, and what their rows do. */
export interface WidgetGroups {
  /** Whether it has a `<view>`, so a Layout group of its elements. */
  readonly hasLayout: boolean;
  /** Its Source rows' files, in the order listed (`sourceOrder()`). */
  readonly sources: readonly string[];
  /** The folder the files are in, which their row labels are relative to. */
  readonly folder: string;
  /** Whether the Layout group is open. */
  readonly layoutOpen: boolean;
  /** Whether the Source group is open. */
  readonly sourceOpen: boolean;
  /** Opens or closes a group. */
  readonly onToggle: (group: GroupName, open: boolean) => void;
  /** Opens a Source row's file read-only. */
  readonly onOpenSource: (path: string) => void;
  /** Opens a Source row's context menu, at the pointer or the row. */
  readonly onSourceMenu: (event: React.MouseEvent | React.KeyboardEvent, path: string) => void;
  /**
   * A layout + C++ widget's members, by element name, as its class declares
   * them (`u8g2gl_label* caption`): shown on each such Layout row in place of
   * its tag. Empty for any other widget.
   */
  readonly members?: ReadonlyMap<string, string>;
}

/** A widget tree's group. */
type GroupName = 'layout' | 'source';

/** The "hidden by data" mark's explanation. */
export const HIDDEN_BY_DATA = 'Hidden on the device: its hidden attribute, or its bindings with the current sample data — the device would not draw it';
/** Why every eye is disabled when the loaded Wasm cannot hide. */
export const HIDING_NEEDS_REBUILD = "Hiding needs the project's editor Wasm to be rebuilt";
/** No names: shared, so an empty snapshot is one object. */
const NO_NAMES: ReadonlySet<string> = new Set();

/** The drag data type of an element row. */
const ROW_DRAG_TYPE = 'application/x-u8g2gl-element';

/** Pixels each nesting level indents a row by. */
const INDENT_PX = 12;
/** Pixels before a top-level row's content, matching the Explorer's file rows. */
const ROW_START_PX = 26;

/** What a widget with neither a `<view>` nor any file beside its manifest shows. */
const NOTHING_TO_SHOW = 'no layout and no source files';

// Row keys: every treeitem carries one in `data-row`, so the keys and the
// roving tab stop treat element, group and Source rows alike.
const elementKey = (name: string): string => `element:${name}`;
const groupKey = (group: GroupName): string => `group:${group}`;
const sourceKey = (path: string): string => `source:${path}`;

/** @brief One screen's element rows, as a tree. */
export function ElementTreeView({
  file,
  label,
  nodes,
  selection,
  designHidden,
  designLocked,
  onMove,
  runtimeHidden,
  module,
  iconOf,
  onSelect,
  onCommand,
  groups,
}: ElementTreeViewProps): React.JSX.Element {
  countRender('ElementTree');
  // This screen's selection, or none: a selection in another file is the same
  // snapshot here, so it re-renders nothing.
  const shown = useSyncExternalStore(
    (onChange) => selection.subscribe(onChange),
    () => {
      const current = selection.get();
      return current.file === file ? current : NO_SELECTION;
    },
  );
  const selected = shown.names;
  const origin = shown.origin;
  // This screen's hidden names, and what the frame left out by the data: each
  // snapshot keeps its identity until this screen's part changes.
  const authorHidden = useSyncExternalStore(
    (onChange) => designHidden.hidden.subscribe(onChange),
    () => designHidden.namesIn(file),
  );
  const authorLocked = useSyncExternalStore(
    (onChange) => designLocked.marked.subscribe(onChange),
    () => designLocked.namesIn(file),
  );
  const byData = useSyncExternalStore(
    (onChange) => runtimeHidden.subscribe(onChange),
    () => {
      const current = runtimeHidden.get();
      return current.file === file ? current.names : NO_NAMES;
    },
  );
  const canHide = useSyncExternalStore(
    (onChange) => module.subscribe(onChange),
    () => module.get()?.designHiding !== false,
  );
  const hiddenHere = effectiveHidden(nodes, authorHidden);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [focused, setFocused] = useState<string | undefined>(undefined);
  // The rows being dragged, and where they would go now.
  const dragged = useRef<readonly string[]>([]);
  const [drop, setDrop] = useState<RowPlace | undefined>(undefined);
  const tree = useRef<HTMLUListElement>(null);
  const selectedSet = new Set(selected);
  // Set by a command run from here, until its new rows are shown.
  const refocus = useRef(false);

  // --- A selection made elsewhere scrolls its first row into view ---
  // Scrolling only: focus stays where the author has it.
  const first = selected[0];
  useEffect(() => {
    if (origin === 'tree' || first === undefined) return;
    const row = tree.current?.querySelector<HTMLElement>(`[role="treeitem"][data-name="${CSS.escape(first)}"] > .element-row`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [first, origin, selected]);

  // --- A command that removed the focused row gives the keyboard to another ---
  // Without this the page itself would have it, and the next ⌘Z would go nowhere.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (document.activeElement !== document.body) return;
    (tree.current?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]') ?? tree.current)?.focus({ preventScroll: true });
  }, [nodes]);

  // Cut and paste reach the canvas as the page's events (clipboard-events.ts),
  // not as keys of this tree, so they are listened for where they arrive.
  useEffect(() => {
    const mark = (): void => {
      if (tree.current?.contains(document.activeElement) === true) refocus.current = true;
    };
    document.addEventListener('cut', mark, true);
    document.addEventListener('paste', mark, true);
    return () => {
      document.removeEventListener('cut', mark, true);
      document.removeEventListener('paste', mark, true);
    };
  }, []);

  // The rows that can take the tab stop: the element rows only when they are
  // shown, which under a widget means while its Layout group is open.
  const elementsShown = groups === undefined || (groups.hasLayout && groups.layoutOpen);
  const keys = new Set<string>();
  if (groups !== undefined) {
    if (groups.hasLayout) keys.add(groupKey('layout'));
    if (groups.sources.length > 0) keys.add(groupKey('source'));
    if (groups.sourceOpen) for (const path of groups.sources) keys.add(sourceKey(path));
  }
  const present = (key: string | undefined): boolean =>
    key !== undefined && (keys.has(key) || (elementsShown && key.startsWith('element:') && findNode(nodes, key.slice('element:'.length)) !== undefined));
  // The row in the tab order: the first selected one shown, else the last
  // focused one still present, else the first.
  const firstKey = groups === undefined ? (nodes[0] === undefined ? undefined : elementKey(nodes[0].name)) : [...keys][0];
  const tabStop = selected.map(elementKey).find((key) => present(key)) ?? (present(focused) ? focused : firstKey);

  const toggleCollapsed = (name: string, collapse: boolean): void => {
    const next = new Set(collapsed);
    if (collapse) next.add(name);
    else next.delete(name);
    setCollapsed(next);
  };

  // onKeyDown
  // The tree's keys, on whichever row has focus. Rows are found in the DOM, so
  // a collapsed row's children, which are not rendered, are skipped. Whether a
  // row can open is read from its `aria-expanded`, so element, group and
  // Source rows share one handler.
  const onKeyDown = (event: React.KeyboardEvent): void => {
    const target = event.target as HTMLElement;
    const command = editKeyOf(event);
    if (command !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      refocus.current = true;
      onCommand(command);
      return;
    }
    if (target.getAttribute('role') !== 'treeitem' || tree.current === null) return;
    const key = target.dataset['row'] ?? '';
    // On an element's own row only: a file's row and the eye have nothing to delete.
    if ((event.key === 'Delete' || event.key === 'Backspace') && target.dataset['name'] !== undefined && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      refocus.current = true;
      onCommand('remove');
      return;
    }
    const rows = [...tree.current.querySelectorAll<HTMLElement>('[role="treeitem"]')];
    const index = rows.indexOf(target);
    const expandedState = target.getAttribute('aria-expanded');
    const hasChildren = expandedState !== null;
    const isCollapsed = expandedState === 'false';
    let next: HTMLElement | undefined;
    switch (event.key) {
      case 'ArrowDown':
        next = rows[index + 1];
        break;
      case 'ArrowUp':
        next = rows[index - 1];
        break;
      case 'Home':
        next = rows[0];
        break;
      case 'End':
        next = rows[rows.length - 1];
        break;
      case 'ArrowRight':
        if (hasChildren && isCollapsed) setOpen(key, true);
        else if (hasChildren) next = rows[index + 1];
        break;
      case 'ArrowLeft':
        if (hasChildren && !isCollapsed) setOpen(key, false);
        else next = target.parentElement?.closest<HTMLElement>('[role="treeitem"]') ?? undefined;
        break;
      case 'Enter':
        activate(key, event.shiftKey || event.metaKey || event.ctrlKey);
        break;
      case 'F10':
        if (!event.shiftKey || !key.startsWith('source:')) return;
        groups?.onSourceMenu(event, key.slice('source:'.length));
        break;
      case 'ContextMenu':
        if (!key.startsWith('source:')) return;
        groups?.onSourceMenu(event, key.slice('source:'.length));
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    next?.focus();
  };

  // setOpen
  // Opens or closes the row `key` names: an element row's children, or a group.
  function setOpen(key: string, open: boolean): void {
    if (key.startsWith('group:')) groups?.onToggle(key.slice('group:'.length) as GroupName, open);
    else if (key.startsWith('element:')) toggleCollapsed(key.slice('element:'.length), !open);
  }

  // activate
  // Enter on a row: an element row selects (toggling with a modifier), a Source
  // row opens its file read-only, a group row opens or closes.
  function activate(key: string, toggle: boolean): void {
    if (key.startsWith('element:')) onSelect(key.slice('element:'.length), toggle);
    else if (key.startsWith('source:')) groups?.onOpenSource(key.slice('source:'.length));
    else if (key.startsWith('group:')) {
      const group = key.slice('group:'.length) as GroupName;
      groups?.onToggle(group, !(group === 'layout' ? groups.layoutOpen : groups.sourceOpen));
    }
  }

  // eye
  // A row's eye: hides or shows the element in the designer. A click on it is
  // never a click on the row, so it never changes the selection.
  //   node     — the row's element
  //   inHidden — the hidden row it is nested in, if any
  //   tabbable — whether the row is the tree's tab stop, so Tab reaches its eye
  const eye = (node: ElementNode, inHidden: string | undefined, tabbable: boolean): React.JSX.Element => {
    const own = authorHidden.has(node.name);
    const shut = own || inHidden !== undefined;
    const accessibleName = inHidden !== undefined ? `${node.name} is hidden with ${inHidden}` : `${own ? 'Show' : 'Hide'} ${node.name}`;
    const tip = !canHide
      ? HIDING_NEEDS_REBUILD
      : inHidden !== undefined
        ? `Hidden with ${inHidden}: show ${inHidden} to show it`
        : `${own ? 'Show' : 'Hide'} in the designer only; the device and the XML are unaffected`;
    return (
      <button
        type="button"
        className="eye"
        aria-pressed={own}
        aria-label={accessibleName}
        title={tip}
        disabled={!canHide || inHidden !== undefined}
        tabIndex={tabbable ? 0 : -1}
        onClick={(event) => {
          event.stopPropagation();
          designHidden.setHidden(file, node.name, !own);
        }}
      >
        <Icon name={shut ? 'eye-off' : 'eye'} size={14} />
      </button>
    );
  };

  // padlock
  // A row's padlock: locks or unlocks the element against the canvas. As the
  // eye, never a click on the row.
  //   inLocked — the locked row it is nested in, if any
  const padlock = (node: ElementNode, inLocked: string | undefined, tabbable: boolean): React.JSX.Element => {
    const own = authorLocked.has(node.name);
    const label = inLocked !== undefined ? `${node.name} is locked with ${inLocked}` : `${own ? 'Unlock' : 'Lock'} ${node.name}`;
    return (
      <button
        type="button"
        className="padlock"
        aria-pressed={own}
        aria-label={label}
        title={inLocked !== undefined ? `Locked with ${inLocked}: unlock ${inLocked} to unlock it` : own ? 'Unlock: the canvas can select and change it again' : 'Lock: the canvas passes over it and does not change it'}
        disabled={inLocked !== undefined}
        tabIndex={tabbable ? 0 : -1}
        onClick={(event) => {
          event.stopPropagation();
          designLocked.mark(file, [node.name], !own);
        }}
      >
        <Icon name={own || inLocked !== undefined ? 'lock' : 'lock-open'} size={14} />
      </button>
    );
  };

  // placeAt
  // Where a drag over a row would drop: before it in the row's top part, after
  // it in the bottom part, and inside a container between the two. Undefined
  // for a row that is dragged itself, or inside one that is.
  //   node — the row's element
  //   open — whether its children are shown, when below it is inside it
  const placeAt = (event: React.DragEvent, node: ElementNode, open: boolean): RowPlace | undefined => {
    const names = dragged.current;
    if (names.length === 0 || names.includes(node.name) || descendantNames(nodes, new Set(names)).has(node.name)) return undefined;
    const box = event.currentTarget.getBoundingClientRect();
    const at = (event.clientY - box.top) / box.height;
    const holds = node.children.length > 0 || node.tag === GROUP_TAG;
    if (at < (holds ? 0.25 : 0.5)) return { where: 'before', row: node.name };
    if (holds && at < 0.75) return { where: 'inside', row: node.name };
    const [firstChild] = node.children;
    return open && firstChild !== undefined ? (names.includes(firstChild.name) ? undefined : { where: 'before', row: firstChild.name }) : { where: 'after', row: node.name };
  };

  // dragging
  // The drag and drop handlers of one element row.
  const dragging = (node: ElementNode, open: boolean): React.HTMLAttributes<HTMLDivElement> => ({
    draggable: true,
    onDragStart: (event) => {
      dragged.current = selectedSet.has(node.name) ? outermost(nodes, selected) : [node.name];
      event.dataTransfer.effectAllowed = 'move';
      // Firefox starts no drag without data. A type of its own, so nothing else takes it.
      event.dataTransfer.setData(ROW_DRAG_TYPE, node.name);
    },
    onDragOver: (event) => {
      const place = placeAt(event, node, open);
      if (place?.row !== drop?.row || place?.where !== drop?.where) setDrop(place);
      if (place === undefined) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    },
    onDrop: (event) => {
      const place = placeAt(event, node, open);
      setDrop(undefined);
      if (place === undefined) return;
      event.preventDefault();
      refocus.current = true;
      onMove(dragged.current, place);
    },
    onDragEnd: () => {
      dragged.current = [];
      setDrop(undefined);
    },
  });

  // renderNodes
  // A level of rows, each with its children nested in a group.
  //   level    — 1 for the screen's top-level elements
  //   inHidden — the nearest enclosing row the author hid, if any
  //   inLocked — the nearest enclosing row the author locked, if any
  const renderNodes = (list: readonly ElementNode[], level: number, inHidden?: string, inLocked?: string): React.JSX.Element[] =>
    list.map((node) => {
      const hasChildren = node.children.length > 0;
      const open = hasChildren && !collapsed.has(node.name);
      const isSelected = selectedSet.has(node.name);
      const dimmed = hiddenHere.has(node.name);
      const hiddenFrom = inHidden ?? (authorHidden.has(node.name) ? node.name : undefined);
      const lockedFrom = inLocked ?? (authorLocked.has(node.name) ? node.name : undefined);
      return (
        <li
          key={node.name}
          role="treeitem"
          aria-label={node.name}
          aria-level={level}
          aria-selected={isSelected}
          aria-expanded={hasChildren ? open : undefined}
          data-name={node.name}
          data-row={elementKey(node.name)}
          tabIndex={elementKey(node.name) === tabStop ? 0 : -1}
          onFocus={(event) => {
            if (event.target === event.currentTarget) setFocused(elementKey(node.name));
          }}
        >
          <div
            className={`element-row${isSelected ? ' selected' : ''}${dimmed ? ' design-hidden' : ''}${drop?.row === node.name ? ` drop-${drop.where}` : ''}`}
            {...dragging(node, open)}
            style={{ paddingLeft: ROW_START_PX + (level - 1) * INDENT_PX }}
            title={`${node.name} <${node.tag}>`}
            onClick={(event) => {
              // Focus the row as a native tree does, then select it.
              (event.currentTarget.parentElement as HTMLElement).focus();
              onSelect(node.name, event.shiftKey || event.metaKey || event.ctrlKey);
            }}
          >
            {hasChildren ? (
              <span
                className="element-twisty"
                aria-hidden="true"
                onClick={(event) => {
                  // The twisty only expands and collapses; it never selects.
                  event.stopPropagation();
                  toggleCollapsed(node.name, open);
                }}
              >
                {open ? '▾' : '▸'}
              </span>
            ) : (
              <span className="element-twisty" aria-hidden="true" />
            )}
            <Icon name={iconOf(node.tag)} size={14} className="element-icon" />
            <span className="element-name">{node.name}</span>
            {groups?.members?.has(node.name) === true ? (
              <span className="member-mark" title={`Its class reaches it as the member ${groups.members.get(node.name) ?? ''}`}>
                {groups.members.get(node.name)}
              </span>
            ) : (
              <span className="element-tag">{node.tag}</span>
            )}
            {node.ring !== undefined && (
              <span className="ring-mark" role="img" aria-label={`focus ring stop ${node.ring}`} title={`Focus ring stop ${node.ring}`}>
                ◎{node.ring}
              </span>
            )}
            {byData.has(node.name) && (
              <span className="data-hidden-mark" role="img" aria-label="hidden by data" title={HIDDEN_BY_DATA}>
                <Icon name="circle-slash" size={12} />
              </span>
            )}
            {padlock(node, inLocked, elementKey(node.name) === tabStop)}
            {eye(node, inHidden, elementKey(node.name) === tabStop)}
          </div>
          {open && <ul role="group">{renderNodes(node.children, level + 1, hiddenFrom, lockedFrom)}</ul>}
        </li>
      );
    });

  // groupRow
  // A group's row at level 1: a twisty, its name, and its rows nested in it
  // while open. A group with no rows is a leaf.
  //   group    — which group
  //   label    — its name, as shown
  //   open     — whether its rows are shown
  //   children — its rows, rendered while open
  const groupRow = (group: GroupName, label: string, open: boolean, empty: boolean, children: () => React.JSX.Element[]): React.JSX.Element => (
    <li
      key={groupKey(group)}
      role="treeitem"
      aria-label={label}
      aria-level={1}
      aria-expanded={empty ? undefined : open}
      data-row={groupKey(group)}
      data-group={group}
      tabIndex={groupKey(group) === tabStop ? 0 : -1}
      onFocus={(event) => {
        if (event.target === event.currentTarget) setFocused(groupKey(group));
      }}
    >
      <div
        className="element-row group-row"
        style={{ paddingLeft: ROW_START_PX }}
        title={empty ? `${label}: nothing named in it` : `${open ? 'Hide' : 'Show'} ${label}`}
        onClick={(event) => {
          (event.currentTarget.parentElement as HTMLElement).focus();
          if (!empty) groups?.onToggle(group, !open);
        }}
      >
        <span className="element-twisty" aria-hidden="true">
          {empty ? '' : open ? '▾' : '▸'}
        </span>
        <span className="element-name group-name">{label}</span>
      </div>
      {open && !empty && <ul role="group">{children()}</ul>}
    </li>
  );

  // sourceRows
  // The Source group's rows: one per file, labelled relative to the folder.
  const sourceRows = (list: WidgetGroups): React.JSX.Element[] =>
    list.sources.map((path) => (
      <li
        key={path}
        role="treeitem"
        aria-label={path.slice(path.lastIndexOf('/') + 1)}
        aria-level={2}
        data-row={sourceKey(path)}
        data-path={path}
        tabIndex={sourceKey(path) === tabStop ? 0 : -1}
        onFocus={(event) => {
          if (event.target === event.currentTarget) setFocused(sourceKey(path));
        }}
        onContextMenu={(event) => {
          event.stopPropagation();
          list.onSourceMenu(event, path);
        }}
      >
        <div
          className="element-row source-row"
          style={{ paddingLeft: ROW_START_PX + INDENT_PX }}
          title={`${path} (read-only)`}
          onClick={(event) => {
            (event.currentTarget.parentElement as HTMLElement).focus();
            list.onOpenSource(path);
          }}
        >
          <span className="element-twisty" aria-hidden="true" />
          <Icon name={isCppSource(path) ? 'file-code' : 'file'} size={14} className="element-icon" />
          <span className="element-name">{path.slice(list.folder.length + 1)}</span>
        </div>
      </li>
    ));

  // body
  // The tree's rows: a screen's elements, or a widget's groups.
  const body = (): React.JSX.Element | React.JSX.Element[] => {
    if (groups === undefined) {
      return nodes.length === 0 ? (
        <li className="element-empty" role="none">
          No named elements
        </li>
      ) : (
        renderNodes(nodes, 1)
      );
    }
    if (!groups.hasLayout && groups.sources.length === 0) {
      return (
        <li className="element-empty" role="none">
          {NOTHING_TO_SHOW}
        </li>
      );
    }
    const rows: React.JSX.Element[] = [];
    if (groups.hasLayout) rows.push(groupRow('layout', 'Layout', groups.layoutOpen, nodes.length === 0, () => renderNodes(nodes, 2)));
    if (groups.sources.length > 0) rows.push(groupRow('source', 'Source', groups.sourceOpen, false, () => sourceRows(groups)));
    return rows;
  };

  return (
    <ul ref={tree} role="tree" aria-label={`${groups === undefined ? 'Elements' : 'Layout and source'} of ${label}`} aria-multiselectable="true" className="element-tree" data-file={file} {...{ [CANVAS_KEYS]: '' }} tabIndex={-1} onKeyDown={onKeyDown}>
      {body()}
    </ul>
  );
}
