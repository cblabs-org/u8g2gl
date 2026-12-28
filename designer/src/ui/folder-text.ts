/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/folder-text.ts
 * Purpose: What the designer says about a project in the author's own folder
 *          (H-1 B1), in one place, so the promise on screen is the one the
 *          privacy notice makes (hosting_design §10).
 * Description: Plain constants. "Open a folder…" itself is in demo-text.ts,
 *              with the bar it is on; these load only when a folder is opened.
 *
 * Exports:
 * - STAYS_IN_FOLDER: The note on screen while a folder is open
 * - FOLDER_PAGE:     The words of the page that asks for a folder
 * - FOLDER_BAR:      The words of the bar above the shell
 */

/** The promise of §10 for a folder, shown while one is open. */
export const STAYS_IN_FOLDER = 'Your project stays in your folder, on your machine.';

/** The page that asks for a folder (ui/open-folder-page.tsx). */
export const FOLDER_PAGE = {
  title: 'Open a folder',
  body: `Choose your sketch’s folder, or the one with u8g2gl.xml in it. ${STAYS_IN_FOLDER} The designer writes to it only when you ask it to, and sends it nowhere.`,
  choose: 'Choose a folder…',
  opening: 'Opening…',
  forget: 'Forget this folder',
  forgetFailed: 'The browser could not forget the folder. Close other designer tabs and try again.',
  unsupported: 'This browser can’t open a folder on your computer. Chrome and Edge can, on a computer.',
  local: 'Or, in any browser, run the local designer in your project’s folder:',
  zip: 'Open a zip instead',
} as const;

/** The bar above the shell (ui/folder-bar.tsx). */
export const FOLDER_BAR = {
  generate: 'Generate',
  saveAndGenerate: 'Save and generate',
  generateTitle: 'Write the C++ into the project’s output folder, as u8g2gl generate does',
  saveAndGenerateTitle: 'Save your unsaved edits, then write the C++ into the project’s output folder, as u8g2gl generate does',
  allow: 'Allow the folder again',
  retry: 'Try again',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  forgotten: 'This browser has forgotten the folder. The project stays open until you leave the page.',
  reopened: 'The folder was read again. Your unsaved edits are still here.',
} as const;
