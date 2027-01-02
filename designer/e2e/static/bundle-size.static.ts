/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/bundle-size.static.ts
 * Purpose: What a visitor downloads to open the static designer, measured and
 *          limited. The hosting cost estimate (hosting_design §15) rests on
 *          the first visit's size, which the design guessed at 3 MB; this
 *          measures the real one, and fails the build if it grows past the
 *          limit, so a heavy dependency cannot land unnoticed.
 * Description: Chromium loads the default project and waits until the network
 *              is idle: the page, its scripts and styles, the framework Wasm,
 *              the sample and its font, and Monaco, which the page fetches
 *              once the canvas has drawn. Each file fetched is then sized as a
 *              host would send it, compressed: Brotli (quality 11) and gzip
 *              (level 9), from the bytes in `dist-static/`. Two figures:
 *              - first visit: every file fetched;
 *              - repeat visit: only the files a browser would fetch again with
 *                the content-hashed ones (`assets/*-<hash>.*`) cached: the
 *                page, the framework Wasm, the samples and fonts, whose names
 *                do not change with their content. An upper bound: a host that
 *                answers a revalidation with 304 sends less.
 *              The figures are printed and attached as `bundle-size.json`.
 *              The limit is on the first visit's Brotli figure, with room
 *              above the measured one for the features planned.
 *
 * Exports: none; a Playwright test.
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

/** The static build. */
const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist-static');

/**
 * The first visit's limit, Brotli-compressed. The owner raised it from 1,300,000
 * on 2027-01-01, when the measured figure was 1,305,632 bytes, to leave room for
 * the features still to come: 200 kB more for each first visit is about 3 cents
 * for 1,000 of them at $0.15/GB. It was 1,250,000 until C-1 (1,253,301 measured),
 * and 1,202,350 was measured when H3 first set it. Raising it is a decision about
 * hosting cost (§15), made in a PR that says why, not a number nudged to make a
 * build pass.
 */
const FIRST_VISIT_LIMIT_BYTES = 1_500_000;

/** A file Vite names by its content: cached on a repeat visit. */
const HASHED = /^assets\/.+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/;

/** One file fetched, and its sizes. */
interface Fetched {
  readonly path: string;
  readonly raw: number;
  readonly brotli: number;
  readonly gzip: number;
  readonly hashed: boolean;
}

// sized
// One file of the build, raw and compressed.
//   path — relative to dist-static/
function sized(path: string): Fetched {
  const bytes = readFileSync(join(DIST, path));
  return {
    path,
    raw: bytes.length,
    brotli: brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }).length,
    gzip: gzipSync(bytes, { level: 9 }).length,
    hashed: HASHED.test(path),
  };
}

// total
// The sum of one size over a set of files.
function total(files: readonly Fetched[], size: 'raw' | 'brotli' | 'gzip'): number {
  return files.reduce((sum, file) => sum + file[size], 0);
}

test('the first visit is measured, and within its limit', async ({ page, baseURL, browserName }) => {
  test.skip(browserName !== 'chromium', 'measured once, in Chromium');

  // --- Step 1: Every file the first visit fetches, until the network is idle ---
  const own = new URL(baseURL ?? '');
  const paths = new Set<string>();
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.origin !== own.origin || response.status() !== 200) return;
    const path = decodeURIComponent(url.pathname.slice(own.pathname.length));
    paths.add(path === '' ? 'index.html' : path);
  });
  await page.goto('./');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await page.waitForLoadState('networkidle');
  // Monaco is fetched after the first frame (main.tsx); wait for it to be in.
  await expect.poll(() => [...paths].some((path) => path.includes('monaco-runtime') && path.endsWith('.js'))).toBe(true);
  await page.waitForLoadState('networkidle');

  // --- Step 2: Sized as a host sends them ---
  const files = [...paths].sort().map(sized);
  const repeat = files.filter((file) => !file.hashed);
  const report = {
    firstVisit: { files: files.length, raw: total(files, 'raw'), brotli: total(files, 'brotli'), gzip: total(files, 'gzip') },
    repeatVisit: { files: repeat.length, raw: total(repeat, 'raw'), brotli: total(repeat, 'brotli'), gzip: total(repeat, 'gzip') },
    limit: FIRST_VISIT_LIMIT_BYTES,
    files,
  };
  console.log(`static designer, first visit: ${report.firstVisit.files} files, ${report.firstVisit.raw} B raw, ${report.firstVisit.brotli} B brotli, ${report.firstVisit.gzip} B gzip`);
  console.log(`static designer, repeat visit: ${report.repeatVisit.files} files, ${report.repeatVisit.raw} B raw, ${report.repeatVisit.brotli} B brotli, ${report.repeatVisit.gzip} B gzip`);
  for (const file of files) console.log(`  ${file.path}: ${file.raw} raw, ${file.brotli} brotli, ${file.gzip} gzip${file.hashed ? '' : ' (fetched again on a repeat visit)'}`);
  await test.info().attach('bundle-size.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });

  // --- Step 3: The limit ---
  expect(report.firstVisit.brotli, `first visit, Brotli, within ${FIRST_VISIT_LIMIT_BYTES} B`).toBeLessThanOrEqual(FIRST_VISIT_LIMIT_BYTES);
});
