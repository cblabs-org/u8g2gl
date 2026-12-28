/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/designer-host.test.ts
 * Purpose: The host seam (H-1 H3): the two hosts report the capabilities
 *          their services add up to, the static host serves built-in fonts
 *          from its files and deletes a sample set in memory, a static
 *          designer's editor Wasm never asks for a build, Run says why it is
 *          unavailable there, and the hand-off says what the author is missing.
 * Description: `fetch` is replaced where a host would reach the network, and
 *              put back after each test.
 */

import { expect, test } from '@playwright/test';
import { InMemoryProjectFileSystem } from '@u8g2gl/core/project-fs/in-memory-project-file-system.js';
import { capabilitiesOf } from '../../src/host/designer-host';
import { ServedHost } from '../../src/host/served-host';
import { StaticHost, staticFontPath } from '../../src/host/static-host';
import { chosenSample } from '../../src/static/static-start';
import { runAvailability } from '../../src/test-run/verdict';
import { handOffText, LOCAL_DESIGN_COMMAND, projectNeedsLocalBuild } from '../../src/ui/hand-off';
import { EditorWasmController, NO_PROJECT_BUILD_CODE } from '../../src/wasm/editor-wasm-controller';

/** The real fetch, put back after each test. */
const realFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

const SESSION = { origin: 'http://127.0.0.1:5441', token: 'a'.repeat(64) };

test('the served host has every capability; the static host only sample-set removal', () => {
  expect(new ServedHost(SESSION).capabilities).toEqual({
    projectWasm: true,
    generate: true,
    testRun: true,
    toolchain: true,
    openInEditor: true,
    reveal: true,
    removeSampleSet: true,
  });
  const host = new StaticHost(new InMemoryProjectFileSystem());
  expect(host.capabilities).toEqual({
    projectWasm: false,
    generate: false,
    testRun: false,
    toolchain: false,
    openInEditor: false,
    reveal: false,
    removeSampleSet: true,
  });
  expect(capabilitiesOf(host)).toEqual(host.capabilities);
  expect(host.frameworkWasm).toEqual(new ServedHost(SESSION).frameworkWasm);
});

test('the static host fetches a built-in font from its file, refuses a bad name without a request, and says a missing one', async () => {
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    return String(input).endsWith('u8g2_font_6x10_tr.bin') ? new Response(new Uint8Array([1, 2, 3])) : new Response('', { status: 404 });
  }) as typeof fetch;
  const host = new StaticHost(new InMemoryProjectFileSystem());
  expect(await host.builtinFont('u8g2_font_6x10_tr')).toEqual({ ok: true, bytes: new Uint8Array([1, 2, 3]) });
  expect(await host.builtinFont('u8g2_font_nope_tr')).toEqual({ ok: false, kind: 'refused', reason: "U8G2 has no built-in font 'u8g2_font_nope_tr'" });
  expect((await host.builtinFont('../index.html')).ok).toBe(false);
  expect(asked).toEqual([staticFontPath('u8g2_font_6x10_tr'), staticFontPath('u8g2_font_nope_tr')]);
  expect(staticFontPath('u8g2_font_6x10_tr')).toBe('./fonts/builtin/u8g2_font_6x10_tr.bin');
});

test('the static host deletes a sample set at the version read, and refuses a stale one', async () => {
  const fs = new InMemoryProjectFileSystem({ 'samples/a.json': '{}', 'samples/b.json': '{}' });
  const host = new StaticHost(fs);
  const removed: string[] = [];
  fs.watch((event) => {
    if (event.kind === 'removed') removed.push(event.path);
  });
  const read = await fs.read('samples/a.json');
  if (!read.ok) throw new Error(read.message);
  expect(await host.removeSampleSet('samples/b.json', 'not-its-version')).toEqual({ ok: false, message: 'samples/b.json changed since it was read' });
  expect(await host.removeSampleSet('samples/a.json', read.version)).toEqual({ ok: true });
  expect(removed).toEqual(['samples/a.json']);
  expect((await fs.list()).ok && (await fs.list())).toMatchObject({ files: ['samples/b.json'] });
});

test('on a host with no build queue the editor Wasm keeps the framework module and never asks for a build', async () => {
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    throw new Error('offline');
  }) as typeof fetch;
  const controller = new EditorWasmController(new StaticHost(new InMemoryProjectFileSystem()), () => undefined);
  await controller.start();
  controller.fileChanged('widgets/wd_x/wd_x.xml');
  controller.rebuild();
  expect(controller.status.get()).toMatchObject({ kind: 'none', code: NO_PROJECT_BUILD_CODE });
  expect(asked.every((url) => url.startsWith('./framework-wasm/'))).toBe(true);
});

test('Run on a host that builds nothing is unavailable, pointing to the local designer', () => {
  const availability = runAvailability({ cannotBuild: NO_PROJECT_BUILD_CODE, wasm: 'none', placeholders: 0, wellFormed: true, live: true });
  expect(availability).toEqual({ state: 'unavailable', reason: 'this designer cannot run the firmware: Run needs the local designer (npx u8g2gl design)' });
});

test('a project needs the local designer exactly when a widget has C++ source', () => {
  expect(projectNeedsLocalBuild(['u8g2gl.xml', 'widgets/wd_row/wd_row.xml'])).toBe(false);
  expect(projectNeedsLocalBuild(['u8g2gl.xml', 'widgets/wd_zone/wd_zone.xml', 'widgets/wd_zone/wd_zone.cpp'])).toBe(true);
  expect(projectNeedsLocalBuild(['notes/sketch.cpp'])).toBe(false);
});

test('the hand-off names the project, what is missing, and the command', () => {
  const cpp = handOffText('cpp-widgets', 'hybrid');
  expect(cpp.title).toBe('This project needs the local designer');
  expect(cpp.missing).toContain('hybrid has widgets drawn by C++');
  expect(handOffText('cpp-widgets', '').missing).toContain('This project has widgets drawn by C++');
  expect(handOffText('run', 'hybrid').title).toBe('Run needs the local designer');
  expect(LOCAL_DESIGN_COMMAND).toBe('npx u8g2gl design');
});

test('the static start reads the sample from ?sample=', () => {
  expect(chosenSample('https://design.example/?sample=settings')).toBe('settings');
  expect(chosenSample('https://design.example/beta/')).toBeUndefined();
  expect(chosenSample('https://design.example/?sample=')).toBeUndefined();
});
