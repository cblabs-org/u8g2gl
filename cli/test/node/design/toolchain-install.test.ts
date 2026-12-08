/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/toolchain-install.test.ts
 * Purpose: The design server's toolchain install, over real HTTP against a
 *          fake host, so nothing is downloaded: it needs the author's
 *          confirmation, runs one install at a time, relays progress, removes
 *          a failed install's partial checkout, answers only with the session
 *          token, and offers the install only when it would help.
 * Description: Each test starts a server on port 0 against a temporary
 *              project, registers the install routes with a fake host and a
 *              temporary cache directory, and drives them with `fetch`.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { startDesignServer, type DesignServer } from '../../../src/node/design/design-server.js';
import { registerToolchainInstall, TOOLCHAIN_INSTALL_ROUTE, TOOLCHAIN_ROUTE } from '../../../src/node/design/toolchain-install.js';
import { EMSCRIPTEN_VERSION, EMSDK_COMMIT, EMSDK_REPOSITORY, INSTALLED_SIZE, managedLayout } from '../../../src/node/toolchain/toolchain-paths.js';
import { fakeEmscripten, fakeHost, type FakeHostOptions } from '../toolchain/fake-host.js';
import { MINIMAL_PROJECT, makeTempDir, removeTempDirs, writeFiles } from './temp-project.js';

let server: DesignServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});
afterAll(removeTempDirs);

// start
// A server with the install routes, a fake host and an empty cache directory.
//   options — the fake host's behaviour
async function start(options: FakeHostOptions = {}, toolchain?: { choice: 'managed' | 'path'; from: 'flag' }) {
  const root = makeTempDir('toolchain-install');
  writeFiles(root, MINIMAL_PROJECT);
  const cacheRoot = makeTempDir('toolchain-install-cache');
  const fake = fakeHost({ path: '/nowhere', ...options });
  server = await startDesignServer({ projectRoot: root });
  registerToolchainInstall(server, { host: fake.host, cacheRoot, ...(toolchain !== undefined ? { toolchain } : {}) });
  return { ...fake, cacheRoot, layout: managedLayout(cacheRoot, 'darwin') };
}

