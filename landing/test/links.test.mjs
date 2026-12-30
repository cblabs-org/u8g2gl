/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/test/links.test.mjs
 *
 * Purpose: Every link and file reference on the landing site leads somewhere:
 *          local files and anchors exist, and links into this repository on
 *          GitHub name files that are in the checkout. llms.txt is held to the
 *          same, and to the form agents expect of it. Also that the
 *          privacy notice and the terms are the current builds of their sources.
 *
 * Description: Offline, so a fork or a flaky network cannot fail it: a GitHub
 *              `blob/main` link is checked against the working tree, which is
 *              what main will hold once this change merges. Any other outside
 *              link must be in EXTERNAL, where adding one is a reviewed act.
 *              Run: node --test landing/test/*.test.mjs
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { NOTICES, render } from '../scripts/build-notices.mjs';
import { LANDING, readSiteFile, REPO } from './server.mjs';

const REPO_URL = 'https://github.com/cblabs-org/u8g2gl';

/** Outside links that cannot be checked from the checkout. */
const EXTERNAL = [
  'https://firebase.google.com/support/privacy',
  'https://github.com/cblabs-org',
  'https://github.com/cblabs-org/u8g2gl/security/advisories/new',
  'https://github.com/matthewmcneill',
  'https://github.com/olikraus',
  'https://github.com/olikraus/u8g2',
  'https://github.com/olikraus/u8g2/wiki',
  'https://ico.org.uk/make-a-complaint/',
];

// inRepository
// Whether a link into this repository on GitHub names something in the checkout.
function inRepository(link) {
  const match = link.slice(REPO_URL.length).match(/^\/(?:blob|tree)\/main\/([^#?]+)/);
  return match !== null && existsSync(join(REPO, match[1]));
}

const pages = readdirSync(LANDING).filter((name) => name.endsWith('.html'));

// linksOf
// Every href, src and srcset on a page.
function linksOf(page) {
  const html = readFileSync(join(LANDING, page), 'utf8');
  return [...html.matchAll(/\s(?:href|src|srcset)="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
}

// hasAnchor
// Whether a page declares an id.
function hasAnchor(page, id) {
  return readFileSync(join(LANDING, page), 'utf8').includes(`id="${id}"`);
}

for (const page of pages) {
  test(`${page}: every link leads somewhere`, () => {
    const links = linksOf(page);
    assert.ok(links.length > 0);
    for (const link of links) {
      if (link.startsWith('mailto:')) {
        assert.equal(link, 'mailto:privacy@u8g2gl.com');
      } else if (link === REPO_URL || EXTERNAL.includes(link)) {
        continue;
      } else if (link.startsWith(`${REPO_URL}/`)) {
        assert.ok(inRepository(link), `not in the repository: ${link}`);
      } else if (link.startsWith('https://design.u8g2gl.com/')) {
        continue;
      } else if (/^[a-z]+:/i.test(link)) {
        assert.fail(`unlisted outside link: ${link}`);
      } else {
        const [file, anchor] = link.split('#');
        const target = file === '' ? page : file;
        assert.ok(existsSync(join(LANDING, target)), `missing file: ${link}`);
        if (anchor !== undefined) assert.ok(hasAnchor(target, anchor), `missing anchor: ${link}`);
      }
    }
  });
}

test('llms.txt has its form, is served as text, and every link leads somewhere', () => {
  const { body, type } = readSiteFile('/llms.txt');
  const text = body.toString('utf8');
  assert.equal(type, 'text/plain; charset=utf-8');
  assert.match(text, /^# U8G2GL\n\n> \S.*\n/);
  const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.includes(`${REPO_URL}/blob/main/docs/agents.md`));
  for (const link of links) assert.ok(link === REPO_URL || inRepository(link), `not in the repository: ${link}`);
});

for (const notice of NOTICES) test(`${notice.page} is the current build of ${notice.source}`, () => {
  const markdown = readFileSync(join(REPO, notice.source), 'utf8');
  assert.equal(readFileSync(join(LANDING, notice.page), 'utf8'), render(markdown, notice));
});

test('the skill the site offers is the one the package installs, served as text', () => {
  const offered = readSiteFile('/skills/u8g2gl/SKILL.md');
  assert.equal(offered.body.toString('utf8'), readFileSync(join(REPO, 'cli/skills/u8g2gl/SKILL.md'), 'utf8'));
  assert.equal(offered.type, 'text/markdown; charset=utf-8');
});

test('the agents page names every folder and command of `u8g2gl skill install`', () => {
  const page = readFileSync(join(LANDING, 'agents.html'), 'utf8');
  const reference = readFileSync(join(REPO, 'docs/reference/cli.md'), 'utf8');
  for (const folder of ['.claude/skills/u8g2gl/', '.agents/skills/u8g2gl/', '~/.claude/skills/u8g2gl/', '~/.gemini/config/skills/u8g2gl/']) {
    assert.ok(page.includes(`<code>${folder}</code>`), folder);
    assert.ok(reference.includes(folder), `cli.md: ${folder}`);
  }
  for (const agent of ['claude', 'antigravity']) {
    for (const scope of ['', ' --global']) assert.ok(page.includes(`>npx u8g2gl@latest skill install --for ${agent}${scope}</code>`), agent + scope);
  }
});

test('the pages load nothing from another origin', () => {
  for (const page of pages) {
    const html = readFileSync(join(LANDING, page), 'utf8');
    assert.doesNotMatch(html, /<(script|img|iframe|source)[^>]+(src|srcset)="(https?:)?\/\//);
    assert.doesNotMatch(html, /<link[^>]+href="(https?:)?\/\//);
  }
  for (const sheet of ['style.css', 'tokens.css']) {
    assert.doesNotMatch(readFileSync(join(LANDING, sheet), 'utf8'), /@import|url\(/);
  }
});
