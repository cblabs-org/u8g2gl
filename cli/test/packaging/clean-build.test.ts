/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/packaging/clean-build.test.ts
 * Purpose: Protects the rule that `npm run build` starts from an empty dist/, so
 *          a file whose source was removed can never be shipped stale, and
 *          ends with commands that can be run.
 * Description: Runs scripts/clean-dist.mjs against a throwaway directory and
 *              checks that package.json's build script runs it before tsc;
 *              runs scripts/record-build.mjs in a throwaway package.
 */

import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const cliRoot = resolve(__dirname, '../..');
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('npm run build starts from an empty dist/', () => {
  it('cleans the named directory, nested stale files included', () => {
    mkdirSync(join(cliRoot, 'tmp'), { recursive: true });
    const dir = mkdtempSync(join(cliRoot, 'tmp/clean-dist-'));
    tempDirs.push(dir);
    mkdirSync(join(dir, 'data'), { recursive: true });
    writeFileSync(join(dir, 'data', 'stale.json'), '{}');

    execFileSync(process.execPath, [join(cliRoot, 'scripts/clean-dist.mjs'), dir]);

    expect(existsSync(dir)).toBe(false);
  });

  it('succeeds when the directory is already absent', () => {
    expect(() =>
      execFileSync(process.execPath, [join(cliRoot, 'scripts/clean-dist.mjs'), join(cliRoot, 'tmp/never-existed')]),
    ).not.toThrow();
  });

  it('is run by the build script before tsc, and the build is recorded after it', () => {
    const pkg = JSON.parse(readFileSync(join(cliRoot, 'package.json'), 'utf8')) as { scripts: Record<string, string> };

    expect(pkg.scripts['build']).toBe('node scripts/clean-dist.mjs && tsc && node scripts/record-build.mjs');
  });
});

describe('npm run build leaves the commands runnable', () => {
  it.skipIf(process.platform === 'win32')('gives each command in package.json permission to run', () => {
    mkdirSync(join(cliRoot, 'tmp'), { recursive: true });
    const dir = mkdtempSync(join(cliRoot, 'tmp/record-build-'));
    tempDirs.push(dir);
    const { bin } = JSON.parse(readFileSync(join(cliRoot, 'package.json'), 'utf8')) as { bin: Record<string, string> };
    cpSync(join(cliRoot, 'package.json'), join(dir, 'package.json'));
    cpSync(join(cliRoot, 'scripts/record-build.mjs'), join(dir, 'scripts/record-build.mjs'));
    // As tsc writes them: readable, not executable.
    for (const command of Object.values(bin)) {
      mkdirSync(join(dir, command, '..'), { recursive: true });
      writeFileSync(join(dir, command), '#!/usr/bin/env node\n');
      chmodSync(join(dir, command), 0o644);
    }

    execFileSync(process.execPath, [join(dir, 'scripts/record-build.mjs')]);

    expect(Object.keys(bin)).toContain('u8g2gl');
    for (const command of Object.values(bin)) expect(statSync(join(dir, command)).mode & 0o111, command).toBe(0o111);
  });
});
