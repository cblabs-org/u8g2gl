/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/test/server.mjs
 *
 * Purpose: Serves landing/ on loopback for the tests, with the headers Hosting
 *          will send (scripts/hosting/generate-firebase-json.mjs), so every
 *          test runs under the real Content-Security-Policy.
 *
 * Exports:
 * - LANDING:          The landing directory
 * - REPO:             The repository root
 * - productionHeaders():  The landing site's header rules as one object
 * - readSiteFile():   A served path's body and content type, or null
 * - startServer():    A loopback server; resolves to { origin, close() }
 * - loadPlaywright(): The designer's installed Playwright
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { landingHeaders } from '../../scripts/hosting/generate-firebase-json.mjs';

export const LANDING = fileURLToPath(new URL('..', import.meta.url));
export const REPO = fileURLToPath(new URL('../..', import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** The landing site has no dependencies of its own: Playwright is the designer's. */
export function loadPlaywright() {
  return createRequire(join(REPO, 'designer', 'package.json'))('@playwright/test');
}

/** The headers every landing path gets, as { name: value }. */
export function productionHeaders() {
  return Object.fromEntries(landingHeaders()[0].headers.map((h) => [h.key, h.value]));
}

/**
 * The body and type for a request path, or null if there is no such file.
 * @param {string} pathname The URL's path
 */
export function readSiteFile(pathname) {
  let file = normalize(join(LANDING, decodeURIComponent(pathname)));
  if (!(file + sep).startsWith(LANDING)) return null;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return null;
  return { body: readFileSync(file), type: TYPES[extname(file)] ?? 'application/octet-stream' };
}

/**
 * Serves the site on 127.0.0.1. `upgrade-insecure-requests` is left out of the
 * policy here only: on plain-HTTP loopback some browsers would upgrade the
 * page's own files to HTTPS.
 * @param {number} port 0 picks a free one
 */
export function startServer(port = 0) {
  const headers = productionHeaders();
  headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace('; upgrade-insecure-requests', '');
  delete headers['Strict-Transport-Security'];

  const server = createServer((request, response) => {
    const found = readSiteFile(new URL(request.url, 'http://localhost').pathname);
    if (found === null) {
      response.writeHead(404, headers).end('Not found');
      return;
    }
    response.writeHead(200, { ...headers, 'Content-Type': found.type }).end(found.body);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({
        origin: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
      });
    });
  });
}
