/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/problem-codes.ts
 * Purpose: One list of every code a problem can carry, whichever part of
 *          U8G2GL raises it, so that each can be explained in the manual and a
 *          test can prove none is missing. Also the one place that knows the
 *          manual's address, so moving it is a one-line change.
 * Description: `DIAGNOSTIC_CODES` (diagnostic.ts) holds the codes of a
 *              document's own problems. The others live here, grouped by what
 *              raises them: a command refusing to run, a build or test run in
 *              the designer, a sample set, and the saved widget frames. The
 *              designer imports its groups from here. PROBLEM_CODES is all of
 *              them together. helpUrl() turns a code into the address of its
 *              entry in docs/reference/messages.md; the site forwards
 *              HELP_PAGE_URL to that page and the browser carries the anchor.
 *              A code is public and is never renamed or reused.
 *
 * Exports:
 * - COMMAND_CODES:        A command refusing to run, or warning of what it did
 * - BUILD_CODES:          The designer's editor build and test run
 * - SAMPLE_CODES:         A sample set's problems
 * - WIDGET_PREVIEW_CODES: The saved widget frames' problems
 * - PROBLEM_CODES:        Every code, in the order the groups declare them
 * - HELP_PAGE_URL:        The manual page's address, without an anchor
 * - helpAnchor():         A code's anchor on that page
 * - helpUrl():            A code's address, or undefined for one with no entry
 */

import { DIAGNOSTIC_CODES } from './diagnostic.js';

/** The codes of a command refusing to run, or warning of what it did: nothing in a project is at fault. */
export const COMMAND_CODES = {
  /**
   * A command was called wrongly: a misspelt option, a missing or unreadable
   * value, an unknown command. The only code there is for that, and the only
   * one that goes with exit status 2.
   */
  USAGE: 'U8G2GL_USAGE',
  /** The machine or the system stopped a command: a port in use, a folder it may not write to. */
  COMMAND_FAILED: 'U8G2GL_COMMAND_FAILED',
  /** This copy of u8g2gl is incomplete, or older than the source beside it. */
  BROKEN_INSTALL: 'U8G2GL_BROKEN_INSTALL',
  /** There is no Emscripten of the kind asked for, or `toolchain install` did not install one. */
  NO_TOOLCHAIN: 'U8G2GL_NO_TOOLCHAIN',
  /** `init` would have to replace something that is already there. */
  PROJECT_EXISTS: 'U8G2GL_PROJECT_EXISTS',
  /**
   * `init --arduino` was given a folder name the Arduino IDE will not open as
   * a sketch: a sketch's `.ino` must be named after its folder.
   */
  INVALID_SKETCH_NAME: 'U8G2GL_INVALID_SKETCH_NAME',
  /** `render --samples` named a sample set the project does not have. */
  UNKNOWN_SAMPLE_SET: 'U8G2GL_UNKNOWN_SAMPLE_SET',
  /** `render --focus` named an element that cannot have the focus. */
  CANNOT_FOCUS: 'U8G2GL_CANNOT_FOCUS',
  /** `render` would have to replace a file it did not make, or write through a link. */
  RENDER_FILE_IN_THE_WAY: 'U8G2GL_RENDER_FILE_IN_THE_WAY',
  /** `generate` replaced, or with `--check` would replace, a generated file somebody had edited. */
  EDITED_FILE_REPLACED: 'U8G2GL_EDITED_FILE_REPLACED',
  /** `skill install` would have to replace a file that is not an untouched copy of the skill. */
  SKILL_FILE_IN_THE_WAY: 'U8G2GL_SKILL_FILE_IN_THE_WAY',
} as const;

/** The codes of the builds the designer runs: the editor's and the test run's. */
export const BUILD_CODES = {
  /** A located problem read back from a failed editor build. */
  EDITOR_BUILD: 'U8G2GL_EDITOR_BUILD',
  /** The compiler refused a widget's C++, or a unit generated from the project. */
  EDITOR_COMPILE: 'U8G2GL_EDITOR_COMPILE',
  /** A widget's C++ includes a header only a device has. */
  WIDGET_PLATFORM_HEADER: 'U8G2GL_WIDGET_PLATFORM_HEADER',
  /** A located problem read back from a failed test run build. */
  TEST_RUN_BUILD: 'U8G2GL_TEST_RUN_BUILD',
  /** The test run was asked for a screen the project does not have. */
  TEST_RUN_SCREEN: 'U8G2GL_TEST_RUN_SCREEN',
  /** A widget frame is larger than the display the test run draws on. */
  TEST_RUN_FRAME: 'U8G2GL_TEST_RUN_FRAME',
  /** A sample set cannot be turned into the calls a test run makes. */
  TEST_RUN_SAMPLES: 'U8G2GL_TEST_RUN_SAMPLES',
} as const;

