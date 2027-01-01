#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/compile-examples.mjs
 * Purpose: Compiles every shipped example for real boards, the two ways a
 *          user does: with arduino-cli from the installed library ZIP, and
 *          with PlatformIO; and the sketches the hosted designer downloads,
 *          as their author would. They are the first U8G2GL code most people
 *          build, and the host tests cannot see what only a real core and
 *          compiler reject. CI's examples-arduino, sketches-arduino and
 *          examples-platformio jobs run it; it runs the same by hand.
 * Description: The examples come from examples/, never from a list, and none
 *              at all is a failure. Each must compile,
 *              and must print no compiler warning except one located in U8g2
 *              or the installed core and toolchain, which are not ours to fix.
 *              A warning that names no file counts as ours: the tools are
 *              pinned, so a new one is a change someone should look at.
 *
 *              arduino builds the library ZIP, installs it with arduino-cli
 *              and compiles the installed copies, plus a sketch that includes
 *              only <u8g2gl.h>. It installs into ARDUINO_DIRECTORIES_USER and
 *              refuses to run without it, so it never replaces a library in
 *              someone's own sketchbook. The core and U8g2 must already be
 *              installed at the versions in ARDUINO_PINS.
 *
 *              sketches does the same with every zip in a folder, as
 *              designer/e2e/static/sketch-zip.static.ts keeps them. Each is
 *              unpacked, and its pins filled in as a person would: a number in
 *              place of each FILL_IN_PIN, and nothing else touched.
 *
 *              platformio builds copies, because an example's lib_deps names
 *              a runtime release: the copy's names this checkout, and the exact
 *              U8g2. It then reads the firmware's debug information, which
 *              must name this checkout's runtime sources.
 *
 *              Usage: node scripts/compile-examples.mjs pins [--board <name>]
 *                     node scripts/compile-examples.mjs arduino [--board <name>] [--out <dir>] [--jobs <n>]
 *                     node scripts/compile-examples.mjs sketches --zips <dir> [--out <dir>] [--jobs <n>]
 *                     node scripts/compile-examples.mjs platformio [--out <dir>] [--jobs <n>]
 *              --board is one of ARDUINO_BOARDS, esp32 when not given; pins
 *              prints its core, the version and U8g2's as name=value lines, for
 *              a CI step's output. --out defaults to build/examples/ (git-ignored).
 *              Exit 0 on success, 1 on a failure, 2 on a usage error.
 *
 * Exports:
 *
 *     Shared:
 *     - ARDUINO_PINS:            The ESP32 core and U8g2 versions the Arduino build uses
 *     - ARDUINO_BOARDS:          The boards it compiles for, each with its core and version
 *     - exampleFolders():        The examples in a tree's examples/, by folder name
 *     - judgeWarnings():         A build log's compiler warnings, ours apart from others'
 *
 *     Arduino:
 *     - compileArduino():        Install the ZIP and compile every example from it
 *     - fillInPins():            A sketch with its pin placeholders replaced
 *     - compileSketches():       Install the ZIP and compile the designer's sketches with it
 *
 *     PlatformIO:
 *     - platformioIniForCheckout(): An example's platformio.ini, told to use a checkout's runtime
 *     - stagePlatformio():       Copy one example out, ready to build against a checkout
 *     - missingRuntimeSources(): Which core runtime sources a firmware was not built from
 *     - compilePlatformio():     Stage and build every example
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIBRARY_FOLDER, buildArduinoLibrary } from './build-arduino-library.mjs';
import { EXAMPLES_DIR, isLocalExampleFile } from './examples.mjs';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * What the Arduino build compiles with. CI installs these and keys its cache
 * on them. Both come from Arduino's own signed indexes, which carry a SHA-256
 * for every archive that arduino-cli checks as it installs.
 */
export const ARDUINO_PINS = { core: '3.3.8', u8g2: '2.36.18' };

