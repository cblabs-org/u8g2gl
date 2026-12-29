/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/declare-subject.spec.ts
 * Purpose: *Declare a subject…* ([FD-5], U-1 WO3) end to end from the
 *          property panel, from a fresh load with nothing clicked in the
 *          Explorer first: a label's text binding declares a subject in
 *          globals.xml — creating the file in a project with none, appending
 *          to the subjects of one that has some — and binds to it, two edits
 *          in two documents, each undone in its own (ui_spec §14, Q3a). A
 *          name globals.xml already declares is refused and writes nothing.
 * Description: Each project is written by hand into the worktree's git-ignored
 *              tmp/ and served as the session's fixture (`startDesign` copies
 *              it). The label is the framework's, which the framework editor
 *              Wasm draws, so no toolchain is needed. Headless, port 0.
 *
 *              A project with no globals.xml cannot declare the label's font,
 *              so its Problems start with that one error (`U8G2GL_UNKNOWN_FONT`,
 *              the validator's), and the check there is that the declaration
 *              adds none.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, selectedNames } from './support/shell';

const MAIN = 'screens/screen_main.xml';
const GLOBALS = 'globals.xml';
const PROJECT =
  '<?xml version="1.0" encoding="UTF-8"?>\n<u8g2gl schema="0.7" name="declare" version="0.1.0">\n    <targets>\n' +
  '        <target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>\n    </targets>\n</u8g2gl>\n';
/** One label, unbound. */
const SCREEN =
  '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n    <view>\n' +
  '        <u8g2gl_label name="label_1" x="0" y="0" width="60" height="12" font="u8g2_font_6x10_tr" text="Hi" />\n' +
  '    </view>\n</screen>\n';
/** The label once bound to label_1_text. */
const BOUND = SCREEN.replace('text="Hi" />', 'text="Hi" bind_text="label_1_text" />');
/** globals.xml with the label's font and two subjects already. */
const GLOBALS_WITH_SUBJECTS =
  '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n    <fonts>\n        <builtin name="u8g2_font_6x10_tr" />\n    </fonts>\n' +
  '    <subjects>\n        <int name="count" value="3" />\n        <!-- the station -->\n        <string name="station" max_len="20" value="Euston" />\n    </subjects>\n</globals>\n';
/** What the new file holds the moment it is created: its root, nothing else. */
const EMPTY_GLOBALS = '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n';

let session: DesignSession | undefined;
let scratch: string | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
  if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

// start
// Writes a project by hand into a fresh folder under tmp/, serves it, and
// opens the designer once its Explorer lists the screen. Nothing is clicked.
async function start(page: Page, files: Readonly<Record<string, string>>): Promise<DesignSession> {
  mkdirSync(join(REPO, 'tmp', 'e2e'), { recursive: true });
  scratch = mkdtempSync(join(REPO, 'tmp', 'e2e', 'declare-subject-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(scratch, ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(scratch, ...path.split('/')), text);
  }
  session = await startDesign({ fixture: scratch });
  await page.goto(session.url);
  await expect(page.locator(`.sidebar .file[data-path="${MAIN}"]`)).toBeVisible();
  return session;
}

// errors
// The Problems rows the session holds that are errors, as code and file.
function errors(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window as unknown as TestHandle).__u8g2gl.problems
      .get()
      .filter((row) => row.severity === 'error')
      .map((row) => `${row.code} ${row.file}`),
  );
}

// save
// Saves a document through the session, as ⌘S does.
async function save(page: Page, path: string): Promise<void> {
  expect(await page.evaluate(async (p) => (window as unknown as TestHandle).__u8g2gl.save(p), path)).toBe('saved');
}

// undo / redo
// One undo or redo stop in a document's model.
async function undo(page: Page, path: string): Promise<void> {
  await page.evaluate((p) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(p)?.undo(), path);
}
async function redo(page: Page, path: string): Promise<void> {
  await page.evaluate((p) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(p)?.redo(), path);
}

// textOf
// A document's current text: its buffer if open, else as loaded.
function textOf(page: Page, path: string): Promise<string | undefined> {
  return page.evaluate((p) => (window as unknown as TestHandle).__u8g2gl.documents.textOf(p), path);
}

