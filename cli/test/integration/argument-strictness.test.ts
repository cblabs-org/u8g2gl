/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/argument-strictness.test.ts
 * Purpose: Holds `find`, `validate` and `catalogue` to the rule `generate` and
 *          `display` already keep: a command line the command cannot read is
 *          refused, never quietly half-obeyed. Each case here was a real
 *          mistake the CLI ignored before CLI 0.45.3 (found writing
 *          docs/reference/cli.md, D-1 WO1).
 * Description: Runs the built CLI (dist/node/cli.js, which vitest's global
 *              setup builds) in a child process. A usage error exits 2, with
 *              two lines on stderr and nothing on stdout, or under --json one
 *              U8G2GL_USAGE diagnostic on stdout. An unknown setup given to
 *              `find --compare` is a display not found, exit 1, as `display`
 *              refuses one.
 */

import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const cliPath = resolve(__dirname, '../../dist/node/cli.js');
const validProjectDir = resolve(__dirname, 'fixtures/valid-project');

/** One CLI run's exit status and both streams. */
interface ExecResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the built CLI with `args`. */
function run(args: readonly string[]): Promise<ExecResult> {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [cliPath, ...args],
      { env: { ...process.env, NO_COLOR: '1' }, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        done({ code: error && typeof error.code === 'number' ? error.code : 0, stdout: stdout.toString(), stderr: stderr.toString() });
      },
    );
  });
}

/** A usage error's JSON diagnostic, as every command prints it under --json. */
interface UsageJson {
  readonly diagnostics: readonly { readonly code: string; readonly message: string }[];
  readonly errors: number;
}

// expectUsageError
// The command line is refused both ways: in prose (exit 2, stderr only) and
// under --json (exit 2, one U8G2GL_USAGE diagnostic whose message contains
// `fragment`).
async function expectUsageError(args: readonly string[], fragment: string): Promise<void> {
  const text = await run(args);
  expect({ code: text.code, stdout: text.stdout }).toEqual({ code: 2, stdout: '' });
  expect(text.stderr).toContain(fragment);

  const json = await run([...args, '--json']);
  expect(json.code).toBe(2);
  expect(json.stderr).toBe('');
  const parsed = JSON.parse(json.stdout) as UsageJson;
  expect(parsed.errors).toBe(1);
  expect(parsed.diagnostics).toHaveLength(1);
  expect(parsed.diagnostics[0]?.code).toBe('U8G2GL_USAGE');
  expect(parsed.diagnostics[0]).not.toHaveProperty('file');
  expect(parsed.diagnostics[0]?.message).toContain(fragment);
}

const SSD1306 = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const SH1106 = 'U8G2_SH1106_128X64_NONAME_F_HW_I2C';

describe('find refuses a command line it cannot read', () => {
  it('an unknown option', async () => {
    await expectUsageError(['find', '--colour', 'mono'], 'Unknown option for find: --colour');
  });

  it('a --bus that is not i2c, spi or parallel', async () => {
    await expectUsageError(['find', '--bus', 'foo'], "--bus 'foo'");
  });

  it('an unreadable --fits', async () => {
    await expectUsageError(['find', '--fits', 'lots'], "--fits 'lots'");
  });

  it('a number option that is not a positive whole number', async () => {
    await expectUsageError(['find', '--min-width', 'wide'], "--min-width 'wide'");
    await expectUsageError(['find', '--height', '0'], "--height '0'");
  });

  it('a constraint with no value, at the end of the line or before another option', async () => {
    await expectUsageError(['find', '--height'], '--height requires a value');
    await expectUsageError(['find', '--height', '--bus', 'spi'], '--height requires a value');
  });

  it('--compare mixed with constraints', async () => {
    await expectUsageError(['find', '--compare', SSD1306, SH1106, '--height', '64'], '--compare');
  });

  it('a constraint with a free-text query beside it', async () => {
    await expectUsageError(['find', 'SSD1306', '--height', '64'], 'SSD1306');
  });

  it('no query, without dumping the help on stdout', async () => {
    await expectUsageError(['find'], 'find needs a query');
  });

  it('--compare with fewer than two setups', async () => {
    await expectUsageError(['find', '--compare', SSD1306], 'at least two setup names');
  });
});

describe('find --compare refuses an unknown setup, as display does', () => {
  it('exits 1 naming it, with the nearest names, and compares nothing', async () => {
    const res = await run(['find', '--compare', SSD1306, 'NOPE']);
    expect(res.code).toBe(1);
    expect(res.stdout).toBe('');
    expect(res.stderr).toContain("Unknown display setup 'NOPE'");
    expect(res.stderr).not.toContain('identical');
  });

  it('under --json: no records, one U8G2GL_UNKNOWN_DISPLAY per unknown setup', async () => {
    const res = await run(['find', '--compare', SSD1306, 'NOPE', 'U8G2_SSD1306_128X64_NONAM_F_HW_I2C', '--json']);
    expect(res.code).toBe(1);
    const parsed = JSON.parse(res.stdout) as {
      notFound: string[];
      diagnostics: { code: string; suggestions?: string[] }[];
      errors: number;
    };
    expect(parsed.notFound).toEqual(['NOPE', 'U8G2_SSD1306_128X64_NONAM_F_HW_I2C']);
    expect(parsed).not.toHaveProperty('records');
    expect(parsed.errors).toBe(2);
    expect(parsed.diagnostics.map((d) => d.code)).toEqual(['U8G2GL_UNKNOWN_DISPLAY', 'U8G2GL_UNKNOWN_DISPLAY']);
    expect(parsed.diagnostics[1]?.suggestions).toContain(SSD1306);
  });

  it('still compares two known setups, printing both names in full', async () => {
    const res = await run(['find', '--compare', SSD1306, SH1106]);
    expect(res.code).toBe(0);
    expect(res.stdout).toContain(SSD1306);
    expect(res.stdout).toContain(SH1106);
  });
});

describe('find still runs every valid search', () => {
  it('constraints, in any order, with --fits as a size', async () => {
    const res = await run(['find', '--fits', '520kb', '--bus', 'SPI', '--height', '64', '--json']);
    expect(res.code).toBe(0);
    const { displays } = JSON.parse(res.stdout) as { displays: { height: number; bus: { family: string } }[] };
    expect(displays.length).toBeGreaterThan(0);
    expect(displays.every((d) => d.height === 64 && d.bus.family === 'spi')).toBe(true);
  });

  it('a query in several words', async () => {
    const res = await run(['find', 'SSD1306', '128x64', 'i2c', '--json']);
    expect(res.code).toBe(0);
    expect((JSON.parse(res.stdout) as { displays: unknown[] }).displays.length).toBeGreaterThan(0);
  });
});

describe('validate refuses an unknown option or a second path', () => {
  it('a misspelt --fix-names', async () => {
    await expectUsageError(['validate', validProjectDir, '--fixnames'], 'Unknown option for validate: --fixnames');
  });

  it('two paths', async () => {
    await expectUsageError(['validate', validProjectDir, validProjectDir], 'validate takes one path');
  });

  it('still accepts a global option before the path', async () => {
    const res = await run(['validate', '--json', validProjectDir]);
    expect(res.code).toBe(0);
  });
});

describe('catalogue refuses arguments', () => {
  it('any argument at all', async () => {
    await expectUsageError(['catalogue', 'SSD1306'], 'catalogue takes no arguments');
    await expectUsageError(['catalogue', '--bus', 'spi'], 'catalogue takes no arguments');
  });
});
