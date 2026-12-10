/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/with-toolchain.test.mjs
 * Purpose: Proves scripts/with-toolchain.mjs runs a command in the environment
 *          of exactly the toolchain `u8g2gl toolchain` selects, and refuses
 *          with the CLI's own words when there is none, so the repository's
 *          builds and the CLI can never disagree about which Emscripten is in
 *          use. Nothing here touches a real Emscripten or the user's cache.
 * Description: Each case runs the script as a command with HOME pointed at a
 *              throwaway home under tmp/with-toolchain-test/, holding either
 *              nothing or a fake managed install (stand-in drivers, a version
 *              file and the completion marker, laid out by the built CLI's own
 *              managedLayout()). The command is Node printing its environment,
 *              and each case compares the script's answer with the built CLI's
 *              `toolchain path --json` in the same environment. Needs the CLI
 *              built (cd cli && npm run build).
 *              Usage: node --test scripts/with-toolchain.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CLI_DIST, selectToolchain } from './with-toolchain.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'with-toolchain.mjs');
const CLI = join(CLI_DIST, 'cli.js');
const WORK = join(REPO_ROOT, 'tmp', 'with-toolchain-test');
/** A Node command that prints the environment variables the cases inspect. */
const PRINT_ENV = [process.execPath, '-e', 'console.log(JSON.stringify({ PATH: process.env.PATH, EMSDK: process.env.EMSDK ?? null }))'];

const paths = await import(pathToFileURL(join(CLI_DIST, 'toolchain', 'toolchain-paths.js')).href);

let caseNumber = 0;

// freshHome
// An empty home directory, and the environment that makes the CLI and the
// script use it: no emsdk variables, no U8G2GL_TOOLCHAIN, and PATH reduced to
// the system directories plus any extra given first.
//   extraPath — directories to put first on PATH
function freshHome(extraPath = []) {
  const home = join(WORK, `home-${++caseNumber}`);
  mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CACHE_HOME: join(home, '.cache'), LOCALAPPDATA: join(home, 'AppData', 'Local') };
  for (const name of ['EMSDK', 'EM_CONFIG', 'EMSDK_NODE', 'EMSDK_PYTHON', 'EM_CACHE', 'U8G2GL_TOOLCHAIN']) {
    delete env[name];
  }
  env.PATH = [...extraPath, '/usr/bin', '/bin'].join(':');
  return { home, env };
}

// fakeEmscripten
// Stand-in em++ and emcc, with the version file real Emscripten ships beside them.
//   dir — the emscripten directory to create
function fakeEmscripten(dir, version) {
  mkdirSync(dir, { recursive: true });
  for (const driver of ['em++', 'emcc']) {
    writeFileSync(join(dir, driver), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  }
  writeFileSync(join(dir, 'emscripten-version.txt'), `"${version}"\n`);
  return dir;
}

// fakeManagedInstall
// A complete managed install in a home's cache, where the CLI looks for it.
//   env — the case's environment
function fakeManagedInstall(env) {
  const layout = paths.managedLayout(paths.toolchainCacheRoot(process.platform, env, env.HOME), process.platform);
  fakeEmscripten(layout.emscriptenDir, paths.EMSCRIPTEN_VERSION);
  writeFileSync(layout.marker, '{}\n');
  return layout;
}

// run
// A command to completion in an environment, as text.
function run(command, args, env) {
  return spawnSync(command, args, { env, encoding: 'utf8' });
}

// cliPath
// What the built CLI's `toolchain path --json` says in an environment.
function cliPath(env) {
  return JSON.parse(run(process.execPath, [CLI, 'toolchain', 'path', '--json'], env).stdout);
}

describe('with-toolchain.mjs', { skip: process.platform === 'win32' ? 'POSIX stand-in drivers' : false }, () => {
  before(() => {
    rmSync(WORK, { recursive: true, force: true });
    mkdirSync(WORK, { recursive: true });
  });
  after(() => rmSync(WORK, { recursive: true, force: true }));

  test('runs the command in the managed install\'s environment, as toolchain path selects it', () => {
    const { env } = freshHome();
    const layout = fakeManagedInstall(env);
    const result = run(process.execPath, [SCRIPT, ...PRINT_ENV], env);
    assert.equal(result.status, 0, result.stderr);
    const seen = JSON.parse(result.stdout);
    assert.equal(seen.EMSDK, layout.root);
    assert.ok(seen.PATH.startsWith(`${layout.root}:${layout.emscriptenDir}:`), seen.PATH);
    assert.deepEqual(cliPath(env), { source: 'managed', version: paths.EMSCRIPTEN_VERSION, emxx: layout.emxx, envScript: layout.envScript });
  });

  test('passes the command\'s exit code through', () => {
    const { env } = freshHome();
    fakeManagedInstall(env);
    assert.equal(run(process.execPath, [SCRIPT, process.execPath, '-e', 'process.exit(3)'], env).status, 3);
  });

  test('ignores a pinned em++ on PATH that nobody asked for, and uses it when U8G2GL_TOOLCHAIN=path asks', () => {
    const onPath = fakeEmscripten(join(WORK, `path-${++caseNumber}`, 'emscripten'), paths.EMSCRIPTEN_VERSION);
    const { env } = freshHome([onPath]);
    const layout = fakeManagedInstall(env);
    assert.equal(JSON.parse(run(process.execPath, [SCRIPT, ...PRINT_ENV], env).stdout).EMSDK, layout.root);

    const asked = { ...env, U8G2GL_TOOLCHAIN: 'path' };
    const result = run(process.execPath, [SCRIPT, ...PRINT_ENV], asked);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { PATH: asked.PATH, EMSDK: null });
    assert.equal(cliPath(asked).source, 'path');
  });

  test('with no toolchain, exits 1 with the CLI\'s own message and runs nothing', () => {
    const onPath = fakeEmscripten(join(WORK, `path-${++caseNumber}`, 'emscripten'), paths.EMSCRIPTEN_VERSION);
    const { env } = freshHome([onPath]);
    const marker = join(WORK, `ran-${caseNumber}`);
    const result = run(process.execPath, [SCRIPT, process.execPath, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)}, '')`], env);
    assert.equal(result.status, 1);
    const cli = run(process.execPath, [CLI, 'toolchain', 'path'], env);
    assert.equal(result.stderr, cli.stderr.replace(/^u8g2gl toolchain path: /, 'with-toolchain: '));
    assert.match(result.stderr, /Run 'u8g2gl toolchain install', or use the em\+\+ 5\.0\.3 already on PATH/);
    assert.equal(existsSync(marker), false, 'the command ran');
  });

  test('refuses an unknown U8G2GL_TOOLCHAIN with the CLI\'s refusal', () => {
    const { env } = freshHome();
    fakeManagedInstall(env);
    const result = run(process.execPath, [SCRIPT, ...PRINT_ENV], { ...env, U8G2GL_TOOLCHAIN: 'emsdk' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^with-toolchain: U8G2GL_TOOLCHAIN='emsdk' is not a toolchain: use 'managed' .* or 'path'/);
  });

  test('says so when the CLI is not built', async () => {
    const selection = await selectToolchain({ cliDist: join(WORK, 'no-dist') });
    assert.match(selection.error, /^the CLI is not built .*'npm ci && npm run build' in cli\//);
  });

  test('prints usage and exits 2 with no command', () => {
    const result = run(process.execPath, [SCRIPT], freshHome().env);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /^Usage: node scripts\/with-toolchain\.mjs <command>/);
  });
});
