/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/document-links.test.mjs
 * Purpose: Tests of document-links.mjs: whose documents the website opens, and
 *          that a deploy stops when a page links to one that release lacks.
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { assertRef, documentsLinked, newestReleaseRef, pinDocuments } from './document-links.mjs';

const SCRIPT = fileURLToPath(new URL('./document-links.mjs', import.meta.url));
const REPO = 'https://github.com/cblabs-org/u8g2gl';

test("the website opens the newest stable release's documents, whatever was tagged since", () => {
  assert.equal(newestReleaseRef(['1.0.0', '1.1.2-beta.1', '1.1.1', '1.0.1']), 'cli-v1.1.1');
  assert.equal(newestReleaseRef(['1.1.10', '1.1.9']), 'cli-v1.1.10');
  assert.equal(newestReleaseRef(['0.9.0-beta.1', '0.9.0-rc.1', '0.9.1-dev.1']), 'cli-v0.9.0-rc.1');
  assert.throws(() => newestReleaseRef(['0.9.1-dev.1']), /no beta, rc or stable/);
  assert.throws(() => newestReleaseRef(['notes']), /not a release version/);
});

test('a ref is a tag, a whole commit or main, and nothing else', () => {
  for (const ref of ['cli-v1.1.1', 'cli-v1.1.1-beta.2', 'main', 'a'.repeat(40)]) assert.equal(assertRef(ref), ref);
  for (const ref of ['', undefined, 'next', 'abcd1234', 'runtime-v1.0.0', 'cli-v1.1', '--upload-pack=x', 'main/../x']) assert.throws(() => assertRef(ref), /is not a cli-v/, String(ref));
});

test("only links into main's files move, and the files linked are read back without anchors", () => {
  const page = `<a href="${REPO}/blob/main/docs/README.md#use">a</a> <a href="${REPO}">b</a> [c](${REPO}/blob/main/LICENSE) ${REPO}/releases`;
  const pinned = pinDocuments(page, 'cli-v1.1.1');
  assert.equal(pinned, page.replaceAll('/blob/main/', '/blob/cli-v1.1.1/'));
  assert.deepEqual(documentsLinked(pinned, 'cli-v1.1.1'), ['docs/README.md', 'LICENSE']);
});

test('the check passes a site whose documents are all there, and names each one that is not', () => {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8' }).trim();
  const site = join(mkdtempSync(join(tmpdir(), 'u8g2gl-links-')), 'landing');
  mkdirSync(site);
  const check = () => spawnSync(process.execPath, [SCRIPT, 'check', '--ref', commit, '--landing', site], { encoding: 'utf8' });
  writeFileSync(join(site, 'index.html'), `<a href="${REPO}/blob/${commit}/docs/README.md">x</a>`);
  assert.equal(check().status, 0, check().stderr);
  writeFileSync(join(site, 'llms.txt'), `[x](${REPO}/blob/${commit}/docs/not-written.md)`);
  assert.equal(check().status, 1);
  assert.match(check().stderr, /docs\/not-written\.md, which llms\.txt links to/);
});
