/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/explorer.tsx
 * Purpose: The primary sidebar's project tree (ui_spec §6): the files the
 *          design server lists, grouped by what an author edits — the
 *          project's own files, its screens, its widgets by name, its assets —
 *          rather than as a raw directory listing; and, on any entry, a context
 *          menu for what the designer itself does not do with a file: read a
 *          widget's C++, hand a file to the author's editor or file manager,
 *          copy its path.
 * Description: Rendered from `ProjectFileSystem.list()` (through
 *              `ProjectDocuments.files`), grouped by `groupFiles()`. An XML
 *              document opens in an editor tab; a widget's row opens its
 *              manifest; any other file (a font, a stray file) is listed but
 *              not opened, because the designer does not edit it (ui_spec §14).
 *              Such a row is `aria-disabled` rather than `disabled`, so it can
 *              still take focus and open its menu.
 *              A file with unsaved changes shows a ● after its name.
 *
 *              The menu opens on right-click, Shift+F10 or the context-menu
 *              key; from the keyboard it is placed at the row, not the
 *              pointer. Closing it from the menu (a choice, Escape) returns
 *              focus to the row it was opened on; a click elsewhere keeps the
 *              focus it gave.
 *              What it holds is `entryMenu()`'s.
 *
 *              Each screen has a disclosure ▸ that shows its element rows
 *              nested under it (`element-tree-view.tsx`), built from the
 *              screen's current buffer (`Workspace.elementTrees`). The label
 *              still opens the screen; only the disclosure expands. Which
 *              screens are expanded is remembered per browser
 *              (`explorer-expansion.ts`), and the screen the canvas shows
 *              expands when first shown. A row selects its element through
 *              the `SelectionModel`, opening its screen on the canvas when
 *              another is drawn; the file rows' menu and keys are unchanged,
 *              except that a screen's menu also offers "Show all elements",
 *              for the elements hidden in the designer.
 *
 *              A widget has the same disclosure, which shows how it is built
 *              (ui_spec §6): a *Layout* group of its manifest's `<view>`'s
 *              elements, which its row opens on the canvas in widget context
 *              (ui_spec §7.2), and a *Source* group of the files in its
 *              folder, which open read-only. A badge beside its name says
 *              its kind — *layout*, *C++* or *layout + C++* (`widget-kind.ts`)
 *              — read from the manifest as the last run parsed it. A folder
 *              under `widgets/` with no manifest is *shared code*: a row with
 *              a Source group and nothing to open.
 *
 *              **New screen…** (`new-screen-form.tsx`) writes a new screen
 *              and opens it on the canvas; **New widget…**
 *              (`new-widget-form.tsx`) writes a new widget manifest and opens
 *              it in widget context.
 *
 *              `u8g2gl.xml` and `globals.xml` have a disclosure too, which
 *              shows their form's sections (`section-tree-view.tsx`, from
 *              `Workspace.projectSections`): a click opens the file with the
 *              form scrolled to that section. Their expansion is remembered
 *              with the screens'. `globals.xml` is listed even before it
 *              exists (`withGlobals()`), dimmed, so its form and every add in
 *              it are reachable; opening it writes nothing, and the first add
 *              creates it (`forms/globals-file.ts`).
 *
 * Exports:
 * - Explorer:       The component
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { VIEW_NAME } from './activity-views';
import { paletteIcon } from '../palette/palette-icons';
import { ContextMenu } from './context-menu';
import { ElementTreeView } from './element-tree-view';
import { SectionTreeView } from './section-tree-view';
import { isFormFile } from '../forms/form-model';
import { ExplorerExpansion, groupKey } from './explorer-expansion';
import { groupFiles, withGlobals, type ExplorerEntry, type ExplorerGroup } from './explorer-groups';
import { GLOBALS_PATH } from '../forms/globals-file';
import { entryMenu, sourceMenu, type EntryCommands } from './explorer-menu';
import type { MenuItem } from './menu-item';
import { KIND_LABEL, KIND_TITLE, memberDeclarations, widgetKind, type WidgetKind } from './widget-kind';
import { FileActions, hostPlatform } from './file-actions';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';
import { NewScreenButton } from './new-screen-form';
import { NewWidgetButton } from './new-widget-form';

/** An open menu: what it is for, its items, and where. */
interface OpenMenu {
  /** Its accessible name. */
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly x: number;
  readonly y: number;
  /** The row that opened it, which takes focus back when it closes. */
  readonly row: HTMLElement;
}

