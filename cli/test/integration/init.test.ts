/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/init.test.ts
 * Purpose: The first-run journey through the built CLI, as an author types it:
 *          `init`, then `validate` and `generate` on what it wrote, with and
 *          without `--display`. What each command prints is the contract
 *          here, because it is what tells the author what to do next.
 * Description: Runs dist/node/cli.js in a child process against folders under
 *              cli/tmp/. In-process coverage of init's files and refusals is
 *              test/node/init-command.test.ts.
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

const CLI = resolve(__dirname, '../../dist/node/cli.js');
const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

afterAll(removeTempDirs);

// cli
// Runs the built CLI in `cwd`.
function cli(args: readonly string[], cwd: string): { code: number; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { code: run.status ?? -1, stdout: run.stdout, stderr: run.stderr };
}

describe('u8g2gl init, then validate and generate', () => {
  it('is listed by --help', () => {
    const help = cli(['--help'], makeTempDir('init-cli'));
    expect(help.stdout).toContain('  init       Start a new project');
    expect(help.stdout).toContain('u8g2gl init [dir]');
  });

  it('with --display: validate is clean and generate builds', () => {
    const cwd = makeTempDir('init-cli');
    const init = cli(['init', 'board', '--display', SETUP], cwd);
    expect(init.code).toBe(0);
    expect(init.stdout).toContain('Next: u8g2gl design board');

    const validate = cli(['validate', 'board'], cwd);
    expect(validate.code).toBe(0);
    expect(validate.stdout).toBe(
      `Geometry checked against target 'main' (${SETUP}, 128x64); 'generate --target' checks the target it builds.\n` +
        'Validation passed: 0 errors, 0 warnings.\n',
    );

    const generate = cli(['generate', 'board', '--json'], cwd);
    expect(generate.code).toBe(0);
    const parsed = JSON.parse(generate.stdout) as { files: { path: string }[]; errors: number; warnings: number };
    expect(parsed.errors).toBe(0);
    expect(parsed.warnings).toBe(0);
    expect(parsed.files.map((f) => f.path)).toContain('ui.hpp');
  });

  it('without: validate warns once and passes, generate refuses and writes nothing', () => {
    const cwd = makeTempDir('init-cli');
    const init = cli(['init', 'board'], cwd);
    expect(init.code).toBe(0);
    expect(init.stdout).toContain("Target 'main' has no display yet: choose one in the designer's display picker.");

    const validate = cli(['validate', 'board'], cwd);
    expect(validate.code).toBe(0);
    expect(validate.stdout).toBe(
      'warning: u8g2gl.xml:4:9\n' +
        "   Target 'main' has no display yet: choose one in the designer's display picker, or write <display setup=\"U8G2_…\" /> inside the <target>.\n" +
        '   |\n' +
        ' 4 |         <target name="main" />\n' +
        '   |         ^^^^^^^\n' +
        '   = more: https://u8g2gl.com/help#target_no_display\n' +
        '\n' +
        "Target 'main' has no display yet: geometry bounds were not checked.\n" +
        'Validation passed: 0 errors, 1 warning(s).\n',
    );

    const json = JSON.parse(cli(['validate', 'board', '--json'], cwd).stdout) as { diagnostics: { code: string; severity: string }[]; errors: number; warnings: number };
    expect(json.errors).toBe(0);
    expect(json.diagnostics.map((d) => [d.code, d.severity])).toEqual([['U8G2GL_TARGET_NO_DISPLAY', 'warning']]);

    const generate = cli(['generate', 'board'], cwd);
    expect(generate.code).toBe(1);
    expect(generate.stderr).toContain(
      "error: u8g2gl.xml:4:9\n   'generate' needs a display. Target 'main' has no display yet: choose one in the designer's display picker, or write <display setup=\"U8G2_…\" /> inside the <target>.\n",
    );
    expect(generate.stderr).toContain('Generation refused: 1 error(s), 0 warning(s). Nothing was written.');
    expect(existsSync(join(cwd, 'board', 'generated'))).toBe(false);
  });

  it('a usage error is exit 2, JSON under --json', () => {
    const cwd = makeTempDir('init-cli');
    const bad = cli(['init', '--json', '--colour'], cwd);
    expect(bad.code).toBe(2);
    expect(JSON.parse(bad.stdout)).toMatchObject({ files: [], errors: 1, diagnostics: [{ code: 'U8G2GL_USAGE', message: "Unknown option '--colour' for init." }] });
  });
});

