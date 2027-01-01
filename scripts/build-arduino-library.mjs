#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/build-arduino-library.mjs
 * Purpose: Makes the runtime installable in the Arduino IDE (A-1 WO2). The
 *          IDE does not read library.json; it wants a folder in Arduino's 1.5
 *          library format, a library.properties and a src/ it compiles
 *          recursively with only that src/ on the include path. The runtime's
 *          tree already has that shape ([D-23]: headers beside their sources,
 *          every include written from src/), so this script copies rather
 *          than rearranges, leaves out what only the CLI and the designer use,
 *          and zips the result reproducibly so a release can attach it.
 *          It also runs the host compile test: the Arduino IDE's include rule
 *          without the IDE, so a header the copy misses, or a path that
 *          assumes a different layout, fails here and not in a user's sketch.
 * Description: Everything is read from the working tree. The version comes
 *              from the runtime's three version files through
 *              release-version.mjs's runtimeCoreFrom(), which refuses when
 *              they disagree; release-version.mjs's `check` writes
 *              library.properties through libraryProperties() here, so a
 *              runtime tag and the ZIP built at it state one version.
 *              library.properties is generated, never committed: a fourth
 *              committed copy of the version would be one more file to keep
 *              in step, and the IDE only ever sees it inside the ZIP.
 *
 *              examples/ goes in as committed (scripts/examples.mjs keeps it
 *              true), with two differences: its generated code gets the CLI's
 *              real version in place of the repository's fixed stamp, with
 *              the fingerprint that goes with it, and what a local build left
 *              there, PlatformIO's .pio/ above all, stays out.
 *
 *              The ZIP is deterministic: entries in code-unit order of path,
 *              every timestamp 1980-01-01 00:00, fixed Unix modes, and
 *              deflate at level 9, so two runs on one machine give identical
 *              bytes. (A different zlib could deflate differently; the
 *              unpacked files would still be identical.)
 *
 *              The host compile stages U8g2's headers as its Arduino
 *              distribution lays them out (extern/u8g2's
 *              tools/release/arduino/create_release.sh: cppsrc/*.h in src/,
 *              csrc/*.h in src/clib/, the C++ headers' C includes rewritten
 *              to clib/), then compiles every library .cpp and the test
 *              sketch, an .ino turned into C++ as the IDE does it, in C++17
 *              with only the library's src/, U8g2's src/ and a minimal
 *              Arduino stub on the include path. Compile only: nothing links.
 *
 *              Usage: node scripts/build-arduino-library.mjs [--out <dir>] [--host-compile]
 *              --out defaults to build/arduino-library/ (git-ignored).
 *              Exit 0 on success, 1 on a failure, 2 on a usage error.
 *
 * Exports:
 *
 *     The library:
 *     - LIBRARY_FOLDER:          The folder name inside the ZIP, and the library's name
 *     - libraryProperties():     library.properties' text for a core and library.json
 *     - libraryFiles():          Every file the library holds, and what was left out and why
 *     - buildArduinoLibrary():   Write the library folder and its ZIP from a working tree
 *
 *     The ZIP:
 *     - zipBytes():              A deterministic ZIP archive of named byte buffers
 *
 *     The host compile test:
 *     - stageU8g2Arduino():      U8g2's headers in its Arduino distribution's layout
 *     - hostCompile():           Compile a library folder and a sketch as the IDE would
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';
// A deliberate import cycle with release-version.mjs, which imports
// libraryProperties() from here; see the note there. Neither module calls the
// other while it is being loaded.
import { runtimeCoreFrom } from './release-version.mjs';
import { EXAMPLES_DIR, EXAMPLE_GENERATOR_VERSION, isLocalExampleFile } from './examples.mjs';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The folder name inside the ZIP, and the `name=` the IDE lists the library under. */
export const LIBRARY_FOLDER = 'U8G2GL';

// --- library.properties fields that are policy, not derived from a file ---
const SENTENCE = 'A declarative, LVGL-style widget runtime for monochrome displays, built on U8g2.';
const PARAGRAPH =
  'Screens are described in XML and generated to C++ by the u8g2gl CLI (npx u8g2gl); ' +
  'this library is the runtime that code compiles against. Static memory only, no heap. ' +
  'Needs the U8g2 library.';
const CATEGORY = 'Display';
/**
 * The boards the tutorials and M-1 cover (owner decision, A-1 Q2), and SAMD,
 * which CI compiles the examples for (ARDUINO_BOARDS in compile-examples.mjs).
 * AVR is left out on purpose: it has too little RAM, and its core has no C++
 * standard library. The IDE then warns that the library may not run rather
 * than failing with a C++ error.
 */
const ARCHITECTURES = 'esp32,rp2040,mbed_rp2040,samd';
/** The Arduino Library Manager name of U8G2GL's one dependency. */
const DEPENDS = 'U8g2';
/** The umbrella header: what Sketch › Include Library inserts. */
const INCLUDES = 'u8g2gl.h';

/** The runtime's tree, copied into the library's src/. */
const RUNTIME_SRC = 'src';
/** What the library's src/ carries, by extension. Anything else must be listed in SKIPPED. */
const SOURCE_FILE = /\.(h|hpp|c|cpp)$/;
/**
 * What is left out of the runtime's tree, and why. Checked in order; the first
 * that matches gives the reason. A file that matches nothing and is not a
 * source file stops the build, so a new kind of file gets a decision.
 */
const SKIPPED = [
  {
    test: (path) => path.startsWith('src/editor/'),
    reason:
      "the designer's editor checks: compiled only with U8G2GL_EDITOR, for the editor Wasm the CLI " +
      'ships; a firmware build compiles u8g2gl_editor.cpp to an empty unit, and no other runtime file includes it',
  },
  {
    test: (path) => path.endsWith('.xml'),
    reason: 'an element manifest: read by the CLI and the designer, never compiled',
  },
];
/** Files copied from the repository root as they are. */
const ROOT_FILES = ['LICENSE', 'THIRD-PARTY-NOTICES.md'];
/** A generated file of an example: the ones that carry the version stamp. */
const EXAMPLE_GENERATED = /^examples\/[^/]+\/src\/u8g2gl\/generated\//;
/** The line of a generated file that holds its fingerprint. */
const FINGERPRINT_LINE = /^\/\/ fingerprint: .*\n/m;
/** The stamp line the CLI writes near the top of every generated file. */
const stampLine = (version) => `// generator: ${version}\n`;

// The fixed ZIP metadata that makes two builds byte-identical.
const DOS_DATE_1980 = 0x0021; // 1980-01-01
const DOS_TIME_MIDNIGHT = 0x0000;
const MODE_FILE = 0o100644;
const MODE_DIRECTORY = 0o040755;
const MSDOS_DIRECTORY = 0x10;
const MADE_BY_UNIX = (3 << 8) | 20;
const NEEDED_VERSION = 20;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

/** The Arduino IDE's ARDUINO macro for IDE 1.8.19, as every host test uses. */
const ARDUINO_MACRO = 'ARDUINO=10819';
/** U8g2's C++ headers' includes of its C headers, as its Arduino release rewrites them. */
const U8G2_CLIB_REWRITES = [
  ['U8g2lib.h', 'u8g2.h'],
  ['U8x8lib.h', 'u8x8.h'],
  ['MUIU8g2.h', 'mui.h'],
  ['MUIU8g2.h', 'mui_u8g2.h'],
];

// ─── The library ────────────────────────────────────────────────────────────

/**
 * library.properties' text.
 * @param {{ core: number[], library: object | null }} input  the runtime's
 *        core, and its parsed library.json, which gives the author names and
 *        the repository URL
 * @returns {{ text: string | null, problems: string[] }} text is null, with
 *          the reasons, when library.json lacks what the file needs
 */
export function libraryProperties({ core, library }) {
  // --- Step 1: the fields library.json supplies ---
  const problems = [];
  const names = Array.isArray(library?.authors)
    ? library.authors.map((a) => (typeof a?.name === 'string' ? a.name.trim() : '')).filter((n) => n !== '')
    : [];
  if (names.length === 0) problems.push('library.json names no author');
  // Names only: an email address never goes into a shipped file.
  if (names.some((n) => n.includes('@'))) problems.push("library.json's author names hold an email address");
  const url = typeof library?.homepage === 'string' ? library.homepage : '';
  if (!/^https:\/\//.test(url)) problems.push('library.json has no https "homepage"');
  if (problems.length > 0) return { text: null, problems };

  // --- Step 2: the file, one key per line, in the order Arduino's spec lists them ---
  const author = names.join(', ');
  const lines = [
    `name=${LIBRARY_FOLDER}`,
    `version=${core.join('.')}`,
    `author=${author}`,
    `maintainer=${author}`,
    `sentence=${SENTENCE}`,
    `paragraph=${PARAGRAPH}`,
    `category=${CATEGORY}`,
    `url=${url}`,
    `architectures=${ARCHITECTURES}`,
    `depends=${DEPENDS}`,
    `includes=${INCLUDES}`,
  ];
  return { text: lines.join('\n') + '\n', problems: [] };
}

/** The library's README: where to read more, and the one thing to install first. */
function readme(core, url) {
  return [
    `# U8G2GL ${core.join('.')} for the Arduino IDE`,
    '',
    'The U8G2GL runtime: the library the code the u8g2gl CLI generates compiles against.',
    '',
    '- Install U8g2 from the Library Manager first: a library installed from a ZIP',
    '  does not install its dependencies.',
    '- Boards: ESP32, RP2040 and SAMD, with Arduino\'s own packages or others. AVR boards are not supported.',
    '- Include it with `#include <u8g2gl.h>`.',
    '- Start from File > Examples > U8G2GL: one finished project per tutorial, and six more that show the controls, the gauges, the charts and an icon menu.',
    '',
    `Documentation, tutorials and the designer: ${url}`,
    `Installing this library: https://u8g2gl.com/docs/reference/arduino-library.md`,
    '',
  ].join('\n');
}

/** Every file under a directory, repository-relative with `/`, in code-unit order. */
function walk(root, folder) {
  const absolute = join(root, folder);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true })
    .flatMap((entry) => {
      const path = `${folder}/${entry.name}`;
      return entry.isDirectory() ? walk(root, path) : [path];
    })
    .sort(codeUnitOrder);
}

