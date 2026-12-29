/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/catalogue/snippet.ts
 * Purpose: Writes the board-side code that constructs a catalogued display and
 *          runs the generated UI — the copyable sample that replaces the pin
 *          attributes U8G2GL no longer reads, and the starter `.ino` or
 *          `main.cpp` that `u8g2gl init --arduino` and `--platformio` write
 *          (A-1 WO3). The two are one text with two headers, so the sample
 *          and the starter cannot drift apart. The firmware's board owns the wiring and U8G2GL owns
 *          the panel ([D-22]), so the sample shows where each pin goes without
 *          knowing any of them: every pin is a named placeholder that stops the
 *          build until it is filled in. It is shown by the designer's target
 *          section and by `u8g2gl display <setup> --snippet`, and is never
 *          written into `generated/`: generated code is compiled, and a sample
 *          beside the board's real constructor would be compiled twice.
 * Description: One pure function over a catalogue record. The constructor's
 *              argument list is the record's `bus.pins`, which the catalogue
 *              builder extracts from U8G2's own U8g2lib.h, so nothing here
 *              knows a wiring by hand. Rotation appears only as the contract
 *              macro `ui.hpp` defines, so the sample stays right when the
 *              project's rotation changes. Isomorphic: the designer bundles it.
 *
 *              The code is complete (D-1 WO4, finding 5): the includes, the
 *              display, a tick callback over `millis()`, then `setup()` with
 *              `begin()`, the `ui_display_matches()` check, the tick callback,
 *              `ui_init()` and the first screen made active, and `loop()`
 *              calling `ui_handler()`. Before a display is chosen, the
 *              starter constructs a {@link DISPLAY_PLACEHOLDER}, which stops
 *              the build by name, as a pin placeholder does.
 *
 *              The runtime's root header `<u8g2gl.h>` is included before the
 *              generated `ui.hpp`. The Arduino IDE picks the libraries a sketch
 *              uses from the headers its sketch includes, matched against the
 *              headers at the root of each library's `src/`, and `u8g2gl.h` is
 *              U8G2GL's only one: the runtime headers `ui.hpp` includes
 *              (`"core/u8g2gl_core.h"`) are in subfolders, which the IDE does
 *              not match a library by (A-1 WO2's finding).
 *
 *              `<u8g2gl.h>` defines a default for every capacity the project's
 *              own `u8g2gl_generated_config.h` sets, so including it first made
 *              `ui.hpp` redefine four macros, a warning each. The generated
 *              header has to come first, but it includes
 *              `"core/u8g2gl_version.h"`, which would stop the IDE before it
 *              has found the library. The IDE looks for libraries by
 *              preprocessing the sketch again each time an include fails, so
 *              `__has_include(<u8g2gl.h>)` leaves the generated header out
 *              until the library is found and lets it in from then on, in
 *              every build (A-1 WO5x). Naming it in U8G2GL_GENERATED_CONFIG
 *              instead would need the sketch's folder on the include path,
 *              which only some cores' build recipes add (ESP32's does).
 *
 * Exports:
 * - PIN_PLACEHOLDER:       The identifier every pin is defined to until filled in
 * - DISPLAY_PLACEHOLDER:   The class a starter constructs before a display is chosen
 * - DEFAULT_FIRST_SCREEN:  The screen the code activates when none is named: `main`, init's
 * - firstScreenOf():       The screen a project's starter activates
 * - pinMacro():            The `DISPLAY_<NAME>` macro a pin is defined as
 * - constructorSnippet():  The board-side code for a display, as text
 * - StarterKind, StarterInput, starterSketch(): The `.ino` or `main.cpp` init writes
 */

import { GENERATED_CONFIG_HEADER } from '../generator/emit/generated-config.js';
import { TARGET_ROTATION_MACRO } from '../generator/emit/ui-hpp.js';
import { screenDescriptorIdentifier, UI_DISPLAY_MATCHES_FUNCTION, UI_INIT_FUNCTION } from '../resolver/mangle.js';
import type { DisplayRecord } from '../schema/display-record.js';
import { normaliseRotation } from '../schema/project-vocabulary.js';
import { arduinoLibraryLines } from './arduino-libraries.js';

/**
 * The value every pin macro is defined to until the author fills it in. It is
 * an identifier nothing declares, so an unfilled sample fails to compile with
 * an error that names it, rather than building against an invented pin.
 */
export const PIN_PLACEHOLDER = 'FILL_IN_PIN';

