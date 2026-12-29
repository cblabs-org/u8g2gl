/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/init/init-files.ts
 * Purpose: The files a new project starts with, as text. The command line
 *          (`u8g2gl init`) and the designer ("New project in a folder…") both
 *          write them, so they are made in one place and a project is the
 *          same whichever started it.
 * Description: Three layouts (A-1 WO3, owner's decisions L1 and Q3):
 *              - **plain**: `u8g2gl.xml`, `globals.xml` and
 *                `screens/screen_main.xml` at the folder's root, for CMake and
 *                anything else.
 *              - **arduino**: the same project under `src/u8g2gl/`, which the
 *                Arduino IDE compiles (it compiles a sketch's root and its
 *                `src/`, recursively, and nothing else), and `<folder>.ino`, a
 *                complete starter (snippet.ts's `starterSketch()`).
 *              - **platformio**: the project under `src/u8g2gl/`, a
 *                `platformio.ini` on the pinned pioarduino platform with
 *                U8G2GL in `lib_deps`, and `src/main.cpp`, the same starter.
 *              The project's `<output dir>` is the default, so generated code
 *              lands in `src/u8g2gl/generated/`, and no build needs a flag.
 *              Everything here is pure: checking the folder and writing the
 *              files are the caller's.
 *
 * Exports:
 * - PIOARDUINO_PLATFORM: The pinned platform the platformio layout writes
 * - U8G2GL_LIB_DEP:      The runtime library, by its repository, as `lib_deps` names it
 * - TARGET_NAME:         The one target a new project declares
 * - InitLayout:          plain, arduino or platformio
 * - InitFile:            One file: its path in the folder, and its text
 * - projectNameOf():     The project name a folder's name gives
 * - initFiles():         The three project files for a name and an optional display
 * - isSketchName():      Whether a folder name is one the Arduino IDE opens as a sketch
 * - layoutFiles():       Every file a layout writes, relative to the folder
 */

import { starterSketch } from '../catalogue/snippet.js';
import { DEFAULT_LABEL_FONT } from '../fonts/index.js';
import { SKETCH_PROJECT_DIR } from '../project-fs/project-folder.js';
import { identifierFromText } from '../resolver/index.js';
import type { DisplayRecord } from '../schema/display-record.js';
import { DEFAULT_OUTPUT_DIR } from '../schema/project-layout.js';
import { CURRENT_SCHEMA_VERSION } from '../schema/schema-version.js';

/**
 * The PlatformIO platform `--platformio` pins: pioarduino's
 * platform-espressif32 55.03.313 (Arduino core 3.3), the one the tutorials and
 * the M-1 footprint builds were checked against.
 */
export const PIOARDUINO_PLATFORM =
  'https://github.com/pioarduino/platform-espressif32/releases/download/55.03.313/platform-espressif32.zip';

/** The runtime library as `lib_deps` names it: by its repository, which brings U8g2 with it. */
export const U8G2GL_LIB_DEP = 'https://github.com/cblabs-org/u8g2gl.git';

/** What a name made from the folder starts with when the folder's name alone is refused (`2024` → `project_2024`). */
const PROJECT_NAME_STEM = 'project';

/** The one target a new project declares. */
export const TARGET_NAME = 'main';

/** Its one screen. */
const SCREEN_NAME = 'main';

/** Where init puts the project: at the folder's root, or in a sketch's `src/u8g2gl/`. */
export type InitLayout = 'plain' | 'arduino' | 'platformio';

/** One file `init` writes. */
export interface InitFile {
  /** Project-relative, `/`-separated. */
  readonly path: string;
  readonly text: string;
}

/**
 * @brief The project name a folder's name gives, made valid by §13.4.
 *
 * The folder's name was never chosen as an identifier, so it is fixed up
 * rather than refused, as the designer names a font after its file.
 *
 * @param folderName The folder's own name.
 */
export function projectNameOf(folderName: string): string {
  return identifierFromText(folderName, PROJECT_NAME_STEM);
}

/**
 * @brief The text of the three files a new project starts with.
 *
 * In the house XML style the fixtures use: an XML declaration, 4-space indent,
 * a trailing newline. Pure, so the exact text can be tested.
 *
 * @param name  The project's name; must already satisfy §13.4.
 * @param setup The target's display setup, or undefined for a target with no
 *              display yet (§5.1), which the designer's display picker sets.
 * @return `u8g2gl.xml`, `globals.xml` and `screens/screen_main.xml`, in that order.
 */
export function initFiles(name: string, setup: string | undefined): readonly InitFile[] {
  const target =
    setup === undefined
      ? `<target name="${TARGET_NAME}" />`
      : `<target name="${TARGET_NAME}">\n            <display setup="${setup}" />\n        </target>`;
  return [
    {
      path: 'u8g2gl.xml',
      text:
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        `<u8g2gl schema="${CURRENT_SCHEMA_VERSION}" name="${name}" version="0.1.0">\n` +
        '    <targets>\n' +
        `        ${target}\n` +
        '    </targets>\n' +
        '</u8g2gl>\n',
    },
    {
      path: 'globals.xml',
      text:
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<globals>\n' +
        '    <fonts>\n' +
        `        <builtin name="${DEFAULT_LABEL_FONT}" />\n` +
        '    </fonts>\n' +
        '</globals>\n',
    },
    {
      path: `screens/screen_${SCREEN_NAME}.xml`,
      text:
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        `<screen name="${SCREEN_NAME}">\n` +
        '    <view>\n' +
        '    </view>\n' +
        '</screen>\n',
    },
  ];
}

/**
 * @brief Whether a folder name is one the Arduino IDE opens as a sketch.
 *
 * The IDE needs `<folder>/<folder>.ino`, and accepts a name of letters,
 * digits, `_`, `-` and `.`, not starting with `-` or `.`, of at most 63
 * characters. A name it would refuse is refused here, before anything is
 * written, rather than producing a sketch the IDE offers to move.
 *
 * @param name The folder's own name.
 */
export function isSketchName(name: string): boolean {
  return /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/.test(name);
}

// platformioIni
// The PlatformIO project file --platformio writes: one ESP32 environment on
// the pinned platform, with the runtime from its repository, at the release a
// packed CLI was built beside. No build flag:
// PlatformIO compiles src/ recursively, and generated code and widget classes
// include each other by relative paths.
//   runtimeTag — the runtime release to pin, or undefined to follow the repository
function platformioIni(runtimeTag: string | undefined): string {
  return [
    '; PlatformIO project for the U8G2GL UI in src/u8g2gl/, written by',
    '; `u8g2gl init --platformio`. PlatformIO compiles all of src/, the generated',
    '; code and widget classes in src/u8g2gl/ included, with no build flags.',
    '',
    '[env:esp32dev]',
    `platform = ${PIOARDUINO_PLATFORM}`,
    'board = esp32dev',
    'framework = arduino',
    'lib_deps =',
    `    ${U8G2GL_LIB_DEP}${runtimeTag === undefined ? '' : `#${runtimeTag}`}`,
    '',
  ].join('\n');
}

/**
 * @brief Every file a layout writes, relative to the folder.
 *
 * Plain is {@link initFiles} as it is. A sketch layout puts those files under
 * `src/u8g2gl/` and adds its own: the starter `.ino`, or `platformio.ini` and
 * `src/main.cpp`. Pure.
 *
 * @param layout     The layout.
 * @param name       The project's name.
 * @param record     The display's record, or undefined for none yet.
 * @param sketchName The folder's own name: the `.ino` is named after it.
 * @param runtimeTag The runtime release `platformio.ini` pins and the `.ino` links to, or undefined for none (a checkout).
 * @return The project files first, then the layout's own, in writing order.
 */
export function layoutFiles(
  layout: InitLayout,
  name: string,
  record: DisplayRecord | undefined,
  sketchName: string,
  runtimeTag?: string,
): readonly InitFile[] {
  const project = initFiles(name, record?.setup);
  if (layout === 'plain') {
    return project;
  }
  const nested = project.map((file) => ({ path: `${SKETCH_PROJECT_DIR}/${file.path}`, text: file.text }));
  const starter = {
    record,
    rotation: undefined,
    targetName: TARGET_NAME,
    firstScreen: SCREEN_NAME,
  };
  // The generated ui.hpp by its path from the starter: from the sketch root
  // for an .ino, from src/ for main.cpp. <output dir> is init's default.
  const generated = `${SKETCH_PROJECT_DIR}/${DEFAULT_OUTPUT_DIR}/ui.hpp`;
  if (layout === 'arduino') {
    return [...nested, { path: `${sketchName}.ino`, text: starterSketch({ ...starter, kind: 'arduino', uiPath: generated, runtimeTag }) }];
  }
  return [
    ...nested,
    { path: 'platformio.ini', text: platformioIni(runtimeTag) },
    { path: 'src/main.cpp', text: starterSketch({ ...starter, kind: 'platformio', uiPath: generated.replace(/^src\//, '') }) },
  ];
}
