/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/compile-examples.test.mjs
 * Purpose: Proves scripts/compile-examples.mjs fails when it should: on a
 *          warning of ours, an error, an empty examples folder, a tool of the
 *          wrong version, or a PlatformIO build of some other runtime. A
 *          compile check that has stopped failing looks like a clean tree.
 * Description: No compiler and no download. arduino-cli and pio are stand-ins
 *              passed as `run`, which record what they were asked and answer
 *              with output copied from real builds. The PlatformIO stand-in
 *              writes a firmware.elf holding only the source paths the check
 *              reads. Work goes under the git-ignored tmp/.
 *              Usage: node --test scripts/compile-examples.test.mjs
 */

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARDUINO_BOARDS,
  ARDUINO_PINS,
  compileArduino,
  compileSketches,
  fillInPins,
  compilePlatformio,
  exampleFolders,
  judgeWarnings,
  missingRuntimeSources,
  platformioIniForCheckout,
  stagePlatformio,
} from './compile-examples.mjs';
import { runtimeRelease } from './examples.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'compile-examples.mjs');
/** Every example, from the folder itself. */
const FOLDERS = exampleFolders();

let work;
let savedUserDir;

before(() => {
  mkdirSync(join(REPO_ROOT, 'tmp'), { recursive: true });
  work = mkdtempSync(join(REPO_ROOT, 'tmp', 'compile-examples-'));
  savedUserDir = process.env.ARDUINO_DIRECTORIES_USER;
});

beforeEach(() => {
  process.env.ARDUINO_DIRECTORIES_USER = join(work, 'user');
});

after(() => {
  rmSync(work, { recursive: true, force: true });
  if (savedUserDir === undefined) delete process.env.ARDUINO_DIRECTORIES_USER;
  else process.env.ARDUINO_DIRECTORIES_USER = savedUserDir;
});

/** Run something with console.log captured: [its result, what it printed]. */
function captured(action) {
  const log = console.log;
  const lines = [];
  console.log = (line) => lines.push(line);
  try {
    return [action(), lines.join('\n')];
  } finally {
    console.log = log;
  }
}

/** A tree with an examples/ folder holding nothing but a README. */
function emptyTree() {
  const root = mkdtempSync(join(work, 'empty-'));
  mkdirSync(join(root, 'examples'));
  writeFileSync(join(root, 'examples', 'README.md'), '# none\n');
  return root;
}

describe('the examples to compile', () => {
  test('are the folders in examples/, without what a local build leaves', () => {
    const root = emptyTree();
    for (const name of ['b', 'a', '.pio']) mkdirSync(join(root, 'examples', name));
    assert.deepEqual(exampleFolders(root), ['a', 'b']);
  });

  test('an empty or missing folder is an error', () => {
    assert.throws(() => exampleFolders(emptyTree()), /holds no examples/);
    assert.throws(() => exampleFolders(join(work, 'nowhere')), /holds no examples/);
  });
});

describe('judgeWarnings', () => {
  const where = { cwd: '/w/project', foreign: ['/home/.platformio', '/w/project/.pio/libdeps/esp32dev/U8g2'] };

  test('a warning in the runtime, a sketch or generated code is ours', () => {
    const lines = [
      "/repo/src/core/u8g2gl_obj.cpp:1507:12: warning: 'int f()' defined but not used [-Wunused-function]",
      "/w/project/01.ino:41:9: warning: unused variable 'x' [-Wunused-variable]",
      'src/u8g2gl/generated/ui.cpp:55:12: warning: unused [-Wunused-function]',
      '/repo/src/u8g2gl.h:3: warning: "A" redefined',
    ];
    assert.deepEqual(judgeWarnings(lines.join('\n'), where), { ours: lines, foreign: [] });
  });

  test('a warning in U8g2 or the core is not, by absolute or relative path', () => {
    const lines = [
      '.pio/libdeps/esp32dev/U8g2/src/U8x8lib.cpp:9:12: warning: unused [-Wunused-function]',
      '/home/.platformio/packages/framework/cores/esp32/Print.cpp:9:12: warning: unused [-Wunused-function]',
    ];
    assert.deepEqual(judgeWarnings(lines.join('\r\n'), where), { ours: [], foreign: lines });
  });

  test('a folder whose name only starts like a foreign one is ours', () => {
    const line = '/home/.platformio-mine/a.cpp:1:1: warning: x';
    assert.deepEqual(judgeWarnings(line, where).ours, [line]);
  });

  test('a warning that names no source file is ours, even from a tool in the core', () => {
    const lines = ['cc1plus: warning: unrecognized option', '/home/.platformio/packages/bin/ld: warning: x', 'warning: y'];
    assert.deepEqual(judgeWarnings(lines.join('\n'), where).ours, lines);
  });

  test('colour codes hide nothing, a header warning repeated per unit counts once, and prose is not a warning', () => {
    const coloured = '\u001b[01m\u001b[K/repo/src/a.h:1:2:\u001b[m\u001b[K \u001b[01;35m\u001b[Kwarning: \u001b[m\u001b[Kx';
    const plain = '/repo/src/a.h:1:2: \u001b[35mwarning: \u001b[mx';
    assert.equal(judgeWarnings(`${plain}\n${plain}`, where).ours.length, 1);
    assert.equal(judgeWarnings(coloured, where).ours.length, 1);
    assert.equal(judgeWarnings('Compiling warning.cpp.o\n  12 |  // warning: here', where).ours.length, 0);
  });
});

