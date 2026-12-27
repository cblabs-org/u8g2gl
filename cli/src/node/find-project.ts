/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/find-project.ts
 * Purpose: Where `design`, `validate` and `generate` look for a project.
 *          `u8g2gl init --arduino` and `--platformio` put it in the sketch's
 *          `src/u8g2gl/`, where the Arduino IDE and PlatformIO both compile
 *          it; without this, an author would have to remember that path for
 *          every command.
 * Description: One rule for the folder named and, when none is, the current
 *              one: its own `u8g2gl.xml` makes it the project; otherwise
 *              its `src/u8g2gl/u8g2gl.xml` makes that folder the project,
 *              and the caller says so in one line. The rule is
 *              `projectFolder()` (`src/core/project-fs/project-folder.ts`),
 *              which the designer applies too. Anything else, a file
 *              included, is used exactly as typed, so the command's own
 *              "not found" message names what the author typed.
 *
 * Exports:
 * - SKETCH_PROJECT_DIR: `src/u8g2gl`, where init's sketch layouts put the project
 * - FoundProject:       The path to use, and the line to print when it was found
 * - findProject():      Resolve a command's project path
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROJECT_FILE, projectFolder, SKETCH_PROJECT_DIR } from '../core/project-fs/project-folder.js';

export { SKETCH_PROJECT_DIR };

/** The project path a command uses. */
export interface FoundProject {
  /** The path as typed, or `.` when none was; the sketch's `src/u8g2gl` inside it when that is the project. */
  readonly path: string;
  /** The one line to print when the project is not the folder itself. */
  readonly note?: string;
}

/**
 * @brief The project a command uses: the path given or the current folder, or
 *        the sketch layout's `src/u8g2gl/` inside it.
 *
 * @param given The path typed, or undefined when none was.
 * @param cwd   The folder the command runs in.
 * @return The path, with a note when it is the sketch layout's `src/u8g2gl/`.
 */
export function findProject(given: string | undefined, cwd: string): FoundProject {
  const typed = given ?? '.';
  const folder = resolve(cwd, typed);
  // A file has nothing beneath it, so neither check can hold for one.
  const found = projectFolder(existsSync(resolve(folder, PROJECT_FILE)), existsSync(resolve(folder, SKETCH_PROJECT_DIR, PROJECT_FILE)));
  if (found !== SKETCH_PROJECT_DIR) {
    return { path: typed };
  }

  // The current folder is "here"; any other is named as typed, less a trailing slash.
  if (folder === resolve(cwd)) {
    return {
      path: SKETCH_PROJECT_DIR,
      note: `Using the U8G2GL project in ${SKETCH_PROJECT_DIR}/ (there is no u8g2gl.xml here).`,
    };
  }
  const named = typed.replace(/[\\/]+$/, '');
  const path = `${named}/${SKETCH_PROJECT_DIR}`;
  return { path, note: `Using the U8G2GL project in ${path}/ (there is no u8g2gl.xml in ${named}).` };
}
