/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/bdfconv/toolchain.test.ts
 * Purpose: build-bdfconv chooses its Emscripten by the rule every U8G2GL build
 *          follows: the managed install by default, an em++ on PATH only when
 *          asked for, and never an emsdk named by `EMSDK` or `--emsdk`. The
 *          committed artefact's provenance records what the chosen emcc says
 *          it is, so a compiler at any other version is refused.
 * Description: Runs against the fake host, so no test compiles or downloads
 *              anything: the managed install and a copy on PATH are stand-in
 *              drivers in temp directories, and `emcc --version` answers what
 *              each test says. The artefact is never rebuilt here.
 */

import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { bdfconvEmccArgs, parseBdfconvArgs, selectBdfconvCompiler } from '../../src/node/build-bdfconv.js';
import type { ToolchainRequest } from '../../src/node/toolchain/detect-toolchain.js';
import { EMSCRIPTEN_VERSION, managedLayout } from '../../src/node/toolchain/toolchain-paths.js';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';
import { fakeEmscripten, fakeHost } from '../node/toolchain/fake-host.js';

afterEach(() => {
  removeTempDirs();
});

const MANAGED: ToolchainRequest = { choice: 'managed', from: 'default' };
const ASK_PATH: ToolchainRequest = { choice: 'path', from: 'flag' };
const EMCC_SAYS = `emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) ${EMSCRIPTEN_VERSION} (285c424dfa9e83b03cf8490c65ceadb7c45f28eb)\n`;

// managedInstall
// A complete managed install (stand-in drivers and the marker) under a fresh cache root.
function managedInstall(): { cache: string; layout: ReturnType<typeof managedLayout> } {
  const cache = makeTempDir('bdfconv-cache');
  const layout = managedLayout(cache, 'darwin');
  fakeEmscripten(layout.emscriptenDir, EMSCRIPTEN_VERSION);
  writeFileSync(layout.marker, '{}\n');
  return { cache, layout };
}

