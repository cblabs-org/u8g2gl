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
import { cliCommand, parseInitArgs, runInitCommand, type InitArgs } from '../../src/node/init-command.js';
import { initFiles, PIOARDUINO_PLATFORM } from '../../src/core/init/init-files.js';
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
  const code = runInitCommand({ dir: '.', name: undefined, display: undefined, layout: 'plain', ...args }, json, { out: (l) => out.push(l), err: (l) => err.push(l) }, cwd);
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
    [[], { dir: '.', name: undefined, display: undefined, layout: 'plain' }],
    [['proj'], { dir: 'proj', name: undefined, display: undefined, layout: 'plain' }],
    [['--name', 'board', 'proj', '--display', SETUP], { dir: 'proj', name: 'board', display: SETUP, layout: 'plain' }],
    [['Board', '--arduino'], { dir: 'Board', name: undefined, display: undefined, layout: 'arduino' }],
    [['--platformio', 'board'], { dir: 'board', name: undefined, display: undefined, layout: 'platformio' }],
    [['b', '--arduino', '--arduino'], { dir: 'b', name: undefined, display: undefined, layout: 'arduino' }],
  ])('parses %j', (args, expected) => {
    expect(parseInitArgs(args)).toEqual(expected);
  });

  it.each([
    [['--name'], '--name needs a value.'],
    [['--display', '--name', 'x'], '--display needs a value.'],
    [['--force'], "Unknown option '--force' for init."],
    [['a', 'b'], "init takes one folder; got 'a' and 'b'."],
    [
      ['b', '--arduino', '--platformio'],
      '--arduino and --platformio cannot be used together: --arduino writes a sketch for the Arduino IDE, ' +
        '--platformio a PlatformIO project. Choose one.',
    ],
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
    expect(initFiles('p', SETUP)[0]?.text).toContain(`        <target name="main">\n            <display setup="${SETUP}" />\n        </target>\n`);
  });
});

