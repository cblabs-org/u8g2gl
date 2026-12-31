/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/generate-firebase-json.test.mjs
 * Purpose: Proves the generated headers are hosting_design.md 11.1's, read
 *          from that section rather than copied, and that the designer's
 *          policy names no outside origin. A header test that restates the
 *          generator's own strings would pass whatever they were.
 * Description: The expected values are parsed from the first code block of
 *              11.1. The demo differs from it in exactly one way: every
 *              `https://` source is removed (the demo never contacts Google),
 *              so the test applies that one rule to the document's policy and
 *              compares the result directive by directive; what accounts add is
 *              checked against that. Every other header
 *              must match the document's text exactly. Also checked: caching
 *              (immutable for hashed files, revalidate for pages, and no path
 *              under both), the landing site's policy and its `/designer` and `/help`
 *              redirects (the second must lead to a page this repository has,
 *              from the address the CLI prints), and the command line, run as a real process in tmp/hosting-test/.
 *              Run: node --test scripts/hosting/generate-firebase-json.test.mjs
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ACCOUNTS_CSP, DESIGNER_CSP, buildFirebaseJson, parseArgs } from './generate-firebase-json.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');

const config = buildFirebaseJson({
  landingSite: 'landing-site',
  designerSite: 'designer-site',
  designerOrigin: 'https://design.example.com',
  documentsRef: 'cli-v1.1.1',
});
const designer = config.hosting.find((h) => h.site === 'designer-site');
const landing = config.hosting.find((h) => h.site === 'landing-site');

// headerValue
// One header's value from a site's rules, for a source pattern.
function headerValue(site, source, key) {
  const rule = site.headers.find((r) => r.source === source);
  return rule?.headers.find((h) => h.key === key)?.value;
}

// designSection
// The headers of the designer site as 11.1 gives them: the first code block
// of that section, comments removed, continuation lines joined to their key.
function designSection() {
  const text = readFileSync(join(repo, 'docs', 'hosting_design.md'), 'utf8');
  const start = text.indexOf('### 11.1 Response headers');
  assert.ok(start >= 0, 'section 11.1 not found');
  const block = text.slice(start).match(/```\n([\s\S]*?)```/)[1];
  const headers = {};
  let current = null;
  for (const raw of block.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '');
    const header = line.match(/^([A-Za-z-]+):\s*(.*)$/);
    if (header) {
      current = header[1];
      headers[current] = header[2];
    } else if (current !== null && line.trim() !== '') {
      headers[current] += ` ${line.trim()}`;
    }
  }
  for (const key of Object.keys(headers)) headers[key] = headers[key].trim();
  return headers;
}

// directives
// A policy as {name: [sources]}.
function directives(policy) {
  return Object.fromEntries(
    policy.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const [name, ...sources] = d.split(/\s+/);
      return [name, sources];
    }),
  );
}

test('the designer sends every header 11.1 lists, with the same values', () => {
  const doc = designSection();
  const sent = Object.fromEntries(designer.headers.find((r) => r.source === '**').headers.map((h) => [h.key, h.value]));
  assert.deepEqual(Object.keys(sent).sort(), Object.keys(doc).sort());
  for (const key of Object.keys(doc)) {
    if (key === 'Content-Security-Policy') continue;
    assert.equal(sent[key], doc[key], key);
  }
});

test('the designer policy is 11.1 minus its https sources, directive by directive', () => {
  const expected = directives(designSection()['Content-Security-Policy']);
  for (const name of Object.keys(expected)) {
    expected[name] = expected[name].filter((source) => !source.startsWith('https://'));
  }
  assert.deepEqual(directives(DESIGNER_CSP), expected);
});

test('the designer policy names no outside origin', () => {
  assert.doesNotMatch(DESIGNER_CSP, /https?:|\/\/|\*|google|gstatic/i);
  assert.equal(headerValue(designer, '**', 'Content-Security-Policy'), DESIGNER_CSP);
  const policy = directives(DESIGNER_CSP);
  assert.deepEqual(policy['default-src'], ["'none'"]);
  assert.ok(policy['script-src'].includes("'wasm-unsafe-eval'"));
  assert.ok(!policy['script-src'].includes("'unsafe-eval'"));
  assert.ok(!policy['script-src'].includes("'unsafe-inline'"));
  assert.deepEqual(policy['frame-ancestors'], ["'none'"]);
});

