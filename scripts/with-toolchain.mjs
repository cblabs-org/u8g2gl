#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/with-toolchain.mjs
 * Purpose: The one way the repository's own builds reach Emscripten. The
 *          framework Wasm build (`npm run build:wasm`), packaging and
 *          check-package all need `emcmake` and `emcc`; rather than each
 *          expecting a contributor to have sourced some emsdk first, they run
 *          through this script, which runs one command in the environment of
 *          the toolchain U8G2GL itself would select: its own managed install
 *          by default, or an em++ on PATH only when U8G2GL_TOOLCHAIN=path asks
 *          for it. Nobody sources an emsdk by hand, so an Emscripten installed
 *          for another project can never be the one that builds U8G2GL.
 * Description: Asks the built CLI's own detection (`cli/dist/`), so it can
 *              never disagree with `u8g2gl toolchain status`. When the CLI is
 *              not built, or detection selects nothing, it prints why (the
 *              CLI's own message) and exits 1 without running the command.
 *              Otherwise it runs the command with the selected toolchain's
 *              environment (SelectedToolchain.env), output passed through, and
 *              exits with the command's exit code.
 *              Usage: node scripts/with-toolchain.mjs <command> [args…]
 *
 * Exports:
 * - CLI_DIST:          The built CLI's Node directory this script asks
 * - selectToolchain(): The toolchain the built CLI selects, or why there is none
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The built CLI's Node directory, whose detection this script uses. */
export const CLI_DIST = join(REPO_ROOT, 'cli', 'dist', 'node');

/**
 * @brief The toolchain the built CLI selects in this environment.
 *
 * @param options.cliDist The built CLI's `dist/node` directory (tests point
 *                        it elsewhere).
 * @return `{ toolchain }`, the CLI's SelectedToolchain; or `{ error }`, the
 *         reason there is none, worded by the CLI.
 */
export async function selectToolchain({ cliDist = CLI_DIST } = {}) {
  // --- Step 1: The built CLI, whose detection is the only one there is ---
  const module = (path) => join(cliDist, 'toolchain', path);
  if (!existsSync(module('detect-toolchain.js'))) {
    return { error: `the CLI is not built (no ${module('detect-toolchain.js')}): run 'npm ci && npm run build' in cli/ first.` };
  }
  const load = (path) => import(pathToFileURL(module(path)).href);
  const [detect, host, paths] = await Promise.all([load('detect-toolchain.js'), load('toolchain-host.js'), load('toolchain-paths.js')]);

  // --- Step 2: Detect exactly as `toolchain status` does, request included ---
  const machine = host.nodeToolchainHost();
  const request = detect.resolveToolchainRequest(undefined, machine.env);
  if ('error' in request) {
    return { error: request.error };
  }
  const status = await detect.detectToolchain(machine, paths.toolchainCacheRoot(machine.platform, machine.env, machine.home), request);
  return status.selected === undefined ? { error: detect.noToolchainMessage(status) } : { toolchain: status.selected };
}

// main
// Selects the toolchain, then runs the command in its environment and exits
// with its code. A command killed by a signal exits 1.
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === undefined) {
    process.stderr.write('Usage: node scripts/with-toolchain.mjs <command> [args…]\n');
    process.exit(2);
  }
  const selection = await selectToolchain();
  if (selection.error !== undefined) {
    process.stderr.write(`with-toolchain: ${selection.error}\n`);
    process.exit(1);
  }
  const child = spawn(command, args, {
    env: selection.toolchain.env,
    stdio: 'inherit',
    // emcmake, emcc and npm are .bat or .cmd scripts on Windows, which only a shell runs.
    shell: process.platform === 'win32',
  });
  child.on('error', (error) => {
    process.stderr.write(`with-toolchain: cannot run '${command}': ${error.message}\n`);
    process.exit(1);
  });
  child.on('close', (code) => process.exit(code ?? 1));
}

// Run only as a command, so the test can import selectToolchain() alone.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
