/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/build-arduino-library.test.mjs
 * Purpose: Proves scripts/build-arduino-library.mjs builds an Arduino library
 *          the IDE can install and compile: the library.properties fields the
 *          IDE reads, the src/ layout its include rule needs, what is left
 *          out, the examples with the CLI's version stamped in, a ZIP that a standard unzipper reads and that two builds
 *          write byte for byte alike, and the host compile test, both
 *          passing on the real library and failing on two broken ones. A
 *          compile check is only worth having if it is known to fail, so each
 *          way of breaking the copy has its own case.
 * Description: Builds into tmp/build-arduino-library-test/, never into build/.
 *              The broken libraries are copies of the built folder with one
 *              header deleted, or with the headers moved under src/u8g2gl/,
 *              the layout an earlier plan assumed. Compiles use the host's
 *              c++ (or $CXX) and the checked-out extern/u8g2, and take a few
 *              seconds each. unzip(1) reads the archive, as a user's tool would.
 *              Usage: node --test scripts/build-arduino-library.test.mjs
 */

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIBRARY_FOLDER,
  buildArduinoLibrary,
  hostCompile,
  libraryFiles,
  libraryProperties,
  stageU8g2Arduino,
  zipBytes,
} from './build-arduino-library.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORK = join(REPO_ROOT, 'tmp', 'build-arduino-library-test');
const STUBS = [join(REPO_ROOT, 'test', 'arduino_library', 'stub'), join(REPO_ROOT, 'test', 'real_u8g2')];
const SKETCH = join(REPO_ROOT, 'test', 'arduino_library', 'HostSketch');

/** The parsed key=value lines of a library.properties text. */
function parseProperties(text) {
  return Object.fromEntries(
    text.trim().split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  );
}

let built; // the library built once, in WORK/first
let u8g2Src; // U8g2's headers, staged once

before(() => {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  built = buildArduinoLibrary({ outDir: join(WORK, 'first') });
  u8g2Src = stageU8g2Arduino({ u8g2Dir: join(REPO_ROOT, 'extern', 'u8g2'), outDir: join(WORK, 'u8g2') });
});

describe('library.properties', () => {
  test('carries every field the IDE reads, the version from the runtime files', () => {
    const properties = parseProperties(readFileSync(join(built.folder, 'library.properties'), 'utf8'));
    const library = JSON.parse(readFileSync(join(REPO_ROOT, 'library.json'), 'utf8'));
    assert.equal(properties.name, 'U8G2GL');
    assert.equal(properties.version, library.version);
    assert.equal(properties.version, built.core.join('.'));
    assert.equal(properties.author, library.authors.map((a) => a.name).join(', '));
    assert.equal(properties.maintainer, properties.author);
    assert.equal(properties.category, 'Display');
    assert.equal(properties.url, library.homepage);
    assert.equal(properties.architectures, 'esp32,rp2040,mbed_rp2040,samd');
    assert.equal(properties.depends, 'U8g2');
    assert.equal(properties.includes, 'u8g2gl.h');
    assert.ok(properties.sentence.length > 0 && properties.paragraph.length > 0);
    assert.ok(!Object.values(properties).some((v) => v.includes('@')), 'no email address anywhere');
  });

  test('refuses a library.json with no author or no homepage', () => {
    const missing = libraryProperties({ core: [1, 2, 3], library: { version: '1.2.3' } });
    assert.equal(missing.text, null);
    assert.deepEqual(missing.problems, ['library.json names no author', 'library.json has no https "homepage"']);
  });

  test('refuses an author name holding an email address', () => {
    const result = libraryProperties({
      core: [1, 2, 3],
      library: { authors: [{ name: 'Someone <someone@example.invalid>' }], homepage: 'https://example.invalid' },
    });
    assert.equal(result.text, null);
    assert.match(result.problems[0], /email address/);
  });
});

describe('the library folder', () => {
  test('holds the runtime tree under src/ as it is, so includes written from src/ resolve', () => {
    const inZip = new Set(built.files.map((f) => f.slice(LIBRARY_FOLDER.length + 1)));
    assert.ok(inZip.has('src/u8g2gl.h'), 'the umbrella header at the root of src/, where the IDE finds it');
    assert.ok(inZip.has('src/core/u8g2gl_obj.h'));
    assert.ok(inZip.has('src/core/u8g2gl_private.h'), 'private headers the sources include');
    assert.ok(inZip.has('src/widgets/label/u8g2gl_label.cpp'));
    for (const path of ['library.properties', 'README.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md']) {
      assert.ok(inZip.has(path), path);
    }
  });

  test('carries every runtime source and header except the editor', () => {
    const walk = (dir) =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name).slice(REPO_ROOT.length + 1)],
      );
    const sources = walk(join(REPO_ROOT, 'src')).filter((p) => /\.(h|cpp)$/.test(p) && !p.startsWith('src/editor/'));
    for (const path of sources) assert.ok(existsSync(join(built.folder, path)), path);
  });

  test('leaves out the manifests and the editor, each with its reason', () => {
    assert.ok(!built.files.some((f) => f.startsWith(`${LIBRARY_FOLDER}/src/`) && f.endsWith('.xml')));
    assert.ok(!built.files.some((f) => f.includes('/src/editor/')));
    const reasons = new Map(built.excluded.map((e) => [e.path, e.reason]));
    assert.match(reasons.get('src/editor/u8g2gl_editor.cpp'), /U8G2GL_EDITOR/);
    assert.match(reasons.get('src/widgets/label/u8g2gl_label.xml'), /manifest/);
  });
});

