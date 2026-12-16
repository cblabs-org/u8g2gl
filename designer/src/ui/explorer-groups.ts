/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/explorer-groups.ts
 * Purpose: Turns the design server's flat file listing into the Explorer's
 *          groups (ui_spec §6), grouped by what an author edits rather than by
 *          directory. A widget is one thing to an author — its manifest and
 *          the files that build it — so it is one entry, under its own name,
 *          which opens the manifest; the files in its folder travel with the
 *          entry as its *Source*, so how the widget is built can be read from
 *          its row. Kept apart from the component so the rule is a pure
 *          function a unit test can call.
 * Description: Every listed path lands in exactly one entry of one group:
 *              Project, Screens, Widgets, Assets, and "Other files" for the
 *              rest, so nothing on disk goes missing from the tree. Screens and
 *              widget manifests are recognised by `classifyProjectFile()`, the
 *              same rule the pipeline loads documents by, so the Explorer never
 *              calls a file a screen that the project does not read as one.
 *              A folder under `widgets/` with no manifest is C++ the widgets
 *              share, so it is a Widgets entry of its own (*shared code*), not
 *              a scatter of rows under Other files.
 *
 * Exports:
 * - ExplorerEntry:   One row: a label, the path it opens, and the files behind it
 * - ExplorerGroup:   A heading and its entries
 * - sourceOrder():   The order a widget's Source rows are listed in
 * - groupFiles():    The listing, grouped
 * - withGlobals():   The listing with globals.xml in it, existing or not
 */

import { classifyProjectFile } from '../project/project-model';
import { isCppSource } from './file-actions';

/** One Explorer row. */
export interface ExplorerEntry {
  /** What the row shows: a widget's name, otherwise the file's name. */
  readonly label: string;
  /** The project-relative path the row opens, and its `data-path`. */
  readonly path: string;
  /**
   * Every file the entry stands for: for a widget, its manifest and then its
   * `sources`; for shared code, its `sources` (its `path` is a folder, not a
   * file); for anything else, `path` alone.
   */
  readonly files: readonly string[];
  /**
   * For a widget or shared code: every other file in its folder, at any depth,
   * in `sourceOrder()` — the entry's *Source* rows. Absent for any other entry.
   */
  readonly sources?: readonly string[];
  /** True for a folder under `widgets/` with no manifest: C++ the widgets share. */
  readonly shared?: true;
}

/** One Explorer group: a heading and its entries, in listing order. */
export interface ExplorerGroup {
  readonly title: 'Project' | 'Screens' | 'Widgets' | 'Assets' | 'Other files';
  readonly entries: readonly ExplorerEntry[];
}

/**
 * The asset files a project declares in `globals.xml`: BDF fonts, and XBM and
 * PNG images (`<bdf>`, `<xbm>`, `<convert>`). Recognised by extension because
 * an asset's `src` may be anywhere in the project, not only under `fonts/`.
 */
const ASSET_EXTENSIONS: readonly string[] = ['.bdf', '.xbm', '.png'];

// extensionOf
// The lower-cased extension of a path's last segment, dot included, or ''.
function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
}

// fileName
// A path's last segment.
function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

// directoryOf
// Everything before a path's last `/`, or '' at the project root.
function directoryOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

// single
// An entry that stands for one file, labelled by `label`.
function single(path: string, label: string): ExplorerEntry {
  return { label, path, files: [path] };
}

// widgetFolderOf
// The folder directly under `widgets/` that a path is inside, at any depth
// (`widgets/<folder>`), or undefined for a path not inside one — the flat
// `widgets/<file>` form included.
function widgetFolderOf(path: string): string | undefined {
  const match = /^widgets\/([^/]+)\/./.exec(path);
  return match === null ? undefined : `widgets/${match[1] as string}`;
}

// sourceRank
// A Source row's place before its name is compared: headers, then
// implementations, then anything else. The header comes first because it is
// the class's interface, which an author reads before its body.
function sourceRank(path: string): number {
  const extension = extensionOf(path);
  if (extension === '.hpp' || extension === '.h' || extension === '.hh') return 0;
  if (isCppSource(path)) return 1;
  return 2;
}

/**
 * @brief The order a widget's Source rows are listed in: `.hpp` (and other
 *        headers) first, then `.cpp` (and other C++), then the rest, each by
 *        path.
 */