test('accounts, only when asked for, add four origins to the designer policy and change nothing else', () => {
  const sites = { landingSite: 'landing-site', designerSite: 'designer-site', designerOrigin: 'https://design.example.com', documentsRef: 'cli-v1.1.1' };
  assert.deepEqual(buildFirebaseJson({ ...sites, accounts: 'false' }), config);
  const on = buildFirebaseJson({ ...sites, ...parseArgs(['--accounts', 'true']), out: undefined });
  assert.equal(headerValue(on.hosting[1], '**', 'Content-Security-Policy'), ACCOUNTS_CSP);
  assert.deepEqual(JSON.parse(JSON.stringify(on).replaceAll(ACCOUNTS_CSP, DESIGNER_CSP)), config);
  const before = directives(DESIGNER_CSP);
  const after = directives(ACCOUNTS_CSP);
  assert.deepEqual(Object.keys(after), Object.keys(before));
  const added = Object.keys(after).flatMap((name) => after[name].filter((source) => !before[name].includes(source)).map((source) => `${name} ${source}`));
  assert.deepEqual(added, [
    'script-src https://apis.google.com',
    'connect-src https://identitytoolkit.googleapis.com',
    'connect-src https://securetoken.googleapis.com',
    'connect-src https://firestore.googleapis.com',
  ]);
  for (const name of Object.keys(before)) for (const source of before[name]) assert.ok(after[name].includes(source), `${name} ${source}`);
});

