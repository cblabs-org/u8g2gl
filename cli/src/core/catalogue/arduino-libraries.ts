/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/catalogue/arduino-libraries.ts
 * Purpose: Which two libraries an Arduino sketch needs and where each comes
 *          from, said once: at the top of every sketch we write, in a
 *          download's README and in the designer's box after a download.
 * Description: The IDE installs a library's dependencies only from its own
 *              Library Manager, and U8G2GL comes as a ZIP, so nothing but
 *              these words tells an author that U8g2 is a second library.
 *              Nor does it put a new ZIP over an old copy: it refuses, naming
 *              the installed version, so updating starts with a deletion.
 *              PlatformIO fetches both from `lib_deps` and needs none of this.
 *              Isomorphic: the designer bundles it.
 *
 * Exports:
 * - RUNTIME_RELEASES:       The releases page
 * - RuntimeZip, runtimeZip(): The library's ZIP: its name, and where to get it
 * - runtimeVersionNeeded(): "version 1.2.3 or a later 1.x"
 * - arduinoLibraryLines():  The comment at the top of a sketch, as plain lines
 */

import { RUNTIME_VERSION } from '../../data/runtime-version.js';

/** Where every release of the library is. */
export const RUNTIME_RELEASES = 'https://github.com/cblabs-org/u8g2gl/releases';

/** The library's ZIP. */
export interface RuntimeZip {
  /** Its file name; `<version>` stands in it for a release not known. */
  readonly file: string;
  /** The ZIP itself, or the releases page when the release isn't known. */
  readonly url: string;
}

/**
 * @brief The library's ZIP for a release.
 *
 * A pre-release's ZIP is named for the version alone, as its files are: the
 * channel is only in the tag.
 *
 * @param tag The runtime's release tag, e.g. `runtime-v1.0.0-beta.1`, or
 *            undefined for a build that is no release and so has no ZIP.
 */
export function runtimeZip(tag: string | undefined): RuntimeZip {
  const version = tag === undefined ? undefined : /^runtime-v(\d+\.\d+\.\d+)/.exec(tag)?.[1];
  if (version === undefined) return { file: 'u8g2gl-runtime-<version>.zip', url: RUNTIME_RELEASES };
  const file = `u8g2gl-runtime-${version}.zip`;
  return { file, url: `${RUNTIME_RELEASES}/download/${tag}/${file}` };
}

/**
 * @brief The library versions a generated sketch compiles with, in words.
 * @param runtime The runtime the generated code was written for.
 */
export function runtimeVersionNeeded(runtime: typeof RUNTIME_VERSION = RUNTIME_VERSION): string {
  return `version ${runtime.major}.${runtime.minor}.${runtime.patch} or a later ${runtime.major}.x`;
}

/**
 * @brief What to install before compiling, for the top of a sketch.
 *
 * Plain lines, without comment marks, none over 80 characters but a link's.
 *
 * @param tag     The runtime's release tag, where it is known.
 * @param version Which version is needed; null leaves it out, for an
 *                example, which comes inside the library it needs.
 */
export function arduinoLibraryLines(tag: string | undefined, version: string | null = runtimeVersionNeeded()): readonly string[] {
  const zip = runtimeZip(tag);
  return [
    'BEFORE YOU COMPILE: this sketch needs two libraries.',
    '',
    '  1. U8g2, by oliver',
    '     In the Arduino IDE: Tools > Manage Libraries, search for "U8g2", Install.',
    '',
    `  2. U8G2GL${version === null ? '' : `, ${version}`}`,
    `     Download ${zip.file} from`,
    `     ${zip.url}`,
    "     Don't unzip it. Then: Sketch > Include Library > Add .ZIP Library.",
    '     Updating? Delete the old U8G2GL folder from Arduino/libraries first.',
    '',
    '"U8g2lib.h: No such file or directory" means 1 is missing; "u8g2gl.h", 2.',
  ];
}