describe('a sketch layout\'s project is found in src/u8g2gl/', () => {
  it('validate, from the sketch folder, uses src/u8g2gl/ and says so in one line on stderr', () => {
    const cwd = makeTempDir('init-cli');
    expect(cli(['init', 'Board', '--arduino', '--display', SETUP], cwd).code).toBe(0);
    const validate = cli(['validate', '--json'], join(cwd, 'Board'));
    expect(validate.code).toBe(0);
    expect(validate.stderr).toBe('Using the U8G2GL project in src/u8g2gl/ (there is no u8g2gl.xml here).\n');
    // stdout stays one JSON object.
    expect((JSON.parse(validate.stdout) as { errors: number }).errors).toBe(0);
  });

  it('generate writes into src/u8g2gl/generated/', () => {
    const cwd = makeTempDir('init-cli');
    cli(['init', 'board', '--platformio', '--display', SETUP], cwd);
    expect(cli(['generate'], join(cwd, 'board')).code).toBe(0);
    expect(existsSync(join(cwd, 'board', 'src', 'u8g2gl', 'generated', 'ui.hpp'))).toBe(true);
  });

  it.each(['--arduino', '--platformio'])('%s: validate and generate take the folder init was given', (layout) => {
    const cwd = makeTempDir('init-cli');
    expect(cli(['init', 'Board', layout, '--display', SETUP], cwd).code).toBe(0);
    const note = 'Using the U8G2GL project in Board/src/u8g2gl/ (there is no u8g2gl.xml in Board).\n';
    for (const typed of ['Board', 'Board/']) {
      const validate = cli(['validate', typed, '--json'], cwd);
      expect(validate.stderr).toBe(note);
      expect(validate.code).toBe(0);
      expect(JSON.parse(validate.stdout)).toMatchObject({ errors: 0 });
    }

    const generate = cli(['generate', 'Board', '--json'], cwd);
    expect(generate.stderr).toBe(note);
    expect(generate.code).toBe(0);
    expect(JSON.parse(generate.stdout)).toMatchObject({ errors: 0 });
    expect(existsSync(join(cwd, 'Board', 'src', 'u8g2gl', 'generated', 'ui.hpp'))).toBe(true);
  });

  it('a named folder with neither, or a missing one, is refused by the name typed', () => {
    const cwd = makeTempDir('init-cli');
    mkdirSync(join(cwd, 'empty'));
    for (const command of ['validate', 'generate']) {
      const empty = cli([command, 'empty'], cwd);
      expect(empty.code).toBe(1);
      expect(empty.stderr).toMatch(/'u8g2gl\.xml' not found in: .*empty\n$/);
      const missing = cli([command, 'missing'], cwd);
      expect(missing.code).toBe(1);
      expect(missing.stderr).toBe('Error: Path does not exist: missing\n');
    }
  });

  it('a named file, and a named folder with its own u8g2gl.xml, are used as typed, with no line', () => {
    const cwd = makeTempDir('init-cli');
    cli(['init', 'p', '--display', SETUP], cwd);
    cli(['init', 'other', '--display', SETUP], cwd);
    cpSync(join(cwd, 'other'), join(cwd, 'p', 'src', 'u8g2gl'), { recursive: true });
    for (const typed of ['p', 'p/u8g2gl.xml']) {
      const validate = cli(['validate', typed], cwd);
      expect(validate.stderr).toBe('');
      expect(validate.code).toBe(0);
    }
    expect(cli(['generate', 'p'], cwd).stdout).toContain('in p/generated for target');
  });

  it('a folder with its own u8g2gl.xml is the project, with no line', () => {
    const cwd = makeTempDir('init-cli');
    cli(['init', 'p', '--display', SETUP], cwd);
    const validate = cli(['validate'], join(cwd, 'p'));
    expect(validate.code).toBe(0);
    expect(validate.stderr).toBe('');
  });

  it('--arduino and --platformio together are a usage error', () => {
    const cwd = makeTempDir('init-cli');
    const both = cli(['init', 'b', '--arduino', '--platformio'], cwd);
    expect(both.code).toBe(2);
    expect(both.stderr).toContain('--arduino and --platformio cannot be used together');
    expect(existsSync(join(cwd, 'b'))).toBe(false);
  });
});