// read
// A project file's text on disk, or undefined while it does not exist.
function read(path: string): string | undefined {
  return session !== undefined && existsSync(session.file(path)) ? session.read(path) : undefined;
}

// selectLabel
// Selects the label on the canvas, as a user would, and returns its text
// binding's field in the panel.
async function selectLabel(page: Page): Promise<Locator> {
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
  await clickCanvas(page, 4, 4);
  await expect.poll(async () => (await selectedNames(page)).names).toEqual(['label_1']);
  const field = page.locator('.property-panel .field[data-field="bind_text"]');
  await expect(field).toBeVisible();
  return field;
}

// openDeclare
// Opens Declare a subject… from the binding's dropdown, its last entry.
async function openDeclare(page: Page, field: Locator): Promise<Locator> {
  const select = field.getByRole('combobox', { name: 'bind_text' });
  await expect(select.locator('option').last()).toHaveText('Declare a subject…');
  await select.selectOption({ label: 'Declare a subject…' });
  const form = field.getByRole('form', { name: 'Declare a subject' });
  await expect(form).toBeVisible();
  return form;
}

test('no globals.xml: the binding offers Declare a subject… alone, which creates globals.xml, declares the subject and binds the label to it', async ({ page }) => {
  await start(page, { 'u8g2gl.xml': PROJECT, [MAIN]: SCREEN });
  await expect.poll(() => errors(page)).toEqual([`U8G2GL_UNKNOWN_FONT ${MAIN}`]);
  const before = await errors(page);
  const field = await selectLabel(page);

  // --- No subject at all: the declaration is the control, not an empty dropdown ---
  await expect(field.getByRole('combobox', { name: 'bind_text' })).toHaveCount(0);
  await field.getByRole('button', { name: 'bind_text: Declare a subject…' }).click();
  const form = field.getByRole('form', { name: 'Declare a subject' });
  await expect(form).toBeVisible();

  // --- What it asks: a suggested name, the binding's types, a string's max_len and its cost ---
  await expect(form.getByLabel('Subject name')).toHaveValue('label_1_text');
  await expect(form.getByLabel('Subject type').locator('option')).toHaveText(['string', 'int']);
  await expect(form.getByLabel('Subject type')).toHaveValue('string');
  await expect(form.getByLabel('max_len')).toHaveValue('32');
  await expect(form.locator('.declare-subject-cost')).toHaveText('33 bytes of RAM: max_len bytes and the terminator');
  await form.getByLabel('max_len').fill('20');
  await expect(form.locator('.declare-subject-cost')).toHaveText('21 bytes of RAM: max_len bytes and the terminator');
  await expect(form.getByRole('alert')).toHaveCount(0);
  // Opening and filling it wrote nothing.
  expect(read(GLOBALS)).toBeUndefined();
  await form.getByRole('button', { name: 'Declare' }).click();

  // --- Two documents: globals.xml created and the subject declared, then the binding ---
  await expect(form).toBeHidden();
  await expect.poll(() => read(GLOBALS)).toBe(EMPTY_GLOBALS);
  const declared = '<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <subjects>\n    <string name="label_1_text" max_len="20" />\n  </subjects>\n</globals>\n';
  await expect.poll(() => bufferText(page, GLOBALS)).toBe(declared);
  await expect.poll(() => bufferText(page, MAIN)).toBe(BOUND);
  // The dropdown shows the new subject, chosen.
  const select = field.getByRole('combobox', { name: 'bind_text' });
  await expect(select).toHaveValue('label_1_text');
  await expect(select.locator('option:checked')).toHaveText('label_1_text · string');

  // --- Saved, both files are on disk, and Problems holds no new error ---
  await save(page, GLOBALS);
  await save(page, MAIN);
  expect(read(GLOBALS)).toBe(declared);
  expect(read(MAIN)).toBe(BOUND);
  await expect.poll(() => errors(page)).toEqual(before);
});

