/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/project-fs/project-folder.ts
 * Purpose: Which folder is the project when an author names one: the folder
 *          itself, or the sketch layout's `src/u8g2gl/` inside it, where
 *          `u8g2gl init --arduino` and `--platformio` put it. One rule, so the
 *          folder the command line finds a project in is the folder the
 *          designer opens it from.
 * Description: The rule alone, on whether each place has a `u8g2gl.xml`; how
 *              that is found out is the caller's: `src/node/find-project.ts`
 *              looks on disk, the designer through a folder the browser gave it.
 *
 * Exports:
 * - PROJECT_FILE:       `u8g2gl.xml`, which makes a folder a project
 * - SKETCH_PROJECT_DIR: `src/u8g2gl`, where init's sketch layouts put the project
 * - projectFolder():    The project's folder, relative to the one named
 */

/** The file that makes a folder a project. */
export const PROJECT_FILE = 'u8g2gl.xml';

/** Where `init --arduino` and `init --platformio` put the project, relative to the sketch. */
export const SKETCH_PROJECT_DIR = 'src/u8g2gl';

/**
 * @brief The project's folder, given where there is a {@link PROJECT_FILE}.
 *
 * @param here     The folder named has one of its own, which always wins.
 * @param inSketch Its {@link SKETCH_PROJECT_DIR} has one.
 * @return `''` for the folder itself, {@link SKETCH_PROJECT_DIR}, or undefined
 *         when neither is a project.
 */
export function projectFolder(here: boolean, inSketch: boolean): '' | typeof SKETCH_PROJECT_DIR | undefined {
  if (here) return '';
  return inSketch ? SKETCH_PROJECT_DIR : undefined;
}