/**
 * The boards the Arduino build compiles for, by the name --board takes: a core,
 * as arduino-cli names it, its pinned version, and one of its boards. esp32,
 * the default, is the board the examples' platformio.ini names. The others are
 * Arduino's own cores, each with an older compiler and an older C++ than it:
 * C++11 with GCC 8 and 7, and C++14. They are what holds the library to C++11.
 */
export const ARDUINO_BOARDS = {
  esp32: { core: 'esp32:esp32', version: ARDUINO_PINS.core, fqbn: 'esp32:esp32:esp32' },
  'arduino-esp32': { core: 'arduino:esp32', version: '2.0.18-arduino.5', fqbn: 'arduino:esp32:nano_nora' },
  'arduino-samd': { core: 'arduino:samd', version: '1.8.14', fqbn: 'arduino:samd:nano_33_iot' },
  'arduino-mbed': { core: 'arduino:mbed_rp2040', version: '4.6.0', fqbn: 'arduino:mbed_rp2040:pico' },
};
const DEFAULT_BOARD = 'esp32';
/** The sketch that includes nothing but the umbrella header. */
const ONLY_INCLUDE = 'OnlyInclude';
const ONLY_INCLUDE_INO = '#include <u8g2gl.h>\n\nvoid setup() {}\nvoid loop() {}\n';
/** What a starter sketch has where a pin goes: PIN_PLACEHOLDER in cli/src/core/catalogue/snippet.ts. */
const PIN = /^(#define DISPLAY_\w+ +)FILL_IN_PIN\b/gm;
/** The first GPIO given to a sketch's pins; each takes the next. Nothing runs, so any valid ones do. */
const FIRST_PIN = 12;
/** A compiler or linker diagnostic: its source, if it names one, then the message. */
const WARNING = /^(?:(.+?):(?:(\d+):)?(?:\d+:)? )?warning: /i;
/** Output of a full verbose build fits many times over. */
const MAX_OUTPUT = 512 * 1024 * 1024;
/** Runtime sources every example links, whatever widgets it uses. */
const CORE_SOURCES = ['src/core/u8g2gl_obj.cpp', 'src/core/u8g2gl_core.cpp'];

/**
 * Run a command to its end.
 * @returns {{ ok: boolean, stdout: string, output: string }} output is both streams
 */
function runCommand(command, args, env = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: MAX_OUTPUT, env: { ...process.env, ...env } });
  const failure = result.error ? `${command}: ${result.error.message}\n` : '';
  return { ok: result.status === 0, stdout: result.stdout ?? '', output: `${result.stdout ?? ''}${result.stderr ?? ''}${failure}` };
}

// ─── Shared ─────────────────────────────────────────────────────────────────

/**
 * The examples in a tree, by folder name in code-unit order.
 * @param {string} [repoRoot]
 * @returns {string[]}
 * @throws when there are none, so an emptied or renamed folder can't pass
 */
export function exampleFolders(repoRoot = REPO) {
  const root = join(repoRoot, EXAMPLES_DIR);
  const folders = existsSync(root)
    ? readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !isLocalExampleFile(e.name)).map((e) => e.name).sort()
    : [];
  if (folders.length === 0) throw new Error(`${EXAMPLES_DIR}/ holds no examples: there is nothing to compile`);
  return folders;
}

/** A path with its links resolved as far as it exists; a compiler may print either form. */
const realPath = (path) => (existsSync(path) ? realpathSync(path) : path);

/** Whether a path is a directory or inside it. */
const isInside = (path, directory) => path === directory || path.startsWith(directory + sep);

/**
 * A build log's compiler warnings, ours apart from the ones in others' code.
 * @param {string} log  the build's whole output
 * @param {{ cwd: string, foreign: string[] }} where  cwd resolves the log's
 *        relative paths; foreign is the directories whose warnings don't count
 * @returns {{ ours: string[], foreign: string[] }} each distinct line once, in order
 */
