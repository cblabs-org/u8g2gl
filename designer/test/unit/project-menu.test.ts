/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/project-menu.test.ts
 * Purpose: What the side bar's two menus hold (ui_spec §6): the project menu
 *          in the demo, in a folder and in the local designer, each entry
 *          calling the command it names, and Help's links.
 * Description: `projectMenu()` is a pure function of what a place offers.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { HELP_MENU } from '../../src/ui/help-menu';
import type { MenuItem } from '../../src/ui/menu-item';
import { generateLabel, projectMenu, type Openings, type ProjectOffer } from '../../src/ui/project-menu';

/** Every command called, in order. */
let called: string[] = [];
test.beforeEach(() => {
  called = [];
});

const call = (name: string) => (): void => void called.push(name);
const OPENINGS: Openings = {
  samples: [
    { id: 'smoke', name: 'First screen' },
    { id: 'departures', name: 'Departures board' },
    { id: 'empty', name: 'Empty project' },
  ],
  openSample: (id) => void called.push(`sample ${id}`),
  openZip: call('zip'),
  openFolder: call('folder'),
};
const DEMO = { place: 'demo', openings: OPENINGS, unsaved: true, saveAll: call('save'), download: call('download') } as const satisfies ProjectOffer;
const FOLDER = {
  place: 'folder',
  openings: OPENINGS,
  unsaved: true,
  saveAll: call('save'),
  folder: 'my_sketch',
  reopen: call('reopen'),
  forget: call('forget'),
  generate: { label: 'Save and generate', run: call('generate') },
} as const satisfies ProjectOffer;

const labels = (items: readonly MenuItem[]): string[] => items.map((item) => item.label);
const disabled = (items: readonly MenuItem[]): string[] => labels(items.filter((item) => item.disabled === true));

test('the demo offers every opening, Save all and the download', () => {
  const menu = projectMenu(DEMO);
  expect(labels(menu)).toEqual(['New', 'Open a sample', 'Open a zip…', 'Open a folder…', 'Save all', 'Download .zip with generated code']);
  expect(labels(menu[1]?.items ?? [])).toEqual(['First screen', 'Departures board']);
  expect(disabled(menu)).toEqual([]);
});

test('a folder offers the same openings, its own, Save all and Generate', () => {
  expect(labels(projectMenu(FOLDER))).toEqual([
    'New', 'Open a sample', 'Open a zip…', 'Open a folder…', 'Reopen my_sketch', 'Forget this folder', 'Save all', 'Save and generate',
  ]);
});

test('the local designer offers Save all and Generate, one at a time, and nothing that leaves the project', () => {
  const local = { place: 'local', unsaved: true, saveAll: call('save'), generate: { label: generateLabel(true), run: call('generate') } } as const;
  const menu = projectMenu(local);
  expect(labels(menu)).toEqual(['Save all', 'Save and generate']);
  for (const item of menu) item.onSelect?.();
  expect(called).toEqual(['save', 'generate']);
  const running = projectMenu({ ...local, unsaved: false, generate: { label: generateLabel(false), run: undefined } });
  expect(labels(running)).toEqual(['Save all', 'Generate']);
  expect(disabled(running)).toEqual(['Save all', 'Generate']);
  expect(labels(projectMenu({ ...local, generate: undefined }))).toEqual(['Save all']);
});

test('each entry calls the command it names', () => {
  for (const item of projectMenu(DEMO)) item.onSelect?.();
  for (const item of projectMenu(DEMO)[1]?.items ?? []) item.onSelect?.();
  expect(called).toEqual(['sample empty', 'zip', 'folder', 'save', 'download', 'sample smoke', 'sample departures']);
  called = [];
  for (const item of projectMenu(FOLDER)) item.onSelect?.();
  expect(called).toEqual(['sample empty', 'zip', 'folder', 'reopen', 'forget', 'save', 'generate']);
});

test('an entry with nothing to do is disabled, and one that cannot apply is not there', () => {
  expect(disabled(projectMenu({ ...DEMO, unsaved: false, download: undefined }))).toEqual(['Save all', 'Download .zip with generated code']);
  expect(disabled(projectMenu({ ...FOLDER, reopen: undefined, generate: { label: 'Generate', run: undefined } }))).toEqual(['Reopen my_sketch', 'Generate']);
  expect(labels(projectMenu({ ...DEMO, openings: { ...OPENINGS, openFolder: undefined } }))).not.toContain('Open a folder…');
  expect(labels(projectMenu({ ...DEMO, openings: { ...OPENINGS, samples: [] } }))).not.toContain('Open a sample');
  const readOnly = labels(projectMenu({ ...FOLDER, forget: undefined, generate: 'read-only' }));
  expect(readOnly).not.toContain('Forget this folder');
  expect(readOnly.at(-1)).toBe('Save all');
});

test('Help is links, all to the manual or the repository', () => {
  expect(labels(HELP_MENU)).toEqual(['Quickstart', 'Tutorials', 'Reference', 'Messages explained', 'Report a problem']);
  for (const item of HELP_MENU) expect(item.href, item.label).toMatch(/^https:\/\/(github\.com\/cblabs-org\/u8g2gl\/|u8g2gl\.com\/help$)/);
});
