/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/fake-install-server.mjs
 * Purpose: A design server whose toolchain install can never download
 *          anything, for the end-to-end tests of "Install toolchain…". It is
 *          the built CLI's own server, build jobs and install routes, wired as
 *          `u8g2gl design` wires them, except that the machine they run on is
 *          a fake host: git and emsdk are imitated, and every other process
 *          (the compiler, once installed) is real.
 * Description: The fake clone writes emsdk's scripts; the fake `emsdk install`
 *              prints a progress line, waits a moment so the install can be
 *              seen running, and lays down the toolchain: links to a real
 *              managed install when one is given (so the rebuild that follows
 *              really compiles), else stand-in drivers. Each imitated command
 *              is appended to a log, one JSON line each, so a test can prove
 *              that Cancel ran none. Any other git or emsdk command is refused,
 *              so nothing reaches the network. The toolchain cache, and the
 *              build cache beneath it, are the directory given, never the
 *              user's. Prints one JSON line `{ url }`, as `design --json` does.
 *              Usage: node fake-install-server.mjs <project> <cache-dir> <runs-log> [real-managed-root]
 */

import { appendFileSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIST = join(REPO, 'cli', 'dist', 'node');
const load = (path) => import(pathToFileURL(join(DIST, ...path.split('/'))).href);

const [project, cacheRoot, runsLog, realRoot] = process.argv.slice(2);
if (project === undefined || cacheRoot === undefined || runsLog === undefined) {
  process.stderr.write('Usage: node fake-install-server.mjs <project> <cache-dir> <runs-log> [real-managed-root]\n');
  process.exit(2);
}

const { startDesignServer } = await load('design/design-server.js');
const { registerEditorWasmJob } = await load('design/build/editor-wasm-job.js');
const { registerTestRun } = await load('design/test-run/register-test-run.js');
const { registerToolchainInstall } = await load('design/toolchain-install.js');
const { locateDesignerDist } = await load('design/static-files.js');
const { nodeToolchainHost } = await load('toolchain/toolchain-host.js');
const { EMSCRIPTEN_VERSION, EMSDK_COMMIT } = await load('toolchain/toolchain-paths.js');

// --- Step 1: The fake host: git and emsdk imitated, everything else real ---
const real = nodeToolchainHost();
const ok = (stdout = '') => ({ code: 0, stdout, stderr: '' });

// layDown
// What `emsdk install` leaves: links into a real managed install, or stand-in drivers.
//   root — the fake checkout
function layDown(root) {
  if (realRoot !== undefined) {
    for (const entry of ['upstream', 'node', 'python', '.emscripten']) {
      symlinkSync(join(realRoot, entry), join(root, entry));
    }
    return;
  }
  const emscripten = join(root, 'upstream', 'emscripten');
  mkdirSync(emscripten, { recursive: true });
  for (const driver of ['em++', 'emcc']) writeFileSync(join(emscripten, driver), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  writeFileSync(join(emscripten, 'emscripten-version.txt'), `"${EMSCRIPTEN_VERSION}"\n`);
}

const host = {
  ...real,
  async run(command, args, options = {}) {
    const isGit = command === 'git';
    const isEmsdk = command.endsWith('emsdk');
    if (!isGit && !isEmsdk) return real.run(command, args, options);
    appendFileSync(runsLog, `${JSON.stringify({ command, args })}\n`);
    if (isGit && args.includes('clone')) {
      const target = args[args.length - 1];
      options.onLine?.(`Cloning into '${target}'...`);
      mkdirSync(target, { recursive: true });
      writeFileSync(join(target, 'emsdk'), '#!/bin/sh\n');
      writeFileSync(join(target, 'emsdk_env.sh'), '# env\n');
      return ok();
    }
    if (isGit && args.includes('rev-parse')) return ok(`${EMSDK_COMMIT}\n`);
    if (isEmsdk && args[0] === 'install') {
      options.onLine?.('Downloading: 100% (fake)');
      await new Promise((wake) => setTimeout(wake, 1500));
      layDown(options.cwd);
      return ok();
    }
    if (isEmsdk && args[0] === 'activate') return ok();
    return { code: 1, stdout: '', stderr: `fake host: refused ${command} ${args.join(' ')}` };
  },
};

// --- Step 2: The server, wired as `u8g2gl design` wires it ---
mkdirSync(cacheRoot, { recursive: true });
const designerRoot = locateDesignerDist();
const server = await startDesignServer({ projectRoot: project, port: 0, ...(designerRoot !== undefined ? { designerRoot } : {}) });
const options = { host, toolchainCacheRoot: cacheRoot, toolchain: { choice: 'managed', from: 'default' } };
registerEditorWasmJob(server.builds, options);
registerTestRun(server, options);
registerToolchainInstall(server, { host, cacheRoot, toolchain: options.toolchain });
process.stdout.write(`${JSON.stringify({ url: server.url })}\n`);

// --- Step 3: SIGINT or SIGTERM closes it ---
const stop = () => server.close().then(() => process.exit(0), () => process.exit(1));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
