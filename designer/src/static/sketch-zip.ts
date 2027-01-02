/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/sketch-zip.ts
 * Purpose: The demo's project as a sketch the Arduino IDE opens (H-1 B4), so
 *          a visitor goes from the browser to a running board with two
 *          libraries to install and the pins to fill in, and no command line.
 * Description: The layout `u8g2gl init --arduino` writes: the project in
 *              `src/u8g2gl/`, here with its generated code, and beside it the
 *              same starter, but for the project's own display, first screen
 *              and output directory, and with an empty function for each one
 *              its events call, without which it would not link. The target is the first one, which is the
 *              one that was generated. `README.md` says what to install.
 *              Loaded only when somebody asks for a sketch.
 *
 * Exports:
 * - SketchSource:    What a sketch is made from
 * - sketchNameOf():  A name the IDE opens, from the archive's
 * - sketchFiles():   Every file of the sketch's folder
 * - sketchReadme():  README.md's text
 */

import { runtimeVersionNeeded, runtimeZip } from '@u8g2gl/core/catalogue/arduino-libraries.js';
import { firstScreenOf, PIN_PLACEHOLDER, starterSketch } from '@u8g2gl/core/catalogue/snippet.js';
import type { ProjectModel } from '@u8g2gl/core/generator/index.js';
import { SKETCH_PROJECT_DIR } from '@u8g2gl/core/project-fs/project-folder.js';
import { RUNTIME_VERSION } from '@u8g2gl/data/runtime-version.js';
import { RUNTIME_TAG } from './runtime-tag';

/** The longest sketch name the Arduino IDE takes. */
const MAX_SKETCH_NAME = 63;

/** What a sketch is made from: a project that generated. */
export interface SketchSource {
  readonly model: ProjectModel;
  /** The functions its events call, which the sketch defines. */
  readonly callbacks: readonly string[];
  /** The functions its screens name, which the sketch defines too. */
  readonly screenCallbacks: readonly string[];
  /** Its output directory, project-relative. */
  readonly outputDir: string;
}

/**
 * @brief A name the Arduino IDE opens as a sketch.
 * @param archive The archive's name for the project (archiveName()): letters,
 *                digits, `_` and `-`, so only its start and length can be wrong.
 */
export function sketchNameOf(archive: string): string {
  const name = archive.replace(/^-+/, '').slice(0, MAX_SKETCH_NAME);
  return name === '' ? 'project' : name;
}

/**
 * @brief Every file of the sketch's folder.
 * @param name   The folder's name, from sketchNameOf().
 * @param source The project, as it was generated.
 * @param files  Its files, the generated ones among them, project-relative.
 * @throws Error for a project with no target, which cannot have generated.
 */
export function sketchFiles(name: string, source: SketchSource, files: ReadonlyMap<string, Uint8Array>): Map<string, Uint8Array> {
  const { project, screens, catalogue } = source.model;
  const target = project.targets[0];
  if (target === undefined) throw new Error('a project that generated has a target');
  const firstScreen = firstScreenOf(screens.map((screen) => screen.name));
  const starter = starterSketch({
    kind: 'arduino',
    record: catalogue.find((record) => record.setup === target.setup),
    rotation: target.rotation,
    targetName: target.name,
    firstScreen,
    uiPath: `${SKETCH_PROJECT_DIR}/${source.outputDir}/ui.hpp`,
    callbacks: source.callbacks,
    screenCallbacks: source.screenCallbacks,
    withGenerated: true,
    runtimeTag: RUNTIME_TAG,
  });
  const encoder = new TextEncoder();
  return new Map([
    [`${name}.ino`, encoder.encode(starter)],
    ['README.md', encoder.encode(sketchReadme(name, RUNTIME_VERSION, RUNTIME_TAG))],
    ...[...files].map(([path, bytes]) => [`${SKETCH_PROJECT_DIR}/${path}`, bytes] as const),
  ]);
}

/**
 * @brief The sketch's README: what to install, and the one thing to fill in.
 * @param name    The sketch's name.
 * @param runtime The runtime the generated code was written for, and needs at least.
 * @param tag     That runtime's release, where the build knows it.
 */
export function sketchReadme(name: string, runtime: typeof RUNTIME_VERSION, tag: string | undefined): string {
  const zip = runtimeZip(tag);
  return `# ${name}

A sketch for the Arduino IDE. The display's project is in \`${SKETCH_PROJECT_DIR}/\`,
with the C++ generated from it.

It needs two libraries. U8G2GL draws with U8g2, but adding U8G2GL's ZIP doesn't
install U8g2.

1. Install **U8g2**, by oliver: in the IDE choose **Tools > Manage Libraries…**
   and search for \`U8g2\`.
2. Install **U8G2GL**, ${runtimeVersionNeeded(runtime)}. Download
   \`${zip.file}\` from
   <${zip.url}>
   and don't unzip it. In the IDE choose **Sketch > Include Library > Add .ZIP
   Library…**, then that file.
3. Open \`${name}.ino\` and replace each \`${PIN_PLACEHOLDER}\` with the pin your
   display is wired to. The sketch doesn't compile until you do.
4. Choose your board and upload.

If your board is an Arduino Nano ESP32, write its pins as they are printed on
it, such as \`D7\`. A plain \`10\` is pin D10 in the Arduino IDE but GPIO 10,
which is pin D7, in PlatformIO.

## If the IDE reports an error

- \`U8g2lib.h: No such file or directory\`: U8g2 isn't installed. See step 1.
- \`u8g2gl.h: No such file or directory\`: U8G2GL isn't installed. See step 2.
- \`Library U8G2GL is already installed, but with a different version\`: quit the
  IDE, delete the \`U8G2GL\` folder from \`Arduino/libraries\`, then do step 2 again.
`;
}
