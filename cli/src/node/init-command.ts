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
 *              What the files say is `core/init/init-files.ts`, which the
 *              designer writes a new project from too.
 *
 * Exports:
 * - InitArgs:         The parsed command line
 * - parseInitArgs():  Parse it, or say why it is wrong
 * - cliCommand():     How the author runs this CLI: by name, or through npx
 * - InitCommandIo:    Where output goes
 * - runInitCommand(): Run it; returns the exit code
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSketchName, layoutFiles, projectNameOf, TARGET_NAME, type InitLayout } from '../core/init/init-files.js';
import type { DisplayRecord } from '../core/schema/display-record.js';
import type { Diagnostic } from '../core/schema/diagnostic.js';
import { COMMAND_CODES } from '../core/schema/problem-codes.js';
import { checkNameRule } from '../core/validator/validate-identifiers.js';
import { lookupSetup } from './display-setup.js';
import { SKETCH_PROJECT_DIR } from './find-project.js';
import { jsonDiagnostics } from './json-diagnostics.js';
import { packedRuntimeTag } from './runtime-release.js';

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
  // chosen as an identifier, so it is fixed up instead.
  let name: string;
  if (args.name !== undefined) {
    const invalid = checkNameRule(args.name, undefined, 'the project');
    if (invalid !== undefined) {
      return refuse({ ...invalid, file: '' });
    }
    name = args.name;
  } else {
    name = projectNameOf(basename(root));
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
