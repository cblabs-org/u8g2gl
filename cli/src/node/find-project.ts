/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/find-project.ts
 * Purpose: Where `design`, `validate` and `generate` look for a project when
 *          no path is given (A-1 WO3). `u8g2gl init --arduino` and
 *          `--platformio` put the project in the sketch's `src/u8g2gl/`, where
 *          the Arduino IDE and PlatformIO both compile it; without this, an
 *          author in the sketch folder would have to remember that path for
 *          every command.
 * Description: An explicit path always wins. With none, the current folder is
 *              the project when it has a `u8g2gl.xml`; otherwise, when it has
 *              `src/u8g2gl/u8g2gl.xml`, that folder is, and the caller says
 *              so in one line. Otherwise the current folder is still the
 *              answer, so the command's own "not a project" message is the
 *              one the author sees.
 *
 * Exports:
 * - SKETCH_PROJECT_DIR: `src/u8g2gl`, where init's sketch layouts put the project
 * - FoundProject:       The path to use, and the line to print when it was found
 * - findProject():      Resolve a command's project path
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Where `init --arduino` and `init --platformio` put the project, relative to the sketch. */
export const SKETCH_PROJECT_DIR = 'src/u8g2gl';

/** The project path a command uses. */
export interface FoundProject {
  /** The path, relative to the current folder as typed, or `.`. */
  readonly path: string;
  /** The one line to print when the path was found rather than given. */
  readonly note?: string;
}

/**
 * @brief The project a command uses: the path given, or the one found.
 *
 * @param given The path typed, or undefined when none was.
 * @param cwd   The folder the command runs in.
 * @return The path, with a note when it is the sketch layout's `src/u8g2gl/`.
 */
export function findProject(given: string | undefined, cwd: string): FoundProject {
  if (given !== undefined) return { path: given };
  if (existsSync(join(cwd, 'u8g2gl.xml'))) return { path: '.' };
  if (existsSync(join(cwd, ...SKETCH_PROJECT_DIR.split('/'), 'u8g2gl.xml'))) {
    return {
      path: SKETCH_PROJECT_DIR,
      note: `Using the U8G2GL project in ${SKETCH_PROJECT_DIR}/ (there is no u8g2gl.xml here).`,
    };
  }
  return { path: '.' };
}
