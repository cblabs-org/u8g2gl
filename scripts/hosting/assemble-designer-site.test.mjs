/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/assemble-designer-site.test.mjs
 * Purpose: Every address rule of Q9 and Q12: fixture version lists in, trees
 *          out, and the landing staging.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addBanner, assembleSite, planSite, stageLanding } from './assemble-designer-site.mjs';

const PAGE = '<html><head></head><body><div id="root"></div></body></html>';

// tree
// planSite's answer as a plain object, for one comparison per case.
const tree = (versions) => Object.fromEntries(planSite(versions).paths);

test('before any stable, / and /beta/ serve the newest beta, with the banner', () => {
  const versions = ['0.47.2-beta.1', '0.47.2-beta.2', '0.48.0-beta.1'];
  assert.deepEqual(tree(versions), {
    '/': '0.48.0-beta.1',
    '/beta/': '0.48.0-beta.1',
    '/v0.47.2-beta.1/': '0.47.2-beta.1',
    '/v0.47.2-beta.2/': '0.47.2-beta.2',
    '/v0.48.0-beta.1/': '0.48.0-beta.1',
    '/v0.47/': '0.47.2-beta.2',
    '/v0.48/': '0.48.0-beta.1',
  });
  assert.equal(planSite(versions).banner, true);
});

test('a stable takes / and drops the banner; a newer beta takes only /beta/', () => {
  const versions = ['0.47.2', '0.47.3-beta.1', '0.47.1'];
  const paths = tree(versions);
  assert.equal(paths['/'], '0.47.2');
  assert.equal(paths['/beta/'], '0.47.3-beta.1');
  assert.equal(paths['/v0.47/'], '0.47.2', 'a MINOR alias keeps its newest stable over a newer beta');
  assert.equal(paths['/v0.47.3-beta.1/'], '0.47.3-beta.1');
  assert.equal(planSite(versions).banner, false);
});

test('/beta/ follows the stable when no pre-release is above it', () => {
  assert.equal(tree(['0.47.2-beta.1', '0.47.2-rc.1', '0.47.2'])['/beta/'], '0.47.2');
});

test('an rc above the beta takes /beta/, and / only once nothing else can', () => {
  const paths = tree(['0.47.2-beta.3', '0.47.2-rc.1']);
  assert.equal(paths['/beta/'], '0.47.2-rc.1');
  assert.equal(paths['/'], '0.47.2-beta.3');
  assert.equal(paths['/v0.47/'], '0.47.2-rc.1');
  assert.equal(tree(['0.47.2-rc.1'])['/'], '0.47.2-rc.1');
});

test('a MINOR with only pre-releases points at its newest, beside a stable MINOR', () => {
  const paths = tree(['0.47.2', '0.48.0-beta.1', '0.48.0-beta.10', '0.48.0-beta.2']);
  assert.equal(paths['/v0.48/'], '0.48.0-beta.10');
  assert.equal(paths['/v0.47/'], '0.47.2');
  assert.equal(paths['/'], '0.47.2');
});

test('dev builds are nowhere, and a list of nothing else is refused', () => {
  const paths = tree(['0.47.2-beta.1', '0.47.3-dev.1']);
  assert.ok(!Object.values(paths).includes('0.47.3-dev.1'));
  assert.ok(!('/v0.47.3-dev.1/' in paths));
  assert.throws(() => planSite(['0.47.3-dev.1']), /no beta, rc or stable/);
  assert.throws(() => planSite(['0.47']), /not a release version/);
});

// archive
// A builds directory with one small build per version.
function archive(versions) {
  const builds = mkdtempSync(join(tmpdir(), 'u8g2gl-builds-'));
  for (const version of versions) {
    mkdirSync(join(builds, version, 'assets'), { recursive: true });
    writeFileSync(join(builds, version, 'index.html'), PAGE);
    writeFileSync(join(builds, version, 'assets', 'app.js'), version);
  }
  return builds;
}

test('the tree on disk: each path holds its build, and only / has the banner', () => {
  const builds = archive(['0.47.1-beta.1', '0.47.2-beta.1']);
  const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'site');
  assembleSite({ builds, current: '0.47.1-beta.1', out });
  const read = (path) => readFileSync(join(out, path), 'utf8');
  assert.equal(read('assets/app.js'), '0.47.2-beta.1');
  assert.equal(read('beta/assets/app.js'), '0.47.2-beta.1');
  assert.equal(read('v0.47.1-beta.1/assets/app.js'), '0.47.1-beta.1');
  assert.equal(read('v0.47/assets/app.js'), '0.47.2-beta.1');
  assert.match(read('index.html'), /id="u8g2gl-beta"/);
  assert.equal(read('beta/index.html'), PAGE);
  assert.equal(read('v0.47.2-beta.1/index.html'), PAGE);
});

test('a stable root has no banner, and a current build that is absent or dev is refused', () => {
  const builds = archive(['0.47.2', '0.47.3-dev.1']);
  const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'site');
  assembleSite({ builds, current: '0.47.2', out });
  assert.equal(readFileSync(join(out, 'index.html'), 'utf8'), PAGE);
  assert.ok(!existsSync(join(out, 'v0.47.3-dev.1')));
  assert.throws(() => assembleSite({ builds, current: '0.48.0', out }), /is not in/);
  assert.throws(() => assembleSite({ builds, current: '0.47.3-dev.1', out }), /never deployed/);
});

test('the banner is refused on a page it does not fit', () => {
  assert.throws(() => addBanner('<html></html>'), /beta banner/);
});

test('the landing site is copied without its tests, or a placeholder stands in', () => {
  const source = mkdtempSync(join(tmpdir(), 'u8g2gl-landing-'));
  const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'landing');
  assert.equal(stageLanding({ source, out }), 'placeholder');
  assert.ok(existsSync(join(out, 'index.html')));
  mkdirSync(join(source, 'tests'));
  for (const file of ['index.html', 'README.md', 'consent.js', 'consent.test.mjs', 'tests/a.mjs']) writeFileSync(join(source, file), 'x');
  assert.equal(stageLanding({ source, out }), 'copied');
  assert.ok(existsSync(join(out, 'consent.js')));
  for (const file of ['README.md', 'consent.test.mjs', 'tests']) assert.ok(!existsSync(join(out, file)), file);
});