/**
 * The class a starter constructs its display as before the project has one
 * (§5.1: `init` may leave the display for the designer's picker). Nothing
 * declares it, so the sketch stops compiling at that line, naming it, until
 * the author pastes the constructor `u8g2gl display <setup> --snippet` prints.
 */
export const DISPLAY_PLACEHOLDER = 'FILL_IN_DISPLAY';

/** The screen activated when none is named: `main`, the one `u8g2gl init` writes. */
export const DEFAULT_FIRST_SCREEN = 'main';

/**
 * @brief The screen a project's board-side code makes active first.
 *
 * No project says which that is, so it is the one named as `init` names it,
 * and otherwise the first in file order.
 *
 * @param names The project's screens, in file order.
 */
export function firstScreenOf(names: readonly string[]): string {
  return names.includes(DEFAULT_FIRST_SCREEN) ? DEFAULT_FIRST_SCREEN : (names[0] ?? DEFAULT_FIRST_SCREEN);
}

/** The runtime's root header, which names the library to the Arduino IDE (see the file header). */
const RUNTIME_ROOT_HEADER = '#include <u8g2gl.h>';

/**
 * Longest constructor line kept on one line; a longer one (the parallel
 * wirings take up to fourteen pins) puts each argument on its own line.
 */
const MAX_CONSTRUCTOR_LINE = 120;

/** The C++ indent the sample uses, as the runtime's own sources do. */
const INDENT = '    ';

/**
 * @brief The macro a constructor parameter is passed as in the sample.
 *
 * @param pinName U8G2's parameter name, as `bus.pins` records it (e.g. `cs`).
 * @return `DISPLAY_` and the name in upper case (e.g. `DISPLAY_CS`).
 */
export function pinMacro(pinName: string): string {
  return `DISPLAY_${pinName.toUpperCase()}`;
}

// pinDefines
// One `#define` per pin, in constructor order, with the macro names padded to
// one column so the comments line up. An optional pin says U8X8_PIN_NONE is
// allowed, because U8G2 gives that parameter the default itself.
//   record — the display whose pins are listed
function pinDefines(record: DisplayRecord): readonly string[] {
  const width = Math.max(...record.bus.pins.map((pin) => pinMacro(pin.name).length));
  return record.bus.pins.map((pin) => {
    const head = `#define ${pinMacro(pin.name).padEnd(width)} ${PIN_PLACEHOLDER}`;
    const wired = `GPIO wired to the panel's ${pin.name.toUpperCase()}`;
    const note = pin.optional ? `${wired}, or U8X8_PIN_NONE (U8G2's default)` : wired;
    return `${head}  // ${note}`;
  });
}

// constructorLines
// The global display object, constructed with the contract's rotation macro
// and then each pin macro in U8G2's parameter order. Kept on one line when it
// fits; otherwise one argument per line, so a fourteen-pin parallel wiring
// stays readable.
//   record — the display constructed
function constructorLines(record: DisplayRecord): readonly string[] {
  const args = [TARGET_ROTATION_MACRO, ...record.bus.pins.map((pin) => pinMacro(pin.name))];
  const oneLine = `${record.setup} display(${args.join(', ')});`;
  if (oneLine.length <= MAX_CONSTRUCTOR_LINE) {
    return [oneLine];
  }
  return [
    `${record.setup} display(`,
    ...args.map((arg, i) => `${INDENT}${arg}${i < args.length - 1 ? ',' : ');'}`),
  ];
}

// rotationComment
// Says where the rotation macro comes from and, when the rotation is one the
// schema accepts, what it expands to for this target. The expansion is a
// comment only: the code names the macro, so it follows the project.
//   rotation — the target's `rotation` attribute as written, or undefined
function rotationComment(rotation: string | undefined): string {
  const normalised = normaliseRotation(rotation);
  const source = `// ${TARGET_ROTATION_MACRO} comes from ui.hpp`;
  return normalised === undefined
    ? `${source}.`
    : `${source}; at this target's rotation it is U8G2_${normalised}.`;
}

