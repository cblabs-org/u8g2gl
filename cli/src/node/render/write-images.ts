/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/render/write-images.ts
 * Purpose: The only code that puts `u8g2gl render`'s images on disk. It
 *          replaces nothing but an image render made itself, and never writes
 *          through a link, so a mistyped `--out` cannot cost an author a file.
 * Description: Planning and writing are separate, as they are for generated
 *              files (`write-generated.ts`, whose path check this uses):
 *              every image is planned before any is written, so one refusal
 *              leaves the folder as it was.
 *
 * Exports:
 * - InTheWayError:  A destination render must not replace or write through
 * - PlannedImage:   One image, checked and ready to write
 * - planImage():    What writing an image would do, or why it must not be done
 * - writeImages():  Write the planned images
 */

import { lstatSync, mkdirSync, readFileSync, writeFileSync, type Stats } from 'node:fs';
import { relative, sep } from 'node:path';
import { confinedPath, type FileAction } from '../write-generated.js';
import { isRenderedPng } from './png.js';

/** A destination render must not replace or write through; its message says which and why. */
export class InTheWayError extends Error {}

/** One image, checked and ready to write. */
export interface PlannedImage {
  readonly absolute: string;
  /** Its path as the user reads it: relative to where the command runs. */
  readonly label: string;
  readonly bytes: Buffer;
  readonly action: FileAction;
}

/**
 * @brief What writing an image would do, writing nothing.
 *
 * @param folder The absolute folder it goes in; need not exist.
 * @param name   Its file name.
 * @param bytes  The PNG.
 * @param cwd    Where the command runs.
 * @throws InTheWayError for a destination that is a link, leads outside the
 *         folder, or holds anything but an image render made.
 */
export function planImage(folder: string, name: string, bytes: Buffer, cwd: string): PlannedImage {
  let absolute: string;
  let entry: Stats | undefined;
  let existing: Buffer | undefined;
  try {
    absolute = confinedPath(folder, name);
    entry = lstatSync(absolute, { throwIfNoEntry: false });
    existing = entry?.isFile() === true ? readFileSync(absolute) : undefined;
  } catch (error) {
    throw refusalOf(error);
  }
  const planned = { absolute, label: relative(cwd, absolute).split(sep).join('/'), bytes };
  if (entry === undefined) return { ...planned, action: 'created' };
  if (existing === undefined || !isRenderedPng(existing)) {
    throw new InTheWayError(`${planned.label} was not made by 'u8g2gl render', so it is not replaced. Move it, or choose another place with --out.`);
  }
  return { ...planned, action: existing.equals(bytes) ? 'unchanged' : 'updated' };
}

/**
 * @brief Writes planned images, creating the folder. An unchanged one is left alone.
 *
 * @param folder The absolute folder.
 * @param images From {@link planImage}.
 * @throws InTheWayError when the folder or a file cannot be written.
 */
export function writeImages(folder: string, images: readonly PlannedImage[]): void {
  try {
    mkdirSync(folder, { recursive: true });
    for (const { absolute, bytes, action } of images) {
      // 'wx' fails if anything, a link included, has appeared there since it was planned.
      if (action !== 'unchanged') writeFileSync(absolute, bytes, { flag: action === 'created' ? 'wx' : 'w' });
    }
  } catch (error) {
    throw refusalOf(error);
  }
}

// refusalOf
// The refusal for an error met on the way to a destination: the path check's
// own sentence, or what the file system would not do (a file where the folder
// should be, or one that may not be read).
//   error — what was thrown
function refusalOf(error: unknown): InTheWayError {
  const message = error instanceof Error ? error.message : String(error);
  return new InTheWayError(error instanceof Error && 'code' in error ? `The images could not be written: ${message}` : message);
}
