/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/hosted-folder-guide.test.ts
 * Purpose: Holds docs/hosted-folder.md to the designer. Its reader follows it
 *          on the page, so a label or a message it quotes must be the one
 *          there: changing the designer's words fails here until the guide
 *          says the same.
 * Description: In the guide, **bold** is a control of the designer's and
 *              “curly quotes” are what it says. Another program's buttons are
 *              in *italics*, and bold that is no label is named in LEADS. Most words come from the designer's text
 *              modules; those written in a component are found in its source.
 *              The guide's links within the repository must lead somewhere.
 *
 * Exports: none; Playwright runner tests.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROVIDER_NAMES } from '../../src/accounts/account-provider';
import * as accountText from '../../src/accounts/account-text';
import * as demoText from '../../src/ui/demo-text';
import * as folderText from '../../src/ui/folder-text';
import { VIEW_NAME } from '../../src/ui/activity-views';
import { PROJECT_MENU } from '../../src/ui/project-menu';

const DESIGNER = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = resolve(DESIGNER, '..', 'docs');
const GUIDE = readFileSync(join(DOCS, 'hosted-folder.md'), 'utf8');
/** With each line break as the space it is read as. */
const TEXT = GUIDE.replace(/\s+/g, ' ');

/** Bold in the guide that starts a list or a paragraph, or is a key to press, and is no label. */
const LEADS = [
  'What you need:', 'Keep a backup, or use git.', 'If something goes wrong:', 'For a new project:', 'For a project you already have:',
  'In the Arduino IDE:', 'In PlatformIO:', 'Use zips.', 'Use the local designer.', '⌘⌥S',
];

/** Labels and messages written in a component, and the source each is in. */
const IN_SOURCE: Readonly<Record<string, string>> = {
  Menu: 'ui/activity-bar.tsx',
  'Sign in': 'ui/account-button.tsx',
  'Choose a display…': 'ui/canvas-panel.tsx',
  'Use this display': 'forms/project-editor.tsx',
  Copy: 'forms/project-editor.tsx',
  'Keep mine': 'ui/editor-panel.tsx',
  'Take theirs': 'ui/editor-panel.tsx',
  'This file changed on disk while you were editing it. Nothing has been overwritten.': 'ui/editor-panel.tsx',
  Problems: 'ui/app.tsx',
  Run: 'ui/test-run-controls.tsx',
  Reopen: 'ui/open-folder-page.tsx',
};

// wordsIn
// Every string in a value, however deep.
function wordsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(wordsIn) : [];
}

/** Everything the designer's text modules say. */
const SAID: readonly string[] = [
  ...[accountText, demoText, folderText, VIEW_NAME, PROJECT_MENU].flatMap(wordsIn),
  ...Object.values(PROVIDER_NAMES).map((name) => `Continue with ${name}`),
  accountText.problemText({ kind: 'popup-blocked', code: '' }),
  accountText.problemText({ kind: 'other-provider', code: '', use: 'github' }),
];

// inSource
// Whether a component's source, where one is named for it, has the words.
function inSource(words: string): boolean {
  const file = IN_SOURCE[words];
  return file !== undefined && readFileSync(join(DESIGNER, 'src', file), 'utf8').includes(words);
}

test('every label the guide names is one of the designer’s', () => {
  const labels = [...TEXT.matchAll(/\*\*(.+?)\*\*/g)].map((match) => match[1] ?? '').filter((label) => !LEADS.includes(label));
  expect(labels.length).toBeGreaterThan(20);
  expect(labels.filter((label) => !SAID.includes(label) && !inSource(label))).toEqual([]);
});

test('every message the guide quotes is one the designer says', () => {
  const quotes = [...TEXT.matchAll(/“(.+?)”/g)].map((match) => match[1] ?? '');
  expect(quotes.length).toBeGreaterThan(5);
  expect(quotes.filter((quote) => !SAID.some((said) => said.includes(quote)) && !inSource(quote))).toEqual([]);
});

test('the exceptions above are all still in the guide', () => {
  expect([...LEADS, ...Object.keys(IN_SOURCE)].filter((words) => !TEXT.includes(words))).toEqual([]);
});

test('the guide is where the designer links to, and its own links lead somewhere', () => {
  expect(folderText.FOLDER_GUIDE.href).toBe('https://github.com/cblabs-org/u8g2gl/blob/main/docs/hosted-folder.md');
  const slug = (heading: string): string => heading.toLowerCase().replace(/[^\w\- ]/g, '').replaceAll(' ', '-');
  const links = [...TEXT.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1] ?? '').filter((link) => !link.startsWith('https:'));
  expect(links.length).toBeGreaterThan(4);
  for (const link of links) {
    const [file = '', anchor] = link.split('#');
    const path = file === '' ? join(DOCS, 'hosted-folder.md') : join(DOCS, file);
    expect(existsSync(path), link).toBe(true);
    if (anchor === undefined) continue;
    const headings = [...readFileSync(path, 'utf8').matchAll(/^#+ (.+)$/gm)].map((match) => slug(match[1] ?? ''));
    expect(headings, link).toContain(anchor);
  }
});