/** Code-unit order, never locale order (§13.9): one order on every machine. */
function codeUnitOrder(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * An example's generated file with the CLI's version in place of the fixed
 * stamp the repository commits (scripts/examples.mjs says why it is fixed), so
 * a user's copy names the CLI that wrote it, as their own project's does.
 * @param {string} path  repository-relative, for the message
 * @param {Buffer} bytes  the committed file
 * @param {string} cliVersion  cli/package.json's version
 * @returns {Buffer}
 * @throws when the file does not carry the fixed stamp and a fingerprint, once each
 */
function stampExample(path, bytes, cliVersion) {
  const parts = bytes.toString('utf8').split(stampLine(EXAMPLE_GENERATOR_VERSION));
  if (parts.length !== 2) {
    throw new Error(`${path} does not carry the '${EXAMPLE_GENERATOR_VERSION}' stamp once: run \`node scripts/examples.mjs\``);
  }
  // The version is part of what the fingerprint covers, so a file with the old
  // one would look edited, and Generate would ask about it.
  const [before, after, ...more] = parts.join(stampLine(cliVersion)).split(FINGERPRINT_LINE);
  if (after === undefined || more.length > 0) throw new Error(`${path} does not carry one fingerprint: run \`node scripts/examples.mjs\``);
  return Buffer.from(`${before}// fingerprint: ${fingerprintOf(before + after)}\n${after}`);
}

/**
 * A generated file's fingerprint, as cli/src/core/generator/fingerprint.ts
 * works it out: 64-bit FNV-1a over the UTF-8 text, and its length. Written
 * again here because the release builds this library with no CLI built;
 * cli/test/generator/fingerprint.test.ts holds the two together.
 * @param {string} body  the file less its fingerprint's line, with LF line endings
 * @returns {string}
 */
function fingerprintOf(body) {
  const bytes = Buffer.from(body);
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return `${hash.toString(16).padStart(16, '0')}-${bytes.length.toString(16)}`;
}

/**
 * Every file the library holds, and what was left out of the runtime's tree.
 * @param {string} [repoRoot]  the working tree to read; this repository by default
 * @returns {{ core: number[], files: { path: string, bytes: Buffer }[],
 *             excluded: { path: string, reason: string }[],
 *             stamped: { count: number, version: string } }}
 *          paths inside the library folder, in code-unit order; stamped is how
 *          many of the examples' generated files carry which CLI version
 * @throws when the runtime's version files disagree, library.json lacks a
 *         field library.properties needs, src/ holds a file of no known kind,
 *         or an example's generated file has no stamp to replace
 */
export function libraryFiles(repoRoot = REPO) {
  // --- Step 1: the version, from the three files, refusing a disagreement ---
  const read = (path) => (existsSync(join(repoRoot, path)) ? readFileSync(join(repoRoot, path), 'utf8') : null);
  const { core, library, problems } = runtimeCoreFrom(read);
  if (core === null) throw new Error(problems.join('; '));
  const properties = libraryProperties({ core, library });
  if (properties.text === null) throw new Error(properties.problems.join('; '));

  // --- Step 2: the generated files and the root files ---
  const files = [
    { path: 'library.properties', bytes: Buffer.from(properties.text) },
    { path: 'README.md', bytes: Buffer.from(readme(core, library.homepage)) },
    ...ROOT_FILES.map((path) => ({ path, bytes: readFileSync(join(repoRoot, path)) })),
  ];

  // --- Step 3: the runtime's tree, as it is, less what is skipped ---
  const excluded = [];
  for (const path of walk(repoRoot, RUNTIME_SRC)) {
    const skip = SKIPPED.find((s) => s.test(path));
    if (skip) {
      excluded.push({ path, reason: skip.reason });
    } else if (SOURCE_FILE.test(path)) {
      files.push({ path, bytes: readFileSync(join(repoRoot, path)) });
    } else {
      throw new Error(`${path} is neither a source file nor a file this script knows to leave out: decide which`);
    }
  }

  // --- Step 4: the examples, stamped with the CLI's version, and nothing a build left in them ---
  const examples = walk(repoRoot, EXAMPLES_DIR).filter((path) => !isLocalExampleFile(path));
  const stamped = { count: 0, version: JSON.parse(read('cli/package.json') ?? '{}').version };
  for (const path of examples) {
    let bytes = readFileSync(join(repoRoot, path));
    if (EXAMPLE_GENERATED.test(path)) {
      if (typeof stamped.version !== 'string') throw new Error('cli/package.json has no version to stamp the examples with');
      bytes = stampExample(path, bytes, stamped.version);
      stamped.count++;
    }
    files.push({ path, bytes });
  }

  files.sort((a, b) => codeUnitOrder(a.path, b.path));
  return { core, files, excluded, stamped };
}

/**
 * Write the library folder and its ZIP.
 * @param {{ repoRoot?: string, outDir?: string }} [options]
 * @returns {{ core: number[], folder: string, zipPath: string, zipSize: number,
 *             files: string[], excluded: { path: string, reason: string }[],
 *             stamped: { count: number, version: string } }}
 *          files are paths inside the ZIP, directories included
 */
export function buildArduinoLibrary({ repoRoot = REPO, outDir = join(REPO, 'build', 'arduino-library') } = {}) {
  // --- Step 1: the files, then a clean folder written from them ---
  const { core, files, excluded, stamped } = libraryFiles(repoRoot);
  const folder = join(outDir, LIBRARY_FOLDER);
  rmSync(folder, { recursive: true, force: true });
  for (const file of files) {
    const target = join(folder, ...file.path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.bytes);
  }

  // --- Step 2: the ZIP, one top-level folder as the IDE's "Add .ZIP Library" expects ---
  const entries = files.map((f) => ({ name: `${LIBRARY_FOLDER}/${f.path}`, bytes: f.bytes }));
  const archive = zipBytes(entries);
  const zipPath = join(outDir, `u8g2gl-runtime-${core.join('.')}.zip`);
  writeFileSync(zipPath, archive.bytes);
  return { core, folder, zipPath, zipSize: archive.bytes.length, files: archive.names, excluded, stamped };
}

// ─── The ZIP ────────────────────────────────────────────────────────────────

/**
 * A deterministic ZIP archive. Every parent directory gets an entry of its
 * own, so an unzipper that needs them finds them; entries are sorted by name
 * in code-unit order, after the directories are added.
 * @param {{ name: string, bytes: Buffer }[]} entries  `/`-separated names, no leading `/`
 * @returns {{ bytes: Buffer, names: string[] }} the archive and its entry names in order
 */
export function zipBytes(entries) {
  // --- Step 1: every entry, its directories included, in one fixed order ---
  const all = new Map();
  for (const { name, bytes } of entries) {
    const parts = name.split('/');
    for (let i = 1; i < parts.length; i++) {
      const directory = `${parts.slice(0, i).join('/')}/`;
      if (!all.has(directory)) all.set(directory, null);
    }
    all.set(name, bytes);
  }
  const names = [...all.keys()].sort(codeUnitOrder);

  // --- Step 2: local headers and data, then the central directory ---
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const name of names) {
    const data = all.get(name);
    const isDirectory = data === null;
    const raw = isDirectory ? Buffer.alloc(0) : data;
    const deflated = isDirectory ? raw : deflateRawSync(raw, { level: 9 });
    const stored = deflated.length >= raw.length;
    const body = stored ? raw : deflated;
    const method = stored ? METHOD_STORE : METHOD_DEFLATE;
    const crc = crc32(raw) >>> 0;
    const nameBytes = Buffer.from(name, 'utf8');

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(NEEDED_VERSION, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(DOS_TIME_MIDNIGHT, 10);
    local.writeUInt16LE(DOS_DATE_1980, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(MADE_BY_UNIX, 4);
    central.writeUInt16LE(NEEDED_VERSION, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(DOS_TIME_MIDNIGHT, 12);
    central.writeUInt16LE(DOS_DATE_1980, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    // Bytes 30–37: extra length, comment length, disk number, internal attributes: all 0.
    const mode = isDirectory ? MODE_DIRECTORY : MODE_FILE;
    central.writeUInt32LE(((mode << 16) | (isDirectory ? MSDOS_DIRECTORY : 0)) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);

    offset += local.length + nameBytes.length + body.length;
  }

  // --- Step 3: the end-of-central-directory record ---
  const centralBytes = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return { bytes: Buffer.concat([...locals, centralBytes, end]), names };
}

// ─── The host compile test ──────────────────────────────────────────────────

/**
 * U8g2's headers as its Arduino distribution lays them out: the C++ headers
 * in `src/`, the C headers in `src/clib/`, and the C++ headers' includes of
 * the C ones pointed at `clib/`. Headers only, for a compile-only check.
 * @param {{ u8g2Dir: string, outDir: string }} paths  extern/u8g2, and where
 *        to write the `U8g2/` folder
 * @returns {string} the staged library's `src/`, for the include path
 */
export function stageU8g2Arduino({ u8g2Dir, outDir }) {
  const src = join(outDir, 'U8g2', 'src');
  rmSync(join(outDir, 'U8g2'), { recursive: true, force: true });
  mkdirSync(join(src, 'clib'), { recursive: true });
  for (const name of readdirSync(join(u8g2Dir, 'cppsrc')).filter((n) => n.endsWith('.h')).sort()) {
    let text = readFileSync(join(u8g2Dir, 'cppsrc', name), 'utf8');
    for (const [file, header] of U8G2_CLIB_REWRITES) {
      if (file === name) text = text.replaceAll(`"${header}"`, `"clib/${header}"`);
    }
    writeFileSync(join(src, name), text);
  }
  for (const name of readdirSync(join(u8g2Dir, 'csrc')).filter((n) => n.endsWith('.h')).sort()) {
    writeFileSync(join(src, 'clib', name), readFileSync(join(u8g2Dir, 'csrc', name)));
  }
  return src;
}

/**
 * Compile a library folder and a sketch the way the Arduino IDE does: every
 * `.cpp` under the library's `src/` with only that `src/`, its dependency's
 * `src/` and the Arduino core on the include path; the sketch's `.ino` as C++
 * with `#include <Arduino.h>` put first. C++11, `-Wall -Wextra -Wpedantic`.
 * Compile only.
 * @param {{ libraryDir: string, u8g2Src: string, arduinoStubs: string[],
 *           sketchDir: string, objDir: string, cxx?: string }} options
 *        arduinoStubs: the directories standing in for the Arduino core, first
 *        match wins
 * @returns {{ ok: boolean, units: { unit: string, ok: boolean, output: string }[] }}
 *          unit is the library-relative path, or the sketch's `.ino` name;
 *          output is the compiler's, warnings included
 */
export function hostCompile({ libraryDir, u8g2Src, arduinoStubs, sketchDir, objDir, cxx = process.env.CXX || 'c++' }) {
  // --- Step 1: the include path and flags every unit shares ---
  rmSync(objDir, { recursive: true, force: true });
  mkdirSync(objDir, { recursive: true });
  const librarySrc = join(libraryDir, 'src');
  const shared = [
    '-std=c++11', '-Wall', '-Wextra', '-Wpedantic', `-D${ARDUINO_MACRO}`,
    // The stand-in Print has write() only, so this is a host test, not a real
    // Arduino build: u8g2gl_log derives from Print on the latter alone.
    '-DU8G2GL_HOST_TEST',
    '-I', librarySrc,
    // U8g2 and the Arduino stand-ins are not ours to hold to zero warnings.
    '-isystem', u8g2Src,
    ...arduinoStubs.flatMap((dir) => ['-isystem', dir]),
  ];
  const compile = (source, unit, extra = []) => {
    const object = join(objDir, `${unit.replaceAll('/', '_')}.o`);
    const result = spawnSync(cxx, [...shared, ...extra, '-c', source, '-o', object], { encoding: 'utf8' });
    return { unit, ok: result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() };
  };

  // --- Step 2: every library unit ---
  const units = walk(libraryDir, 'src')
    .filter((path) => path.endsWith('.cpp'))
    .map((path) => compile(join(libraryDir, ...path.split('/')), path));

  // --- Step 3: the sketch, as the IDE's preprocessor turns it into C++ ---
  const sketchName = basename(sketchDir);
  const ino = join(sketchDir, `${sketchName}.ino`);
  const generated = join(objDir, `${sketchName}.ino.cpp`);
  writeFileSync(generated, `#include <Arduino.h>\n#line 1 "${ino}"\n${readFileSync(ino, 'utf8')}`);
  // The IDE puts the sketch's own folder on the path for its local headers.
  units.push(compile(generated, `${sketchName}.ino`, ['-I', sketchDir]));

  return { ok: units.every((u) => u.ok), units };
}

// ─── Command line ───────────────────────────────────────────────────────────

const USAGE = 'usage: node scripts/build-arduino-library.mjs [--out <dir>] [--host-compile]';

/** The default stand-ins for the Arduino core: the sketch's needs, then U8g2's. */
const ARDUINO_STUBS = [join(REPO, 'test', 'arduino_library', 'stub'), join(REPO, 'test', 'real_u8g2')];
/** The sketch the host compile test builds, and the deferred arduino-cli check compiles. */
const HOST_SKETCH = join(REPO, 'test', 'arduino_library', 'HostSketch');

/** Build, optionally host-compile, and report; exit 1 on a failure. */
function main(argv) {
  // --- Step 1: arguments ---
  let outDir = join(REPO, 'build', 'arduino-library');
  let host = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && i + 1 < argv.length) outDir = resolve(argv[++i]);
    else if (argv[i] === '--host-compile') host = true;
    else {
      console.error(USAGE);
      process.exit(2);
    }
  }

  // --- Step 2: the library and its ZIP ---
  let built;
  try {
    built = buildArduinoLibrary({ outDir });
  } catch (error) {
    console.error(`build-arduino-library: ${error.message}`);
    process.exit(1);
  }
  console.log(`${relative(process.cwd(), built.zipPath).split(sep).join('/')}: ` +
    `${built.files.length} entries, ${built.zipSize} bytes (runtime ${built.core.join('.')})`);
  const byReason = new Map();
  for (const { path, reason } of built.excluded) byReason.set(reason, [...(byReason.get(reason) ?? []), path]);
  for (const [reason, paths] of byReason) console.log(`  left out ${paths.length} (${reason}): ${paths.join(', ')}`);
  if (built.stamped.count > 0) {
    console.log(`  stamped ${built.stamped.count} generated files in ${EXAMPLES_DIR}/ with the CLI's version, ` +
      `${built.stamped.version} (the repository's copies carry ${EXAMPLE_GENERATOR_VERSION})`);
  }
  if (!host) return;

  // --- Step 3: the host compile test ---
  const work = join(outDir, 'host-compile');
  const u8g2Src = stageU8g2Arduino({ u8g2Dir: join(REPO, 'extern', 'u8g2'), outDir: work });
  const result = hostCompile({
    libraryDir: built.folder,
    u8g2Src,
    arduinoStubs: ARDUINO_STUBS,
    sketchDir: HOST_SKETCH,
    objDir: join(work, 'obj'),
  });
  for (const unit of result.units) {
    console.log(`  ${unit.ok ? 'ok  ' : 'FAIL'} ${unit.unit}`);
    if (unit.output) console.log(unit.output.replace(/^/gm, '       '));
  }
  console.log(`host compile: ${result.units.filter((u) => u.ok).length}/${result.units.length} units compiled`);
  if (!result.ok) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2));
}
