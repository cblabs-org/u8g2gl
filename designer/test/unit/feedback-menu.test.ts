/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/feedback-menu.test.ts
 * Purpose: Holds Feedback's links to the issue forms they open: GitHub drops a
 *          form name or a field it does not know without a word, so a renamed
 *          field would only be noticed by its reports arriving empty.
 * Description: Reads `.github/ISSUE_TEMPLATE/`. The forms are this project's
 *              own and plain, so their ids and labels are read by line.
 *
 * Exports: none; Playwright runner tests.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { buildFacts, factsText } from '../../src/host/build-facts';
import { DETAILS_FIELD, feedbackMenu } from '../../src/ui/feedback-menu';

const FORMS = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.github', 'ISSUE_TEMPLATE');
const form = (name: string): string => readFileSync(join(FORMS, name), 'utf8');

const FACTS = buildFacts({ place: 'hosted', core: '0.47.44', release: '0.47.44-beta.1', commit: undefined }, 'Firefox/140.0 (Linux)');
const LINKS = feedbackMenu(FACTS).map((item) => new URL(item.href ?? ''));

test('each link opens a form there is, and fills in only fields that form has', () => {
  expect(LINKS.map((link) => link.searchParams.get('template'))).toEqual(['bug.yml', 'feature.yml']);
  expect(readdirSync(FORMS).sort()).toEqual(['bug.yml', 'config.yml', 'feature.yml']);
  for (const link of LINKS) {
    const name = link.searchParams.get('template') ?? '';
    const ids = [...form(name).matchAll(/^ {4}id: (\S+)$/gm)].map((match) => match[1]);
    const filled = [...link.searchParams.keys()].filter((key) => key !== 'template');
    expect(filled, name).toEqual([DETAILS_FIELD]);
    for (const field of filled) expect(ids, name).toContain(field);
  }
});

test('the facts are all a link carries', () => {
  for (const link of LINKS) expect(link.searchParams.get(DETAILS_FIELD)).toBe(factsText(FACTS));
});

test('each form gives its own label, and security problems go to private reporting', () => {
  expect(form('bug.yml')).toMatch(/^labels: \[bug\]$/m);
  expect(form('feature.yml')).toMatch(/^labels: \[enhancement\]$/m);
  expect(form('config.yml')).toMatch(/^blank_issues_enabled: true$/m);
  expect(form('config.yml')).toContain('url: https://github.com/cblabs-org/u8g2gl/security/advisories/new');
});