export function sourceOrder(a: string, b: string): number {
  const rank = sourceRank(a) - sourceRank(b);
  if (rank !== 0) return rank;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * @brief Groups a project listing for the Explorer.
 *
 * A widget manifest (`widgets/<name>/<name>.xml`, or `widgets/<name>.xml`)
 * becomes one Widgets entry labelled `<name>`. Every other file in a
 * manifest's folder, at any depth, joins that entry's `sources` and is not
 * listed on its own; a folder under `widgets/` with no manifest becomes a
 * *shared code* entry labelled with the folder's name, its files its
 * `sources`. The flat `widgets/<file>.xml` form owns no folder, so a file
 * beside it falls to Other files.
 *
 * @param files The listing, sorted.
 * @return Project, Screens, Widgets, Assets and Other files, in that order,
 *         empty groups omitted. Each listed path appears in exactly one entry.
 */
export function groupFiles(files: readonly string[]): ExplorerGroup[] {
  // --- Step 1: Find the widget manifests, and the folders they own ---
  // Only a manifest directly in a folder under widgets/ owns that folder; the
  // flat `widgets/<file>.xml` form owns none.
  const manifests = new Set(files.filter((path) => classifyProjectFile(path) === 'widget'));
  const manifestsByFolder = new Map<string, string[]>();
  for (const manifest of manifests) {
    const folder = directoryOf(manifest);
    if (folder === 'widgets') continue;
    const owned = manifestsByFolder.get(folder) ?? [];
    owned.push(manifest);
    manifestsByFolder.set(folder, owned);
  }

  // --- Step 2: Give every other file in a widget folder to its owner ---
  // With more than one manifest in a folder, the one named after the folder
  // owns the files, as the conventional layout pairs them; failing that, the
  // first in listing order does, so a file is never dropped. A folder with no
  // manifest keeps its files as shared code.
  const sourcesByOwner = new Map<string, string[]>();
  const attached = new Set<string>();
  for (const path of files) {
    if (manifests.has(path)) continue;
    const folder = widgetFolderOf(path);
    if (folder === undefined) continue;
    const owners = manifestsByFolder.get(folder);
    const named = `${folder}/${fileName(folder)}.xml`;
    const owner = owners === undefined ? folder : owners.includes(named) ? named : (owners[0] as string);
    const sources = sourcesByOwner.get(owner) ?? [];
    sources.push(path);
    sourcesByOwner.set(owner, sources);
    attached.add(path);
  }

  // --- Step 3: Place every remaining path in exactly one group ---
  const project: ExplorerEntry[] = [];
  const screens: ExplorerEntry[] = [];
  const widgets: ExplorerEntry[] = [];
  const assets: ExplorerEntry[] = [];
  const other: ExplorerEntry[] = [];
  const sharedPlaced = new Set<string>();
  for (const path of files) {
    if (attached.has(path)) {
      // A shared code folder's entry goes where its first file is listed.
      const folder = widgetFolderOf(path) as string;
      if (!manifestsByFolder.has(folder) && !sharedPlaced.has(folder)) {
        sharedPlaced.add(folder);
        const sources = [...(sourcesByOwner.get(folder) ?? [])].sort(sourceOrder);
        widgets.push({ label: fileName(folder), path: folder, files: sources, sources, shared: true });
      }
      continue;
    }
    const kind = classifyProjectFile(path);
    if (kind === 'project' || kind === 'globals') {
      project.push(single(path, path));
    } else if (kind === 'screen') {
      screens.push(single(path, fileName(path)));
    } else if (kind === 'widget') {
      const name = fileName(path).slice(0, -'.xml'.length);
      const sources = [...(sourcesByOwner.get(path) ?? [])].sort(sourceOrder);
      widgets.push({ label: name, path, files: [path, ...sources], sources });
    } else if (ASSET_EXTENSIONS.includes(extensionOf(path))) {
      assets.push(single(path, path));
    } else {
      other.push(single(path, path));
    }
  }

  const groups: ExplorerGroup[] = [
    { title: 'Project', entries: project },
    { title: 'Screens', entries: screens },
    { title: 'Widgets', entries: widgets },
    { title: 'Assets', entries: assets },
    { title: 'Other files', entries: other },
  ];
  return groups.filter((group) => group.entries.length > 0);
}

/**
 * @brief The listing with `globals.xml` in it even when the file does not
 *        exist yet, so the Explorer always lists it and its form, from which
 *        the first add creates it (ui_spec §6.4).
 *
 * @param files The listing, sorted.
 * @return The listing, sorted, holding `globals.xml` once.
 */
export function withGlobals(files: readonly string[]): readonly string[] {
  if (files.includes('globals.xml')) return files;
  return [...files, 'globals.xml'].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
