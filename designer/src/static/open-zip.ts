/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/open-zip.ts
 * Purpose: Finds the U8G2GL project in a zip the visitor chose (H-1 H4c): the
 *          demo's own download, one packed again by Finder or Windows, or a
 *          whole Arduino sketch with the project inside it. Or says, in a
 *          sentence for the visitor, why there is none to open.
 * Description: The project is the folder of the `u8g2gl.xml` nearest the top.
 *              Everything beside that folder is left out and counted, so the
 *              page can say so; what an operating system adds is left out
 *              without a word. So are the generated directories: the demo
 *              generates them again for each download. Limits are checked on
 *              the sizes the archive declares, before anything is unpacked,
 *              and the reader holds each file to its declared size.
 *
 * Exports:
 * - MAX_ZIP_BYTES, MAX_PROJECT_BYTES, MAX_PROJECT_FILES: The limits
 * - TOO_BIG:            What a zip over the first limit is told
 * - ZipProject:         A project found, or the sentence saying why not
 * - projectFromZip():   Find and unpack it
 */

import { checkProjectPath } from '@u8g2gl/core/project-fs/project-path-rule.js';
import { generatedPaths } from './demo-generate';
import { listZip, unpackEntry, ZipError, type ZipListing, type ZipProblem } from './zip-reader';

/** The largest zip that is read at all. A demo project is a few tens of kilobytes. */
export const MAX_ZIP_BYTES = 10 * 1024 * 1024;

/** The most a project may unpack to. */
export const MAX_PROJECT_BYTES = 25 * 1024 * 1024;

/** The most files a project may have. */
export const MAX_PROJECT_FILES = 1000;

/** For a zip over MAX_ZIP_BYTES, which the page refuses before reading it. */
export const TOO_BIG = 'That zip is too big for the browser designer, which opens zips of up to 10 MB.';

/** The project file, which marks a project's folder. */
const PROJECT_FILE = 'u8g2gl.xml';

/** What macOS and Windows add to a folder or a zip, by file name. */
const SYSTEM_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

/** Folders that are never a project's own, as the design server ignores them. */
const FOREIGN_FOLDERS = new Set(['__MACOSX', '.git', 'node_modules']);

/** What the visitor is told for each thing the reader refuses. */
const PROBLEMS: Readonly<Record<ZipProblem, string>> = {
  'not-a-zip': 'That file isn’t a zip.',
  damaged: 'That zip is damaged, so it can’t be opened. Try downloading or zipping it again.',
  encrypted: 'That zip has a password. Unzip it, zip it again without one, and open that.',
  unsupported: 'That zip is of a kind the browser designer can’t read. Unzip it, zip it again, and open that.',
};

/** A project found in a zip, or why there is none. */
export type ZipProject =
  | {
      readonly ok: true;
      /** The project's files, by project-relative path. */
      readonly files: Readonly<Record<string, Uint8Array>>;
      /** How many of the zip's files are outside the project, and were left out. */
      readonly leftOut: number;
    }
  | { readonly ok: false; readonly message: string };

/**
 * @brief The project inside a zip.
 *
 * @param bytes The zip.
 * @return The project's files, or a sentence for the visitor.
 */
export async function projectFromZip(bytes: Uint8Array): Promise<ZipProject> {
  if (bytes.length > MAX_ZIP_BYTES) return refuse(TOO_BIG);
  try {
    // --- Step 1: The project's folder ---
    const listed = listZip(bytes).filter((entry) => !isForeign(entry.path));
    const root = projectRoot(listed);
    if (typeof root === 'object') return refuse(root.message);
    const inside = listed.filter((entry) => entry.path.startsWith(root));

    // --- Step 2: Its limits, on what the archive declares ---
    if (inside.length > MAX_PROJECT_FILES) return refuse(`The project in that zip has more than ${MAX_PROJECT_FILES} files, too many for the browser designer.`);
    if (inside.reduce((sum, entry) => sum + entry.size, 0) > MAX_PROJECT_BYTES) {
      return refuse('The project in that zip unpacks to more than 25 MB, too much for the browser designer.');
    }

    // --- Step 3: Its files, each path held to the project's own rule ---
    const files = new Map<string, Uint8Array>();
    for (const entry of inside) {
      const checked = checkProjectPath(entry.path.slice(root.length));
      if (!checked.ok) return refuse(`That zip holds a file the designer can’t open safely: ${checked.reason}.`);
      if (files.has(checked.path)) return refuse(PROBLEMS.damaged);
      files.set(checked.path, await unpackEntry(bytes, entry));
    }

    // --- Step 4: Without the generated code, which each download makes again ---
    for (const dir of generatedPaths(files)) {
      for (const path of [...files.keys()]) if (path.startsWith(`${dir}/`)) files.delete(path);
    }
    return { ok: true, files: Object.fromEntries(files), leftOut: listed.length - inside.length };
  } catch (error) {
    if (error instanceof ZipError) return refuse(PROBLEMS[error.problem]);
    throw error;
  }
}

// projectRoot
// The path prefix of the project's folder ('' at the top, else ending in
// `/`), or why there is no one project: none, or two of which neither holds
// the other.
//   entries — the zip's files
function projectRoot(entries: readonly ZipListing[]): string | { readonly message: string } {
  const roots = entries
    .filter((entry) => entry.path === PROJECT_FILE || entry.path.endsWith(`/${PROJECT_FILE}`))
    .map((entry) => entry.path.slice(0, -PROJECT_FILE.length))
    .sort((a, b) => a.length - b.length);
  const [root, ...others] = roots;
  if (root === undefined) return { message: 'There’s no U8G2GL project in that zip: it has no u8g2gl.xml file.' };
  if (others.some((other) => !other.startsWith(root))) {
    return { message: 'There’s more than one U8G2GL project in that zip. Zip the folder of the one you want, and open that.' };
  }
  return root;
}

// isForeign
// Whether a path is something an operating system or a tool added.
//   path — as the zip stores it
function isForeign(path: string): boolean {
  const parts = path.split('/');
  const name = parts.at(-1) ?? '';
  return SYSTEM_FILES.has(name) || name.startsWith('._') || parts.some((part) => FOREIGN_FOLDERS.has(part));
}

// refuse
// A refusal, with its sentence.
function refuse(message: string): ZipProject {
  return { ok: false, message };
}
