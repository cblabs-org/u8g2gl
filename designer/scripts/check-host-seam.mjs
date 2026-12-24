/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/check-host-seam.mjs
 * Purpose: Holds the designer to its host seam (src/host/designer-host.ts):
 *          only the served host may know the design server's routes, so a
 *          static build can never carry a call to a server it does not have.
 *          A module that reaches `/api/` itself would compile, pass every
 *          served test, and fail only on the static site.
 * Description: Fails (exit 1) when any file under `designer/src/` other than
 *              `src/host/served-host.ts` contains `/api/`, in code or in a
 *              comment, printing each as `file:line`. Comments count too: a
 *              comment naming a route outside the seam says a module talks to
 *              the server, which it must not. `--self-test` checks the matcher
 *              against planted text, including that it fails on a planted call.
 *              Usage: node scripts/check-host-seam.mjs [--self-test]
 *
 * Exports:
 * - SERVED_HOST:   The one file allowed the routes
 * - offending():   Every offending line of one file's text
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The designer's source, which the check reads. */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

/** The one file allowed the design server's routes, relative to `src/`. */
export const SERVED_HOST = 'host/served-host.ts';

/** A route of the design server. */
const ROUTE = '/api/';

/**
 * @brief Every line of one file's text that names a server route.
 *
 * @param text The file's text.
 * @return Each offending line's number, 1-based, and its text.
 */
export function offending(text) {
  return text
    .split('\n')
    .map((line, index) => ({ line: index + 1, text: line.trim() }))
    .filter((entry) => entry.text.includes(ROUTE));
}

// sources
// Every .ts and .tsx file under a directory, relative to `src/` with POSIX separators.
//   dir — the directory
function sources(dir) {
  const found = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...sources(path));
    else if (/\.tsx?$/.test(name)) found.push(relative(SRC, path).split(sep).join('/'));
  }
  return found;
}

// selfTest
// The matcher against planted text: a call, a comment and clean code.
function selfTest() {
  const planted = ["const r = await fetch(`${origin}/api/build/x`);", '// the server\'s `GET /api/file` route', 'const url = "./fonts/builtin/x.bin";'].join('\n');
  const lines = offending(planted).map((entry) => entry.line);
  if (lines.join(',') !== '1,2') {
    console.error(`check-host-seam self-test failed: expected lines 1,2, got ${lines.join(',') || 'none'}`);
    process.exit(1);
  }
  console.log('check-host-seam self-test: the planted call and comment are caught, clean code passes');
}

// main
// Checks every source file but the served host.
function main() {
  if (process.argv.includes('--self-test')) {
    selfTest();
    return;
  }
  const failures = [];
  for (const file of sources(SRC)) {
    if (file === SERVED_HOST) continue;
    for (const entry of offending(readFileSync(join(SRC, file), 'utf8'))) failures.push(`designer/src/${file}:${entry.line}: ${entry.text}`);
  }
  if (failures.length > 0) {
    console.error(`Only designer/src/${SERVED_HOST} may name the design server's routes (${ROUTE}); found:`);
    for (const failure of failures) console.error(`  ${failure}`);
    process.exit(1);
  }
  console.log(`check-host-seam: no ${ROUTE} outside designer/src/${SERVED_HOST}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