test('globals.xml with subjects: the new one is appended after them, and they are untouched; the canvas draws from it', async ({ page }) => {
  await start(page, { 'u8g2gl.xml': PROJECT, [GLOBALS]: GLOBALS_WITH_SUBJECTS, [MAIN]: SCREEN });
  await expect.poll(() => errors(page)).toEqual([]);
  const field = await selectLabel(page);
  const form = await openDeclare(page, field);
  await expect(form.getByLabel('Subject name')).toHaveValue('label_1_text');
  await form.getByRole('button', { name: 'Declare' }).click();

  const declared = GLOBALS_WITH_SUBJECTS.replace(
    '        <string name="station" max_len="20" value="Euston" />\n',
    '        <string name="station" max_len="20" value="Euston" />\n        <string name="label_1_text" />\n',
  );
  await expect.poll(() => bufferText(page, GLOBALS)).toBe(declared);
  await expect.poll(() => bufferText(page, MAIN)).toBe(BOUND);
  await expect(field.getByRole('combobox', { name: 'bind_text' })).toHaveValue('label_1_text');
  await save(page, GLOBALS);
  await save(page, MAIN);
  expect(read(GLOBALS)).toBe(declared);
  expect(read(MAIN)).toBe(BOUND);
  await expect.poll(() => errors(page)).toEqual([]);
  // Bound as any subject is: the frame is drawn, not held stale.
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
});

test('a name globals.xml already declares is refused, naming why, and nothing is written', async ({ page }) => {
  await start(page, { 'u8g2gl.xml': PROJECT, [GLOBALS]: GLOBALS_WITH_SUBJECTS, [MAIN]: SCREEN });
  const field = await selectLabel(page);
  const form = await openDeclare(page, field);
  const name = form.getByLabel('Subject name');
  await name.fill('station');
  await expect(form.getByRole('alert')).toHaveText("globals.xml already declares 'station' (a <string>).");
  await expect(form.getByRole('button', { name: 'Declare' })).toBeDisabled();
  // Enter submits nothing while it is refused.
  await name.press('Enter');
  await name.fill('Station');
  await expect(form.getByRole('alert')).toContainText("Invalid name 'Station' for subject");
  await name.press('Enter');
  await expect(form).toBeVisible();

  // Nothing written: both buffers as loaded, both files as on disk.
  expect(await textOf(page, MAIN)).toBe(SCREEN);
  expect(await textOf(page, GLOBALS)).toBe(GLOBALS_WITH_SUBJECTS);
  expect(read(GLOBALS)).toBe(GLOBALS_WITH_SUBJECTS);
  expect(read(MAIN)).toBe(SCREEN);
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toBeHidden();
  expect(await textOf(page, MAIN)).toBe(SCREEN);
  expect(await textOf(page, GLOBALS)).toBe(GLOBALS_WITH_SUBJECTS);
});

test('each document undoes its own edit: undo in the screen removes only the binding, undo in globals.xml only the declaration', async ({ page }) => {
  await start(page, { 'u8g2gl.xml': PROJECT, [GLOBALS]: GLOBALS_WITH_SUBJECTS, [MAIN]: SCREEN });
  const field = await selectLabel(page);
  const form = await openDeclare(page, field);
  await form.getByRole('button', { name: 'Declare' }).click();
  const declared = GLOBALS_WITH_SUBJECTS.replace('    </subjects>', '        <string name="label_1_text" />\n    </subjects>');
  await expect.poll(() => bufferText(page, GLOBALS)).toBe(declared);
  await expect.poll(() => bufferText(page, MAIN)).toBe(BOUND);

  // --- The screen's undo: the binding goes, the declaration stays ---
  await undo(page, MAIN);
  await expect.poll(() => bufferText(page, MAIN)).toBe(SCREEN);
  expect(await bufferText(page, GLOBALS)).toBe(declared);
  await redo(page, MAIN);
  await expect.poll(() => bufferText(page, MAIN)).toBe(BOUND);

  // --- globals.xml's undo: the declaration goes, the binding stays ---
  await undo(page, GLOBALS);
  await expect.poll(() => bufferText(page, GLOBALS)).toBe(GLOBALS_WITH_SUBJECTS);
  expect(await bufferText(page, MAIN)).toBe(BOUND);
  // One stop each: a second undo in globals.xml finds nothing of this to undo.
  await undo(page, GLOBALS);
  expect(await bufferText(page, GLOBALS)).toBe(GLOBALS_WITH_SUBJECTS);
});