/** The codes of a sample set's problems (`samples/<name>.json`). */
export const SAMPLE_CODES = {
  /** The text is not JSON. */
  JSON: 'U8G2GL_SAMPLE_JSON',
  /** `u8g2gl_samples` is missing or not a version this designer reads. */
  VERSION: 'U8G2GL_SAMPLE_VERSION',
  /** A member the format does not have, or one of the wrong JSON shape. */
  SHAPE: 'U8G2GL_SAMPLE_SHAPE',
  /** A subject `globals.xml` does not declare. */
  UNKNOWN_SUBJECT: 'U8G2GL_SAMPLE_UNKNOWN_SUBJECT',
  /** A screen file the project does not read. */
  UNKNOWN_SCREEN: 'U8G2GL_SAMPLE_UNKNOWN_SCREEN',
  /** Rows for a screen the set's `screens` leaves out. */
  SCREEN_NOT_LISTED: 'U8G2GL_SAMPLE_SCREEN_NOT_LISTED',
  /** An element the screen does not have. */
  UNKNOWN_ELEMENT: 'U8G2GL_SAMPLE_UNKNOWN_ELEMENT',
  /** An element whose manifest declares no `<data>` (or more than one). */
  NO_DATA: 'U8G2GL_SAMPLE_NO_DATA',
  /** A field the element's `<data>` does not declare. */
  UNKNOWN_FIELD: 'U8G2GL_SAMPLE_UNKNOWN_FIELD',
  /** A value of the wrong type, out of bounds, too long, or not among its values. */
  VALUE: 'U8G2GL_SAMPLE_VALUE',
  /** More rows than the instance's capacity. */
  CAPACITY: 'U8G2GL_SAMPLE_CAPACITY',
} as const;

/** The codes of the saved widget frames' problems (`samples/widget-previews.json`). */
export const WIDGET_PREVIEW_CODES = {
  /** The text is not JSON. */
  JSON: 'U8G2GL_PREVIEW_JSON',
  /** `u8g2gl_widget_previews` is missing or not a version this designer reads. */
  VERSION: 'U8G2GL_PREVIEW_VERSION',
  /** A member the format does not have, or one of the wrong JSON shape. */
  SHAPE: 'U8G2GL_PREVIEW_SHAPE',
  /** A widget the project does not declare. */
  UNKNOWN_WIDGET: 'U8G2GL_PREVIEW_UNKNOWN_WIDGET',
  /** A prop the widget's `<api>` does not declare. */
  UNKNOWN_PROP: 'U8G2GL_PREVIEW_UNKNOWN_PROP',
  /** A prop value of the wrong type, or not among an enum's values. */
  VALUE: 'U8G2GL_PREVIEW_VALUE',
  /**
   * Rows keyed by a path that names no collection of the frame, or one whose
   * manifest declares more than one `<data>`. The rows themselves are checked
   * as a sample set's are, under SAMPLE_CODES.
   */
  ROWS_COLLECTION: 'U8G2GL_PREVIEW_ROWS_COLLECTION',
  /**
   * A frame that leaves out a prop the widget requires and gives no default
   * for. The frame is still listed, so it can be chosen and given a value,
   * but it is neither drawn nor run until it has one.
   */
  REQUIRED: 'U8G2GL_PREVIEW_REQUIRED',
  /** A size that is not a whole number from 1 to the frame cap. */
  SIZE: 'U8G2GL_PREVIEW_SIZE',
  /** A frame name that is missing, unusable, or another frame's of the same widget. */
  NAME: 'U8G2GL_PREVIEW_NAME',
} as const;

/** Every code a problem can carry. Each has an entry on the manual's page. */
export const PROBLEM_CODES: ReadonlySet<string> = new Set([
  ...Object.values(DIAGNOSTIC_CODES),
  ...Object.values(COMMAND_CODES),
  ...Object.values(BUILD_CODES),
  ...Object.values(SAMPLE_CODES),
  ...Object.values(WIDGET_PREVIEW_CODES),
]);

/**
 * Where the manual's page of messages is reached. The site forwards it to
 * docs/reference/messages.md (scripts/hosting/generate-firebase-json.mjs), so
 * the page can move without changing an address a release has already printed.
 */
export const HELP_PAGE_URL = 'https://u8g2gl.com/help';

/** What every code starts with, which the page's headings leave out. */
const CODE_PREFIX = 'U8G2GL_';

/**
 * @brief A code's anchor on the page: `U8G2GL_OFF_PANEL` is `off_panel`.
 *
 * The page heads each entry with the code less its prefix, and a heading's
 * anchor on GitHub is its text in lower case.
 *
 * @param code A problem's code.
 */
export function helpAnchor(code: string): string {
  return (code.startsWith(CODE_PREFIX) ? code.slice(CODE_PREFIX.length) : code).toLowerCase();
}

/**
 * @brief The address of a code's entry in the manual.
 *
 * @param code A problem's code.
 * @return The address, or undefined for a code that has no entry: a link that
 *         leads nowhere is worse than none.
 */
export function helpUrl(code: string): string | undefined {
  return PROBLEM_CODES.has(code) ? `${HELP_PAGE_URL}#${helpAnchor(code)}` : undefined;
}
