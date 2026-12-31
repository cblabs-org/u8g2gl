/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/dev-source.test.mjs
 * Purpose: Tests of what hosting-dev.yml may build, and of what its deploy job
 *          takes from the build. The rules in the workflow are run or read from
 *          the file itself, so a change there is a change here.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readSource } from './dev-source.mjs';

const WORKFLOWS = new URL('../../.github/workflows/', import.meta.url);
const dev = readFileSync(new URL('hosting-dev.yml', WORKFLOWS), 'utf8');
const [build, deploy] = dev.split('\n  deploy:\n');

// chosen
// What the workflow's own first step makes of a `ref`: its outputs, or its failure.
function chosen(ref) {
  const script = /- name: What to build\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/.exec(build)[1].replace(/^ {10}/gm, '');
  const output = join(mkdtempSync(join(tmpdir(), 'u8g2gl-ref-')), 'output');
  writeFileSync(output, '');
  const { status } = spawnSync('bash', ['-e', '-c', script], { env: { PATH: process.env.PATH, REF: ref, GITHUB_SHA: 'a'.repeat(40), GITHUB_OUTPUT: output } });
  return status === 0 ? readFileSync(output, 'utf8').trim().split('\n') : 'refused';
}

test('main is built unless a patch branch or a release tag is asked for, and nothing else is', () => {
  assert.deepEqual(chosen(''), [`ref=${'a'.repeat(40)}`, 'chosen=false']);
  assert.deepEqual(chosen('patch/1.1'), ['ref=refs/heads/patch/1.1', 'chosen=true']);
  assert.deepEqual(chosen('cli-v1.1.1'), ['ref=refs/tags/cli-v1.1.1', 'chosen=true']);
  assert.deepEqual(chosen('cli-v1.1.1-beta.2'), ['ref=refs/tags/cli-v1.1.1-beta.2', 'chosen=true']);
  for (const ref of ['next', 'phase-2', 'patch/', 'patch/1.1/x', 'refs/pull/1/merge', 'runtime-v1.0.0', 'patch/1.1; id', 'patch/1.1\nchosen=false', ' ']) assert.equal(chosen(ref), 'refused', ref);
});

test('only the build job, which holds no credentials, sees the chosen ref', () => {
  assert.match(build, /ref: \$\{\{ steps\.source\.outputs\.ref \}\}/);
  assert.doesNotMatch(build, /id-token|auth@/);
  assert.match(deploy, /id-token: write/);
  assert.doesNotMatch(deploy, /inputs\.ref|outputs\.ref|^ +ref:/m);
  assert.doesNotMatch(deploy, /cli\/package\.json|GITHUB_SHA/, 'the version and commit are the build\'s, not main\'s');
});

test("a chosen branch reads the shared cache and never writes it, and the trigger is still main's alone", () => {
  const caches = [...build.matchAll(/if: steps\.source\.outputs\.chosen == '(\w+)'\n +uses: (actions\/cache\S*)@/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(caches, [['false', 'actions/cache'], ['true', 'actions/cache/restore']]);
  assert.equal(build.match(/uses: actions\/cache/g).length, 2);
  assert.match(build, /push:\n {4}branches: \[main\]\n/);
  assert.match(build, /github\.ref == 'refs\/heads\/main'/);
});

test('CI runs on patch branches, and on pull requests into them', () => {
  const ci = readFileSync(new URL('ci.yml', WORKFLOWS), 'utf8');
  assert.equal(ci.match(/^ {4}branches: \[main, 'patch\/\*\*'\]$/gm).length, 2);
});

test('the deploy takes a version and a commit from the build, and nothing that is not one', () => {
  const inputs = (source, builds = ['1.1.2']) => {
    const dir = mkdtempSync(join(tmpdir(), 'u8g2gl-source-'));
    for (const name of builds) mkdirSync(join(dir, 'builds', name), { recursive: true });
    writeFileSync(join(dir, 'source.json'), JSON.stringify(source));
    return dir;
  };
  const good = { version: '1.1.2', commit: 'b'.repeat(40) };
  assert.deepEqual(readSource(inputs(good)), good);
  for (const version of ['1.1.2\nTOKEN=x', '1.1.2\n', '../1.1.2', '1.1', 7, undefined]) assert.throws(() => readSource(inputs({ ...good, version })), /not a committed version/);
  for (const commit of ['main', 'b'.repeat(8), `${'b'.repeat(40)}\n`, undefined]) assert.throws(() => readSource(inputs({ ...good, commit })), /not a full commit/);
  assert.throws(() => readSource(inputs(good, ['1.1.2', '9.9.9'])), /not 1\.1\.2 alone/);
  assert.throws(() => readSource(inputs(good, ['1.1.3'])), /not 1\.1\.2 alone/);
});
