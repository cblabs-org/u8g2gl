/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/install-test-browsers.test.mjs
 * Purpose: Proves scripts/install-test-browsers.sh tries again, on the other
 *          package server, when the packages time out, and fails when no try works.
 * Description: Runs the script with stand-ins for sudo, timeout and Playwright
 *              that record their arguments, so nothing is installed. It also
 *              holds ci.yml to it: every job has a time limit, and no job
 *              installs Playwright's browsers any other way.
 *              Usage: node --test scripts/install-test-browsers.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// run
// The script with `failures` tries at the packages timing out first.
function run(failures, args = ['chromium', 'webkit']) {
  mkdirSync(join(root, 'tmp'), { recursive: true });
  const dir = mkdtempSync(join(root, 'tmp', 'browsers-'));
  try {
    const bin = join(dir, 'bin');
    const log = join(dir, 'log');
    mkdirSync(bin);
    writeFileSync(log, '');
    const standIn = (name, body) => {
      writeFileSync(join(bin, name), `#!/bin/bash\n${body}\n`);
      chmodSync(join(bin, name), 0o755);
    };
    // `sudo env PATH=… timeout …` reaches the timeout stand-in; anything else is recorded only.
    standIn('sudo', `if [ "$1" = env ]; then shift 2; exec "$@"; fi; echo "sudo $*" >> '${log}'`);
    standIn(
      'timeout',
      `shift; echo "limit $1 $(basename "$2") \${*:3}" >> '${log}'\n` +
        `if [ "$3" = install-deps ] && [ "$(grep -c install-deps '${log}')" -le ${failures} ]; then exit 124; fi`,
    );
    const { status, stdout } = spawnSync('bash', [join(root, 'scripts/install-test-browsers.sh'), ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    });
    return { status, stdout, log: readFileSync(log, 'utf8').trim().split('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('one try when the packages install', () => {
  const { status, log } = run(0);
  assert.equal(status, 0);
  assert.deepEqual(log, ['limit 180 playwright install-deps chromium webkit', 'limit 180 playwright install chromium webkit']);
});

test('a slow first try is followed by one on the other server', () => {
  const { status, stdout, log } = run(1);
  assert.equal(status, 0);
  assert.match(stdout, /::warning::.*archive\.ubuntu\.com/);
  assert.equal(log.filter((line) => line.includes('install-deps')).length, 2);
  assert.ok(log.includes('sudo dpkg --configure -a'));
  assert.equal(log.at(-1), 'limit 180 playwright install chromium webkit');
});

test('three failed tries fail the step, and no browser is installed', () => {
  const { status, stdout, log } = run(3);
  assert.equal(status, 1);
  assert.match(stdout, /::error::/);
  assert.ok(!log.some((line) => / install /.test(line)));
});

test('naming no browser is a usage error', () => {
  assert.equal(run(0, []).status, 2);
});

test('ci.yml: every job has a time limit, and installs browsers only through the script', () => {
  const yaml = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const jobs = yaml.slice(yaml.indexOf('\njobs:\n')).split(/\n(?=  [a-z0-9-]+:\n)/).slice(1);
  assert.ok(jobs.length > 10);
  for (const job of jobs) {
    assert.match(job, /\n    timeout-minutes: \d+\n/, `${job.split('\n')[0].trim()} has no timeout-minutes`);
  }
  assert.doesNotMatch(yaml, /playwright install/);
});
