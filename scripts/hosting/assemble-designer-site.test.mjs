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
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { assembleSite, planSite, releaseHeldParts, stageLanding } from './assemble-designer-site.mjs';

const PAGE = '<html><head></head><body><div id="root"></div></body></html>';

// tree
// planSite's answer as a plain object, for one comparison per case.
const tree = (versions) => Object.fromEntries(planSite(versions).paths);

test('before any stable, / and /beta/ serve the newest beta', () => {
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
});

test('a stable takes /; a newer beta takes only /beta/', () => {
  const versions = ['0.47.2', '0.47.3-beta.1', '0.47.1'];
  const paths = tree(versions);
  assert.equal(paths['/'], '0.47.2');
  assert.equal(paths['/beta/'], '0.47.3-beta.1');
  assert.equal(paths['/v0.47/'], '0.47.2', 'a MINOR alias keeps its newest stable over a newer beta');
  assert.equal(paths['/v0.47.3-beta.1/'], '0.47.3-beta.1');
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

test('the tree on disk: each path holds its build, as it was released', () => {
  const builds = archive(['0.47.1-beta.1', '0.47.2-beta.1']);
  const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'site');
  assembleSite({ builds, current: '0.47.1-beta.1', out });
  const read = (path) => readFileSync(join(out, path), 'utf8');
  assert.equal(read('assets/app.js'), '0.47.2-beta.1');
  assert.equal(read('beta/assets/app.js'), '0.47.2-beta.1');
  assert.equal(read('v0.47.1-beta.1/assets/app.js'), '0.47.1-beta.1');
  assert.equal(read('v0.47/assets/app.js'), '0.47.2-beta.1');
  assert.equal(read('index.html'), PAGE);
  assert.equal(read('beta/index.html'), PAGE);
  assert.equal(read('v0.47.2-beta.1/index.html'), PAGE);
});

test('a stable root is served as it is, and a current build that is absent or dev is refused', () => {
  const builds = archive(['0.47.2', '0.47.3-dev.1']);
  const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'site');
  assembleSite({ builds, current: '0.47.2', out });
  assert.equal(readFileSync(join(out, 'index.html'), 'utf8'), PAGE);
  assert.ok(!existsSync(join(out, 'v0.47.3-dev.1')));
  assert.throws(() => assembleSite({ builds, current: '0.48.0', out }), /is not in/);
  assert.throws(() => assembleSite({ builds, current: '0.47.3-dev.1', out }), /never deployed/);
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

test("the website's links open the ref it is staged for, never main", () => {
  const source = fileURLToPath(new URL('../../landing', import.meta.url));
  const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'landing');
  stageLanding({ source, out, versions: ['1.1.1'], documentsRef: 'cli-v1.1.1' });
  const pages = readdirSync(out).filter((name) => /\.(html|txt)$/.test(name));
  assert.ok(pages.length >= 5);
  for (const page of pages) {
    const text = readFileSync(join(out, page), 'utf8');
    assert.doesNotMatch(text, /u8g2gl\/(blob|tree)\/main/, page);
    assert.match(text, /u8g2gl\/blob\/cli-v1\.1\.1\//, page);
  }
});

test('what needs 1.1.0 stays out of the landing site until a stable 1.1.0 is released', () => {
  const source = fileURLToPath(new URL('../../landing', import.meta.url));
  // Whether the page, its download and every mention of either were published.
  const published = (versions) => {
    const out = join(mkdtempSync(join(tmpdir(), 'u8g2gl-site-')), 'landing');
    stageLanding({ source, out, versions });
    const pages = ['index.html', 'privacy.html', 'terms.html', 'llms.txt'].map((file) => readFileSync(join(out, file), 'utf8'));
    for (const page of pages) assert.doesNotMatch(page, /<!-- (from \d|end)/);
    return {
      page: existsSync(join(out, 'agents.html')),
      skill: existsSync(join(out, 'skills/u8g2gl/SKILL.md')),
      mentions: pages.filter((page) => /agents\.html|skill install/.test(page)).length,
    };
  };
  const held = { page: false, skill: false, mentions: 0 };
  const shown = { page: true, skill: true, mentions: 4 };
  assert.deepEqual(published([]), held);
  assert.deepEqual(published(['1.0.0', '1.1.0-beta.1']), held);
  assert.deepEqual(published(['1.0.0', '1.1.0-rc.1']), held);
  assert.deepEqual(published(['1.0.0', '1.1.0']), shown);
  // A later beta, or a fix to 1.0, does not take it away again.
  assert.deepEqual(published(['1.0.0', '1.1.0', '1.2.0-beta.1']), shown);
  assert.deepEqual(published(['1.0.1', '1.1.0', '1.0.2']), shown);
});

test('a marker with no partner is refused', () => {
  assert.throws(() => releaseHeldParts('<!-- from 1.1.0 -->\n<a>\n', ['1.1.0']), /no partner/);
  assert.throws(() => releaseHeldParts('<a>\n<!-- end -->\n', ['1.1.0']), /no partner/);
});