describe('parseBdfconvArgs', () => {
  it('asks for the managed install by default, and reads --toolchain, then U8G2GL_TOOLCHAIN', () => {
    expect(parseBdfconvArgs([], {})).toEqual({ check: false, request: MANAGED });
    expect(parseBdfconvArgs(['--check'], { U8G2GL_TOOLCHAIN: 'path' })).toEqual({ check: true, request: { choice: 'path', from: 'environment' } });
    expect(parseBdfconvArgs(['--toolchain', 'managed'], { U8G2GL_TOOLCHAIN: 'path' })).toEqual({ check: false, request: { choice: 'managed', from: 'flag' } });
    expect(parseBdfconvArgs(['--toolchain=path', '--u8g2-path', '/u8g2'], {})).toEqual({ u8g2Path: '/u8g2', check: false, request: ASK_PATH });
  });

  it('refuses --emsdk by name, an unknown option, a missing value and an unknown toolchain', () => {
    expect(parseBdfconvArgs(['--emsdk', '/somewhere/emsdk'], {})).toEqual({ error: expect.stringMatching(/^--emsdk is no longer accepted: .*U8G2GL's own Emscripten/) });
    expect(parseBdfconvArgs(['--emsdk=/somewhere/emsdk'], {})).toEqual({ error: expect.stringMatching(/^--emsdk is no longer accepted/) });
    expect(parseBdfconvArgs(['--fast'], {})).toEqual({ error: expect.stringMatching(/^Unknown option '--fast'/) });
    expect(parseBdfconvArgs(['--toolchain'], {})).toEqual({ error: '--toolchain needs a value.' });
    expect(parseBdfconvArgs([], { U8G2GL_TOOLCHAIN: 'emsdk' })).toEqual({ error: expect.stringMatching(/^U8G2GL_TOOLCHAIN='emsdk' is not a toolchain/) });
  });
});

describe('selectBdfconvCompiler', () => {
  it('uses the managed install by default, in its own environment, even with EMSDK and a pinned em++ on PATH', async () => {
    const { cache, layout } = managedInstall();
    const elsewhere = fakeEmscripten(join(makeTempDir('bdfconv-path'), 'upstream', 'emscripten'), EMSCRIPTEN_VERSION);
    const { host, runs } = fakeHost({ path: elsewhere, env: { EMSDK: join(elsewhere, '..', '..') }, emccVersionOutput: EMCC_SAYS });

    const compiler = await selectBdfconvCompiler(host, cache, MANAGED);

    expect(compiler).toEqual({
      source: 'managed',
      emcc: join(layout.emscriptenDir, 'emcc'),
      env: expect.objectContaining({ EMSDK: layout.root }) as unknown,
      version: EMSCRIPTEN_VERSION,
      commit: '285c424dfa9e83b03cf8490c65ceadb7c45f28eb',
    });
    // The version is asked of the managed emcc, in the managed environment.
    const asked = runs.find((run) => run.command.endsWith('emcc'));
    expect(asked?.command).toBe(join(layout.emscriptenDir, 'emcc'));
    expect(asked?.env?.['PATH']?.startsWith(`${layout.root}:`)).toBe(true);
  });

  it('uses an em++ on PATH only when asked for, and then its sibling emcc', async () => {
    const { cache } = managedInstall();
    const onPath = fakeEmscripten(join(makeTempDir('bdfconv-path'), 'emscripten'), EMSCRIPTEN_VERSION);
    const { host } = fakeHost({ path: onPath, emccVersionOutput: EMCC_SAYS });

    const compiler = await selectBdfconvCompiler(host, cache, ASK_PATH);

    expect('error' in compiler).toBe(false);
    expect(compiler).toMatchObject({ source: 'path', emcc: join(onPath, 'emcc') });
  });

  it('with no managed install selects nothing, whatever EMSDK and PATH hold, and says how to get one', async () => {
    const elsewhere = fakeEmscripten(join(makeTempDir('bdfconv-path'), 'upstream', 'emscripten'), EMSCRIPTEN_VERSION);
    const { host, runs } = fakeHost({ path: elsewhere, env: { EMSDK: join(elsewhere, '..', '..') }, emccVersionOutput: EMCC_SAYS });

    const compiler = await selectBdfconvCompiler(host, makeTempDir('bdfconv-cache'), MANAGED);

    expect(compiler).toEqual({ error: expect.stringMatching(/^no Emscripten 5\.0\.3: .*u8g2gl toolchain install/) });
    expect(runs.some((run) => run.command.endsWith('emcc'))).toBe(false);
  });

  it('refuses an emcc that reports another version, or none', async () => {
    const { cache } = managedInstall();
    const other = fakeHost({ emccVersionOutput: 'emcc (Emscripten gcc/clang-like replacement) 4.0.1 (abcdef0)\n' });
    expect(await selectBdfconvCompiler(other.host, cache, MANAGED)).toEqual({
      error: expect.stringMatching(/^Pinned Emscripten is 5\.0\.3, but .*emcc reports 4\.0\.1 \(abcdef0\)/),
    });
    const silent = fakeHost({});
    expect(await selectBdfconvCompiler(silent.host, cache, MANAGED)).toEqual({ error: expect.stringMatching(/^could not read the version of /) });
  });
});

describe('bdfconvEmccArgs', () => {
  it('is the recorded flags, the source directory mapped out of the debug info, -o and the sources', () => {
    expect(bdfconvEmccArgs('/u8g2/tools/font/bdfconv', ['/u8g2/tools/font/bdfconv/a.c', '/u8g2/tools/font/bdfconv/b.c'], '/scratch/bdfconv.mjs')).toEqual([
      '-O2',
      '-w',
      '-sMODULARIZE',
      '-sEXPORT_ES6',
      '-sENVIRONMENT=web',
      '-sEXIT_RUNTIME=1',
      '-sINVOKE_RUN=0',
      '-sEXPORTED_RUNTIME_METHODS=FS,callMain',
      '-sALLOW_MEMORY_GROWTH=1',
      '-ffile-prefix-map=/u8g2/tools/font/bdfconv=bdfconv',
      '-o',
      '/scratch/bdfconv.mjs',
      '/u8g2/tools/font/bdfconv/a.c',
      '/u8g2/tools/font/bdfconv/b.c',
    ]);
  });
});