// bodyLines
// Everything after the header comment: the includes, the pins, the display,
// the tick callback, setup() and loop(). Shared by the snippet and the starter.
//   record      — the display, or undefined before one is chosen (a starter only)
//   rotation    — the target's rotation as written, for the comment
//   targetName  — the target's name, for the mismatch comment
//   firstScreen — the screen setup() makes active
//   uiInclude   — the include line for the generated ui.hpp, with its comment
//   configPath  — the generated config header's path, as ui.hpp's is written
//   callbacks   — the <event_cb> functions to give an empty body
function bodyLines(
  record: DisplayRecord | undefined,
  rotation: string | undefined,
  targetName: string,
  firstScreen: string,
  uiInclude: string,
  configPath: string,
  callbacks: readonly string[] = [],
): string[] {
  // --- Step 1: The includes: Arduino, U8G2, this project's sizes, the runtime, then the UI ---
  const lines: string[] = [
    '#include <Arduino.h>',
    '#include <U8g2lib.h>',
    '#if __has_include(<u8g2gl.h>)  // no, while the Arduino IDE is still finding the library',
    `#include "${configPath}"  // this project's sizes, before the defaults`,
    '#endif',
    `${RUNTIME_ROOT_HEADER}  // the U8G2GL runtime; before ui.hpp, so the Arduino IDE finds the library`,
    uiInclude,
    '',
  ];

  // --- Step 2: A placeholder for every pin the wiring takes ---
  // A bus-less record still has pins (a KS0108 takes fourteen); a record with
  // none would be a builder defect, but the sample then simply has no defines.
  if (record !== undefined && record.bus.pins.length > 0) {
    lines.push(`// Replace each ${PIN_PLACEHOLDER} with your board's pin; the build stops until you do.`);
    lines.push(...pinDefines(record));
    lines.push('');
  }

  // --- Step 3: The constructor, rotated by the contract's macro ---
  if (record === undefined) {
    lines.push(
      `// No display chosen yet. Choose one in the designer, generate, then replace`,
      `// this line with the constructor 'u8g2gl display <setup> --snippet' prints.`,
      `// The build stops at ${DISPLAY_PLACEHOLDER} until you do.`,
      `${DISPLAY_PLACEHOLDER} display(${TARGET_ROTATION_MACRO});`,
    );
  } else {
    lines.push(rotationComment(rotation));
    lines.push(...constructorLines(record));
  }
  lines.push('');

  // --- Step 4: The clock the runtime asks for the time ---
  lines.push(
    '// The runtime asks for the time through this; on Arduino it is millis().',
    'static uint32_t now_ms() {',
    `${INDENT}return millis();`,
    '}',
    '',
  );

  // --- Step 5: The functions the project's events call ---
  if (callbacks.length > 0) {
    lines.push("// Your project's events call these. Write what each one does.");
    for (const callback of callbacks) lines.push(`void ${callback}(u8g2gl_obj&, u8g2gl_trigger_t) {`, '}', '');
  }

  // --- Step 6: The boot sequence the generated UI expects ---
  lines.push('void setup() {');
  if (record?.bus.family === 'i2c') {
    lines.push(
      `${INDENT}// U8G2 can't know your panel's I2C address. If it isn't U8G2's default,`,
      `${INDENT}// set it before begin(), in U8G2's 8-bit form (the 7-bit address * 2):`,
      `${INDENT}// display.setI2CAddress(0x3C * 2);`
    );
  }
  lines.push(
    `${INDENT}display.begin();`,
    `${INDENT}if (!${UI_DISPLAY_MATCHES_FUNCTION}(display)) {`,
    `${INDENT}${INDENT}/* the panel or rotation differs from target '${targetName}' */`,
    `${INDENT}}`,
    `${INDENT}u8g2gl_set_tick_cb(now_ms);`,
    `${INDENT}${UI_INIT_FUNCTION}();`,
    `${INDENT}u8g2gl_set_active_screen(&${screenDescriptorIdentifier(firstScreen)});`,
    '}',
    '',
    '// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.',
    'void loop() {',
    `${INDENT}ui_handler(display);`,
    '}',
  );
  return lines;
}

/**
 * @brief The board-side code that constructs a display for a target and runs
 *        the generated UI.
 *
 * Includes Arduino.h, U8g2lib.h, the project's generated capacities, the
 * runtime's `<u8g2gl.h>` and the generated `ui.hpp`; defines a
 * `DISPLAY_<NAME>` placeholder for every pin the wiring takes; constructs the display with `U8G2GL_TARGET_ROTATION` and those pins
 * in U8G2's own parameter order; and gives a complete `setup()` — `begin()`,
 * the `ui_display_matches()` check, the tick callback, `ui_init()`, the first
 * screen made active — and `loop()`, which calls `ui_handler()`. An I²C wiring
 * also shows a commented `setI2CAddress()`, because U8G2 cannot know the
 * panel's address.
 *
 * The sample never invents a pin number: each placeholder is
 * {@link PIN_PLACEHOLDER}, which fails to compile until replaced. It never
 * writes to the project, and nothing compiles it as generated code.
 *
 * @param record      The target's catalogue record (`bus.pins` gives the wiring).
 * @param rotation    The target's `rotation` as written, or undefined for R0.
 *                    Used only in a comment naming what the macro expands to.
 * @param targetName  The target's name, quoted in the mismatch comment.
 * @param firstScreen The screen `setup()` makes active; `main` by default.
 * @return The sample, newline-terminated. Deterministic: the same inputs give
 *         the same text, byte for byte.
 */
