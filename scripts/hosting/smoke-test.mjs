/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/smoke-test.mjs
 * Purpose: After a deploy, shows that the sites answer: the landing page, and
 *          the designer at `/` and at a version path, each with the script it
 *          loads and its framework Wasm, under the designer's policy.
 * Description: Plain HTTP, no browser. A failing check is retried for a while,
 *              because a release takes a moment to reach every edge.
 *              Usage: node scripts/hosting/smoke-test.mjs
 *                       --landing URL --designer URL [--path /vX.Y.Z/]... [--accounts true|false]
 *
 * Exports:
 * - checkSites():      One pass over both sites; returns what is wrong
 */

import { pathToFileURL } from 'node:url';
import { ACCOUNTS_CSP, DESIGNER_CSP } from './generate-firebase-json.mjs';

// checkDesigner
// What is wrong with one designer page and what it loads.
//   url         — the page's address, ending in /
//   expectedCsp — the Content-Security-Policy header the page must send
//   send        — fetch
async function checkDesigner(url, expectedCsp, send) {
  const page = await send(url);
  if (page.status !== 200) return [`${url} answered ${page.status}`];
  const problems = [];
  if (page.headers.get('content-security-policy') !== expectedCsp) problems.push(`${url} has not the designer's policy`);
  const html = await page.text();
  if (!html.includes('<div id="root">')) problems.push(`${url} is not the designer's page`);
  const script = /<script[^>]+src="([^"]+)"/.exec(html)?.[1];
  if (script === undefined) return [...problems, `${url} loads no script`];
  for (const [path, type] of [[script, 'javascript'], ['framework-wasm/u8g2gl_editor.wasm', 'application/wasm']]) {
    const asset = new URL(path, url);
    const response = await send(asset);
    const found = response.headers.get('content-type') ?? '';
    if (response.status !== 200 || !found.includes(type)) problems.push(`${asset} answered ${response.status} ${found}`);
  }
  return problems;
}

/** Every problem with the two sites; an empty list means both answer. */
export async function checkSites({ landing, designer, paths = [], accounts = false, fetch: send = fetch }) {
  if (accounts !== false && accounts !== true && accounts !== 'false' && accounts !== 'true') {
    throw new Error(`--accounts must be true or false (got ${accounts})`);
  }
  const expectedCsp = (accounts === true || accounts === 'true') ? ACCOUNTS_CSP : DESIGNER_CSP;
  const problems = [];
  const home = await send(new URL('/', landing));
  if (home.status !== 200) problems.push(`${landing} answered ${home.status}`);
  for (const path of ['/', ...paths]) problems.push(...await checkDesigner(new URL(path, designer).href, expectedCsp, send));
  return problems;
}

// main
// The command line, with the retries.
async function main(argv) {
  const options = { paths: [] };
  for (let i = 0; i < argv.length; i += 2) {
    if (argv[i] === '--path') options.paths.push(argv[i + 1]);
    else options[argv[i].replace(/^--/, '')] = argv[i + 1];
  }
  if (!options.landing || !options.designer) throw new Error('--landing and --designer are required');
  let problems = [];
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    problems = await checkSites(options).catch((error) => [error.message]);
    if (problems.length === 0) return console.log('smoke test passed');
    console.log(`attempt ${attempt}: ${problems.join('; ')}`);
    if (attempt < 6) await new Promise((wake) => setTimeout(wake, 10_000));
  }
  throw new Error(`smoke test failed:\n  ${problems.join('\n  ')}`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