// post
// An authorised JSON POST to the running server, or one with another token.
async function post(path: string, body: unknown, token = server?.token): Promise<{ status: number; body: Record<string, unknown> }> {
  if (server === undefined) throw new Error('no server');
  const response = await fetch(`http://127.0.0.1:${server.port}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

// settled
// Polls the status route until the install is no longer running.
async function settled(): Promise<Record<string, unknown>> {
  for (let i = 0; i < 500; i++) {
    const { body } = await post(TOOLCHAIN_ROUTE, {});
    if ((body.install as { status: string }).status !== 'running') return body;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('the install did not finish');
}

describe('the toolchain routes', () => {
  it('describe what an install would be: size, source, destination, and an offer when none is usable', async () => {
    const { layout } = await start();
    const { status, body } = await post(TOOLCHAIN_ROUTE, {});
    expect(status).toBe(200);
    expect(body).toMatchObject({
      version: EMSCRIPTEN_VERSION,
      size: INSTALLED_SIZE,
      repository: EMSDK_REPOSITORY,
      commit: EMSDK_COMMIT,
      destination: layout.root,
      available: false,
      offer: true,
      install: { status: 'idle' },
      lines: [],
    });
    expect(body.reason).toMatch(/Run 'u8g2gl toolchain install'/);
  });

  it('do not offer an install when a toolchain is usable, or when the session asked for PATH', async () => {
    const usable = await start();
    fakeEmscripten(usable.layout.emscriptenDir, EMSCRIPTEN_VERSION);
    usable.host.writeText(usable.layout.marker, '{}\n');
    expect((await post(TOOLCHAIN_ROUTE, {})).body).toMatchObject({ available: true, offer: false });
    await server?.close();

    await start({}, { choice: 'path', from: 'flag' });
    expect((await post(TOOLCHAIN_ROUTE, {})).body).toMatchObject({ available: false, offer: false });
  });

  it('refuse an install that was not confirmed, running nothing', async () => {
    const { runs, layout } = await start();
    for (const body of [{}, { confirmed: 'yes' }, { confirmed: false }, null]) {
      const answer = await post(TOOLCHAIN_INSTALL_ROUTE, body);
      expect(answer.status).toBe(400);
      expect(answer.body.code).toBe('not-confirmed');
    }
    expect(runs).toEqual([]);
    expect((await post(TOOLCHAIN_ROUTE, {})).body.install).toEqual({ status: 'idle' });
    expect(existsSync(layout.root)).toBe(false);
  });

  it('install with the CLI\'s own installer, relaying its progress, then report it usable', async () => {
    const { runs, layout } = await start();
    const started = await post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true });
    expect(started.status).toBe(202);
    const done = await settled();
    expect(done).toMatchObject({ install: { status: 'succeeded' }, available: true, offer: false });
    const lines = done.lines as string[];
    expect(lines).toEqual(
      expect.arrayContaining([
        `Cloning emsdk ${EMSCRIPTEN_VERSION} from ${EMSDK_REPOSITORY}`,
        'Cloning into emsdk...',
        'Downloading: 50%',
        `emsdk activate ${EMSCRIPTEN_VERSION}`,
        `Emscripten ${EMSCRIPTEN_VERSION} is installed: ${layout.envScript}`,
      ]),
    );
    expect(runs.map((run) => [run.command, run.args[0]])).toEqual([
      ['git', '-c'],
      ['git', '-C'],
      [layout.emsdk, 'install'],
      [layout.emsdk, 'activate'],
    ]);
    // `since` returns only the lines a poller has not had.
    expect((await post(TOOLCHAIN_ROUTE, { since: lines.length - 1 })).body.lines).toEqual([lines[lines.length - 1]]);
  });

  it('run one install at a time, refusing a second while the first runs', async () => {
    let release = (): void => undefined;
    const installGate = new Promise<void>((resolve) => (release = resolve));
    const { runs } = await start({ installGate });
    expect((await post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true })).status).toBe(202);
    const running = await post(TOOLCHAIN_ROUTE, {});
    expect(running.body).toMatchObject({ install: { status: 'running' }, offer: false });
    const second = await post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('busy');
    release();
    expect((await settled()).install).toEqual({ status: 'succeeded' });
    expect(runs.filter((run) => run.command === 'git' && run.args.includes('clone'))).toHaveLength(1);
  });

  it.each(['clone', 'install', 'activate'] as const)('report a failed %s with its error, and remove the partial checkout', async (failStep) => {
    const { host, layout } = await start({ failStep });
    await post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true });
    const done = await settled();
    expect(done.install).toEqual({ status: 'failed', error: expect.stringMatching(new RegExp(`${failStep === 'clone' ? 'git clone' : `emsdk ${failStep}`} failed`)) });
    expect((done.lines as string[]).at(-1)).toMatch(/^install failed: /);
    expect(host.exists(layout.root)).toBe(false);
    expect(done).toMatchObject({ available: false, offer: true });
  });

  it('answer nothing, and start nothing, without the session token', async () => {
    const { runs } = await start();
    for (const path of [TOOLCHAIN_ROUTE, TOOLCHAIN_INSTALL_ROUTE]) {
      const answer = await post(path, { confirmed: true }, 'not-the-token');
      expect(answer.status).toBe(403);
      expect(answer.body).toEqual({ code: 'forbidden', message: 'missing or wrong session token' });
    }
    expect(runs).toEqual([]);
    expect((await post(TOOLCHAIN_ROUTE, {})).body.install).toEqual({ status: 'idle' });
  });

  it('install into the cache directory only', async () => {
    const { runs, cacheRoot } = await start();
    await post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true });
    await settled();
    const clone = runs.find((run) => run.args.includes('clone'));
    expect(clone?.args.at(-1)).toBe(join(cacheRoot, `emsdk-${EMSCRIPTEN_VERSION}`));
  });
});