// ─── Arduino ────────────────────────────────────────────────────────────────

/**
 * An arduino-cli that has the pinned tools and compiles everything cleanly.
 * @param {object} [answers] id: the core it lists; core, u8g2: their versions; compile(sketch): its result
 */
function fakeArduino({ id = 'esp32:esp32', core = ARDUINO_PINS.core, u8g2 = ARDUINO_PINS.u8g2, installs = true, compile = () => ({}) } = {}) {
  const calls = [];
  let installed;
  const json = (value) => ({ ok: true, stdout: JSON.stringify(value), output: '' });
  const run = (command, args) => {
    calls.push([command, ...args]);
    const what = args.slice(0, 2).join(' ');
    if (what === 'core list') return json({ platforms: core ? [{ id, installed_version: core }] : [] });
    if (what === 'config get') return json(join(work, 'data'));
    if (what === 'lib list') {
      return json({
        installed_libraries: [
          ...(u8g2 ? [{ library: { name: 'U8g2', version: u8g2 } }] : []),
          ...(installed ? [{ library: { name: 'U8G2GL', version: installed } }] : []),
        ],
      });
    }
    if (what === 'lib install') {
      if (installs) installed = /runtime-([\d.]+)\.zip$/.exec(args.at(-1))[1];
      return { ok: true, stdout: '', output: 'Library installed' };
    }
    assert.equal(args[0], 'compile');
    return { ok: true, stdout: '', output: '', ...compile(args.at(-1)) };
  };
  return { run, calls };
}

