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
 * - FOLDER_GUIDE:    The guide to working in a folder: its link
 * - FOLDER_PAGE:     The words of the page that asks for a folder
 * - NEW_FOLDER_PAGE: The words of the page that starts a project in one
 * - nextStepOf():    What the bar says of a project made just now
 * - FOLDER_BAR:      The words of the bar above the shell
 */

import { documentUrl } from '@u8g2gl/core/version/documents.js';
import { documentsRef, HOSTED_BUILD } from '../host/build-facts';

/** The promise of §10 for a folder, shown while one is open. */
export const STAYS_IN_FOLDER = 'Your project stays in your folder, on your machine.';

/** The guide to working in a folder (ui/folder-guide-link.tsx). */
export const FOLDER_GUIDE = {
  name: 'How to work in your own folder',
  newTab: '(opens in a new tab)',
  // Only the hosted designer opens folders.
  href: documentUrl('docs/hosted-folder.md', documentsRef(HOSTED_BUILD)),
} as const;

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

/** The page that starts a project in a folder (ui/new-folder-page.tsx). */
export const NEW_FOLDER_PAGE = {
  title: 'New project in a folder',
  layouts: 'What will you build it with?',
  arduino: 'Arduino sketch',
  arduinoAbout: 'Opens in the Arduino IDE. The sketch takes the folder’s name.',
  platformio: 'PlatformIO',
  platformioAbout: 'Has a platformio.ini for an ESP32, and src/main.cpp.',
  body: 'Then choose the folder for it. The window your browser opens can make a new one. Nothing already in the folder is changed.',
  choose: 'Choose a folder…',
  creating: 'Creating…',
  openInstead: 'Open that project',
  existing: 'Open a folder with a project in it',
  local: 'Or start one from the command line, in its folder:',
  localCommand: 'npx u8g2gl init --arduino',
} as const;

/**
 * @brief What the bar says of a project made just now, whose starter waits for a display.
 * @param starter The file to complete, such as `clock.ino`.
 */
export function nextStepOf(starter: string): string {
  return `Project created. Next, choose a display. Then copy its pins and constructor from u8g2gl.xml into ${starter}, in place of FILL_IN_DISPLAY.`;
}

/** The bar above the shell (ui/folder-bar.tsx). */
export const FOLDER_BAR = {
  allow: 'Allow the folder again',
  retry: 'Try again',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  forgotten: 'This browser has forgotten the folder. The project stays open until you leave the page.',
  reopened: 'The folder was read again. Your unsaved edits are still here.',
} as const;