/** @brief The explorer sidebar. */
export function Explorer(): React.JSX.Element {
  countRender('Explorer');
  const workspace = useWorkspace();
  const files = useObservable(workspace.documents.files);
  const active = useObservable(workspace.activeFile);
  const name = useObservable(workspace.projectName);
  const dirty = useObservable(workspace.documents.dirty);
  const trees = useObservable(workspace.elementTrees);
  const sections = useObservable(workspace.projectSections);
  const expansion = useMemo(() => new ExplorerExpansion(name), [name]);
  const expanded = useObservable(expansion.expanded);
  // The registry, not the run, as the Palette reads it: its identity changes
  // only when a manifest does, so a keystroke re-renders nothing here.
  const loop = workspace.loop;
  const registry = useSyncExternalStore(
    (onChange) => loop.lastRun.subscribe(onChange),
    () => loop.lastRun.get()?.result.model.manifests,
  );
  // kindOf
  // A Widgets entry's kind, from its manifest as the last run parsed it.
  const kindOf = useCallback((entry: ExplorerEntry): WidgetKind | undefined => (entry.shared ? undefined : widgetKind(registry?.get(entry.label)?.declared)), [registry]);
  // membersOf
  // A layout + C++ widget's members, as its class declares them, for its rows.
  const membersOf = useCallback(
    (entry: ExplorerEntry): ReadonlyMap<string, string> => (entry.shared ? new Map() : memberDeclarations(registry?.get(entry.label)?.declared, registry)),
    [registry],
  );
  const iconOf = useCallback(
    (tag: string): string => {
      const api = registry?.get(tag)?.declared.api;
      return paletteIcon(api?.icon, api?.category);
    },
    [registry],
  );
  // The screen the canvas shows expands when first shown.
  useEffect(() => {
    const show = (): void => {
      const file = workspace.canvasFile.get();
      if (file !== undefined) expansion.shown(file);
    };
    show();
    return workspace.canvasFile.subscribe(show);
  }, [workspace, expansion]);
  // selectElement
  // A row's click or Enter: select through the SelectionModel, never an edit.
  // A toggle adds or removes the row within its screen, as on the canvas; in
  // another file it starts a new selection, since a selection is one file's.
  const selectElement = useCallback(
    (file: string, element: string, toggle: boolean): void => {
      const current = workspace.selection.current.get();
      const names =
        toggle && current.file === file
          ? current.names.includes(element)
            ? current.names.filter((n) => n !== element)
            : [...current.names, element]
          : [element];
      if (names.length === 0) workspace.selection.clear();
      else workspace.selection.select(file, names, 'tree');
    },
    [workspace],
  );
  const [menu, setMenu] = useState<OpenMenu | undefined>(undefined);
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const actions = useMemo(() => new FileActions(workspace.host.files, (line) => workspace.log(line)), [workspace]);
  const commands = useMemo<EntryCommands>(
    () => ({
      view: (path) => workspace.openFile({ path }),
      openInEditor: workspace.host.capabilities.openInEditor ? (path) => void actions.openInEditor(path) : undefined,
      reveal: workspace.host.capabilities.reveal ? (path) => void actions.reveal(path) : undefined,
      copyPath: (path) => void actions.copyPath(path),
      showAllElements: (path) => workspace.designHidden.showAll(path),
      anyHidden: (path) => workspace.designHidden.namesIn(path).size > 0,
    }),
    [workspace, actions],
  );
  // Stable, so the menu's dismissal listeners are installed once per opening.
  const closeMenu = useCallback((refocus: boolean) => {
    const row = menuRef.current?.row;
    setMenu(undefined);
    if (refocus) row?.focus();
  }, []);

  // openMenu
  // Opens a menu at the pointer, or for the keyboard at the row's lower left,
  // as a native tree places it.
  //   label — the menu's accessible name
  //   items — what it holds
  const openMenu = (event: React.MouseEvent | React.KeyboardEvent, label: string, items: readonly MenuItem[]): void => {
    event.preventDefault();
    const row = event.currentTarget as HTMLElement;
    const box = row.getBoundingClientRect();
    // A context-menu event the keyboard raised has no pointer position.
    const atPointer = 'clientX' in event && (event.clientX !== 0 || event.clientY !== 0);
    setMenu({
      label,
      items,
      row,
      x: atPointer ? event.clientX : box.left + 12,
      y: atPointer ? event.clientY : box.bottom,
    });
  };

  // openEntryMenu
  // An entry's menu (`entryMenu()`).
  const openEntryMenu = (event: React.MouseEvent | React.KeyboardEvent, entry: ExplorerEntry, group: ExplorerGroup['title']): void =>
    openMenu(event, `${entry.label} actions`, entryMenu(entry, group, hostPlatform(), commands));

  return (
    <aside className="sidebar" aria-label={VIEW_NAME.explorer}>
      <header className="sidebar-title">{VIEW_NAME.explorer}{name !== '' ? ` · ${name}` : ''}</header>
      {groupFiles(withGlobals(files)).map((group) => (
        <section key={group.title} className="file-group">
          <h2>{group.title}</h2>
          <ul>
            {group.entries.map((entry) => {
              const { label, path } = entry;
              const openable = workspace.documents.isDocument(path);
              const unsaved = dirty.has(path);
              // globals.xml is listed before it exists, so its form is reachable;
              // the first add creates it (ui_spec §6.4).
              const missing = path === GLOBALS_PATH && !files.includes(path);
              const isScreen = group.title === 'Screens';
              // A widget, and a shared code folder, disclose how they are
              // built: their Layout and Source groups (ui_spec §6).
              const isWidget = group.title === 'Widgets';
              const kind = isWidget ? kindOf(entry) : undefined;
              // u8g2gl.xml and globals.xml disclose their form's sections, as
              // a screen discloses its elements (ui_spec §6).
              const hasSections = group.title === 'Project' && isFormFile(path);
              const expandable = isScreen || isWidget || hasSections;
              const open = expandable && expanded.has(path);
              const what = isScreen ? 'elements' : isWidget ? 'layout and source' : 'sections';
              // Before the first run reads the manifest, rows in its buffer
              // are taken as a <view>.
              const hasLayout = kind === undefined ? !entry.shared && (trees.get(path)?.length ?? 0) > 0 : kind !== 'cpp';
              return (
                <li key={path} className={expandable ? 'screen-entry' : undefined}>
                  {expandable && (
                    <button
                      type="button"
                      className="disclosure"
                      aria-expanded={open}
                      aria-label={`${open ? 'Hide' : 'Show'} the ${what} of ${label}`}
                      title={`${open ? 'Hide' : 'Show'} the ${what} of ${label}`}
                      onClick={() => expansion.setExpanded(path, !open)}
                    >
                      {open ? '▾' : '▸'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`file${path === active ? ' active' : ''}${openable || entry.shared ? '' : ' inert'}${unsaved ? ' dirty' : ''}${missing ? ' missing' : ''}`}
                    title={
                      missing
                        ? `${path} does not exist yet: anything added in its form creates it`
                        : entry.shared
                        ? `${path}/: shared code, C++ the widgets use, with no manifest of its own`
                        : openable
                          ? `${path}${unsaved ? ' (unsaved)' : ''}`
                          : `${path} (not edited in the designer)`
                    }
                    data-path={path}
                    data-shared={entry.shared ? 'true' : undefined}
                    data-missing={missing ? 'true' : undefined}
                    aria-disabled={openable || entry.shared ? undefined : true}
                    onClick={() => {
                      // Shared code has nothing to open, so its row shows its files.
                      if (entry.shared) expansion.setExpanded(path, !open);
                      else if (openable) workspace.openFile({ path });
                    }}
                    // A file not yet created has nothing to open elsewhere, reveal or copy.
                    onContextMenu={(event) => (missing ? event.preventDefault() : openEntryMenu(event, entry, group.title))}
                    onKeyDown={(event) => {
                      if (!missing && ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu')) openEntryMenu(event, entry, group.title);
                    }}
                  >
                    <span className="file-label">{label}</span>
                    {/* The mark is outside the label's ellipsis, so a long name never hides it. */}
                    {unsaved && (
                      <span className="dirty-mark" aria-hidden="true">
                        ●
                      </span>
                    )}
                    {kind !== undefined && (
                      <span className="kind-badge" data-kind={kind} title={KIND_TITLE[kind]}>
                        {KIND_LABEL[kind]}
                      </span>
                    )}
                    {entry.shared && (
                      <span className="kind-badge" data-kind="shared" title="C++ the widgets share: a folder under widgets/ with no manifest of its own.">
                        shared code
                      </span>
                    )}
                  </button>
                  {open && hasSections && (
                    <SectionTreeView file={path} rows={sections.get(path) ?? []} onOpen={(key) => workspace.revealFormSection(path, key)} />
                  )}
                  {open && (isScreen || isWidget) && (
                    <ElementTreeView
                      file={path}
                      label={label}
                      nodes={hasLayout ? (trees.get(path) ?? []) : []}
                      selection={workspace.selection.current}
                      designHidden={workspace.designHidden}
                      designLocked={workspace.designLocked}
                      onMove={(names, place) => workspace.commands.moveRows(path, names, place)}
                      runtimeHidden={workspace.loop.runtimeHidden}
                      module={workspace.wasm.module}
                      iconOf={iconOf}
                      onSelect={(element, toggle) => selectElement(path, element, toggle)}
                      onCommand={(key) => workspace.commands.run(key)}
                      {...(isWidget
                        ? {
                            groups: {
                              hasLayout,
                              sources: entry.sources ?? [],
                              folder: entry.shared ? path : path.slice(0, path.lastIndexOf('/')),
                              layoutOpen: expansion.isOpen(groupKey(path, 'layout'), true),
                              sourceOpen: expansion.isOpen(groupKey(path, 'source'), true),
                              onToggle: (which, on) => expansion.setExpanded(groupKey(path, which), on),
                              onOpenSource: (source) => workspace.openFile({ path: source }),
                              onSourceMenu: (event, source) => openMenu(event, `${source.slice(source.lastIndexOf('/') + 1)} actions`, sourceMenu(source, commands)),
                              members: membersOf(entry),
                            },
                          }
                        : {})}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {/* A screen and a widget can be started from the designer (ui_spec §7.1, §7.2). */}
      <div className="explorer-actions">
        <NewScreenButton />
        <NewWidgetButton />
      </div>
      {menu !== undefined && (
        <ContextMenu
          label={menu.label}
          items={menu.items}
          x={menu.x}
          y={menu.y}
          onClose={closeMenu}
        />
      )}
    </aside>
  );
}