describe('cliCommand()', () => {
  // installed
  // The path this module has under npx's cache, whose package.json holds `manifest`.
  const installed = (manifest: string | undefined): string => {
    const cache = join(makeTempDir('npx'), '_npx', 'a1b2c3');
    mkdirSync(cache, { recursive: true });
    if (manifest !== undefined) writeFileSync(join(cache, 'package.json'), manifest);
    return join(cache, 'node_modules', 'u8g2gl', 'dist', 'node', 'init-command.js');
  };
  const asked = (...packages: unknown[]): string => installed(JSON.stringify({ _npx: { packages } }));

  it('is u8g2gl for an installed CLI and for a checkout', () => {
    expect(cliCommand()).toBe('u8g2gl');
    expect(cliCommand('/usr/local/lib/node_modules/u8g2gl/dist/node/init-command.js')).toBe('u8g2gl');
    expect(cliCommand('/srv/proj/node_modules/u8g2gl/dist/node/init-command.js')).toBe('u8g2gl');
  });

  it('under npx names the tag or version npx was given', () => {
    expect(cliCommand(asked('u8g2gl@beta'))).toBe('npx u8g2gl@beta');
    expect(cliCommand(asked('other@1', 'u8g2gl@0.47.27-beta.1'))).toBe('npx u8g2gl@0.47.27-beta.1');
  });

  it('under npx with none, or none that can be trusted, says latest', () => {
    const none = [asked('u8g2gl'), asked('u8g2gl@^1 || $(x)'), asked(7), installed('{}'), installed('null'), installed('not json'), installed(undefined)];
    for (const path of none) expect(cliCommand(path), path).toBe('npx u8g2gl@latest');
  });

  it('knows npx on Windows by its separators', () => {
    expect(cliCommand('C:\\npm-cache\\_npx\\a1b2\\node_modules\\u8g2gl\\dist\\node\\init-command.js')).toBe('npx u8g2gl@latest');
  });

  it('is what the next step says, in text and in JSON', () => {
    const cwd = makeTempDir('init');
    const out: string[] = [];
    const io = { out: (line: string) => out.push(line), err: () => undefined };
    const args: InitArgs = { dir: 'board', name: undefined, display: undefined, layout: 'plain' };
    expect(runInitCommand(args, false, io, cwd, 'npx u8g2gl@beta')).toBe(0);
    expect(out.at(-1)).toBe('Next: npx u8g2gl@beta design board');
    out.length = 0;
    expect(runInitCommand({ ...args, dir: 'other' }, true, io, cwd, 'npx u8g2gl@beta')).toBe(0);
    expect(JSON.parse(out.join('\n'))).toMatchObject({ next: 'npx u8g2gl@beta design other' });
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
      project: { dir: 'p', name: 'p', display: SETUP, layout: 'plain' },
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

describe('init --arduino and --platformio: the project in src/u8g2gl/ (A-1 WO3)', () => {
  const PROJECT = ['src/u8g2gl/globals.xml', 'src/u8g2gl/screens/screen_main.xml', 'src/u8g2gl/u8g2gl.xml'];

  it('--arduino writes <folder>/<folder>.ino and the project under src/u8g2gl/', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'Board', layout: 'arduino', display: SETUP }, cwd);
    expect(result.code).toBe(0);
    expect(listing(join(cwd, 'Board'))).toEqual(['Board.ino', ...PROJECT]);
    const ino = readFileSync(join(cwd, 'Board', 'Board.ino'), 'utf8');
    // The runtime's root header first, so the IDE finds the library; then the UI by its path.
    expect(ino.indexOf('#include <u8g2gl.h>')).toBeLessThan(ino.indexOf('#include "src/u8g2gl/generated/ui.hpp"'));
    // The project's capacities, before the header that would default them.
    expect(ino.indexOf('#include "src/u8g2gl/generated/u8g2gl_generated_config.h"')).toBeGreaterThan(0);
    expect(ino.indexOf('#include "src/u8g2gl/generated/u8g2gl_generated_config.h"')).toBeLessThan(ino.indexOf('#include <u8g2gl.h>'));
    for (const call of ['u8g2gl_set_tick_cb(now_ms);', 'ui_init();', 'u8g2gl_set_active_screen(&ui_screen_main);', 'ui_handler(display);']) {
      expect(ino).toContain(call);
    }
    expect(ino).toContain(`${SETUP} display(U8G2GL_TARGET_ROTATION`);
    expect(result.out).toContain(
      'Next: u8g2gl design Board\nThen: u8g2gl generate Board, and open Board.ino in the Arduino IDE.',
    );
  });

  it('--arduino with no display yet constructs a placeholder that stops the build by name', () => {
    const cwd = makeTempDir('init');
    expect(run({ dir: 'Board', layout: 'arduino' }, cwd).code).toBe(0);
    const ino = readFileSync(join(cwd, 'Board', 'Board.ino'), 'utf8');
    expect(ino).toContain('FILL_IN_DISPLAY display(U8G2GL_TARGET_ROTATION);');
    expect(ino).toContain("u8g2gl display <setup> --snippet");
  });

  // Two releases on one machine download over each other's toolchain, which
  // PlatformIO keeps one copy of, and a check on another compiler proves less.
  it('pins the ESP32 platform the repository builds its own firmware with', () => {
    for (const project of ['footprint', 'xtensa']) {
      const ini = readFileSync(new URL(`../../../test/${project}/platformio.ini`, import.meta.url), 'utf8');
      const pins = [...ini.matchAll(/^platform = (.*espressif32.*)$/gm)].map((match) => match[1]);
      expect(pins.length, project).toBeGreaterThan(0);
      expect(new Set(pins), project).toEqual(new Set([PIOARDUINO_PLATFORM]));
    }
  });

  it('--platformio writes platformio.ini, src/main.cpp and the project under src/u8g2gl/', () => {
    const cwd = makeTempDir('init');
    expect(run({ dir: 'board', layout: 'platformio', display: SETUP }, cwd).code).toBe(0);
    expect(listing(join(cwd, 'board'))).toEqual(['platformio.ini', 'src/main.cpp', ...PROJECT]);
    const ini = readFileSync(join(cwd, 'board', 'platformio.ini'), 'utf8');
    expect(ini).toContain('platform = https://github.com/pioarduino/platform-espressif32/releases/download/55.03.313/platform-espressif32.zip');
    expect(ini).toContain('board = esp32dev');
    expect(ini).toContain('    https://github.com/cblabs-org/u8g2gl.git');
    expect(ini).not.toMatch(/build_flags|build_src_filter|-I/);
    const main = readFileSync(join(cwd, 'board', 'src', 'main.cpp'), 'utf8');
    expect(main).toContain('#include "u8g2gl/generated/ui.hpp"');
    expect(main).toContain('#include "u8g2gl/generated/u8g2gl_generated_config.h"');
    expect(main).toContain('#include <Arduino.h>');
  });

  it('the project files are the plain layout\'s, byte for byte', () => {
    const cwd = makeTempDir('init');
    run({ dir: 'plain', name: 'board', display: SETUP }, cwd);
    run({ dir: 'sketch', name: 'board', layout: 'arduino', display: SETUP }, cwd);
    for (const file of ['u8g2gl.xml', 'globals.xml', 'screens/screen_main.xml']) {
      expect(readFileSync(join(cwd, 'sketch', 'src', 'u8g2gl', file), 'utf8')).toBe(readFileSync(join(cwd, 'plain', file), 'utf8'));
    }
  });

  it('refuses a folder the Arduino IDE would not open as a sketch, writing nothing', () => {
    const cwd = makeTempDir('init');
    const result = run({ dir: 'my board', layout: 'arduino' }, cwd, true);
    expect(result.code).toBe(1);
    expect((JSON.parse(result.out) as { diagnostics: { code: string }[] }).diagnostics[0]?.code).toBe('U8G2GL_INVALID_SKETCH_NAME');
    expect(existsSync(join(cwd, 'my board'))).toBe(false);
  });

  it('refuses a folder that already holds src/u8g2gl/u8g2gl.xml', () => {
    const cwd = makeTempDir('init');
    run({ dir: 'b', layout: 'platformio' }, cwd);
    const again = run({ dir: 'b', layout: 'arduino' }, cwd);
    expect(again.code).toBe(1);
    expect(again.err).toContain('src/u8g2gl/u8g2gl.xml');
  });
});
