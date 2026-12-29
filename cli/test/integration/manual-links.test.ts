/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/manual-links.test.ts
 * Purpose: Proves that a problem leads to the manual whichever command reports
 *          it: `help` in every `--json` answer that holds diagnostics, and one
 *          `= more:` line per code on the terminal.
 * Description: Runs the built CLI on small projects with known faults. The
 *              rules for which problem carries the line are unit-tested in
 *              test/node/format-diagnostic.test.ts; here it is enough that the
 *              commands use them.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

const CLI = resolve(__dirname, '../../dist/node/cli.js');
const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

/** A folder with two projects in it: `board`, with faults, and `clean`, with none. */
let cwd = '';

// writeProject
// A project of one screen, main, for one target.
//   name     — its folder and name
//   elements — the screen's elements, one a line
function writeProject(name: string, elements: readonly string[]): void {
  const dir = join(cwd, name);
  mkdirSync(join(dir, 'screens'), { recursive: true });
  writeFileSync(
    join(dir, 'u8g2gl.xml'),
    `<u8g2gl schema="1.0" name="${name}" version="1.0.0"><targets><target name="main"><display setup="${SETUP}" /></target></targets></u8g2gl>\n`,
  );
  writeFileSync(join(dir, 'globals.xml'), '<globals><fonts><builtin name="u8g2_font_6x10_tr" /></fonts></globals>\n');
  writeFileSync(join(dir, 'screens', 'screen_main.xml'), ['<screen name="main"><view>', ...elements, '</view></screen>'].join('\n'));
}

beforeAll(() => {
  cwd = makeTempDir('manual-links');
  writeProject('clean', []);
  // Two bindings to nothing, a style that is not there, and a font that is a near miss.
  writeProject('board', [
    '<u8g2gl_label name="a" x="0" y="0" width="60" height="10" font="u8g2_font_6x10_tr" bind_text="speed" />',
    '<u8g2gl_label name="b" x="0" y="12" width="60" height="10" font="u8g2_font_6x10_tr" bind_text="heading" />',
    '<u8g2gl_label name="c" x="0" y="24" width="60" height="10" font="u8g2_font_6x10_tr" style="body" />',
    '<u8g2gl_label name="d" x="0" y="36" width="60" height="10" font="u8g2_font_6x10_t" />',
  ]);
});

afterAll(removeTempDirs);

// cli
// Runs the built CLI beside the project and returns what it printed.
function cli(args: readonly string[]): string {
  const run = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return run.stdout + run.stderr;
}

describe('--json', () => {
  it.each([
    [['validate', 'board'], ['unknown_subject', 'unknown_subject', 'unknown_style', 'unknown_font']],
    [['generate', 'board'], ['unknown_subject', 'unknown_subject', 'unknown_style', 'unknown_font']],
    [['generate', 'clean', '--target', 'other'], ['unknown_target']],
    [['validate', 'nowhere'], ['missing_file']],
    [['generate', 'nowhere'], ['missing_file']],
    [['validate', 'board', '--nonsense'], ['usage']],
    [['generate', 'board', '--nonsense'], ['usage']],
    [['init', 'board'], ['project_exists']],
    [['init', 'my sketch', '--arduino'], ['invalid_sketch_name']],
    [['init', 'new', '--nonsense'], ['usage']],
    [['display', 'U8G2_NO_SUCH_DISPLAY'], ['unknown_display']],
    [['find', '--compare', 'U8G2_NO_SUCH_DISPLAY', SETUP], ['unknown_display']],
    [['nonsense'], ['usage']],
  ])('%j gives every diagnostic its address', (args, anchors) => {
    const { diagnostics } = JSON.parse(cli([...args, '--json'])) as { diagnostics: { code: string; help?: string }[] };
    expect(diagnostics.map((diagnostic) => diagnostic.help).sort()).toEqual(
      anchors.map((anchor) => `https://u8g2gl.com/help#${anchor}`).sort(),
    );
  });
});

describe('the terminal', () => {
  it.each(['validate', 'generate'])('%s says each address once, and none beside a suggestion', (command) => {
    const shown = cli([command, 'board']);
    expect(shown).toContain("= did you mean 'u8g2_font_6x10_tr'?");
    expect(shown.split('\n').filter((line) => line.includes('= more:')).map((line) => line.trim())).toEqual([
      '= more: https://u8g2gl.com/help#unknown_subject',
      '= more: https://u8g2gl.com/help#unknown_style',
    ]);
  });

  it('a usage error has no address', () => {
    expect(cli(['validate', 'board', '--nonsense'])).not.toContain('u8g2gl.com/help');
  });
});