test('hashed files and versioned built-in fonts are immutable for a year; pages, samples and fixed-name files revalidate', () => {
  assert.equal(headerValue(designer, '**/assets/**', 'Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(headerValue(designer, '/v*/fonts/builtin/**', 'Cache-Control'), 'public, max-age=31536000, immutable');
  for (const source of ['/', '**/', '**/*.html', '**/framework-wasm/**', '/fonts/builtin/**', '/beta/fonts/builtin/**', '**/samples/**']) {
    assert.equal(headerValue(designer, source, 'Cache-Control'), 'no-cache', source);
  }
  for (const source of ['/', '**/*.html', '**/*.css', '**/*.js']) {
    assert.equal(headerValue(landing, source, 'Cache-Control'), 'no-cache', `landing ${source}`);
  }
  for (const source of ['/img/**', '/logo/**']) {
    assert.equal(headerValue(landing, source, 'Cache-Control'), 'public, max-age=86400', `landing ${source}`);
  }
});

test('no cache rule overlaps another, and security rules carry no cache header', () => {
  const cacheRules = designer.headers.filter((r) => r.headers.some((h) => h.key === 'Cache-Control'));
  assert.equal(cacheRules.length, 9);
  assert.ok(!designer.headers.find((r) => r.source === '**').headers.some((h) => h.key === 'Cache-Control'));
  // The assets rule and the revalidate rules can never match one path.
  assert.ok(cacheRules.every((r) => r.source === '**/assets/**' || !r.source.includes('assets')));
  const landingCacheRules = landing.headers.filter((r) => r.headers.some((h) => h.key === 'Cache-Control'));
  assert.equal(landingCacheRules.length, 6);
  assert.ok(!landing.headers.find((r) => r.source === '**').headers.some((h) => h.key === 'Cache-Control'));
});

test('noindex adds X-Robots-Tag to both dev sites and never to prod', () => {
  assert.equal(headerValue(landing, '**', 'X-Robots-Tag'), undefined);
  assert.equal(headerValue(designer, '**', 'X-Robots-Tag'), undefined);
  const dev = buildFirebaseJson({
    landingSite: 'landing-site',
    designerSite: 'designer-site',
    designerOrigin: 'https://design.dev.example.com',
    documentsRef: 'cli-v1.1.1',
    noindex: 'true',
  });
  for (const site of dev.hosting) {
    assert.equal(headerValue(site, '**', 'X-Robots-Tag'), 'noindex, nofollow');
  }
  assert.match(readFileSync(join(repo, '.github', 'workflows', 'hosting-dev.yml'), 'utf8'), /--noindex true/);
  assert.doesNotMatch(readFileSync(join(repo, '.github', 'workflows', 'hosting-release.yml'), 'utf8'), /--noindex/);
});

test('the landing policy allows Google Analytics and no other outside source', () => {
  const sent = headerValue(landing, '**', 'Content-Security-Policy');
  assert.notEqual(sent, DESIGNER_CSP);
  const policy = directives(sent);
  const outside = Object.entries(policy).flatMap(([name, sources]) =>
    sources.filter((source) => !source.startsWith("'")).map((source) => `${name} ${source}`));
  assert.deepEqual(outside.sort(), [
    'connect-src https://*.google-analytics.com',
    'script-src https://www.googletagmanager.com',
  ]);
  assert.doesNotMatch(sent, /unsafe-/);
  assert.deepEqual(policy['default-src'], ["'none'"]);
  assert.deepEqual(policy['frame-ancestors'], ["'none'"]);
});

test('the landing site redirects /designer, sends the common headers and uploads no tests', () => {
  assert.ok(landing.redirects.some((r) => r.source === '/designer' && r.destination === 'https://design.example.com' && r.type === 301));
  assert.ok(landing.redirects.some((r) => r.source === '/designer/**' && r.destination === 'https://design.example.com'));
  for (const key of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy']) {
    assert.equal(headerValue(landing, '**', key), designSection()[key], key);
  }
  for (const pattern of ['README.md', 'test/**', 'scripts/**']) assert.ok(landing.ignore.includes(pattern), pattern);
});

// helpProblems
// What is wrong with the address the CLI prints and where the site sends it.
//   redirects — the landing site's redirects
//   printed   — the CLI's address for the page
function helpProblems(redirects, printed) {
  const { origin, pathname } = new URL(printed);
  const problems = origin === 'https://u8g2gl.com' ? [] : [`${printed} is not on the site`];
  const redirect = redirects.find((r) => r.source === pathname);
  if (redirect === undefined) return [...problems, `nothing forwards ${pathname}`];
  if (redirect.type !== 302) problems.push('the redirect is not temporary');
  const main = 'https://github.com/cblabs-org/u8g2gl/blob/cli-v1.1.1/';
  const page = redirect.destination.slice(main.length);
  if (!redirect.destination.startsWith(main) || page !== 'docs/reference/messages.md' || !existsSync(join(repo, page))) {
    problems.push(`${redirect.destination} is not the page of messages`);
  }
  return problems;
}

test('/help, the address the CLI prints, leads to the page of messages', () => {
  const source = readFileSync(join(repo, 'cli', 'src', 'core', 'schema', 'problem-codes.ts'), 'utf8');
  const printed = source.match(/HELP_PAGE_URL = '([^']+)'/)[1];
  assert.deepEqual(helpProblems(landing.redirects, printed), []);
  // Each fault, planted.
  const help = landing.redirects.find((r) => r.source === '/help');
  assert.deepEqual(helpProblems([], printed), ['nothing forwards /help']);
  assert.deepEqual(helpProblems(landing.redirects, 'https://u8g2gl.com/helps'), ['nothing forwards /helps']);
  assert.deepEqual(helpProblems([{ ...help, type: 301 }], printed), ['the redirect is not temporary']);
  const moved = help.destination.replace('messages.md', 'message.md');
  assert.deepEqual(helpProblems([{ ...help, destination: moved }], printed), [`${moved} is not the page of messages`]);
});

