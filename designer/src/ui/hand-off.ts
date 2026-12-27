/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/hand-off.ts
 * Purpose: What the hand-off to the local designer says (hosting_design §4):
 *          one designed screen, not an error, shown where a project needs what
 *          a host without the design server cannot give it — a C++ widget's
 *          project Wasm, or Run. It says what the author is missing, gives the
 *          command that opens their project in the local designer, and offers
 *          the project's download. Kept apart from the component so its
 *          wording is a pure function, said once and tested.
 * Description: `projectNeedsLocalBuild()` is the C++ test: a widget with C++
 *              source beside its manifest is drawn by a project Wasm, which
 *              only the local designer builds. `handOffText()` is the screen's
 *              words for one reason.
 *
 * Exports:
 * - LOCAL_DESIGN_COMMAND:      The command that opens a project in the local designer
 * - HandOffReason:             Why the author is handed off
 * - HandOffText:               The screen's words
 * - projectNeedsLocalBuild():  Whether a project has a widget drawn by C++
 * - handOffText():             The words for one reason
 */

import { isCppSource } from './file-actions';

/** The local designer, run in the project's folder. */
export const LOCAL_DESIGN_COMMAND = 'npx u8g2gl design';

/**
 * Why the author is handed off:
 * - `cpp-widgets` the project has widgets drawn by C++, which show as placeholders here;
 * - `run`         Run, which compiles the firmware on the author's computer.
 */
export type HandOffReason = 'cpp-widgets' | 'run';

/** The hand-off screen's words. */
export interface HandOffText {
  readonly title: string;
  /** What is missing here, and why. */
  readonly missing: string;
  /** What the local designer does about it. */
  readonly local: string;
  /** The steps before the command. */
  readonly steps: string;
}

/**
 * @brief Whether a project has a widget drawn by C++: C++ source in a
 *        widget's folder, which only a project Wasm can draw.
 *
 * @param files Every project file, project-relative.
 */
export function projectNeedsLocalBuild(files: readonly string[]): boolean {
  return files.some((path) => path.startsWith('widgets/') && isCppSource(path));
}

/**
 * @brief The hand-off screen's words for one reason.
 *
 * @param reason  Why the author is handed off.
 * @param project The project's name, or empty before it is known.
 * @param inFolder The project is already in a folder on the author's
 *                 computer, so there is nothing to download.
 */
export function handOffText(reason: HandOffReason, project: string, inFolder = false): HandOffText {
  const name = project === '' ? 'This project' : project;
  const steps = inFolder
    ? 'Your project is already in a folder on your computer. In a terminal, run this in that folder:'
    : 'Download the project, unzip it, and run this in its folder:';
  if (reason === 'run') {
    return {
      title: 'Run needs the local designer',
      missing:
        'Run builds the firmware your board would run and checks that it draws what the canvas draws. ' +
        'That needs a compiler on your own computer, which the browser designer does not have.',
      local: 'The local designer runs it, and keeps your project in its own folder.',
      steps,
    };
  }
  return {
    title: 'This project needs the local designer',
    missing:
      `${name} has widgets drawn by C++. The browser designer draws built-in elements and layout-only widgets, ` +
      'so here its C++ widgets show as placeholders, and Run is not available.',
    local: 'The local designer compiles them, so the canvas draws them as the device does, and Run checks it.',
    steps,
  };
}