export function constructorSnippet(
  record: DisplayRecord,
  rotation: string | undefined,
  targetName: string,
  firstScreen: string = DEFAULT_FIRST_SCREEN,
): string {
  const lines: string[] = [
    `// Board-side code for ${record.setup}, target '${targetName}':`,
    '// a starting point for your sketch or main.cpp, not generated code. U8G2GL',
    "// describes the panel; the pins and bus are your board's.",
    '',
    ...bodyLines(
      record,
      rotation,
      targetName,
      firstScreen,
      '#include "ui.hpp"    // generated by u8g2gl, in the project\'s output directory',
      GENERATED_CONFIG_HEADER,
    ),
  ];
  return lines.join('\n') + '\n';
}

/** Which starter `init` writes: a sketch's `.ino`, or PlatformIO's `src/main.cpp`. */
export type StarterKind = 'arduino' | 'platformio';

/** What a starter is written from. */
export interface StarterInput {
  readonly kind: StarterKind;
  /** The target's display, or undefined when init chose none (a {@link DISPLAY_PLACEHOLDER} then). */
  readonly record: DisplayRecord | undefined;
  readonly rotation: string | undefined;
  readonly targetName: string;
  readonly firstScreen: string;
  /** The generated `ui.hpp`'s path from the starter's folder, e.g. `src/u8g2gl/generated/ui.hpp`. */
  readonly uiPath: string;
  /**
   * The `<event_cb>` functions the project calls, each given an empty body: the
   * application must define them, or the sketch does not link. A new project
   * has none.
   */
  readonly callbacks?: readonly string[];
  /** Whether the generated code comes with the sketch, as in a download; init's comes later. */
  readonly withGenerated?: boolean;
  /** The runtime's release, which an `.ino`'s comment links to; undefined for a build that is no release. */
  readonly runtimeTag?: string | undefined;
}

/**
 * @brief The starter `.ino` or `main.cpp` that `u8g2gl init --arduino` or
 *        `--platformio` writes: {@link constructorSnippet}'s code, with the
 *        generated `ui.hpp` included by its path from the starter. An `.ino`
 *        starts with the two libraries to install (`arduinoLibraryLines()`);
 *        `platformio.ini` lists them for a `main.cpp`.
 *
 * @param input The kind, the display (or none yet), and where `ui.hpp` is.
 * @return The file's text, newline-terminated and deterministic.
 */
export function starterSketch(input: StarterInput): string {
  // generate writes the two headers side by side.
  const configPath = input.uiPath.slice(0, input.uiPath.lastIndexOf('/') + 1) + GENERATED_CONFIG_HEADER;
  const display = input.record === undefined ? 'no display yet' : input.record.setup;
  const lines: string[] = [
    ...(input.kind === 'arduino' ? [...arduinoLibraryLines(input.runtimeTag), ''].map((line) => (line === '' ? '//' : `// ${line}`)) : []),
    input.kind === 'arduino'
      ? `// The sketch for this U8G2GL project (target '${input.targetName}', ${display}).`
      : `// main.cpp for this U8G2GL project (target '${input.targetName}', ${display}).`,
    '//',
    ...(input.withGenerated === true
      ? [
          '// The UI is the U8G2GL project in src/u8g2gl/, and the C++ generated from it',
          '// is there too, ready to build. If you change the project, generate it again.',
          '// This file is yours to edit. A new download starts it afresh, so keep yours.',
        ]
      : [
          '// The UI is the U8G2GL project in src/u8g2gl/. Run `u8g2gl design` here to',
          '// edit it, and `u8g2gl generate` here before building, so the generated code',
          '// this includes exists; both find src/u8g2gl/ on their own.',
          '// This file is yours: init wrote it once and never touches it again.',
        ]),
    '',
    ...bodyLines(
      input.record,
      input.rotation,
      input.targetName,
      input.firstScreen,
      `#include "${input.uiPath}"  // generated by u8g2gl`,
      configPath,
      input.callbacks,
    ),
  ];
  return lines.join('\n') + '\n';
}