describe('compileArduino', () => {
  const compileWith = (fake, repoRoot, board) => captured(() => compileArduino({ repoRoot, outDir: join(work, 'ard'), board, run: fake.run }));

  test('compiles every example from the installed library, and the one-include sketch', () => {
    const fake = fakeArduino();
    const [ok, printed] = compileWith(fake);
    assert.equal(ok, true, printed);
    const compiles = fake.calls.filter((call) => call[1] === 'compile');
    assert.deepEqual(compiles.map((call) => call.at(-1)), [
      ...FOLDERS.map((folder) => join(work, 'user', 'libraries', 'U8G2GL', 'examples', folder)),
      join(work, 'ard', 'OnlyInclude'),
    ]);
    for (const call of compiles) assert.match(call.join(' '), /--fqbn esp32:esp32:esp32 --warnings all /);
    const sketch = readFileSync(join(work, 'ard', 'OnlyInclude', 'OnlyInclude.ino'), 'utf8');
    assert.deepEqual(sketch.match(/#include.*/g), ['#include <u8g2gl.h>']);
  });

  test('compiles for each board with its own core, and refuses another', () => {
    for (const [board, { core, version, fqbn }] of Object.entries(ARDUINO_BOARDS)) {
      const fake = fakeArduino({ id: core, core: version });
      assert.equal(compileWith(fake, undefined, board)[0], true);
      const compiles = fake.calls.filter((call) => call[1] === 'compile');
      assert.ok(compiles.length > 0 && compiles.every((call) => call.includes(fqbn)), board);
    }
    assert.throws(() => compileWith(fakeArduino(), undefined, 'arduino-esp32'), /arduino:esp32 is not installed/);
  });

  test('a warning in the library fails and is named; one in U8g2 or the core does not', () => {
    const libraries = join(work, 'user', 'libraries');
    const ours = `${libraries}/U8G2GL/src/core/u8g2gl_obj.cpp:7:12: warning: unused`;
    const [failed, printed] = compileWith(fakeArduino({ compile: (sketch) => (sketch.endsWith(FOLDERS[1]) ? { output: ours } : {}) }));
    assert.equal(failed, false);
    assert.ok(printed.includes(`FAIL ${FOLDERS[1]}: 1 compiler warning(s)`) && printed.includes(ours), printed);
    assert.match(printed, new RegExp(`${FOLDERS.length}/${FOLDERS.length + 1} compiled`));

    const others = `${libraries}/U8g2/src/a.cpp:1:1: warning: x\n${join(work, 'data')}/packages/esp32/b.h:1:1: warning: y`;
    assert.equal(compileWith(fakeArduino({ compile: () => ({ output: others }) }))[0], true);
  });

  test('an error fails, with the compiler\'s output, and the rest still compile', () => {
    const fake = fakeArduino({ compile: (sketch) => (sketch.endsWith(FOLDERS[0]) ? { ok: false, output: 'a.ino:1:1: error: planted' } : {}) });
    const [ok, printed] = compileWith(fake);
    assert.equal(ok, false);
    assert.match(printed, /error: planted/);
    assert.match(printed, new RegExp(`FAIL ${FOLDERS[0]}: it does not compile`));
    assert.equal(fake.calls.filter((call) => call[1] === 'compile').length, FOLDERS.length + 1);
  });

  test('refuses an empty examples folder, other tool versions, and a ZIP that did not install', () => {
    assert.throws(() => compileWith(fakeArduino(), emptyTree()), /holds no examples/);
    assert.throws(() => compileWith(fakeArduino({ core: '3.3.7' })), /is 3\.3\.7, not the pinned/);
    assert.throws(() => compileWith(fakeArduino({ core: null })), /not installed, not the pinned/);
    assert.throws(() => compileWith(fakeArduino({ u8g2: null })), /U8g2 is not installed/);
    assert.throws(() => compileWith(fakeArduino({ installs: false })), /lists U8G2GL nowhere/);
  });

  test("refuses to install into someone's own sketchbook", () => {
    delete process.env.ARDUINO_DIRECTORIES_USER;
    const fake = fakeArduino();
    assert.throws(() => compileWith(fake), /set ARDUINO_DIRECTORIES_USER/);
    assert.deepEqual(fake.calls, []);
  });
});

// ─── The designer's sketches ────────────────────────────────────────────────

const INO = `// Replace each FILL_IN_PIN with your board's pin; the build stops until you do.
#define DISPLAY_CS    FILL_IN_PIN  // GPIO wired to the panel's CS
#define DISPLAY_RESET FILL_IN_PIN  // GPIO wired to the panel's RESET
`;

test('fillInPins() replaces the placeholders, each with a pin of its own, and nothing else', () => {
  assert.equal(fillInPins(INO), INO.replace('CS    FILL_IN_PIN', 'CS    12').replace('RESET FILL_IN_PIN', 'RESET 13'));
  assert.equal(fillInPins('void setup() {}\n'), 'void setup() {}\n');
});

describe('compileSketches', () => {
  const zipDir = () => join(work, 'zips');

  /** Zips given by name, each a map of path to text, and arduino-cli stood in for; unzip is the real one. */
  const compileZips = (zips, compile) => {
    rmSync(zipDir(), { recursive: true, force: true });
    mkdirSync(zipDir(), { recursive: true });
    for (const [name, files] of Object.entries(zips)) {
      const from = join(work, 'zip-from', name);
      rmSync(from, { recursive: true, force: true });
      for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(from, path)), { recursive: true });
        writeFileSync(join(from, path), text);
      }
      const zipped = spawnSync('zip', ['-qr', join(zipDir(), `${name}.zip`), '.'], { cwd: from });
      assert.equal(zipped.status, 0);
    }
    const fake = fakeArduino({ compile });
    const run = (command, args) => {
      if (command !== 'unzip') return fake.run(command, args);
      const result = spawnSync(command, args, { encoding: 'utf8' });
      return { ok: result.status === 0, stdout: result.stdout, output: result.stdout + result.stderr };
    };
    return captured(() => compileSketches({ zipDir: zipDir(), outDir: join(work, 'sk'), run }));
  };

  test('compiles each zip\'s own sketch, its pins filled in, and prints its sizes', () => {
    const seen = {};
    const [ok, printed] = compileZips({ 'a-arduino': { 'a/a.ino': INO, 'a/README.md': 'FILL_IN_PIN' }, 'b-arduino': { 'b/b.ino': INO } }, (sketch) => {
      seen[sketch] = readFileSync(join(sketch, `${sketch.at(-1)}.ino`), 'utf8');
      return { output: 'Sketch uses 1234 bytes (1%) of program storage space.\nGlobal variables use 56 bytes (0%) of dynamic memory.\n' };
    });
    assert.equal(ok, true, printed);
    const a = join(work, 'sk', 'sketches', 'a-arduino', 'a');
    assert.deepEqual(seen, { [a]: fillInPins(INO), [join(work, 'sk', 'sketches', 'b-arduino', 'b')]: fillInPins(INO) });
    assert.equal(readFileSync(join(a, 'README.md'), 'utf8'), 'FILL_IN_PIN');
    assert.match(printed, /ok {3}a: 1234 bytes of flash, 56 of RAM/);
  });

  test('a warning in a sketch fails: the code is ours', () => {
    const [ok] = compileZips({ 'a-arduino': { 'a/a.ino': INO } }, (sketch) => ({ output: `${sketch}/src/u8g2gl/generated/ui.cpp:3:1: warning: unused` }));
    assert.equal(ok, false);
  });

  test('refuses no zips, and one that is not a sketch\'s folder', () => {
    assert.throws(() => compileZips({}), /holds no zips/);
    assert.throws(() => compileZips({ x: { 'a/b.ino': INO } }), /not one folder with a sketch/);
    assert.throws(() => compileZips({ x: { 'a/a.ino': INO, 'b/b.ino': INO } }), /not one folder with a sketch/);
  });
});

