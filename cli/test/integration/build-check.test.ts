/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/build-check.test.ts
 * Purpose: Holds that a CLI built from another version of its checkout refuses
 *          to work. One did not: after a pull it generated the old code and the
 *          old runtime floor under the new version, and nothing said so.
 * Description: The real built CLI, copied into a throwaway directory laid out
 *              as a checkout or as an installed package, with one version moved
 *              at a time. The copies are run, so what is tested is what a user
 *              sees: exit status, stdout and stderr.
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const CLI_ROOT = resolve(__dirname, '../..');
const FIXTURE = resolve(CLI_ROOT, 'test/fixtures/status-bar-project');
const STAMP = 'data/runtime-version.json';
const VERSION = (JSON.parse(readFileSync(join(CLI_ROOT, 'package.json'), 'utf8')) as { version: string }).version;

let root: string;

beforeAll(() => {
  mkdirSync(join(CLI_ROOT, 'tmp'), { recursive: true });
  root = mkdtempSync(join(CLI_ROOT, 'tmp/build-check-'));
  cpSync(join(CLI_ROOT, 'dist'), join(root, 'dist'), { recursive: true });
});

// Each test starts from a checkout whose build matches.
beforeEach(() => {
  mkdirSync(join(root, 'src/data'), { recursive: true });
  cpSync(join(CLI_ROOT, 'package.json'), join(root, 'package.json'));
  cpSync(join(CLI_ROOT, 'src', STAMP), join(root, 'src', STAMP));
  cpSync(join(CLI_ROOT, 'src', STAMP), join(root, 'dist', STAMP));
  writeFileSync(join(root, 'dist/build-record.json'), JSON.stringify({ version: VERSION }));
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Runs the copied CLI. */
function run(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(root, 'dist/node/cli.js'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { status, stdout, stderr };
}

/** The ways a build can be out of date, each with what the message must say. */
const STALE = [
  {
    what: 'an old runtime stamp',
    make: () => writeFileSync(join(root, 'dist', STAMP), '{ "major": 0, "minor": 1, "patch": 2 }'),
    says: 'runtime 0.1.2;',
  },
  {
    what: 'an old CLI version',
    make: () => writeFileSync(join(root, 'dist/build-record.json'), '{ "version": "0.1.0" }'),
    says: 'It was built from CLI 0.1.0 ',
  },
  {
    what: 'no record, as every build before the check has',
    make: () => rmSync(join(root, 'dist/build-record.json')),
    says: 'It was built from CLI (not recorded) ',
  },
];

describe('a CLI run from a source checkout', () => {
  it('works, and says nothing, when its build matches', () => {
    expect(run('validate', FIXTURE)).toMatchObject({ status: 0, stderr: '' });
    expect(run('--version')).toEqual({ status: 0, stdout: `${VERSION}\n`, stderr: '' });
  });

  it.each(STALE)('refuses with $what, and says how to rebuild', ({ make, says }) => {
    make();
    const out = join(root, 'out');
    const result = run('generate', FIXTURE, '--out', out);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/^Error: this build of u8g2gl is out of date\./);
    expect(result.stderr).toContain(says);
    expect(result.stderr).toContain(`Run 'npm run build' in '`);
    expect(readdirSync(root)).not.toContain('out');
    for (const args of [['validate', FIXTURE], ['find', 'ssd1306'], ['catalogue']]) {
      expect(run(...args).status, args[0]).toBe(1);
    }
  });

  it.each(STALE)('still answers --help and --version with $what', ({ make }) => {
    make();
    expect(run('--help')).toMatchObject({ status: 0, stderr: '' });
    const version = run('--version');
    expect(version).toMatchObject({ status: 0, stdout: `${VERSION}\n` });
    expect(version.stderr).toMatch(/^Warning: this build of u8g2gl is out of date\./);
  });

  it('keeps stdout JSON under --json', () => {
    STALE[1]!.make();
    const result = run('validate', FIXTURE, '--json');
    expect(result).toMatchObject({ status: 1, stderr: '' });
    expect(JSON.parse(result.stdout)).toMatchObject({ errors: 1, diagnostics: [{ code: 'U8G2GL_BROKEN_INSTALL', message: expect.stringContaining('out of date') as string }] });
  });
});

describe('an installed CLI', () => {
  it.each(STALE)('is never checked, even with $what', ({ make }) => {
    make();
    rmSync(join(root, 'src'), { recursive: true });
    expect(run('validate', FIXTURE)).toMatchObject({ status: 0, stderr: '' });
    expect(run('--version')).toMatchObject({ status: 0, stderr: '' });
  });
});
