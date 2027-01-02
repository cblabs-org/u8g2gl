/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-text.ts
 * Purpose: What demo mode says (H-1 H4), in one place, so the promise a
 *          visitor reads in the designer is the one the privacy notice makes
 *          (hosting_design §10), and a test can hold both to it.
 * Description: Plain constants: the always-visible note, whether the changes
 *              are downloaded, the words of the demo's box, and
 *              "Create a free account" (§8.3).
 *
 * Exports:
 * - NOTHING_IS_KEPT:     The note on screen for the whole visit
 * - DOWNLOAD_STATE:      Whether the project's changes are downloaded
 * - DOWNLOAD:            The bar's button
 * - WAYS_OUT:            What can be done with the project, wherever it is offered
 * - DOWNLOAD_ZIP:        The File menu's download of the project and its generated code
 * - DOWNLOAD_SKETCH:     The same, as a sketch for the Arduino IDE
 * - DOWNLOAD_PROJECT:    The download of the project's own files
 * - DEMO_BOX:            The box's words, for each thing that opens it
 * - SKETCH_BOX:          What is said once a sketch is downloaded (sketch-box.tsx)
 * - IN_LOCAL_DESIGNER:   Its last line: how to carry on without the page
 * - OPEN_ZIP:            "Open a zip…" and its page's words (H4c)
 * - OPEN_FOLDER:         "Open a folder…", where the host offers it (B1)
 * - NEW_IN_FOLDER:       "New project in a folder…", there too (B4)
 * - NO_CODE_YET:         Why the download would hold no generated code
 * - leftOutNote():       What of a zip was not opened
 * - SMALL_SCREEN_TEXT:   What a screen too small for the designer says (H9b)
 */

/** The promise of §10, in the bar for the whole visit: in short, and whole as its tooltip. */
export const NOTHING_IS_KEPT = {
  short: 'Only in this tab',
  whole: 'Nothing is kept. This project lives only in this tab, until you download it.',
} as const;

/** Whether the project's changes are downloaded, which is the demo's only way of keeping them; nothing is said before the first. */
export const DOWNLOAD_STATE = {
  changed: 'Not downloaded',
  downloaded: 'Downloaded',
} as const;

/** The bar's one button, which opens {@link WAYS_OUT}. */
export const DOWNLOAD = 'Download';

/**
 * The ways to take the project out of the page, in the order offered, in the
 * same words wherever they are: the bar's menu, and Generate's and Save's box.
 * `sketch` has the project, its generated code and a starter
 * (static/sketch-zip.ts); `zip` the project and its code; `project` is offered
 * in their place when no code can be generated.
 */
export const WAYS_OUT = {
  sketch: { label: 'Arduino sketch', hint: 'Opens in the Arduino IDE' },
  zip: { label: 'Project and C++ (.zip)', hint: 'For PlatformIO or any other build' },
  project: { label: 'Project only (.zip)', hint: 'Without the C++, to carry on from later' },
  folder: { label: 'Work in my own folder…', hint: 'Saves straight to your computer. Free account, Chrome or Edge' },
  /** The folder's hint for someone signed in. */
  folderJoined: 'Saves straight to your computer, in Chrome or Edge',
} as const;

/** The downloads as the File menu names them, among entries that do other things. */
export const DOWNLOAD_SKETCH = 'Download Arduino sketch';
export const DOWNLOAD_ZIP = 'Download project and C++ (.zip)';

/** The download of the project's own files, as the hand-off offers it. */
export const DOWNLOAD_PROJECT = 'Download project';

/** The demo's box (§8.3): what the page cannot do, for each thing that opens it. */
export const DEMO_BOX = {
  generate: {
    title: 'Generate',
    body: 'The online demo can’t write to your computer. Take your project with you, with the C++ generated from it:',
  },
  save: {
    title: 'Save your project',
    body: 'The online demo can’t save to your computer, and closing or reloading the tab loses the project. Take it with you:',
  },
} as const;

/**
 * What the box says once the generator has refused the project: unfinished
 * work is what most needs keeping, so it is offered without the C++.
 */
export const NO_CODE_YET =
  'This project has errors, so its C++ can’t be generated yet; Output lists them. ' +
  'You can still download the project without the C++, and carry on from the zip later.';

/** Once a sketch is downloaded (ui/sketch-box.tsx): what the IDE needs before it compiles. */
export const SKETCH_BOX = {
  title: 'Before you compile',
  body: 'Your sketch has been downloaded. It needs two libraries in the Arduino IDE. If you have them already, you can skip this.',
  after: 'Then unzip the sketch, open its .ino file and fill in your pins. These steps are at the top of that file too.',
  close: 'Got it',
} as const;

/** The box's last line: how to carry on without the page. */
export const IN_LOCAL_DESIGNER = 'In the local designer: unzip, then run npx u8g2gl design in the folder.';

/** "Open a zip…" (ui/open-zip-page.tsx). */
export const OPEN_ZIP = {
  action: 'Open a zip…',
  title: 'Open a zip',
  body: 'Choose a zip you downloaded from here, or any zip with a U8G2GL project in it. It’s opened in this tab and isn’t sent anywhere.',
  choose: 'Choose a zip…',
  drop: 'or drop it here',
  opening: 'Opening…',
  samples: 'Back to the samples',
} as const;

/** "Open a folder…" (ui/open-folder-page.tsx, whose own words are in folder-text.ts). */
export const OPEN_FOLDER = 'Open a folder…';

/** "New project in a folder…" (ui/new-folder-page.tsx). */
export const NEW_IN_FOLDER = 'New project in a folder…';

/**
 * @brief What the bar says of a zip that held more than the project.
 * @param count How many of its files are outside the project; at least 1.
 */
export function leftOutNote(count: number): string {
  return count === 1
    ? '1 file outside the project wasn’t opened, and won’t be in your download.'
    : `${count} files outside the project weren’t opened, and won’t be in your download.`;
}

/** On a screen too small for the shell (ui/small-screen.tsx). */
export const SMALL_SCREEN_TEXT = {
  title: 'Best on a larger screen',
  body: 'The designer needs more room than this screen has. Open this page on a computer to edit the project.',
  open: 'Open it here anyway',
} as const;
