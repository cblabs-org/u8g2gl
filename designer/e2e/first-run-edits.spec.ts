/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/first-run-edits.spec.ts
 * Purpose: The four dead ends of the first-run user test (U-1 WO2), each
 *          closed from the panels alone, in a project with no globals.xml and
 *          a screen missing its `<view>`: "Add `<view>`" from Problems and
 *          from the canvas; New screen…; an add to the globals.xml form, and
 *          the Fonts view's Add to project, each creating globals.xml; and a
 *          label dropped with no font declared, which declares the default
 *          font. Each ends with the files on disk as expected and no error in
 *          Problems.
 * Description: The project is written by hand into the worktree's
 *              git-ignored tmp/ and served as the session's fixture
 *              (`startDesign` copies it). No toolchain: every element used is
 *              the framework's, which the framework editor Wasm draws.
 *              Headless, port 0.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { REPO, startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag } from './support/shell';

const MAIN = 'screens/screen_main.xml';
const FONT = 'u8g2_font_6x10_tr';
/** The fixture, by project path: a display, no globals.xml, and a screen with no <view>. */
const FIXTURE: Readonly<Record<string, string>> = {
  'u8g2gl.xml':
    '<?xml version="1.0" encoding="UTF-8"?>\n<u8g2gl schema="0.7" name="first_run" version="0.1.0">\n    <targets>\n' +
    '        <target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>\n    </targets>\n</u8g2gl>\n',
  [MAIN]: '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n</screen>\n',
};

let session: DesignSession | undefined;
let scratch: string | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
  if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

