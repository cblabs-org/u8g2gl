/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/ci-changes.test.mjs
 * Purpose: Proves scripts/ci-changes.mjs skips the heavy CI jobs only on a
 *          change that is documentation throughout, and runs them on anything
 *          else: a wrong `false` would let code merge untested, so every way
 *          to reach `true` has its own case.
 * Description: The classify() cases run over planted file lists in memory.
 *              The CLI cases run the script itself with no base, an all-zero
 *              base, an unknown commit and an empty diff, each writing to a
 *              temporary $GITHUB_OUTPUT under the repository's git-ignored
 *              tmp/, removed afterwards.
 *              Usage: node --test scripts/ci-changes.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from './ci-changes.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'ci-changes.mjs');

describe('classify', () => {
  test('documentation only is not code', () => {
    const files = ['docs/x.md', 'README.md', '.agents/a/b.md', 'ChangeLog', 'docs/tutorials/img/a.png'];
    const result = classify(files);
    assert.equal(result.code, false);
    assert.match(result.reason, /5 changed file/);
  });

  test('LICENSE and nested Markdown outside the code trees are documentation', () => {
    assert.equal(classify(['LICENSE', 'cli/README.md', 'designer/README.md']).code, false);
  });

  for (const codeFile of ['src/a.cpp', '.github/workflows/ci.yml', 'scripts/a.mjs', 'package.json', 'extern/u8g2']) {
    test(`one code file (${codeFile}) among documentation is code, and is named`, () => {
      const result = classify(['docs/x.md', codeFile, 'README.md']);
      assert.equal(result.code, true);
      assert.match(result.reason, new RegExp(codeFile.replace(/[.]/g, '\\.')));
    });
  }

  for (const markdown of ['src/core/notes.md', 'cli/src/data/a.md', 'test/scenarios/x/README.md', 'designer/e2e/scenarios/README.md']) {
    test(`Markdown under a code tree (${markdown}) is code`, () => {
      assert.equal(classify([markdown]).code, true);
    });
  }

  test('a ChangeLog or LICENSE not at the root is code', () => {
    assert.equal(classify(['cli/ChangeLog']).code, true);
    assert.equal(classify(['src/LICENSE']).code, true);
  });

  test('an empty list is code', () => {
    assert.equal(classify([]).code, true);
  });
});

describe('the script', () => {
  mkdirSync(join(REPO_ROOT, 'tmp'), { recursive: true });
  const scratch = mkdtempSync(join(REPO_ROOT, 'tmp', 'ci-changes-test-'));
  after(() => rmSync(scratch, { recursive: true, force: true }));

  /** Runs the script with the given arguments; returns its stdout and what it wrote to GITHUB_OUTPUT. */
  function run(name, args) {
    const outputFile = join(scratch, `${name}.txt`);
    const result = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: REPO_ROOT,
      env: { ...process.env, GITHUB_OUTPUT: outputFile },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return { stdout: result.stdout, output: readFileSync(outputFile, 'utf8') };
  }

  test('no base writes code=true', () => {
    const { stdout, output } = run('no-base', []);
    assert.equal(output, 'code=true\n');
    assert.match(stdout, /no base commit/);
  });

  test('an empty --base writes code=true', () => {
    assert.equal(run('empty-base', ['--base', '']).output, 'code=true\n');
  });

  test('an all-zero base writes code=true', () => {
    const { stdout, output } = run('zero-base', ['--base', '0'.repeat(40)]);
    assert.equal(output, 'code=true\n');
    assert.match(stdout, /all zeros/);
  });

  test('an unknown commit writes code=true', () => {
    const { stdout, output } = run('unknown-base', ['--base', 'deadbeef'.repeat(5)]);
    assert.equal(output, 'code=true\n');
    assert.match(stdout, /not a commit/);
  });

  test('a base equal to HEAD (nothing changed) writes code=true', () => {
    assert.equal(run('head-base', ['--base', 'HEAD']).output, 'code=true\n');
  });
});