test('/docs/ leads to the same release\'s documents as /help, for good', () => {
  const at = (source) => landing.redirects.find((r) => r.source === source);
  assert.deepEqual([at('/docs'), at('/docs/:path*')], [
    { source: '/docs', destination: 'https://github.com/cblabs-org/u8g2gl/blob/cli-v1.1.1/docs/README.md', type: 302 },
    { source: '/docs/:path*', destination: 'https://github.com/cblabs-org/u8g2gl/blob/cli-v1.1.1/docs/:path*', type: 302 },
  ]);
  // What ships with the runtime links there, and to documents that exist.
  const used = ['scripts/examples.mjs', 'scripts/build-arduino-library.mjs', 'cli/README.md'].map((file) => readFileSync(join(repo, file), 'utf8'));
  for (const text of used) assert.match(text, /https:\/\/u8g2gl\.com\//);
  for (const [, page] of used.join('\n').matchAll(/https:\/\/u8g2gl\.com\/(docs\/[\w./-]+\.md)/g)) assert.ok(existsSync(join(repo, page)), page);
});

test('usage events go to their service only when asked for, and nothing else changes', () => {
  const sites = { landingSite: 'landing-site', designerSite: 'designer-site', designerOrigin: 'https://design.example.com', documentsRef: 'cli-v1.1.1' };
  assert.ok(config.hosting.every((site) => site.rewrites === undefined));
  assert.deepEqual(buildFirebaseJson({ ...sites, eventsRewrite: 'false' }), config);
  const on = buildFirebaseJson({ ...sites, ...parseArgs(['--events-rewrite', 'true']), out: undefined });
  const { rewrites, ...rest } = on.hosting[1];
  assert.deepEqual([on.hosting[0], rest], config.hosting);
  assert.equal(rewrites.length, 1);
  assert.equal(rewrites[0].source, '/api/events');
  // The service and region the workload root makes.
  const events = readFileSync(join(repo, 'infra', 'workload', 'events.tf'), 'utf8');
  const region = readFileSync(join(repo, 'infra', 'workload', 'variables.tf'), 'utf8').match(/variable "region" \{[\s\S]*?default\s+= "([^"]+)"/)[1];
  assert.deepEqual(rewrites[0].run, { serviceId: events.match(/events_service\s+= "([^"]+)"/)[1], region });
});

test('the deploys take the setting from their environment, and the rehearsal leaves it off', () => {
  const workflow = (name) => readFileSync(join(repo, '.github', 'workflows', name), 'utf8');
  const setting = "EVENTS_REWRITE: ${{ vars.HOSTING_EVENTS_REWRITE || 'false' }}";
  const uses = (text) => text.split('--events-rewrite "$EVENTS_REWRITE"').length - 1;
  assert.ok(workflow('hosting-dev.yml').includes(setting));
  assert.equal(uses(workflow('hosting-dev.yml')), 1);
  const [before, production] = workflow('hosting-release.yml').split('\n  production:\n');
  assert.ok(production.includes(setting));
  assert.equal(uses(production), 1);
  assert.doesNotMatch(before, /events-rewrite/i);
});

test('bad inputs are refused', () => {
  const ok = { landingSite: 'a', designerSite: 'b', designerOrigin: 'https://design.example.com', documentsRef: 'cli-v1.1.1' };
  assert.throws(() => buildFirebaseJson({ ...ok, landingSite: '' }), /landingSite is required/);
  assert.throws(() => buildFirebaseJson({ ...ok, designerOrigin: 'http://design.example.com' }), /https origin/);
  assert.throws(() => buildFirebaseJson({ ...ok, designerOrigin: 'https://design.example.com/' }), /https origin/);
  assert.throws(() => buildFirebaseJson({ ...ok, documentsRef: undefined }), /documentsRef is required/);
  assert.throws(() => buildFirebaseJson({ ...ok, documentsRef: 'a/b' }), /must be a tag/);
  assert.throws(() => buildFirebaseJson({ ...ok, eventsRewrite: 'yes' }), /true or false/);
  assert.throws(() => buildFirebaseJson({ ...ok, accounts: 'yes' }), /true or false/);
  assert.throws(() => buildFirebaseJson({ ...ok, noindex: 'yes' }), /true or false/);
  assert.throws(() => parseArgs(['--landing-sit', 'x']), /Unknown/);
});

test('the command line writes the same file', () => {
  const dir = join(repo, 'tmp', 'hosting-test');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, 'firebase.json');
  try {
    execFileSync(process.execPath, [
      join(here, 'generate-firebase-json.mjs'),
      '--landing-site', 'landing-site', '--designer-site', 'designer-site',
      '--designer-origin', 'https://design.example.com', '--documents-ref', 'cli-v1.1.1', '--out', out,
    ]);
    assert.deepEqual(JSON.parse(readFileSync(out, 'utf8')), config);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
