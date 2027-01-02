/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/examples.test.mjs
 * Purpose: Proves scripts/examples.mjs notices every way an example can drift
 *          from its scenario, its tutorial or the CLI (A-1 WO5x). A check that
 *          has stopped noticing would pass every tree, so each kind of drift
 *          is made on purpose and must be named.
 * Description: The drift tests work on a copy: the committed examples/, or the
 *              scenarios and tutorials they come from, under
 *              tmp/examples-test/. The committed files are never changed.
 *              Needs the built CLI (`cd cli && npm run build`).
 *              Usage: node --test scripts/examples.test.mjs
 */

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, assembleSketch, boardBlocks, compareExamples, expectedExamples, loadCli, runtimeRelease } from './examples.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORK = join(REPO_ROOT, 'tmp', 'examples-test');

let cli;
let expected;
let starter; // the .ino `init --arduino` writes with no display

before(async () => {
  rmSync(WORK, { recursive: true, force: true });
  cli = await loadCli();
  expected = await expectedExamples(cli);
  starter = cli.layoutFiles('arduino', 'p', undefined, 'P').find((f) => f.path === 'P.ino').text;
});

/** A folder holding a copy of some of the repository's trees. */
function copyOf(name, trees) {
  const root = join(WORK, name);
  for (const tree of trees) cpSync(join(REPO_ROOT, tree), join(root, tree), { recursive: true });
  return root;
}

/** Rewrite one file of a copy. */
function edit(root, path, change) {
  writeFileSync(join(root, path), change(readFileSync(join(root, path), 'utf8')));
}