describe('the examples', () => {
  const CLI_VERSION = JSON.parse(readFileSync(join(REPO_ROOT, 'cli', 'package.json'), 'utf8')).version;

  // A working tree holding only what the library is built from, to change freely.
  const treeCopy = (name) => {
    const root = join(WORK, name);
    for (const path of ['src', 'examples', 'library.json', 'CMakeLists.txt', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'cli/package.json']) {
      cpSync(join(REPO_ROOT, path), join(root, path), { recursive: true });
    }
    return root;
  };

  test('each is a sketch the IDE lists, with its project beside it', () => {
    const inZip = new Set(built.files.map((f) => f.slice(LIBRARY_FOLDER.length + 1)));
    for (const name of ['01_FirstScreen', '02_DeparturesBoard', '03_SettingsMenu', '04_LayoutCppWidget', '05_AlarmClock', '06_Sliders', '07_MenuAndLists', '08_Gauges', '09_Charts', '10_IconMenu', '11_AskAQuestion']) {
      assert.ok(inZip.has(`examples/${name}/${name}.ino`), name);
      assert.ok(inZip.has(`examples/${name}/src/u8g2gl/u8g2gl.xml`), name);
      assert.ok(inZip.has(`examples/${name}/src/u8g2gl/generated/ui.hpp`), name);
    }
  });

  test("their generated code carries the CLI's real version and its own fingerprint, and changes in nothing else", () => {
    const generated = built.files.filter((f) => /\/generated\/[^/]+$/.test(f)).map((f) => f.slice(LIBRARY_FOLDER.length + 1));
    assert.ok(generated.length > 0);
    assert.deepEqual(built.stamped, { count: generated.length, version: CLI_VERSION });
    for (const path of generated) {
      const committed = readFileSync(join(REPO_ROOT, path), 'utf8');
      const shipped = readFileSync(join(built.folder, path), 'utf8');
      // The fingerprint covers the version, so it changes with it (cli/test/generator/fingerprint.test.ts checks it is right).
      const unprinted = (text) => text.replace(/^\/\/ fingerprint: [0-9a-f]{16}-[0-9a-f]+\n/m, '');
      assert.notEqual(unprinted(shipped), shipped, path);
      assert.equal(unprinted(shipped), unprinted(committed).replace('// generator: 0.0.0-golden\n', `// generator: ${CLI_VERSION}\n`), path);
      assert.notEqual(shipped, committed, path);
    }
  });

  test('refuses a generated file whose stamp is not the one it replaces', () => {
    const root = treeCopy('tree-stamp');
    const file = join(root, 'examples/01_FirstScreen/src/u8g2gl/generated/ui.cpp');
    writeFileSync(file, readFileSync(file, 'utf8').replace('0.0.0-golden', '0.1.0'));
    assert.throws(() => libraryFiles(root), /01_FirstScreen\/src\/u8g2gl\/generated\/ui\.cpp does not carry .*scripts\/examples\.mjs/);
  });

  test("PlatformIO's build output and editor files never get in: the ZIP is the same with and without them", () => {
    const root = treeCopy('tree-pio');
    const example = join(root, 'examples', '01_FirstScreen');
    mkdirSync(join(example, '.pio', 'libdeps', 'esp32dev', 'U8g2'), { recursive: true });
    writeFileSync(join(example, '.pio', 'libdeps', 'esp32dev', 'U8g2', 'U8g2lib.cpp'), '// a dependency\n');
    writeFileSync(join(example, '01_FirstScreen.ino.cpp'), '// a converted sketch\n');
    writeFileSync(join(example, '.DS_Store'), '');
    const zip = buildArduinoLibrary({ repoRoot: root, outDir: join(WORK, 'pio-out') }).zipPath;
    assert.ok(readFileSync(zip).equals(readFileSync(built.zipPath)));
  });
});