export function judgeWarnings(log, { cwd, foreign }) {
  const roots = foreign.flatMap((directory) => [resolve(directory), realPath(resolve(directory))]);
  const found = { ours: new Set(), foreign: new Set() };
  // eslint-disable-next-line no-control-regex
  for (const line of log.replace(/\u001b\[[0-9;]*[mK]/g, '').split(/\r?\n/)) {
    const match = WARNING.exec(line);
    if (match === null) continue;
    // Without a line number the name is a tool's (`cc1plus`, a linker's path),
    // which says nothing about whose code caused it.
    const source = match[2] === undefined ? null : resolve(cwd, match[1]);
    const isForeign = source !== null && roots.some((root) => isInside(source, root) || isInside(realPath(source), root));
    found[isForeign ? 'foreign' : 'ours'].add(line);
  }
  return { ours: [...found.ours], foreign: [...found.foreign] };
}

/**
 * Report one build, its whole output included when it failed.
 * @param {string} name  the example
 * @param {{ ok: boolean, output: string }} build
 * @param {{ cwd: string, foreign: string[] }} where  as judgeWarnings()
 * @param {() => string[]} [check]  more problems to look for once it compiled
 * @returns {boolean} whether it passed
 */
function report(name, build, where, check = () => []) {
  const warnings = judgeWarnings(build.output, where);
  const problems = [
    ...(build.ok ? check() : ['it does not compile']),
    ...(warnings.ours.length > 0 ? [`${warnings.ours.length} compiler warning(s) not from U8g2 or the core:\n${warnings.ours.map((w) => `    ${w}`).join('\n')}`] : []),
  ];
  const others = warnings.foreign.length > 0 ? `, ${warnings.foreign.length} warning(s) in U8g2 or the core, not counted` : '';
  if (problems.length === 0) {
    const [flash, ram] = [/^Sketch uses (\d+) bytes/m, /^Global variables use (\d+) bytes/m].map((size) => size.exec(build.output)?.[1]);
    const sizes = flash === undefined || ram === undefined ? '' : `: ${flash} bytes of flash, ${ram} of RAM`;
    console.log(`  ok   ${name}${sizes}${others}`);
    return true;
  }
  console.log(build.output.replace(/^/gm, '       '));
  for (const problem of problems) console.log(`  FAIL ${name}: ${problem}`);
  return false;
}

/** The closing line; returns whether every build passed. */
function summarise(tool, results) {
  const passed = results.filter(Boolean).length;
  console.log(`${tool}: ${passed}/${results.length} compiled with no warning of ours`);
  return passed === results.length;
}

// ─── Arduino ────────────────────────────────────────────────────────────────

/** arduino-cli's JSON answer to a query. */
function arduinoJson(run, args) {
  const result = run('arduino-cli', [...args, '--json']);
  if (!result.ok) throw new Error(`arduino-cli ${args.join(' ')} failed:\n${result.output}`);
  return JSON.parse(result.stdout);
}

/** The version of an installed library, or undefined. */
function installedLibrary(run, name) {
  const libraries = arduinoJson(run, ['lib', 'list']).installed_libraries ?? [];
  return libraries.find((entry) => entry.library?.name === name)?.library.version;
}

/**
 * Build the library ZIP and install it as a user does.
 * @param {{ repoRoot: string, outDir: string, board: keyof typeof ARDUINO_BOARDS, run: typeof runCommand }} options
 * @returns {{ libraries: string, foreign: string[] }} where libraries are
 *          installed, and the directories whose warnings don't count
 * @throws when there is no sketchbook of our own, the tools are not as pinned,
 *         or the ZIP does not install
 */
function installLibrary({ repoRoot, outDir, board, run }) {
  // --- Step 1: A sketchbook of our own, and the pinned tools ---
  const userDir = process.env.ARDUINO_DIRECTORIES_USER;
  if (!userDir) {
    throw new Error('set ARDUINO_DIRECTORIES_USER to a folder of its own first: the library is installed there, over any U8G2GL already in it');
  }
  const pinned = ARDUINO_BOARDS[board];
  const core = (arduinoJson(run, ['core', 'list']).platforms ?? []).find((p) => p.id === pinned.core)?.installed_version;
  if (core !== pinned.version) throw new Error(`${pinned.core} is ${core ?? 'not installed'}, not the pinned ${pinned.version}`);
  const u8g2 = installedLibrary(run, 'U8g2');
  if (u8g2 !== ARDUINO_PINS.u8g2) throw new Error(`U8g2 is ${u8g2 ?? 'not installed'}, not the pinned ${ARDUINO_PINS.u8g2}`);
  const dataDir = arduinoJson(run, ['config', 'get', 'directories.data']);

  // --- Step 2: The ZIP, installed ---
  const built = buildArduinoLibrary({ repoRoot, outDir: join(outDir, 'library') });
  const version = built.core.join('.');
  const install = run('arduino-cli', ['lib', 'install', '--zip-path', built.zipPath], { ARDUINO_LIBRARY_ENABLE_UNSAFE_INSTALL: 'true' });
  if (!install.ok) throw new Error(`the library ZIP does not install:\n${install.output}`);
  const installed = installedLibrary(run, LIBRARY_FOLDER);
  if (installed !== version) throw new Error(`arduino-cli lists ${LIBRARY_FOLDER} ${installed ?? 'nowhere'} after installing ${version}`);
  console.log(`${LIBRARY_FOLDER} ${version} installed from its ZIP; ${pinned.core} ${core}, U8g2 ${u8g2}`);
  const libraries = join(userDir, 'libraries');
  return { libraries, foreign: [join(dataDir, 'packages'), join(libraries, 'U8g2')] };
}

/**
 * Compile sketches against the installed library, each from nothing:
 * arduino-cli prints no warning for an object it reuses.
 * @param {string[]} sketches  their folders
 * @param {{ outDir: string, foreign: string[], board: keyof typeof ARDUINO_BOARDS, jobs?: number, run: typeof runCommand }} options
 * @returns {boolean} whether all of them passed
 */
function compileEach(sketches, { outDir, foreign, board, jobs, run }) {
  return summarise(`arduino-cli, ${ARDUINO_BOARDS[board].fqbn}`, sketches.map((sketch) => {
    const name = sketch.split(sep).at(-1);
    const buildPath = join(outDir, 'arduino', name);
    rmSync(buildPath, { recursive: true, force: true });
    const build = run('arduino-cli', [
      'compile', '--no-color', '--fqbn', ARDUINO_BOARDS[board].fqbn, '--warnings', 'all',
      ...(jobs === undefined ? [] : ['--jobs', String(jobs)]), '--build-path', buildPath, sketch,
    ]);
    return report(name, build, { cwd: sketch, foreign });
  }));
}

/**
 * Install the library ZIP and compile every example from the installed
 * library, then a sketch with only <u8g2gl.h>.
 * @param {{ repoRoot?: string, outDir: string, jobs?: number, run?: typeof runCommand }} options
 *        jobs: compiler processes at once; arduino-cli's own choice by default
 * @returns {boolean} whether all of them passed; each is reported as it finishes
 * @throws when there is nothing to compile, or as installLibrary()
 */
export function compileArduino({ repoRoot = REPO, outDir, board = DEFAULT_BOARD, jobs, run = runCommand }) {
  const folders = exampleFolders(repoRoot);
  const { libraries, foreign } = installLibrary({ repoRoot, outDir, board, run });
  const onlyInclude = join(outDir, ONLY_INCLUDE);
  mkdirSync(onlyInclude, { recursive: true });
  writeFileSync(join(onlyInclude, `${ONLY_INCLUDE}.ino`), ONLY_INCLUDE_INO);
  const sketches = [...folders.map((folder) => join(libraries, LIBRARY_FOLDER, EXAMPLES_DIR, folder)), onlyInclude];
  return compileEach(sketches, { outDir, foreign, board, jobs, run });
}

/**
 * A sketch with a pin in place of each placeholder, and nothing else changed.
 * @param {string} ino  the sketch
 * @returns {string}
 */
export function fillInPins(ino) {
  let pin = FIRST_PIN;
  return ino.replace(PIN, (_, before) => `${before}${pin++}`);
}

/**
 * Install the library ZIP and compile every sketch zip in a folder with it.
 * @param {{ zipDir: string, repoRoot?: string, outDir: string, jobs?: number, run?: typeof runCommand }} options
 * @returns {boolean} whether all of them passed; each is reported as it finishes
 * @throws when there is no zip, one does not hold one sketch folder, or as
 *         installLibrary()
 */
export function compileSketches({ zipDir, repoRoot = REPO, outDir, board = DEFAULT_BOARD, jobs, run = runCommand }) {
  // --- Step 1: Unpack each, and fill in its pins ---
  const zips = existsSync(zipDir) ? readdirSync(zipDir).filter((name) => name.endsWith('.zip')).sort() : [];
  if (zips.length === 0) throw new Error(`${zipDir} holds no zips: there is nothing to compile`);
  const sketches = zips.map((zip) => {
    const unpacked = join(outDir, 'sketches', zip.slice(0, -'.zip'.length));
    rmSync(unpacked, { recursive: true, force: true });
    mkdirSync(unpacked, { recursive: true });
    const unzip = run('unzip', ['-q', join(zipDir, zip), '-d', unpacked]);
    if (!unzip.ok) throw new Error(`${zip} does not unpack:\n${unzip.output}`);
    const [name, ...others] = readdirSync(unpacked);
    const ino = join(unpacked, name ?? '', `${name}.ino`);
    if (others.length > 0 || !existsSync(ino)) throw new Error(`${zip} is not one folder with a sketch of its name`);
    writeFileSync(ino, fillInPins(readFileSync(ino, 'utf8')));
    return join(unpacked, name);
  });

  // --- Step 2: Compile them ---
  const { foreign } = installLibrary({ repoRoot, outDir, board, run });
  return compileEach(sketches, { outDir, foreign, board, jobs, run });
}

// ─── PlatformIO ─────────────────────────────────────────────────────────────

/**
 * An example's platformio.ini with its runtime taken from a checkout instead
 * of the release it names, and warnings on, as arduino-cli's `--warnings all` is.
 * Nothing else changes: the platform stays the one a user gets.
 * @param {string} text  the committed file
 * @param {string} checkout  the checkout's absolute path
 * @returns {string}
 * @throws when lib_deps is not just a runtime release, so a changed
 *         file can't quietly build something else
 */
export function platformioIniForCheckout(text, checkout) {
  const libDeps = /^lib_deps =\n {4}https:\/\/github\.com\/cblabs-org\/u8g2gl\.git#runtime-v\d+\.\d+\.\d+\n/m;
  if (!libDeps.test(text) || text.match(/^lib_deps\b/gm).length !== 1) {
    throw new Error("its lib_deps is not only a runtime release: update platformioIniForCheckout()");
  }
  return text.replace(libDeps, () =>
    `lib_deps =\n    olikraus/U8g2@${ARDUINO_PINS.u8g2}\n    symlink://${checkout}\nbuild_flags = -Wall -Wextra\n`);
}

/**
 * Copy one example out of the tree, ready to build against a checkout.
 * @param {{ repoRoot?: string, folder: string, outDir: string }} options
 * @returns {string} the project's folder, emptied of any earlier build
 */
export function stagePlatformio({ repoRoot = REPO, folder, outDir }) {
  const source = join(repoRoot, EXAMPLES_DIR, folder);
  const project = join(outDir, 'platformio', folder);
  rmSync(project, { recursive: true, force: true });
  cpSync(source, project, { recursive: true, filter: (path) => path === source || !isLocalExampleFile(relative(source, path).split(sep).join('/')) });
  const ini = join(project, 'platformio.ini');
  try {
    writeFileSync(ini, platformioIniForCheckout(readFileSync(ini, 'utf8'), repoRoot));
  } catch (error) {
    throw new Error(`${EXAMPLES_DIR}/${folder}/platformio.ini: ${error.message}`);
  }
  return project;
}

/**
 * The core runtime sources a firmware does not name in its debug information.
 * The compiler records each source's path there, so a runtime fetched from
 * anywhere else leaves this checkout's paths out.
 * @param {string} elf  the firmware's path
 * @param {string} [repoRoot]
 * @returns {string[]} the absolute paths it should name and doesn't
 */
export function missingRuntimeSources(elf, repoRoot = REPO) {
  const bytes = readFileSync(elf);
  return CORE_SOURCES.map((path) => join(realPath(repoRoot), path)).filter((path) => !bytes.includes(`${path}\0`));
}

/**
 * Build a copy of every example with PlatformIO against a checkout's runtime.
 * @param {{ repoRoot?: string, outDir: string, jobs?: number, run?: typeof runCommand }} options
 * @returns {boolean} whether all of them passed; each is reported as it finishes
 * @throws when there is nothing to compile, or an example can't be staged
 */
export function compilePlatformio({ repoRoot = REPO, outDir, jobs, run = runCommand }) {
  const folders = exampleFolders(repoRoot);
  const coreDir = process.env.PLATFORMIO_CORE_DIR || join(homedir(), '.platformio');
  return summarise('PlatformIO', folders.map((folder) => {
    const project = stagePlatformio({ repoRoot, folder, outDir });
    const build = run('pio', ['run', '-d', project, ...(jobs === undefined ? [] : ['-j', String(jobs)])], { PLATFORMIO_NO_ANSI: 'true' });

    // The environment's name is the example's to choose; there is one.
    const inEach = (folder_, file) => {
      const parent = join(project, '.pio', folder_);
      return existsSync(parent) ? readdirSync(parent).map((env) => join(parent, env, file)).filter(existsSync) : [];
    };
    return report(folder, build, { cwd: project, foreign: [coreDir, ...inEach('libdeps', 'U8g2')] }, () => {
      const firmware = inEach('build', 'firmware.elf');
      if (firmware.length === 0) return ['PlatformIO reported success but wrote no firmware.elf'];
      const missing = firmware.flatMap((elf) => missingRuntimeSources(elf, repoRoot));
      return missing.length === 0 ? [] : [`it was not built from this checkout's runtime: the firmware does not name ${missing.join(' or ')}`];
    });
  }));
}

// ─── Command line ───────────────────────────────────────────────────────────

const USAGE = 'usage: node scripts/compile-examples.mjs pins [--board <name>] | (arduino [--board <name>] | sketches --zips <dir> | platformio) [--out <dir>] [--jobs <n>]';

// main
// Runs one command and returns the exit status.
function main([command, ...rest]) {
  // --- Step 1: Arguments ---
  if (command === 'pins' && (rest.length === 0 || (rest.length === 2 && rest[0] === '--board' && Object.hasOwn(ARDUINO_BOARDS, rest[1])))) {
    const { core, version } = ARDUINO_BOARDS[rest[1] ?? DEFAULT_BOARD];
    console.log(`core=${version}\nu8g2=${ARDUINO_PINS.u8g2}\npackage=${core}`);
    return 0;
  }
  const compile = { arduino: compileArduino, sketches: compileSketches, platformio: compilePlatformio }[command];
  const options = { outDir: join(REPO, 'build', 'examples') };
  for (let i = 0; i < rest.length; i += 2) {
    if (rest[i] === '--out' && rest[i + 1]) options.outDir = resolve(rest[i + 1]);
    else if (rest[i] === '--jobs' && /^[1-9]\d*$/.test(rest[i + 1] ?? '')) options.jobs = Number(rest[i + 1]);
    else if (rest[i] === '--board' && command === 'arduino' && Object.hasOwn(ARDUINO_BOARDS, rest[i + 1] ?? '')) options.board = rest[i + 1];
    else if (rest[i] === '--zips' && rest[i + 1] && command === 'sketches') options.zipDir = resolve(rest[i + 1]);
    else options.bad = true;
  }
  if (compile === undefined || options.bad || (command === 'sketches' && options.zipDir === undefined)) {
    console.error(USAGE);
    return 2;
  }

  // --- Step 2: Compile ---
  try {
    return compile(options) ? 0 : 1;
  } catch (error) {
    console.error(`compile-examples: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
