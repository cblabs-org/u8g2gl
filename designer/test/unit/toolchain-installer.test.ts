/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/toolchain-installer.test.ts
 * Purpose: "Install toolchain…"'s controller: nothing reaches the install
 *          route until the confirmation's Install, Cancel sends nothing, the
 *          install carries the confirmation, each progress line reaches Output
 *          once, and a success rebuilds while a failure offers again.
 * Description: `fetch` is replaced by a scripted design server that records
 *              every request; the controller is driven as the UI drives it.
 */

import { expect, test } from '@playwright/test';
import { ServedHost, TOOLCHAIN_INSTALL_ROUTE, TOOLCHAIN_ROUTE } from '../../src/host/served-host';
import { ToolchainInstaller } from '../../src/toolchain/toolchain-installer';

/** One request the scripted server received. */
interface Request {
  readonly path: string;
  readonly body: unknown;
}

/** The real fetch, put back after each test so no other file sees the scripted one. */
const realFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

const OFFER = {
  version: '5.0.3',
  size: 'about 1.3 GB installed, about 2 GB once in use',
  repository: 'https://github.com/emscripten-core/emsdk.git',
  commit: 'a620cf1d71c62dfdfbb0c01fe0a371e2af2dda6c',
  destination: '/cache/u8g2gl/emsdk-5.0.3',
};

// scriptedServer
// Replaces fetch with a server whose status answers come from `statuses` in
// turn (the last repeats), and whose install route answers `installStatus`.
// Returns what it was asked.
function scriptedServer(statuses: ReadonlyArray<Record<string, unknown>>, installStatus = 202): Request[] {
  const requests: Request[] = [];
  let next = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    const body = init?.body === undefined ? undefined : JSON.parse(String(init.body));
    requests.push({ path, body });
    if (path === TOOLCHAIN_INSTALL_ROUTE) {
      return new Response(JSON.stringify(installStatus === 202 ? { install: { status: 'running' } } : { code: 'busy', message: 'a toolchain install is already running' }), {
        status: installStatus,
      });
    }
    const status = statuses[Math.min(next++, statuses.length - 1)] ?? {};
    return new Response(JSON.stringify({ ...OFFER, available: false, offer: true, reason: '', lines: [], lineCount: 0, install: { status: 'idle' }, ...status }), { status: 200 });
  }) as typeof fetch;
  return requests;
}

// installer
// A controller with its Output, its rebuilds and its Output requests recorded.
function installer(): { readonly controller: ToolchainInstaller; readonly output: string[]; readonly rebuilds: number[] } {
  const output: string[] = [];
  const rebuilds: number[] = [];
  const controller = new ToolchainInstaller(
    new ServedHost({ origin: 'http://127.0.0.1:5420', token: 'a'.repeat(64) }).toolchain,
    (line) => output.push(line),
    () => rebuilds.push(1),
    () => undefined,
  );
  return { controller, output, rebuilds };
}

test('the offer and its facts come from the server; Cancel closes the confirmation and sends nothing', async () => {
  const requests = scriptedServer([{}]);
  const { controller } = installer();
  await controller.refresh();
  expect(controller.phase.get()).toBe('offer');
  expect(controller.offer.get()).toEqual(OFFER);
  controller.ask();
  expect(controller.phase.get()).toBe('confirming');
  controller.cancel();
  expect(controller.phase.get()).toBe('offer');
  expect(requests.map((r) => r.path)).toEqual([TOOLCHAIN_ROUTE]);
});

test('install() does nothing unless the confirmation is open', async () => {
  const requests = scriptedServer([{}]);
  const { controller } = installer();
  await controller.refresh();
  await controller.install();
  expect(requests.some((r) => r.path === TOOLCHAIN_INSTALL_ROUTE)).toBe(false);
});

test('Install carries the confirmation, logs each progress line once, and a success rebuilds', async () => {
  const requests = scriptedServer([
    {},
    { install: { status: 'running' }, offer: false, lines: ['Cloning emsdk 5.0.3', 'Downloading: 10%'], lineCount: 2 },
    { install: { status: 'succeeded' }, offer: false, available: true, lines: ['Emscripten 5.0.3 is installed'], lineCount: 3 },
  ]);
  const { controller, output, rebuilds } = installer();
  await controller.refresh();
  controller.ask();
  await controller.install();
  expect(requests.find((r) => r.path === TOOLCHAIN_INSTALL_ROUTE)?.body).toEqual({ confirmed: true });
  expect(requests.filter((r) => r.path === TOOLCHAIN_ROUTE).map((r) => r.body)).toEqual([{}, { since: 0 }, { since: 2 }]);
  expect(output.filter((line) => line.startsWith('toolchain: ') && !line.includes('installing Emscripten'))).toEqual([
    'toolchain: Cloning emsdk 5.0.3',
    'toolchain: Downloading: 10%',
    'toolchain: Emscripten 5.0.3 is installed',
    'toolchain: installed; rebuilding the project renderer',
  ]);
  expect(rebuilds).toHaveLength(1);
  expect(controller.phase.get()).toBe('none');
});

test('a failed install reports why in Output, does not rebuild, and offers again', async () => {
  scriptedServer([{}, { install: { status: 'failed', error: 'git clone failed: simulated' }, lines: ['install failed: git clone failed: simulated'], lineCount: 1 }]);
  const { controller, output, rebuilds } = installer();
  await controller.refresh();
  controller.ask();
  await controller.install();
  expect(output).toContain('toolchain: the install failed: git clone failed: simulated');
  expect(rebuilds).toHaveLength(0);
  expect(controller.phase.get()).toBe('offer');
});

test('a refused start (another install running) is reported and the offer stands', async () => {
  scriptedServer([{}], 409);
  const { controller, output } = installer();
  await controller.refresh();
  controller.ask();
  await controller.install();
  expect(output).toContain('toolchain: the install did not start: a toolchain install is already running');
  expect(controller.phase.get()).toBe('offer');
});

test('no offer when the server says none is needed', async () => {
  scriptedServer([{ available: true, offer: false }]);
  const { controller } = installer();
  await controller.refresh();
  expect(controller.phase.get()).toBe('none');
  controller.ask();
  expect(controller.phase.get()).toBe('none');
});
