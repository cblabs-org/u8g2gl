/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/release-deploy.test.mjs
 * Purpose: The other steps of a deploy, against a faked Google and faked
 *          sites: the tarball release archive, legacy read compatibility, the
 *          kill-switch check and the smoke test.
 */

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { isDisabled } from './check-live-release.mjs';
import { ACCOUNTS_CSP, DESIGNER_CSP } from './generate-firebase-json.mjs';
import { createTarGz, fetchBuilds, publishBuild, storageClient } from './release-archive.mjs';
import { checkSites } from './smoke-test.mjs';

// bucket
// A bucket in memory behind the JSON API's three calls, two names a page.
function bucket() {
  const objects = new Map();
  const send = async (url, init = {}) => {
    const { pathname, searchParams } = new URL(url);
    if (init.method === 'POST') {
      assert.equal(searchParams.get('ifGenerationMatch'), '0', 'every upload must refuse to replace');
      const name = searchParams.get('name');
      if (objects.has(name)) return new Response('exists', { status: 412 });
      objects.set(name, Buffer.from(init.body));
      return Response.json({});
    }
    if (searchParams.get('alt') === 'media') {
      const bytes = objects.get(decodeURIComponent(pathname.split('/o/')[1]));
      return bytes === undefined ? new Response('', { status: 404 }) : new Response(bytes);
    }
    const names = [...objects.keys()].filter((n) => n.startsWith(searchParams.get('prefix'))).sort();
    const start = Number(searchParams.get('pageToken') ?? 0);
    return Response.json({
      items: names.slice(start, start + 2).map((name) => ({ name })),
      ...(start + 2 < names.length ? { nextPageToken: String(start + 2) } : {}),
    });
  };
  return { objects, store: storageClient({ bucket: 'b', token: 't', fetch: send }) };
}

// build
// A small build on disk.
function build(script) {
  const dir = mkdtempSync(join(tmpdir(), 'u8g2gl-build-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), 'page');
  writeFileSync(join(dir, 'assets', 'app.js'), script);
  return dir;
}

test('a build goes in once as a single tarball and comes out whole; a second publish changes nothing', async () => {
  const { objects, store } = bucket();
  const firstDir = build('one');
  assert.equal(await publishBuild({ store, version: '0.47.2', dir: firstDir }), 'published');
  assert.deepEqual([...objects.keys()].sort(), ['builds/0.47.2.tar.gz', 'complete/0.47.2']);
  assert.equal(await publishBuild({ store, version: '0.47.2', dir: build('two') }), 'already-archived');
  const out = mkdtempSync(join(tmpdir(), 'u8g2gl-out-'));
  assert.deepEqual(await fetchBuilds({ store, out }), ['0.47.2']);
  assert.equal(readFileSync(join(out, '0.47.2', 'assets', 'app.js'), 'utf8'), 'one');
  assert.equal(readFileSync(join(out, '0.47.2', 'index.html'), 'utf8'), 'page');
});

test('a half upload is not served, resumes if identical, and stops if it differs', async () => {
  const { objects, store } = bucket();
  const dirOne = build('one');
  objects.set('builds/0.47.2.tar.gz', createTarGz(dirOne, ['assets/app.js', 'index.html']));
  assert.deepEqual(await fetchBuilds({ store, out: mkdtempSync(join(tmpdir(), 'u8g2gl-out-')) }), []);
  await assert.rejects(publishBuild({ store, version: '0.47.2', dir: build('two') }), /other content/);
  assert.ok(!objects.has('complete/0.47.2'));
  assert.equal(await publishBuild({ store, version: '0.47.2', dir: dirOne }), 'published');
});

test('a tampered tarball or file manifest stops the fetch', async () => {
  const { objects, store } = bucket();
  await publishBuild({ store, version: '0.47.2', dir: build('one') });
  objects.set('builds/0.47.2.tar.gz', createTarGz(build('changed'), ['assets/app.js', 'index.html']));
  await assert.rejects(fetchBuilds({ store, out: mkdtempSync(join(tmpdir(), 'u8g2gl-out-')) }), /does not match/);
});

test('only a newest release of SITE_DISABLE counts as disabled; calls /v1beta1/sites/{site}/releases', async () => {
  const seen = [];
  const answer = (body, status = 200) => async (url) => {
    seen.push(url);
    return new Response(JSON.stringify(body), { status });
  };
  const ask = (fetch) => isDisabled({ project: 'p', site: 's', token: 't', fetch });
  assert.equal(await ask(answer({ releases: [{ type: 'SITE_DISABLE' }] })), true);
  assert.equal(seen[0], 'https://firebasehosting.googleapis.com/v1beta1/sites/s/releases?pageSize=1');
  assert.equal(await ask(answer({ releases: [{ type: 'DEPLOY' }] })), false);
  assert.equal(await ask(answer({})), false);
  await assert.rejects(ask(answer({}, 403)), /HTTP 403/);
});

// sites
// Two faked sites; `csp` is what the designer sends.
function sites(csp) {
  return async (input) => {
    const { pathname } = new URL(input);
    if (pathname.endsWith('.js')) return new Response('', { headers: { 'content-type': 'text/javascript' } });
    if (pathname.endsWith('.wasm')) return new Response('', { headers: { 'content-type': 'application/wasm' } });
    if (pathname.startsWith('/gone')) return new Response('', { status: 404 });
    return new Response('<script type="module" src="./assets/a.js"></script><div id="root"></div>', {
      headers: { 'content-security-policy': csp },
    });
  };
}

test('the smoke test passes on two good sites and names what is wrong', async () => {
  const at = { landing: 'https://l.example', designer: 'https://d.example' };
  assert.deepEqual(await checkSites({ ...at, paths: ['/v0.47.2/'], fetch: sites(DESIGNER_CSP) }), []);
  assert.deepEqual(await checkSites({ ...at, accounts: true, fetch: sites(ACCOUNTS_CSP) }), []);
  assert.deepEqual(await checkSites({ ...at, accounts: 'true', fetch: sites(ACCOUNTS_CSP) }), []);
  assert.match((await checkSites({ ...at, accounts: true, fetch: sites(DESIGNER_CSP) })).join(), /policy/);
  assert.match((await checkSites({ ...at, accounts: false, fetch: sites(ACCOUNTS_CSP) })).join(), /policy/);
  assert.match((await checkSites({ ...at, fetch: sites('default-src *') })).join(), /policy/);
  assert.match((await checkSites({ ...at, paths: ['/gone/'], fetch: sites(DESIGNER_CSP) })).join(), /404/);
});
