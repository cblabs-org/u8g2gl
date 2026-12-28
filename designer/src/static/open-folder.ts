/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/open-folder.ts
 * Purpose: Opening the project in a folder on the author's computer (H-1 B1,
 *          hosting_design §7): the browser's folder picker, permission for a
 *          folder kept from last time, and finding the project in it by the
 *          rule `u8g2gl` itself follows.
 * Description: Everything that can go wrong here comes back as a sentence for
 *              the page to show. Nothing is written.
 *
 * Exports:
 * - OpenedFolder:       A project in a folder, ready to load
 * - FolderOutcome:      One, or why not
 * - pickFolder():       Ask the author for a folder
 * - allowFolder():      Ask for permission to a folder already known
 * - projectIn():        Where a folder's project is, if it has one
 * - openFolder():       The project in a folder
 * - folderFailure():    Why a folder could not be read, in words
 */

import { DirectoryProjectFileSystem } from '@u8g2gl/core/project-fs/directory-project-file-system.js';
import type { DirectoryHandleLike } from '@u8g2gl/core/project-fs/directory-handles.js';
import { PROJECT_FILE, projectFolder, SKETCH_PROJECT_DIR } from '@u8g2gl/core/project-fs/project-folder.js';

/** A project in a folder on the author's computer. */
export interface OpenedFolder {
  /** The folder the author chose. */
  readonly chosen: DirectoryHandleLike;
  /** Where the project is in it: `''` for the folder itself, or `src/u8g2gl`. */
  readonly within: string;
  /** The project, its files recorded, not yet followed. */
  readonly fs: DirectoryProjectFileSystem;
  /** Why it is read-only; undefined when it can be edited. */
  readonly readOnly: string | undefined;
  /** What the bar says first: the next step, for a project made just now. */
  readonly nextStep?: string;
}

/** Where a project is in the folder the author chose. */
interface ProjectPlace {
  /** `''` for the folder itself, or `src/u8g2gl`. */
  readonly within: string;
  /** The project's own folder. */
  readonly directory: DirectoryHandleLike;
}

/** A folder or a project, or the sentence that says why there is none. */
export type FolderOutcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

/** The browser's picker, which TypeScript's DOM library does not have. */
type Picker = (options: { readonly mode: 'readwrite'; readonly id: string }) => Promise<DirectoryHandleLike>;

// picker
// The browser's folder picker, where it has one.
function picker(): Picker | undefined {
  return (window as { showDirectoryPicker?: Picker }).showDirectoryPicker;
}

/**
 * @brief Asks the author for a folder, with permission to save in it. Call it
 *        from a click, or the browser refuses.
 */
export async function pickFolder(): Promise<FolderOutcome<DirectoryHandleLike>> {
  try {
    const chosen = await picker()?.call(window, { mode: 'readwrite', id: 'u8g2gl' });
    return chosen === undefined ? { ok: false, message: 'This browser can’t open a folder.' } : { ok: true, value: chosen };
  } catch (cause) {
    // The browser gives one error for a picker closed and for permission refused.
    if (cause instanceof Error && cause.name === 'AbortError') {
      return { ok: false, message: 'No folder was opened. Choose one, and let the designer edit it when the browser asks.' };
    }
    return { ok: false, message: `The browser could not open a folder: ${messageOf(cause)}` };
  }
}

/**
 * @brief Asks for permission to use a folder already known. Call it from a
 *        click, or the browser refuses without asking.
 */
export async function allowFolder(folder: DirectoryHandleLike): Promise<FolderOutcome<DirectoryHandleLike>> {
  try {
    const answer = (await folder.requestPermission?.({ mode: 'readwrite' })) ?? 'granted';
    if (answer === 'granted') return { ok: true, value: folder };
  } catch {
    // The same as a refusal: the folder cannot be used.
  }
  return { ok: false, message: `The browser was not allowed to use the folder “${folder.name}”. Try again and allow it, or choose the folder again.` };
}

/**
 * @brief Where a folder's project is, by the CLI's own rule.
 * @param chosen The folder, with permission granted.
 * @return Undefined when it has none.
 * @throws What the browser gives for a folder it cannot read (see {@link folderFailure}).
 */
export async function projectIn(chosen: DirectoryHandleLike): Promise<ProjectPlace | undefined> {
  const sketch = await directoryAt(chosen, SKETCH_PROJECT_DIR);
  const within = projectFolder(await hasProject(chosen), sketch !== undefined && (await hasProject(sketch)));
  if (within === undefined) return undefined;
  return { within, directory: within === '' || sketch === undefined ? chosen : sketch };
}

/**
 * @brief Finds the project in a folder and records its files.
 * @param chosen The folder, with permission granted.
 */
export async function openFolder(chosen: DirectoryHandleLike): Promise<FolderOutcome<OpenedFolder>> {
  try {
    // --- Step 1: Where the project is ---
    const place = await projectIn(chosen);
    if (place === undefined) {
      return {
        ok: false,
        message:
          `There is no U8G2GL project in “${chosen.name}”. The designer looked for ${PROJECT_FILE} in that folder and in ${SKETCH_PROJECT_DIR} inside it. ` +
          'Choose your sketch’s folder, the one with the .ino or platformio.ini file.',
      };
    }

    // --- Step 2: Its files as they are now, and whether it may be edited ---
    const fs = new DirectoryProjectFileSystem(place.directory);
    const opened = await fs.open();
    if (!opened.ok) return { ok: false, message: opened.message };
    return { ok: true, value: { chosen, within: place.within, fs, readOnly: await fs.readOnlyReason() } };
  } catch (cause) {
    return { ok: false, message: folderFailure(chosen, cause) };
  }
}

/**
 * @brief Why a folder could not be read, in words.
 * @param chosen The folder.
 * @param cause  What was thrown.
 */
export function folderFailure(chosen: DirectoryHandleLike, cause: unknown): string {
  if (cause instanceof Error && cause.name === 'NotFoundError') {
    return `The folder “${chosen.name}” is not where it was: it was moved, renamed or deleted. Choose it again.`;
  }
  return `The folder “${chosen.name}” could not be read: ${messageOf(cause)}`;
}

// directoryAt
// A folder inside another; undefined when there is none.
async function directoryAt(from: DirectoryHandleLike, path: string): Promise<DirectoryHandleLike | undefined> {
  let directory = from;
  for (const name of path.split('/')) {
    const next = await orAbsent(directory.getDirectoryHandle(name));
    if (next === undefined) return undefined;
    directory = next;
  }
  return directory;
}

// hasProject
// Whether a folder holds a project file. Listing it first tells a folder that
// is gone from one without the file.
async function hasProject(folder: DirectoryHandleLike): Promise<boolean> {
  for await (const [name, entry] of folder.entries()) if (name === PROJECT_FILE) return entry.kind === 'file';
  return false;
}

// orAbsent
// What a lookup finds, or undefined when nothing of that kind has the name.
async function orAbsent<T>(lookup: Promise<T>): Promise<T | undefined> {
  try {
    return await lookup;
  } catch (cause) {
    if (cause instanceof Error && (cause.name === 'NotFoundError' || cause.name === 'TypeMismatchError')) return undefined;
    throw cause;
  }
}

// messageOf
// What was thrown, in words.
function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
