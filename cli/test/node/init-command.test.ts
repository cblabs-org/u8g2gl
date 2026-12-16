/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/init-command.test.ts
 * Purpose: Holds `u8g2gl init` to its contract: the exact text of the three
 *          files, the name made from the folder, every refusal writing
 *          nothing, the `--json` shape, and — the point of the command — that
 *          what it writes validates (and, with a display, generates).
 * Description: `runInitCommand` in-process against folders under cli/tmp/,
 *              with its output captured; the written project is then loaded
 *              and checked through the same path `validate` and `generate`
 *              use. The built CLI's own dispatch is covered by
 *              test/integration/init.test.ts.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { initFiles, parseInitArgs, runInitCommand, type InitArgs } from '../../src/node/init-command.js';
import { loadProject } from '../../src/node/load-project.js';
import { checkProject, generate } from '../../src/core/generator/index.js';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { makeTempDir, removeTempDirs } from './design/temp-project.js';

const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

afterAll(removeTempDirs);

// run
// Runs init in `cwd`, capturing its output.
function run(args: Partial<InitArgs>, cwd: string, json = false): { code: number; out: string; err: string } {
  const out: string[] = [];
  const err: string[] = [];
  const code = runInitCommand({ dir: '.', name: undefined, display: undefined, ...args }, json, { out: (l) => out.push(l), err: (l) => err.push(l) }, cwd);
  return { code, out: out.join('\n'), err: err.join('\n') };
}

// listing
// Every file under `root`, project-relative, sorted.
function listing(root: string): string[] {
  if (!existsSync(root)) return [];
  return (readdirSync(root, { recursive: true, withFileTypes: true }) as import('node:fs').Dirent[])
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1).split('\\').join('/'))
    .sort();
}

describe('parseInitArgs()', () => {
  it.each([
    [[], { dir: '.', name: undefined, display: undefined }],
    [['proj'], { dir: 'proj', name: undefined, display: undefined }],
    [['--name', 'board', 'proj', '--display', SETUP], { dir: 'proj', name: 'board', display: SETUP }],
  ])('parses %j', (args, expected) => {
    expect(parseInitArgs(args)).toEqual(expected);
  });

  it.each([
    [['--name'], '--name needs a value.'],
    [['--display', '--name', 'x'], '--display needs a value.'],
    [['--force'], "Unknown option '--force' for init."],
    [['a', 'b'], "init takes one folder; got 'a' and 'b'."],
  ])('refuses %j', (args, error) => {
    expect(parseInitArgs(args)).toEqual({ error });
  });
});

describe('initFiles(): the exact text written', () => {
  it('writes u8g2gl.xml with no display, globals.xml with the default font, and an empty main screen', () => {
    expect(initFiles('my_board', undefined)).toEqual([
      {
        path: 'u8g2gl.xml',
        text:
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<u8g2gl schema="0.7" name="my_board" version="0.1.0">\n' +
          '    <targets>\n' +
          '        <target name="main" />\n' +
          '    </targets>\n' +
          '</u8g2gl>\n',
      },
      {
        path: 'globals.xml',
        text:
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<globals>\n' +
          '    <fonts>\n' +
          '        <builtin name="u8g2_font_6x10_tr" />\n' +
          '    </fonts>\n' +
          '</globals>\n',
      },
      {
        path: 'screens/screen_main.xml',
        text: '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n    <view>\n    </view>\n</screen>\n',
      },
    ]);
  });

  it('names the display on the target when there is one', () => {
    expect(initFiles('p', SETUP)[0]?.text).toContain(`        <target name="main" setup="${SETUP}" />\n`);
  });
});