// ─── PlatformIO ─────────────────────────────────────────────────────────────

/**
 * A pio that builds a firmware from a runtime.
 * @param {{ runtime?: string | null, output?: string, ok?: boolean }} [answers]
 *        runtime: the tree whose sources the firmware names; null writes none
 */
function fakePio({ runtime = REPO_ROOT, output = '', ok = true } = {}) {
  const projects = [];
  const run = (command, args) => {
    assert.deepEqual([command, ...args.slice(0, 2)], ['pio', 'run', '-d']);
    projects.push(args[2]);
    mkdirSync(join(args[2], '.pio', 'libdeps', 'esp32dev', 'U8g2'), { recursive: true });
    const build = join(args[2], '.pio', 'build', 'esp32dev');
    mkdirSync(build, { recursive: true });
    if (runtime !== null) {
      const names = ['obj', 'core'].map((part) => `${runtime}/src/core/u8g2gl_${part}.cpp`);
      writeFileSync(join(build, 'firmware.elf'), `\0${names.join('\0')}\0`);
    }
    return { ok, stdout: output, output };
  };
  return { run, projects };
}

describe('compilePlatformio', () => {
  const compileWith = (fake, repoRoot) => captured(() => compilePlatformio({ repoRoot, outDir: join(work, 'pio'), run: fake.run }));

  test('builds a copy of every example, outside examples/', () => {
    const fake = fakePio({ runtime: realpathSync(REPO_ROOT) });
    const [ok, printed] = compileWith(fake);
    assert.equal(ok, true, printed);
    assert.deepEqual(fake.projects, FOLDERS.map((folder) => join(work, 'pio', 'platformio', folder)));
  });

  test("fails when the firmware came from another runtime, or there is none", () => {
    const [other, printed] = compileWith(fakePio({ runtime: '.pio/libdeps/esp32dev/u8g2gl' }));
    assert.equal(other, false);
    assert.match(printed, /not built from this checkout's runtime/);
    const [none, nothing] = compileWith(fakePio({ runtime: null }));
    assert.equal(none, false);
    assert.match(nothing, /wrote no firmware\.elf/);
  });

  test('a planted warning and an error fail; a warning in U8g2 does not', () => {
    assert.equal(compileWith(fakePio({ output: 'src/u8g2gl/generated/ui.cpp:55:12: warning: unused' }))[0], false);
    assert.equal(compileWith(fakePio({ ok: false }))[0], false);
    assert.equal(compileWith(fakePio({ output: '.pio/libdeps/esp32dev/U8g2/src/a.cpp:1:1: warning: x' }))[0], true);
  });

  test('refuses an empty examples folder', () => {
    assert.throws(() => compileWith(fakePio(), emptyTree()), /holds no examples/);
  });

  test('a staged copy differs from the example only in lib_deps and the warning flags', () => {
    const project = stagePlatformio({ folder: FOLDERS[0], outDir: join(work, 'stage') });
    const committed = readFileSync(join(REPO_ROOT, 'examples', FOLDERS[0], 'platformio.ini'), 'utf8').split('\n');
    const staged = readFileSync(join(project, 'platformio.ini'), 'utf8').split('\n');
    assert.deepEqual(committed.filter((line) => !staged.includes(line)), [`    https://github.com/cblabs-org/u8g2gl.git#${runtimeRelease()}`]);
    assert.deepEqual(staged.filter((line) => !committed.includes(line)),
      [`    olikraus/U8g2@${ARDUINO_PINS.u8g2}`, `    symlink://${REPO_ROOT}`, 'build_flags = -Wall -Wextra']);
    assert.ok(existsSync(join(project, `${FOLDERS[0]}.ino`)));
  });

  test('a local build in the example is not copied, and an earlier copy is replaced', () => {
    const root = mkdtempSync(join(work, 'tree-'));
    cpSync(join(REPO_ROOT, 'examples', FOLDERS[0]), join(root, 'examples', FOLDERS[0]), { recursive: true });
    mkdirSync(join(root, 'examples', FOLDERS[0], '.pio'));
    const outDir = join(root, 'out');
    const project = stagePlatformio({ repoRoot: root, folder: FOLDERS[0], outDir });
    assert.ok(!existsSync(join(project, '.pio')));
    writeFileSync(join(project, 'stale.cpp'), '');
    stagePlatformio({ repoRoot: root, folder: FOLDERS[0], outDir });
    assert.ok(!existsSync(join(project, 'stale.cpp')));
  });

  test('a lib_deps with anything else in it is refused', () => {
    assert.throws(() => platformioIniForCheckout('[env:a]\nlib_deps =\n    other/lib\n', '/repo'), /update platformioIniForCheckout/);
    assert.throws(() => platformioIniForCheckout('[env:a]\nboard = b\n', '/repo'), /update platformioIniForCheckout/);
    // Naming no release is naming main, which users must not build against.
    assert.throws(() => platformioIniForCheckout('[env:a]\nlib_deps =\n    https://github.com/cblabs-org/u8g2gl.git\n', '/repo'), /update platformioIniForCheckout/);
  });

  test('missingRuntimeSources wants the whole path, not a prefix', () => {
    const elf = join(work, 'a.elf');
    const root = realpathSync(REPO_ROOT);
    writeFileSync(elf, `\0${root}/src/core/u8g2gl_obj.cpp.old\0${root}/src/core/u8g2gl_core.cpp\0`);
    assert.deepEqual(missingRuntimeSources(elf), [join(root, 'src/core/u8g2gl_obj.cpp')]);
    for (const path of [`${root}/src/core/u8g2gl_obj.cpp`, `${root}/src/core/u8g2gl_core.cpp`]) assert.ok(existsSync(path));
  });
});

// ─── The pins, and the command line ─────────────────────────────────────────

describe('pins', () => {
  test('are printed as step outputs', () => {
    const result = spawnSync(process.execPath, [SCRIPT, 'pins'], { encoding: 'utf8' });
    assert.equal(result.stdout, `core=${ARDUINO_PINS.core}\nu8g2=${ARDUINO_PINS.u8g2}\npackage=esp32:esp32\n`);
  });

  test("U8g2 and the examples' platform are the ones test/xtensa builds with, whose cache CI shares", () => {
    const xtensa = readFileSync(join(REPO_ROOT, 'test', 'xtensa', 'platformio.ini'), 'utf8');
    assert.match(xtensa, new RegExp(`olikraus/U8g2@${ARDUINO_PINS.u8g2.replaceAll('.', '\\.')}\\n`));
    const platform = (text) => /^platform = (.*)$/m.exec(text)[1];
    for (const folder of FOLDERS) {
      assert.equal(platform(readFileSync(join(REPO_ROOT, 'examples', folder, 'platformio.ini'), 'utf8')), platform(xtensa));
    }
  });

  test('an unknown command or option is a usage error', () => {
    for (const args of [[], ['other'], ['arduino', '--jobs', '0'], ['platformio', '--out'], ['pins', 'x'], ['sketches'], ['arduino', '--zips', 'x']]) {
      const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
      assert.equal(result.status, 2, args.join(' '));
    }
  });
});