// start
// Writes the fixture by hand into a fresh folder under tmp/, serves it, and
// opens the designer once its Explorer lists the project.
async function start(page: Page): Promise<DesignSession> {
  mkdirSync(join(REPO, 'tmp', 'e2e'), { recursive: true });
  scratch = mkdtempSync(join(REPO, 'tmp', 'e2e', 'first-run-edits-'));
  for (const [path, text] of Object.entries(FIXTURE)) {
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

// read
// A project file's text on disk, or undefined while it does not exist.
function read(path: string): string | undefined {
  return session !== undefined && existsSync(session.file(path)) ? session.read(path) : undefined;
}

// fixMain
// Adds the missing <view> with the canvas's fix, straight from a fresh load,
// and saves it: the setup of the tests that are about something else, so they
// end with no error.
async function fixMain(page: Page): Promise<void> {
  await page.locator('.canvas-missing-view').getByRole('button', { name: 'Add <view>' }).click();
  await expect.poll(() => bufferText(page, MAIN)).toContain('<view>');
  await save(page, MAIN);
  await expect.poll(() => errors(page)).toEqual([]);
}

/** The screen with its empty <view> added, as the fix writes it. */
const FIXED = '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n  <view>\n  </view>\n</screen>\n';

test('a screen with no <view>, from a fresh load: its Problems row’s Add <view> opens it and adds the <view>, one undo stop, and saved', async ({ page }) => {
  await start(page);
  await expect.poll(() => errors(page)).toContain(`U8G2GL_MISSING_REQUIRED ${MAIN}`);
  // Nothing opened: no editor tab, no model.
  await expect(page.locator(`.editor-host[data-editor-path="${MAIN}"]`)).toHaveCount(0);

  // --- Problems: the row carries the fix, which works on a screen not open ---
  const fix = page.locator('.problems li', { has: page.locator(`.problem[data-code="U8G2GL_MISSING_REQUIRED"]`) }).getByRole('button', { name: 'Add <view>' }).first();
  await expect(fix).toBeVisible();
  await fix.click();
  await expect.poll(() => bufferText(page, MAIN)).toBe(FIXED);
  // The screen is left open, so the author sees the change.
  await expect(page.locator(`.editor-host[data-editor-path="${MAIN}"] .monaco-editor`)).toBeVisible();
  await expect.poll(() => errors(page)).toEqual([]);
  await expect(page.locator('.canvas-missing-view')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add <view>' })).toHaveCount(0);
  // One undo stop: one undo restores the screen as it was on disk.
  await undo(page, MAIN);
  await expect.poll(() => bufferText(page, MAIN)).toBe(FIXTURE[MAIN]);
  await expect.poll(() => errors(page)).toContain(`U8G2GL_MISSING_REQUIRED ${MAIN}`);
  await redo(page, MAIN);
  await save(page, MAIN);
  expect(read(MAIN)).toBe(FIXED);
  await expect.poll(() => errors(page)).toEqual([]);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
});

test('a screen with no <view>, from a fresh load: the canvas says so in place of a blank frame, and its Add <view> fixes it', async ({ page }) => {
  await start(page);
  // On load, with no screen to draw, the canvas names the screen and offers the fix.
  const note = page.locator('.canvas-missing-view');
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute('data-file', MAIN);
  await expect(note.locator('p')).toHaveText('screen_main.xml has no <view>, so there is nothing to draw or drop on.');
  await expect(page.locator(`.editor-host[data-editor-path="${MAIN}"]`)).toHaveCount(0);

  await note.getByRole('button', { name: 'Add <view>' }).click();
  await expect.poll(() => bufferText(page, MAIN)).toBe(FIXED);
  await expect(page.locator(`.editor-host[data-editor-path="${MAIN}"] .monaco-editor`)).toBeVisible();
  await expect(note).toBeHidden();
  await save(page, MAIN);
  expect(read(MAIN)).toBe(FIXED);
  await expect.poll(() => errors(page)).toEqual([]);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('main');
});

test('New screen… refuses a name a screen has, writes screens/screen_<name>.xml with an empty <view>, and opens it on the canvas', async ({ page }) => {
  await start(page);
  await fixMain(page);
  await page.getByRole('button', { name: 'New screen…' }).click();
  const form = page.getByRole('form', { name: 'New screen' });
  // Refused before anything is written: a name a screen has, and a name §13.4 forbids.
  await form.getByLabel('Screen name').fill('main');
  await expect(form.getByRole('alert')).toHaveText("A screen is already named 'main'.");
  await expect(form.getByRole('button', { name: 'Create' })).toBeDisabled();
  await form.getByLabel('Screen name').fill('Home');
  await expect(form.getByRole('alert')).toContainText("Invalid name 'Home' for screen");
  // The screen's name, not its file's.
  await form.getByLabel('Screen name').fill('home');
  await form.getByRole('button', { name: 'Create' }).click();

  await expect.poll(() => read('screens/screen_home.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<screen name="home">\n    <view>\n    </view>\n</screen>\n');
  await expect(form).toBeHidden();
  await expect(page.locator('.sidebar .file[data-path="screens/screen_home.xml"]')).toBeVisible();
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('home');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect.poll(() => errors(page)).toEqual([]);
});

test('globals.xml is listed and its form opens before it exists; + String subject creates it, and undo leaves it empty', async ({ page }) => {
  await start(page);
  await fixMain(page);
  const row = page.locator('.sidebar .file[data-path="globals.xml"]');
  await expect(row).toHaveAttribute('data-missing', 'true');
  await row.click();
  const form = page.locator('.project-form[data-form-file="globals.xml"]');
  await expect(form).toBeVisible();
  // Opening it writes nothing.
  expect(read('globals.xml')).toBeUndefined();

  await form.getByRole('button', { name: '+ String subject' }).click();
  // Created at once, holding only its root; the subject is the add, one undo stop on it.
  await expect.poll(() => read('globals.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
  await expect(row).not.toHaveAttribute('data-missing', 'true');
  await expect.poll(() => bufferText(page, 'globals.xml')).toMatch(/<subjects>\n {4}<string name="subject_1" \/>\n {2}<\/subjects>/);
  await undo(page, 'globals.xml');
  await expect.poll(() => bufferText(page, 'globals.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
  expect(read('globals.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
  await redo(page, 'globals.xml');
  await save(page, 'globals.xml');
  expect(read('globals.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <subjects>\n    <string name="subject_1" />\n  </subjects>\n</globals>\n');
  await expect.poll(() => errors(page)).toEqual([]);
});

test('the Fonts view’s Add to project creates a missing globals.xml holding the font', async ({ page }) => {
  await start(page);
  await fixMain(page);
  const fonts = page.getByRole('complementary', { name: 'Fonts' });
  await page.locator('.activity-bar').getByRole('button', { name: 'Fonts' }).click();
  await fonts.getByRole('textbox', { name: 'Search fonts' }).fill(FONT);
  await fonts.locator(`.font-option[data-font="${FONT}"]`).click();
  await fonts.getByRole('button', { name: 'Add to project' }).click();
  await expect.poll(() => read('globals.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
  await expect(fonts.locator(`.font-project-row[data-font="${FONT}"]`)).toBeVisible();
  await save(page, 'globals.xml');
  expect(read('globals.xml')).toBe(`<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n  <fonts>\n    <builtin name="${FONT}" />\n  </fonts>\n</globals>\n`);
  await expect.poll(() => errors(page)).toEqual([]);
});

test('a label dropped into a project with no font declares the default font in globals.xml and uses it', async ({ page }) => {
  await start(page);
  await fixMain(page);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: /live/ }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_label', 10, 10);
  await expect.poll(() => bufferText(page, MAIN)).toMatch(new RegExp(`<u8g2gl_label name="label_1" [^>]*font="${FONT}"`));
  await expect(page.locator('.canvas-tip')).toBeHidden();
  // Two edits in two documents: globals.xml created and the font declared there, then the label.
  await expect.poll(() => bufferText(page, 'globals.xml')).toContain(`<builtin name="${FONT}" />`);
  expect(read('globals.xml')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<globals>\n</globals>\n');
  await save(page, 'globals.xml');
  await save(page, MAIN);
  expect(read('globals.xml')).toContain(`<builtin name="${FONT}" />`);
  expect(read(MAIN)).toMatch(new RegExp(`<u8g2gl_label name="label_1" [^>]*font="${FONT}" />`));
  await expect.poll(() => errors(page)).toEqual([]);
});
