/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/new-project.ts
 * Purpose: Starts a project in a folder on the author's computer (H-1 B4):
 *          the very files `u8g2gl init --arduino` or `--platformio` writes,
 *          under the same rules. The folder may hold work already, so
 *          everything is checked before anything is written, and nothing
 *          there is ever replaced.
 * Description: `layoutFiles()` is the CLI's own, and `createFiles()` writes
 *              them all or none. The project then opens as any folder's does.
 *              It has no display yet, as init's has none without `--display`;
 *              the designer's picker is where one is chosen.
 *
 * Exports:
 * - NewProjectLayout:  The two layouts offered
 * - NewProjectOutcome: The project, opened, or why there is none
 * - starterOf():       The file a layout's author completes
 * - createProject():   Start one
 */

import { isSketchName, layoutFiles, projectNameOf, type InitLayout } from '@u8g2gl/core/init/init-files.js';
import { DirectoryProjectFileSystem } from '@u8g2gl/core/project-fs/directory-project-file-system.js';
import type { DirectoryHandleLike } from '@u8g2gl/core/project-fs/directory-handles.js';
import { folderFailure, openFolder, projectIn, type OpenedFolder } from './open-folder';
import { RUNTIME_TAG } from './runtime-tag';

/** The layouts offered. A plain project is for a build with its own, whose author has the command line. */
export type NewProjectLayout = Exclude<InitLayout, 'plain'>;

/** A project just made and opened, or why there is none. */
export type NewProjectOutcome =
  | { readonly ok: true; readonly value: OpenedFolder }
  /** `existing` is set when the folder has a project already, which can be opened instead. */
  | { readonly ok: false; readonly message: string; readonly existing?: true };

/**
 * @brief The file the author completes with their display and pins.
 * @param layout The layout.
 * @param folder The folder's name.
 */
export function starterOf(layout: NewProjectLayout, folder: string): string {
  return layout === 'arduino' ? `${folder}.ino` : 'src/main.cpp';
}

/**
 * @brief Starts a project in a folder, and opens it.
 *
 * @param chosen The folder, with permission granted.
 * @param layout What it is built with.
 */
export async function createProject(chosen: DirectoryHandleLike, layout: NewProjectLayout): Promise<NewProjectOutcome> {
  // --- Step 1: init's own refusals: the sketch's name, then a project already there ---
  const { name } = chosen;
  if (layout === 'arduino' && !isSketchName(name)) {
    return {
      ok: false,
      message:
        `The Arduino IDE can’t open a sketch called “${name}”, and the sketch takes the folder’s name. ` +
        'Choose a folder named with letters, digits, _, - and . only, not starting with - or ., and at most 63 characters long.',
    };
  }
  try {
    if ((await projectIn(chosen)) !== undefined) {
      return { ok: false, message: `There is already a U8G2GL project in “${name}”. Nothing was changed.`, existing: true };
    }
  } catch (cause) {
    return { ok: false, message: folderFailure(chosen, cause) };
  }

  // --- Step 2: Every file, or none ---
  const files = layoutFiles(layout, projectNameOf(name), undefined, name, RUNTIME_TAG);
  const created = await new DirectoryProjectFileSystem(chosen).createFiles(files);
  if (!created.ok) {
    if ('present' in created) {
      const many = created.present.length > 1;
      return {
        ok: false,
        message: `“${name}” already has ${created.present.join(', ')}, which a new project would need to write. Nothing was changed. Move ${many ? 'them' : 'it'} out of the folder, or choose another.`,
      };
    }
    const after = created.left.length === 0 ? 'The folder is as it was.' : `These could not be removed again: ${created.left.join(', ')}.`;
    return { ok: false, message: `The project was not created. ${created.message} ${after}` };
  }

  // --- Step 3: Open it, as "Open a folder" does ---
  return openFolder(chosen);
}
