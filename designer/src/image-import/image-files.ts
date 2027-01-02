/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/image-files.ts
 * Purpose: The three files an imported image is: where they go, writing them
 *          without ever replacing one that exists, and reading them back to
 *          adjust the image again.
 * Description: Over a `ProjectFileSystem` alone, so it is tested without a
 *              browser. The image is `images/<stem>.xbm`; its settings are
 *              `images/originals/<stem>.json`, which is how they are found
 *              again, and name the kept picture beside them.
 *
 * Exports:
 * - settingsPathOf():  Where an image's settings would be
 * - freeStem():        A stem none of whose three files exists
 * - Written:           What writing a new image's files came to
 * - writeNewImage():   Write a new image's files
 * - Adjustable:        What is read to adjust an image again
 * - readAdjustable():  Read it, or say why not
 */

import { parseXbm, writeXbm, type XbmImage } from '@u8g2gl/core/images/index.js';
import type { ProjectFileSystem, ProjectFsResult, WriteOutcome } from '@u8g2gl/core/project-fs/project-file-system.js';
import { readSettings, writeSettings, type SettingsFile } from './import-settings';

/** The folder of kept pictures and their settings. */
const ORIGINALS = 'images/originals';

// pathsOf
// The three files of a stem.
function pathsOf(stem: string): { readonly xbm: string; readonly png: string; readonly settings: string } {
  return { xbm: `images/${stem}.xbm`, png: `${ORIGINALS}/${stem}.png`, settings: `${ORIGINALS}/${stem}.json` };
}

/**
 * @brief Where the settings of the image in `src` are, if it has any.
 *
 * @return The path, or undefined for a file an import cannot have written: an
 *         `.xbm` in another folder may share its name with an imported one, whose
 *         settings are not its own.
 */
export function settingsPathOf(src: string): string | undefined {
  const stem = /^images\/([^/]+)\.xbm$/.exec(src)?.[1];
  return stem === undefined ? undefined : pathsOf(stem).settings;
}

/**
 * @brief The stem for a new image: its name, or the first `name_2`, `name_3`…
 *        none of whose files exists.
 *
 * All three are looked for, kept original or not: a settings file left from
 * another image would otherwise be taken for this one's.
 *
 * @param fs   The project.
 * @param name The image's declared name.
 * @return The stem, or why the project could not be listed.
 */
export async function freeStem(fs: ProjectFileSystem, name: string): Promise<{ readonly stem: string } | { readonly reason: string }> {
  const listing = await fs.list();
  if (!listing.ok) return { reason: listing.message };
  // Some disks take two spellings of a name for one file.
  const taken = new Set(listing.files.map((file) => file.toLowerCase()));
  const free = (stem: string): boolean => Object.values(pathsOf(stem)).every((path) => !taken.has(path.toLowerCase()));
  let stem = name;
  for (let n = 2; !free(stem); n += 1) stem = `${name}_${n}`;
  return { stem };
}

/** What `writeNewImage()` did. */
export type Written =
  | { readonly ok: true; readonly src: string }
  /** `written` are the files already there, which stay. */
  | { readonly ok: false; readonly path: string; readonly reason: string; readonly written: readonly string[] };

/**
 * @brief Writes a new image: the kept picture, its settings, then the `.xbm`,
 *        none over a file that exists. Stops at the first that fails.
 *
 * @param fs       The project.
 * @param stem     From `freeStem()`.
 * @param image    The finished image.
 * @param original The kept picture and settings; the settings are written
 *                 naming `<stem>.png`.
 */
export async function writeNewImage(
  fs: ProjectFileSystem,
  stem: string,
  image: XbmImage,
  original?: { readonly png: Uint8Array; readonly settings: SettingsFile },
): Promise<Written> {
  const paths = pathsOf(stem);
  const create = { expectedVersion: null };
  const writes: ReadonlyArray<readonly [string, () => Promise<ProjectFsResult<WriteOutcome>>]> = [
    ...(original === undefined
      ? []
      : ([
          [paths.png, () => fs.writeBytes(paths.png, original.png, create)],
          [paths.settings, () => fs.write(paths.settings, writeSettings({ ...original.settings, original: `${stem}.png` }), create)],
        ] as const)),
    [paths.xbm, () => fs.write(paths.xbm, writeXbm(stem, image), create)],
  ];
  const written: string[] = [];
  for (const [path, write] of writes) {
    const result = await write();
    if (!result.ok) {
      return { ok: false, path, reason: result.code === 'conflict' ? 'a file of that name appeared while it was being added' : result.message, written };
    }
    written.push(path);
  }
  return { ok: true, src: paths.xbm };
}

/** An image's files as read, with the versions a save must still find. */
export interface Adjustable {
  readonly settingsPath: string;
  readonly settings: SettingsFile;
  readonly settingsVersion: string;
  /** The kept picture's PNG. */
  readonly original: Uint8Array;
  /** The `.xbm`: its version, null if it has gone, and its image, undefined if unreadable. */
  readonly xbmVersion: string | null;
  readonly image: XbmImage | undefined;
}

/**
 * @brief Reads what is needed to adjust the image in `src`.
 *
 * @return It, or why it cannot be adjusted: no settings, a damaged settings
 *         file, or a missing kept picture.
 */
export async function readAdjustable(fs: ProjectFileSystem, src: string): Promise<Adjustable | { readonly reason: string }> {
  // --- Step 1: The settings ---
  const settingsPath = settingsPathOf(src);
  if (settingsPath === undefined) return { reason: `${src} was not made by an import, so it has no settings.` };
  const text = await fs.read(settingsPath);
  if (!text.ok) return { reason: `${settingsPath} could not be read: ${text.message}` };
  const settings = readSettings(text.text);
  if ('reason' in settings) return { reason: `${settingsPath}: ${settings.reason}.` };

  // --- Step 2: The kept picture it names ---
  const path = `${ORIGINALS}/${settings.original}`;
  const original = await fs.readBytes(path);
  if (!original.ok) return { reason: `The kept copy of the picture, ${path}, could not be read: ${original.message}` };

  // --- Step 3: The image as it is now, which may have gone or been changed ---
  const xbm = await fs.read(src);
  if (!xbm.ok && xbm.code !== 'not-found') return { reason: `${src} could not be read: ${xbm.message}` };
  const parsed = xbm.ok ? parseXbm(xbm.text) : undefined;
  return {
    settingsPath,
    settings,
    settingsVersion: text.version,
    original: original.bytes,
    xbmVersion: xbm.ok ? xbm.version : null,
    image: parsed === undefined || 'reason' in parsed ? undefined : parsed,
  };
}