describe('the committed examples', () => {
  test('are current', () => {
    assert.deepEqual(compareExamples(expected), []);
  });

  test('are one per tutorial and per sample, numbered in the order they were added', () => {
    assert.deepEqual(EXAMPLES.map((e) => e.folder.slice(0, 2)), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11']);
    assert.deepEqual(EXAMPLES.map((e) => e.tutorial?.slice(0, 2) ?? e.sample), ['01', '02', '03', '04', 'alarm', 'sliders', 'menu', 'gauges', 'charts', 'icons', '05']);
  });

  test('build on PlatformIO from the same sketch, never from .pio/', () => {
    for (const { folder } of EXAMPLES) {
      const ini = expected.get(`examples/${folder}/platformio.ini`).bytes.toString();
      assert.match(ini, /^src_dir = \.$/m);
      assert.match(ini, /^build_src_filter = \+<\*\.cpp> \+<src\/>$/m);
      assert.match(ini, /^platform = https:\/\/.*\/55\.03\.313\//m);
      assert.match(ini, new RegExp(`^ {4}https://github\\.com/cblabs-org/u8g2gl\\.git#${runtimeRelease()}$`, 'm'));
    }
  });
});

describe('drift in an example', () => {
  const cases = [
    ['a project file', 'differs', 'examples/01_FirstScreen/src/u8g2gl/globals.xml', /^test\/scenarios\/smoke\/project\/globals\.xml$/],
    ['generated code', 'differs', 'examples/02_DeparturesBoard/src/u8g2gl/generated/ui.cpp', /^what the CLI generates from test\/scenarios\/departures\/project$/],
    ['a sketch', 'differs', 'examples/03_SettingsMenu/03_SettingsMenu.ino', /^the sketch docs\/tutorials\/03-settings-menu\.md builds$/],
    ['a platformio.ini', 'differs', 'examples/04_LayoutCppWidget/platformio.ini', /init --platformio/],
  ];
  for (const [what, kind, path, from] of cases) {
    test(`${what} that was edited is named, with what it must match`, () => {
      const root = copyOf(`edited-${what.replaceAll(/\W/g, '-')}`, ['examples']);
      edit(root, path, (text) => `${text}\n`);
      const findings = compareExamples(expected, root);
      assert.equal(findings.length, 1);
      assert.equal(findings[0].kind, kind);
      assert.equal(findings[0].path, path);
      assert.match(findings[0].from, from);
    });
  }

  test('a missing file and an extra file are named', () => {
    const root = copyOf('missing-extra', ['examples']);
    rmSync(join(root, 'examples/01_FirstScreen/src/u8g2gl/u8g2gl.xml'));
    writeFileSync(join(root, 'examples/01_FirstScreen/notes.txt'), 'mine\n');
    mkdirSync(join(root, 'examples/05_Other'));
    writeFileSync(join(root, 'examples/05_Other/05_Other.ino'), '\n');
    assert.deepEqual(compareExamples(expected, root).map((f) => `${f.kind} ${f.path}`), [
      'extra examples/01_FirstScreen/notes.txt',
      'missing examples/01_FirstScreen/src/u8g2gl/u8g2gl.xml',
      'extra examples/05_Other/05_Other.ino',
    ]);
  });

  test("a local PlatformIO build's files are not drift", () => {
    const root = copyOf('local-build', ['examples']);
    mkdirSync(join(root, 'examples/01_FirstScreen/.pio/build'), { recursive: true });
    writeFileSync(join(root, 'examples/01_FirstScreen/.pio/build/firmware.elf'), '');
    writeFileSync(join(root, 'examples/01_FirstScreen/01_FirstScreen.ino.cpp'), '');
    assert.deepEqual(compareExamples(expected, root), []);
  });
});

describe('drift in what an example comes from', () => {
  test("a scenario's project change shows in the project and its generated code", async () => {
    const root = copyOf('scenario', ['test/scenarios', 'test/samples', 'docs/tutorials', 'library.json']);
    edit(root, 'test/scenarios/smoke/project/screens/screen_main.xml', (text) => text.replace(/ x="(\d+)"/, (_, x) => ` x="${Number(x) + 1}"`));
    const drift = compareExamples(await expectedExamples(cli, root)).map((f) => f.path);
    assert.deepEqual(drift, [
      'examples/01_FirstScreen/src/u8g2gl/generated/ui_screen_main.cpp',
      'examples/01_FirstScreen/src/u8g2gl/screens/screen_main.xml',
    ]);
  });

  test("a new runtime version shows in every platformio.ini, and nowhere else", async () => {
    const root = copyOf('runtime', ['test/scenarios', 'test/samples', 'docs/tutorials', 'library.json']);
    edit(root, 'library.json', (text) => text.replace(/"version": "[^"]+"/, '"version": "9.8.7"'));
    const drift = compareExamples(await expectedExamples(cli, root)).map((f) => f.path);
    assert.deepEqual(drift, EXAMPLES.map(({ folder }) => `examples/${folder}/platformio.ini`));
  });

  test("a change to the samples' input code shows in the sketches worked by hand alone", async () => {
    const root = copyOf('inputs', ['test/scenarios', 'test/samples', 'docs/tutorials', 'library.json']);
    edit(root, 'test/samples/inputs.cpp', (text) => text.replace('#define ENCODER_A       32', '#define ENCODER_A       4'));
    const drift = compareExamples(await expectedExamples(cli, root)).map((f) => f.path);
    assert.deepEqual(drift, EXAMPLES.filter((e) => ['alarm', 'sliders', 'menu', 'icons'].includes(e.sample)).map(({ folder }) => `examples/${folder}/${folder}.ino`));
  });

  test("a tutorial's board block change shows in the sketch", async () => {
    const root = copyOf('tutorial', ['test/scenarios', 'test/samples', 'docs/tutorials', 'library.json']);
    // The indented line: the board block's, not the same call shown earlier in the text.
    edit(root, 'docs/tutorials/02-departures-board.md', (text) => text.replace('\n    ui_set_service_1_destination("Hollin Cross");', '\n    ui_set_service_1_destination("Hollin Moor");'));
    const drift = compareExamples(await expectedExamples(cli, root)).map((f) => f.path);
    assert.deepEqual(drift, ['examples/02_DeparturesBoard/02_DeparturesBoard.ino']);
  });

  test("tutorial 1's whole sketch may not part from init's starter", async () => {
    const root = copyOf('tutorial-1', ['test/scenarios', 'test/samples', 'docs/tutorials', 'library.json']);
    edit(root, 'docs/tutorials/01-first-screen.md', (text) => text.replace('    return millis();', '    return micros();'));
    await assert.rejects(expectedExamples(cli, root), /01-first-screen\.md: its sketch block is no longer the starter .*micros/);
  });
});

describe('board blocks', () => {
  const block = (name, code) => `<!-- board: ${name} -->\n\`\`\`cpp\n${code}\n\`\`\`\n`;

  test('each goes where its name says, and the rest of the starter stays', () => {
    const text = [block('display', 'PANEL'), block('above-setup', 'ABOVE'), block('end-of-setup', '    END();'), block('loop', 'void loop() {\n    LOOP();\n}')].join('\n');
    const code = assembleSketch(starter, boardBlocks(text));
    assert.doesNotMatch(code, /FILL_IN|No display chosen/);
    assert.match(code, /ui\.hpp"[^\n]*\n\nPANEL\n\n\/\/ The runtime asks/);
    assert.match(code, /^}\n\nABOVE\n\nvoid setup\(\) \{\n/m);
    assert.match(code, /ui_screen_main\);\n {4}END\(\);\n}\n/);
    assert.match(code, /void loop\(\) \{\n {4}LOOP\(\);\n}\n$/);
  });

  test('a `$` in a block is kept as it is', () => {
    assert.match(assembleSketch(starter, boardBlocks(block('display', "A $& B $' C"))), /\nA \$& B \$' C\n/);
  });

  test('a misspelled, unknown or repeated marker is refused, with its line', () => {
    assert.throws(() => boardBlocks('text\n<!-- board:display -->\n'), /line 2: a board marker is/);
    assert.throws(() => boardBlocks('<!-- board: display -->\n\n```cpp\nX\n```\n'), /line 1: a board marker is/);
    assert.throws(() => boardBlocks(block('dispaly', 'X')), /line 1: no board block is called 'dispaly'/);
    assert.throws(() => boardBlocks(block('loop', 'X') + block('loop', 'Y')), /line 5: a second 'loop'/);
  });

  test('a tutorial with no display block is refused', () => {
    assert.throws(() => assembleSketch(starter, boardBlocks(block('loop', 'X'))), /no 'display' board block/);
  });
});
