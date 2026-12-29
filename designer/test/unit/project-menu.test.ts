/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/project-menu.test.ts
 * Purpose: What the side bar's two menus hold (ui_spec §6): the project menu
 *          in the demo, in a folder and in the local designer, each entry
 *          calling the command it names, and Help's links; and what the
 *          Generate button above them says and does in each place.
 * Description: `projectMenu()` and `generateButton()` are pure functions of
 *              what a place offers.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { helpMenu } from '../../src/ui/help-menu';
import type { MenuItem } from '../../src/ui/menu-item';
import { GENERATE_HINT, generateButton, projectMenu, type Openings, type ProjectOffer } from '../../src/ui/project-menu';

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
  newFolder: call('new folder'),
};
const DEMO = { place: 'demo', openings: OPENINGS, unsaved: true, saveAll: call('save'), downloadSketch: call('sketch'), download: call('download'), openGenerate: call('box') } as const satisfies ProjectOffer;
const FOLDER = {
  place: 'folder',
  openings: OPENINGS,
  unsaved: true,
  saveAll: call('save'),
  folder: 'my_sketch',
  reopen: call('reopen'),
  forget: call('forget'),
  generate: { state: 'ready', run: call('generate') },
} as const satisfies ProjectOffer;

/** The menu a place shows, its Reset layout among the commands called. */
const menuOf = (offer: ProjectOffer): readonly MenuItem[] => projectMenu(offer, call('reset'));
const labels = (items: readonly MenuItem[]): string[] => items.map((item) => item.label);
const disabled = (items: readonly MenuItem[]): string[] => labels(items.filter((item) => item.disabled === true));

test('the demo offers every opening, Save project… and the downloads, the sketch first, and no Generate', () => {
  const menu = menuOf(DEMO);
  expect(labels(menu)).toEqual([
    'New', 'New project in a folder…', 'Open a sample', 'Open a zip…', 'Open a folder…', 'Save project…', 'Download Arduino sketch', 'Download .zip with generated code', 'Reset layout',
  ]);
  expect(labels(menu[2]?.items ?? [])).toEqual(['First screen', 'Departures board']);
  expect(disabled(menu)).toEqual([]);
});

test('a folder offers the same openings, its own, Save all and Generate', () => {
  expect(labels(menuOf(FOLDER))).toEqual([
    'New', 'New project in a folder…', 'Open a sample', 'Open a zip…', 'Open a folder…', 'Reopen my_sketch', 'Forget this folder', 'Save all', 'Save and generate', 'Reset layout',
  ]);
});

test('the local designer offers Save all and Generate, one at a time, and nothing that leaves the project', () => {
  const local = { place: 'local', unsaved: true, saveAll: call('save'), generate: { state: 'ready', run: call('generate') } } as const;
  const menu = menuOf(local);
  expect(labels(menu)).toEqual(['Save all', 'Save and generate', 'Reset layout']);
  for (const item of menu) item.onSelect?.();
  expect(called).toEqual(['save', 'generate', 'reset']);
  const running = menuOf({ ...local, unsaved: false, generate: { state: 'busy' } });
  expect(labels(running)).toEqual(['Save all', 'Generate', 'Reset layout']);
  expect(disabled(running)).toEqual(['Save all', 'Generate']);
  expect(labels(menuOf({ ...local, generate: undefined }))).toEqual(['Save all', 'Reset layout']);
});

test('Reset layout ends the menu in every place, in a group of its own, and never disabled', () => {
  for (const offer of [DEMO, FOLDER, { ...DEMO, unsaved: false }, { place: 'local', unsaved: false, saveAll: call('save'), generate: undefined }] as const) {
    expect(menuOf(offer).at(-1)).toMatchObject({ label: 'Reset layout', startsGroup: true });
    expect(menuOf(offer).at(-1)?.disabled).toBeUndefined();
  }
});

test('each entry calls the command it names', () => {
  for (const item of menuOf(DEMO)) item.onSelect?.();
  for (const item of menuOf(DEMO)[2]?.items ?? []) item.onSelect?.();
  expect(called).toEqual(['sample empty', 'new folder', 'zip', 'folder', 'save', 'sketch', 'download', 'reset', 'sample smoke', 'sample departures']);
  called = [];
  for (const item of menuOf(FOLDER)) item.onSelect?.();
  expect(called).toEqual(['sample empty', 'new folder', 'zip', 'folder', 'reopen', 'forget', 'save', 'generate', 'reset']);
});

test('an entry with nothing to do is disabled, and one that cannot apply is not there', () => {
  expect(disabled(menuOf({ ...DEMO, unsaved: false, downloadSketch: undefined, download: undefined }))).toEqual(['Save project…', 'Download Arduino sketch', 'Download .zip with generated code']);
  for (const generate of [{ state: 'busy' }, { state: 'waiting' }, { state: 'no-access', why: 'gone' }] as const) {
    expect(disabled(menuOf({ ...FOLDER, unsaved: false, reopen: undefined, generate }))).toEqual(['Reopen my_sketch', 'Save all', 'Generate']);
  }
  const noFolders = labels(menuOf({ ...DEMO, openings: { ...OPENINGS, openFolder: undefined, newFolder: undefined } }));
  expect(noFolders.filter((label) => /folder/.test(label))).toEqual([]);
  expect(labels(menuOf({ ...DEMO, openings: { ...OPENINGS, samples: [] } }))).not.toContain('Open a sample');
  const readOnly = labels(menuOf({ ...FOLDER, forget: undefined, generate: { state: 'read-only', why: 'newer' } }));
  expect(readOnly).not.toContain('Forget this folder');
  expect(readOnly.at(-2)).toBe('Save all');
});

test('the Generate button runs what the menu runs, says when it saves first, and why it cannot run', () => {
  const button = generateButton(FOLDER);
  expect(button).toEqual({ hint: GENERATE_HINT.unsaved, busy: false, opensBox: false, run: FOLDER.generate.run });
  expect(menuOf(FOLDER).at(-2)?.onSelect).toBe(button?.run);
  expect(generateButton({ ...FOLDER, unsaved: false })?.hint).toBe(GENERATE_HINT.ready);
  expect(generateButton({ ...FOLDER, generate: { state: 'busy' } })).toEqual({ hint: GENERATE_HINT.busy, busy: true, opensBox: false, run: undefined });
  expect(generateButton({ ...FOLDER, generate: { state: 'waiting' } })).toMatchObject({ busy: false, run: undefined });
  for (const state of ['read-only', 'no-access'] as const) {
    expect(generateButton({ ...FOLDER, generate: { state, why: 'because' } })).toEqual({ hint: 'because', busy: false, opensBox: false, run: undefined });
  }
});

test('in the demo the Generate button opens the box, and a host that cannot generate has no button', () => {
  expect(generateButton(DEMO)).toEqual({ hint: GENERATE_HINT.demo, busy: false, opensBox: true, run: DEMO.openGenerate });
  expect(generateButton({ place: 'local', unsaved: false, saveAll: call('save'), generate: undefined })).toBeUndefined();
});

test('Help is links to the manual or the repository, then About, which opens here', () => {
  const help = helpMenu(call('about'));
  expect(labels(help)).toEqual(['Quickstart', 'Tutorials', 'Reference', 'Messages explained', 'About U8G2GL']);
  for (const item of help.slice(0, -1)) expect(item.href, item.label).toMatch(/^https:\/\/(github\.com\/cblabs-org\/u8g2gl\/|u8g2gl\.com\/help$)/);
  expect(help.at(-1)?.href).toBeUndefined();
  help.at(-1)?.onSelect?.();
  expect(called).toEqual(['about']);
});
