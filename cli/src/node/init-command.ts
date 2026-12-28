/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/init-command.ts
 * Purpose: `u8g2gl init` — the first step of a new project. It writes the
 *          smallest project the designer can open and the validator accepts,
 *          so an author starts from an empty folder without hand-writing XML
 *          they have not read about yet. The display may be left for the
 *          designer's display picker, because choosing one is easier there
 *          than recalling a U8G2 constructor name (design_spec §5.1).
 * Description: `parseInitArgs` turns `init [dir] [--name <name>] [--display
 *              <setup>] [--arduino | --platformio]` into options.
 *              `runInitCommand` checks everything before writing anything —
 *              the name against §13.4, the display against the catalogue
 *              exactly as `u8g2gl display` resolves it, a sketch's folder name
 *              against the Arduino IDE's rule, and that none of the files
 *              exists — then creates the folder if needed and writes them. It
 *              never overwrites. It prints what it wrote and the next step, or
 *              one JSON object under `--json`, and returns the exit code rather
 *              than exiting, so it can be tested.
 *
 *              Three layouts (A-1 WO3, owner's decisions L1 and Q3):
 *              - **plain** `init`: `u8g2gl.xml`, `globals.xml` and
 *                `screens/screen_main.xml` at the folder's root, for CMake and
 *                anything else. Unchanged.
 *              - **`--arduino`**: the same project under `src/u8g2gl/`, which
 *                the Arduino IDE compiles (it compiles a sketch's root and its
 *                `src/`, recursively, and nothing else), and `<folder>.ino`, a
 *                complete starter (snippet.ts's `starterSketch()`).
 *              - **`--platformio`**: the project under `src/u8g2gl/`, a
 *                `platformio.ini` on the pinned pioarduino platform with
 *                U8G2GL in `lib_deps`, and `src/main.cpp`, the same starter.
 *              The project's `<output dir>` is unchanged, so generated code
 *              lands in `src/u8g2gl/generated/`, and no build needs a flag.
 *              `initFiles` is the text of the three project files, pure;
 *              `layoutFiles` adds a layout's own, also pure.
 *
 * Exports:
 * - InitLayout:          plain, arduino or platformio
 * - InitArgs:            The parsed command line
 * - parseInitArgs():     Parse it, or say why it is wrong
 * - InitFile:            One file init writes: project-relative path and text
 * - initFiles():         The three files for a name and an optional display
 * - PIOARDUINO_PLATFORM: The pinned platform `--platformio` writes
 * - U8G2GL_LIB_DEP:      The runtime library, by its repository, as `lib_deps` names it
 * - isSketchName():      Whether a folder name is one the Arduino IDE opens as a sketch
 * - layoutFiles():       Every file a layout writes, relative to the folder
 * - cliCommand():        How the author runs this CLI: by name, or through npx
 * - InitCommandIo:       Where output goes
 * - runInitCommand():    Run it; returns the exit code
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { starterSketch } from '../core/catalogue/snippet.js';
import { DEFAULT_LABEL_FONT } from '../core/fonts/index.js';
import type { DisplayRecord } from '../core/schema/display-record.js';
import { DEFAULT_OUTPUT_DIR } from '../core/schema/project-layout.js';
import { identifierFromText } from '../core/resolver/index.js';
import { CURRENT_SCHEMA_VERSION } from '../core/schema/schema-version.js';
import type { Diagnostic } from '../core/schema/diagnostic.js';
import { COMMAND_CODES } from '../core/schema/problem-codes.js';
import { checkNameRule } from '../core/validator/validate-identifiers.js';
import { lookupSetup } from './display-setup.js';
import { SKETCH_PROJECT_DIR } from './find-project.js';
import { jsonDiagnostics } from './json-diagnostics.js';
import { packedRuntimeTag } from './runtime-release.js';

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

/** The one target a new project declares, and its one screen. */
const TARGET_NAME = 'main';
const SCREEN_NAME = 'main';

/** Where init puts the project: at the folder's root, or in a sketch's `src/u8g2gl/`. */
export type InitLayout = 'plain' | 'arduino' | 'platformio';

/** The parsed `init` command line. */
export interface InitArgs {
  /** The project folder as typed, `.` when none was. */
  readonly dir: string;
  /** `--name`, when given; otherwise the folder's name is made valid. */
  readonly name: string | undefined;
  /** `--display`, when given; otherwise the target has no display yet. */
  readonly display: string | undefined;
  /** `--arduino` or `--platformio`, when given; `plain` otherwise. */
  readonly layout: InitLayout;
}

/** Where the command's output goes. */
export interface InitCommandIo {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
}

/** This package's name on npm, and its command. */
const PACKAGE = 'u8g2gl';

/** One file `init` writes. */
export interface InitFile {
  /** Project-relative, `/`-separated. */
  readonly path: string;
  readonly text: string;
}

/**
 * @brief Parses `init [dir] [--name <name>] [--display <setup>] [--arduino | --platformio]`.
 *
 * Strict, as `generate` is: a command that writes files must not silently
 * ignore a mistyped flag.
 *
 * @param args Subcommand arguments, global flags (`--json`) already removed.
 * @return The options, or `{ error }` with the message for a usage error.
 */
export function parseInitArgs(args: readonly string[]): InitArgs | { readonly error: string } {
  let dir: string | undefined;
  let name: string | undefined;
  let display: string | undefined;
  let layout: InitLayout = 'plain';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '--arduino' || arg === '--platformio') {
      const chosen: InitLayout = arg === '--arduino' ? 'arduino' : 'platformio';
      if (layout !== 'plain' && layout !== chosen) {
        return {
          error:
            '--arduino and --platformio cannot be used together: --arduino writes a sketch for the ' +
            'Arduino IDE, --platformio a PlatformIO project. Choose one.',
        };
      }
      layout = chosen;
    } else if (arg === '--name' || arg === '--display') {
      const value = args[i + 1];
      if (value === undefined || value.startsWith('-')) {
        return { error: `${arg} needs a value.` };
      }
      i++;
      if (arg === '--name') name = value;
      else display = value;
    } else if (arg.startsWith('-')) {
      return { error: `Unknown option '${arg}' for init.` };
    } else if (dir === undefined) {
      dir = arg;
    } else {
      return { error: `init takes one folder; got '${dir}' and '${arg}'.` };
    }
  }
  return { dir: dir ?? '.', name, display, layout };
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
  const target = setup === undefined ? `<target name="${TARGET_NAME}" />` : `<target name="${TARGET_NAME}" setup="${setup}" />`;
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
 * @param runtimeTag The runtime release `platformio.ini` pins, or undefined for none (a checkout).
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
    return [...nested, { path: `${sketchName}.ino`, text: starterSketch({ ...starter, kind: 'arduino', uiPath: generated }) }];
  }
  return [
    ...nested,
    { path: 'platformio.ini', text: platformioIni(runtimeTag) },
    { path: 'src/main.cpp', text: starterSketch({ ...starter, kind: 'platformio', uiPath: generated.replace(/^src\//, '') }) },
  ];
}

/**
 * @brief How the author runs this CLI, for a command they will paste.
 *
 * Through npx there is no `u8g2gl` command to run, so it is `npx u8g2gl@<tag>`.
 * npx keeps each package it runs in its cache, at
 * `_npx/<hash>/node_modules/<package>`, and records what was asked for in
 * `_npx/<hash>/package.json`, so where this file is says which it was. (npm's
 * environment variables do not: any script an npx command starts has them too.)
 *
 * @param modulePath This module's file.
 * @return `u8g2gl`, or `npx u8g2gl@` with the tag or version npx was given, `latest` when it was given none.
 */
export function cliCommand(modulePath: string = fileURLToPath(import.meta.url)): string {
  const cached = /^(.*[\\/]_npx[\\/][^\\/]+)[\\/]node_modules[\\/]/.exec(modulePath)?.[1];
  if (cached === undefined) return PACKAGE;
  return `npx ${PACKAGE}@${npxVersion(join(cached, 'package.json')) ?? 'latest'}`;
}

// npxVersion
// The tag or version npx was asked for; undefined when it was none, or when
// npx did not say. Only what can stand in a command unquoted counts.
//   manifest — the package.json npx wrote beside its cached node_modules
function npxVersion(manifest: string): string | undefined {
  try {
    const written = JSON.parse(readFileSync(manifest, 'utf8')) as { readonly _npx?: { readonly packages?: unknown } } | null;
    const packages = written?._npx?.packages;
    if (!Array.isArray(packages)) return undefined;
    for (const spec of packages) {
      const version = typeof spec === 'string' ? /^u8g2gl@([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(spec)?.[1] : undefined;
      if (version !== undefined) return version;
    }
  } catch {
    // Not there, or not JSON: npx did not say.
  }
  return undefined;
}

// shellWord
// A folder as the next-step command should spell it: as typed, quoted only
// when the shell would split it.
//   dir — the folder as typed
function shellWord(dir: string): string {
  return /^[A-Za-z0-9_./~-]+$/.test(dir) ? dir : `'${dir.replace(/'/g, `'\\''`)}'`;
}

// refusal
// A refusal diagnostic naming no file: the fault is in the command line or the
// folder, not in a project's text.
//   code    — its stable code
//   message — what was refused, and why
//   extra   — further fields, such as the offending text
function refusal(code: string, message: string, extra: Partial<Diagnostic> = {}): Diagnostic {
  return { code, severity: 'error', file: '', line: 1, column: 1, message, ...extra };
}

/**
 * @brief The `init` command.
 *
 * Exit status: 0 when the three files were written; 1 when refused (an
 * invalid `--name`, an unknown `--display`, a file already there, or a
 * `dir` that is not a folder), in which case nothing is written. A usage error
 * (exit 2) is the caller's, from {@link parseInitArgs}.
 *
 * `--json` prints one object, as `generate` does:
 * `{ "files": [{ "path", "action": "created" }], "diagnostics": [], "errors": 0,
 * "warnings": 0, "project": { "dir", "name", "display" }, "next" }` —
 * `display` is null without `--display`. Refused:
 * `{ "files": [], "diagnostics": [...], "errors": 1, "warnings": 0 }`.
 *
 * @param args Parsed arguments.
 * @param json Whether `--json` was given.
 * @param io   Where output goes.
 * @param cwd  The folder `dir` is relative to.
 * @param command How the author runs this CLI, for the next step.
 * @return The exit code.
 */
export function runInitCommand(args: InitArgs, json: boolean, io: InitCommandIo, cwd: string, command: string = cliCommand()): number {
  const root = resolve(cwd, args.dir);
  const refuse = (diagnostic: Diagnostic): number => {
    if (json) {
      io.out(JSON.stringify({ files: [], diagnostics: jsonDiagnostics([diagnostic]), errors: 1, warnings: 0 }, null, 2));
    } else {
      io.err(`u8g2gl init: ${diagnostic.message}`);
    }
    return 1;
  };

  // --- Step 1: The name — given and checked, or made from the folder's ---
  // A given name is refused rather than fixed: silently writing a name other
  // than the one typed would surprise the author. The folder's name was never
  // chosen as an identifier, so it is fixed up instead, as the designer names
  // a font after its file.
  let name: string;
  if (args.name !== undefined) {
    const invalid = checkNameRule(args.name, undefined, 'the project');
    if (invalid !== undefined) {
      return refuse({ ...invalid, file: '' });
    }
    name = args.name;
  } else {
    name = identifierFromText(basename(root), PROJECT_NAME_STEM);
  }

  // --- Step 2: The display, resolved as `u8g2gl display` resolves it ---
  let record: DisplayRecord | undefined;
  if (args.display !== undefined) {
    const found = lookupSetup(args.display);
    if ('diagnostic' in found) {
      return refuse(found.diagnostic);
    }
    record = found.record;
  }
  const setup = record?.setup;

  // --- Step 2b: A sketch is named after its folder, so the folder's name must be one the IDE opens ---
  const sketchName = basename(root);
  if (args.layout === 'arduino' && !isSketchName(sketchName)) {
    return refuse(
      refusal(
        COMMAND_CODES.INVALID_SKETCH_NAME,
        `'${sketchName}' cannot be an Arduino sketch's name: the IDE needs letters, digits, '_', '-' and '.', ` +
          `not starting with '-' or '.', at most 63 characters, because the sketch is ${sketchName}/${sketchName}.ino. ` +
          'Choose another folder name.',
        { offendingText: sketchName },
      ),
    );
  }

  // --- Step 3: Refuse before writing anything: a folder that is a file, or any file already there ---
  if (existsSync(root) && !statSync(root).isDirectory()) {
    return refuse(refusal(COMMAND_CODES.PROJECT_EXISTS, `'${args.dir}' exists and is not a folder.`, { offendingText: args.dir }));
  }
  const files = layoutFiles(args.layout, name, record, sketchName, packedRuntimeTag());
  for (const manifest of ['u8g2gl.xml', `${SKETCH_PROJECT_DIR}/u8g2gl.xml`]) {
    if (existsSync(join(root, ...manifest.split('/')))) {
      return refuse(
        refusal(COMMAND_CODES.PROJECT_EXISTS, `'${args.dir}' is already a U8G2GL project: it has a ${manifest}. init never overwrites.`, {
          offendingText: manifest,
        }),
      );
    }
  }
  const present = files.filter((file) => existsSync(join(root, ...file.path.split('/'))));
  if (present.length > 0) {
    const named = present.map((file) => file.path).join(', ');
    return refuse(
      refusal(COMMAND_CODES.PROJECT_EXISTS, `'${args.dir}' already has ${named}. init never overwrites; move ${present.length === 1 ? 'it' : 'them'} aside first.`, {
        offendingText: present[0]?.path ?? '',
      }),
    );
  }

  // --- Step 4: Write the files ---
  for (const file of files) {
    const path = join(root, ...file.path.split('/'));
    mkdirSync(dirname(path), { recursive: true });
    // 'wx': fail rather than overwrite, should a file appear since Step 3.
    writeFileSync(path, file.text, { flag: 'wx' });
  }

  // --- Step 5: Report what was written, and what to do next ---
  // Every layout's next step names the folder init was given: the commands find
  // a sketch layout's src/u8g2gl/ inside it (find-project.ts).
  const folder = shellWord(args.dir);
  const next = `${command} design ${folder}`;
  if (json) {
    io.out(
      JSON.stringify(
        {
          files: files.map((file) => ({ path: file.path, action: 'created' })),
          diagnostics: [],
          errors: 0,
          warnings: 0,
          project: { dir: args.dir, name, display: setup ?? null, layout: args.layout },
          next,
        },
        null,
        2,
      ),
    );
    return 0;
  }
  io.out(`Created U8G2GL project '${name}' in ${args.dir}:`);
  for (const file of files) {
    io.out(`  created: ${file.path}`);
  }
  io.out('');
  if (setup === undefined) {
    io.out(`Target '${TARGET_NAME}' has no display yet: choose one in the designer's display picker.`);
  } else {
    io.out(`Target '${TARGET_NAME}' uses ${setup}.`);
  }
  io.out(`Next: ${next}`);
  if (args.layout === 'arduino') {
    io.out(`Then: u8g2gl generate ${folder}, and open ${sketchName}.ino in the Arduino IDE.`);
  } else if (args.layout === 'platformio') {
    io.out(`Then: u8g2gl generate ${folder}, and build with PlatformIO in ${args.dir}.`);
  }
  return 0;
}