describe('the ZIP', () => {
  test('is named for the runtime version and holds one top-level folder', () => {
    assert.equal(built.zipPath, join(WORK, 'first', `u8g2gl-runtime-${built.core.join('.')}.zip`));
    const listed = execFileSync('unzip', ['-Z1', built.zipPath], { encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(listed, built.files);
    assert.ok(listed.every((name) => name.startsWith(`${LIBRARY_FOLDER}/`)));
  });

  test('passes unzip -t, so every entry decompresses to its CRC', () => {
    const tested = execFileSync('unzip', ['-t', built.zipPath], { encoding: 'utf8' });
    assert.match(tested, /No errors detected/);
  });

  test('two builds give identical bytes', () => {
    const second = buildArduinoLibrary({ outDir: join(WORK, 'second') });
    assert.ok(readFileSync(built.zipPath).equals(readFileSync(second.zipPath)));
  });

  test('orders entries by code unit and adds each parent directory', () => {
    const { names } = zipBytes([
      { name: 'L/src/b.h', bytes: Buffer.from('b') },
      { name: 'L/Z.txt', bytes: Buffer.from('z') },
      { name: 'L/src/a.h', bytes: Buffer.from('a') },
    ]);
    assert.deepEqual(names, ['L/', 'L/Z.txt', 'L/src/', 'L/src/a.h', 'L/src/b.h']);
  });
});

describe('the host compile test', () => {
  test('compiles every library unit and the sketch with zero warnings', () => {
    const result = hostCompile({
      libraryDir: built.folder, u8g2Src, arduinoStubs: STUBS, sketchDir: SKETCH, objDir: join(WORK, 'obj-ok'),
    });
    const failed = result.units.filter((u) => !u.ok).map((u) => `${u.unit}\n${u.output}`);
    assert.deepEqual(failed, []);
    const warned = result.units.filter((u) => /warning:/.test(u.output)).map((u) => `${u.unit}\n${u.output}`);
    assert.deepEqual(warned, []);
    assert.ok(result.units.some((u) => u.unit === 'HostSketch.ino'));
    assert.ok(result.units.length >= 2);
  });

  test('a sketch with only <u8g2gl.h> compiles, and without U8g2 the compiler names it', () => {
    // The IDE finds a library when an #include of it fails, so U8g2's absence
    // has to be a failed #include, not an undeclared type (u8g2gl_coord.h).
    const sketchDir = join(WORK, 'OnlyRuntime');
    mkdirSync(sketchDir, { recursive: true });
    writeFileSync(join(sketchDir, 'OnlyRuntime.ino'), '#include <u8g2gl.h>\nvoid setup() {}\nvoid loop() {}\n');
    const compile = (src, objDir) =>
      hostCompile({ libraryDir: built.folder, u8g2Src: src, arduinoStubs: STUBS, sketchDir, objDir: join(WORK, objDir) })
        .units.find((u) => u.unit === 'OnlyRuntime.ino');
    assert.deepEqual(compile(u8g2Src, 'obj-only'), { unit: 'OnlyRuntime.ino', ok: true, output: '' });

    const missing = compile(join(WORK, 'no-u8g2'), 'obj-no-u8g2');
    assert.equal(missing.ok, false);
    assert.match(missing.output, /U8g2lib\.h' file not found|U8g2lib\.h: No such file/);
    assert.match(missing.output, /Install "U8g2"/);
    assert.doesNotMatch(missing.output, /u8g2_uint_t/);
  });

  test('fails when the copy is missing a header', () => {
    const broken = join(WORK, 'missing-header', LIBRARY_FOLDER);
    cpSync(built.folder, broken, { recursive: true });
    rmSync(join(broken, 'src', 'core', 'u8g2gl_types.h'));
    const result = hostCompile({
      libraryDir: broken, u8g2Src, arduinoStubs: STUBS, sketchDir: SKETCH, objDir: join(WORK, 'obj-missing'),
    });
    assert.equal(result.ok, false);
    const sketch = result.units.find((u) => u.unit === 'HostSketch.ino');
    assert.equal(sketch.ok, false);
    assert.match(sketch.output, /core\/u8g2gl_types\.h' file not found|core\/u8g2gl_types\.h: No such file/);
  });

  test('fails when the headers sit under src/u8g2gl/ rather than where the includes say', () => {
    const broken = join(WORK, 'nested-layout', LIBRARY_FOLDER);
    cpSync(built.folder, broken, { recursive: true });
    mkdirSync(join(broken, 'src', 'u8g2gl'));
    renameSync(join(broken, 'src', 'core'), join(broken, 'src', 'u8g2gl', 'core'));
    const result = hostCompile({
      libraryDir: broken, u8g2Src, arduinoStubs: STUBS, sketchDir: SKETCH, objDir: join(WORK, 'obj-nested'),
    });
    assert.equal(result.ok, false);
    assert.ok(result.units.filter((u) => !u.ok).length > 1, 'every unit that includes core/ fails');
  });
});