describe('runInitCommand()', () => {
  it('creates the folder, writes the three files and names the next step', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'My Board' }, cwd);
    expect(result.code).toBe(0);
    expect(result.err).toBe('');
    expect(listing(join(cwd, 'My Board'))).toEqual(['globals.xml', 'screens/screen_main.xml', 'u8g2gl.xml']);
    expect(readFileSync(join(cwd, 'My Board', 'u8g2gl.xml'), 'utf8')).toBe(initFiles('my_board', undefined)[0]?.text);
    expect(result.out).toBe(
      [
        "Created U8G2GL project 'my_board' in My Board:",
        '  created: u8g2gl.xml',
        '  created: globals.xml',
        '  created: screens/screen_main.xml',
        '',
        "Target 'main' has no display yet: choose one in the designer's display picker.",
        "Next: u8g2gl design 'My Board'",
      ].join('\n'),
    );
  });

  it('defaults to the current folder, named after it, fixed up where it starts with a digit', () => {
    const cwd = join(makeTempDir('init'), '2024 departures');
    mkdirSync(cwd);
    expect(run({}, cwd).code).toBe(0);
    expect(readFileSync(join(cwd, 'u8g2gl.xml'), 'utf8')).toContain('name="project_2024_departures"');
  });

  it('takes a valid --name as given, and the --display as the catalogue spells it', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'p', name: 'board', display: SETUP }, cwd);
    expect(result.code).toBe(0);
    expect(readFileSync(join(cwd, 'p', 'u8g2gl.xml'), 'utf8')).toBe(initFiles('board', SETUP)[0]?.text);
    expect(result.out).toContain(`Target 'main' uses ${SETUP}.`);
  });

  it.each([
    ['Board', 'lowercase'],
    ['ui_board', "reserved prefix 'ui_'"],
    ['a__b', 'double underscores'],
    ['class', 'C++ reserved keyword'],
  ])('refuses --name %j, naming why, and writes nothing', (name, why) => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'p', name }, cwd);
    expect(result.code).toBe(1);
    expect(result.err).toContain(`Invalid name '${name}'`);
    expect(result.err).toContain(why);
    expect(existsSync(join(cwd, 'p'))).toBe(false);
  });

  it('refuses an unknown --display with the suggestions display gives, and writes nothing', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'p', display: 'U8G2_SSD1306_128X64_NONAME_F_HW_I2' }, cwd, true);
    expect(result.code).toBe(1);
    const parsed = JSON.parse(result.out) as { files: unknown[]; diagnostics: { code: string; suggestions: string[] }[]; errors: number };
    expect(parsed.files).toEqual([]);
    expect(parsed.errors).toBe(1);
    expect(parsed.diagnostics[0]?.code).toBe(DIAGNOSTIC_CODES.UNKNOWN_DISPLAY);
    expect(parsed.diagnostics[0]?.suggestions).toContain(SETUP);
    expect(existsSync(join(cwd, 'p'))).toBe(false);
  });

  it('refuses a page-mode --display, naming its full-buffer twin', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'p', display: 'U8G2_SSD1306_128X64_NONAME_1_HW_I2C' }, cwd);
    expect(result.code).toBe(1);
    expect(result.err).toContain(`U8G2GL needs the full-buffer one, ${SETUP}.`);
    expect(existsSync(join(cwd, 'p'))).toBe(false);
  });

  it('refuses a folder that already has u8g2gl.xml, and changes nothing', () => {
    const cwd = makeTempDir('init');
    writeFileSync(join(cwd, 'u8g2gl.xml'), 'mine');
    const result = run({}, cwd);
    expect(result.code).toBe(1);
    expect(result.err).toBe("u8g2gl init: '.' is already a U8G2GL project: it has a u8g2gl.xml. init never overwrites.");
    expect(listing(cwd)).toEqual(['u8g2gl.xml']);
    expect(readFileSync(join(cwd, 'u8g2gl.xml'), 'utf8')).toBe('mine');
  });

  it.each([['globals.xml'], ['screens/screen_main.xml']])('refuses a folder that already has %s, naming it, and writes nothing', (path) => {
    const cwd = makeTempDir('init');
    mkdirSync(join(cwd, 'screens'));
    writeFileSync(join(cwd, ...path.split('/')), 'mine');
    const result = run({}, cwd, true);
    expect(result.code).toBe(1);
    const parsed = JSON.parse(result.out) as { files: unknown[]; diagnostics: { code: string; message: string }[] };
    expect(parsed.files).toEqual([]);
    expect(parsed.diagnostics[0]?.code).toBe('U8G2GL_PROJECT_EXISTS');
    expect(parsed.diagnostics[0]?.message).toBe(`'.' already has ${path}. init never overwrites; move it aside first.`);
    expect(listing(cwd)).toEqual([path]);
  });

  it('refuses a dir that is a file', () => {
    const cwd = makeTempDir('init');
    writeFileSync(join(cwd, 'f'), '');
    const result = run({ dir: 'f' }, cwd);
    expect(result.code).toBe(1);
    expect(result.err).toBe("u8g2gl init: 'f' exists and is not a folder.");
  });

  it('--json reports the files, the project and the next step', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'p', display: SETUP }, cwd, true);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.out)).toEqual({
      files: [
        { path: 'u8g2gl.xml', action: 'created' },
        { path: 'globals.xml', action: 'created' },
        { path: 'screens/screen_main.xml', action: 'created' },
      ],
      diagnostics: [],
      errors: 0,
      warnings: 0,
      project: { dir: 'p', name: 'p', display: SETUP },
      next: 'u8g2gl design p',
    });
    const none = run({ dir: 'q' }, cwd, true);
    expect((JSON.parse(none.out) as { project: { display: unknown } }).project.display).toBeNull();
  });
});

describe('what init writes validates', () => {
  it('with --display: 0 errors, 0 warnings, and it generates', async () => {
    const cwd = makeTempDir('init');
    run({ dir: 'p', display: SETUP }, cwd);
    const loaded = loadProject(join(cwd, 'p'), { label: 'p' });
    const checked = checkProject(loaded.model, 'warning');
    expect(checked.diagnostics).toEqual([]);
    const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
    const result = generate({ ...loaded.model, generatorVersion: '1.0.0', compiledAssets, bdfLicenceFiles: loaded.bdfLicenceFiles });
    expect(result.diagnostics).toEqual([]);
    expect(result.files.length).toBeGreaterThan(0);
  });

  it('without: 0 errors and exactly the one no-display warning; generate refuses with it', async () => {
    const cwd = makeTempDir('init');
    run({ dir: 'p' }, cwd);
    const loaded = loadProject(join(cwd, 'p'), { label: 'p' });
    const checked = checkProject(loaded.model, 'warning');
    expect(checked.errors).toBe(0);
    expect(checked.diagnostics.map((d) => [d.code, d.severity])).toEqual([[DIAGNOSTIC_CODES.TARGET_NO_DISPLAY, 'warning']]);
    const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
    const result = generate({ ...loaded.model, generatorVersion: '1.0.0', compiledAssets, bdfLicenceFiles: loaded.bdfLicenceFiles });
    expect(result.files).toEqual([]);
    expect(result.diagnostics.map((d) => [d.code, d.severity])).toEqual([[DIAGNOSTIC_CODES.TARGET_NO_DISPLAY, 'error']]);
  });
});
