/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/binds-and-conditions.spec.ts
 * Purpose: The controls that close the last XML-only gaps in binding
 *          (design_spec §8.4, §13.1), end to end from the panels: a layout +
 *          C++ widget gains a `<bind prop=…>` from its Binds table, with its
 *          validation shown in the row; and an element gains a flag
 *          condition on an enum subject by the value's name, which the canvas
 *          follows as the sample set changes; and a bound number's format is
 *          checked as it is typed. Each edit writes the
 *          hand-written XML, undoes and redoes, and is read back after a save
 *          and a reload.
 * Description: The bind test uses the generator's hybrid fixture (`wd_meter`,
 *              whose `level` and `online` are already bound with prop=, and
 *              whose `limit` is not); its table comes from the manifest and
 *              the Explorer, so it needs no toolchain. The condition test uses
 *              the enum fixture's subjects, a screen of built-in labels the
 *              canvas draws with no project Wasm, and two sample sets. Each test starts its own
 *              server on a fresh copy.
 */

import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { HYBRID_FIXTURE, REPO, startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, frameInfo, litIn, openFile, openShell, selectedNames } from './support/shell';

const METER = 'widgets/wd_meter/wd_meter.xml';
const ENUM_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'enum-project');
const SCREEN = 'screens/screen_home.xml';
/**
 * The home screen, with a label whose text is already bound to the subject.
 * A condition added to it is the element's second binding, which the canvas of
 * a project with no C++ (the framework's editor Wasm) must accept: it used to
 * be sized for its own test fixture, one binding per object, and refused it.
 */
const HOME = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="home">
    <view>
        <u8g2gl_label name="rain_note" x="0" y="0" width="60" height="12"
                      font="u8g2_font_6x10_mr" text="Rain">
            <bind_flag_if_not_eq subject="weather" ref_value="rain" flag="hidden" />
        </u8g2gl_label>
        <u8g2gl_label name="note" x="0" y="44" width="60" height="12"
                      font="u8g2_font_6x10_mr" bind_text="weather" bind_text_fmt="%d" />
    </view>
</screen>
`;
/** Where the note draws. */
const NOTE = { x: 0, y: 44, width: 60, height: 12 } as const;
const set = (weather: string): string => `${JSON.stringify({ u8g2gl_samples: 1, values: { weather }, rows: {} }, null, 2)}\n`;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// model
// Undoes or redoes one stop in a document's model.
async function model(page: Page, path: string, step: 'undo' | 'redo'): Promise<void> {
  await page.evaluate(({ path, step }) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.[step](), { path, step });
}

// save
async function save(page: Page, path: string): Promise<void> {
  await page.evaluate(async (path) => (window as unknown as TestHandle).__u8g2gl.save(path), path);
}

// openWidget
// Opens a widget's manifest from the Explorer, with nothing selected.
async function openWidget(page: Page, path: string): Promise<void> {
  await page.click(`.sidebar .file[data-path="${path}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText(/^widget /);
  await expect(page.locator('.property-panel .widget-binds')).toBeVisible();
}

test('a layout + C++ widget gains a <bind prop=…> from its Binds table; a wrong type is a problem in the row; it undoes and survives a reload', async ({ page }) => {
  session = await startDesign({ fixture: HYBRID_FIXTURE });
  await openShell(page, session.url);
  await openWidget(page, METER);
  const binds = page.locator('.property-panel .widget-binds');
  await expect(binds.locator('.bind-row')).toHaveCount(2);
  await expect(binds.locator('.bind-row[data-bind="bind_level"]').getByLabel('bind_level prop')).toHaveValue('level');

  // --- Add: the prop no bind feeds yet is offered first ---
  const feeds = binds.getByRole('combobox', { name: 'New bind feeds' });
  await expect(feeds).toHaveValue('limit');
  await binds.getByRole('button', { name: 'Add bind' }).click();
  await expect.poll(() => bufferText(page, METER)).toContain('<bind name="bind_limit" type="int" prop="limit" />');
  const limit = binds.locator('.bind-row[data-bind="bind_limit"]');
  await expect(limit.getByLabel('bind_limit target')).toHaveValue('prop');

  // --- A type the prop does not take: the validator's message shows in the row ---
  await limit.getByLabel('bind_limit type').selectOption('bool');
  await expect.poll(() => bufferText(page, METER)).toContain('<bind name="bind_limit" type="bool" prop="limit" />');
  await expect(limit.locator('.field-problem')).toContainText("takes a 'int' subject");

  // --- Undo puts the type back; redo and undo again ---
  await model(page, METER, 'undo');
  await expect.poll(() => bufferText(page, METER)).toContain('<bind name="bind_limit" type="int" prop="limit" />');
  await expect(limit.locator('.field-problem')).toHaveCount(0);
  await model(page, METER, 'redo');
  await expect.poll(() => bufferText(page, METER)).toContain('type="bool" prop="limit"');
  await model(page, METER, 'undo');
  await expect.poll(() => bufferText(page, METER)).toContain('<bind name="bind_limit" type="int" prop="limit" />');

  // --- Saved and reloaded: the row is read back from the file ---
  await save(page, METER);
  expect(session.read(METER)).toContain('<bind name="bind_limit" type="int" prop="limit" />');
  await page.reload();
  await openShell(page, session.url);
  await openWidget(page, METER);
  await expect(page.locator('.property-panel .widget-binds .bind-row')).toHaveCount(3);
  await expect(page.locator('.property-panel .widget-binds .bind-row[data-bind="bind_limit"]').getByLabel('bind_limit prop')).toHaveValue('limit');
});

test('an element gains a flag condition on an enum subject by value name, the canvas follows the sample set, and it undoes and survives a reload', async ({ page }) => {
  session = await startDesign({ fixture: ENUM_FIXTURE, files: { [SCREEN]: HOME, 'samples/wet.json': set('rain'), 'samples/dry.json': set('clear') } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  const choose = (name: string): Promise<void> => page.evaluate((name) => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose(name), name);
  await choose('wet');
  await expect.poll(() => litIn(page, NOTE)).toBeGreaterThan(0);

  // --- Select the label, its text already bound: no conditions yet ---
  await clickCanvas(page, 10, 50);
  expect((await selectedNames(page)).names).toEqual(['note']);
  const conditions = page.locator('.property-panel .element-flags');
  await expect(conditions.locator('.flag-row')).toHaveCount(0);

  // --- Add one: an enum subject, all four variants, its values by name ---
  await conditions.getByRole('button', { name: 'Add condition' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('<bind_flag_if_eq subject="weather" ref_value="none" flag="hidden" />');
  const row = conditions.locator('.flag-row').first();
  await expect(row.getByLabel('Condition 1 variant').locator('option')).toHaveText(['eq', 'not_eq', 'gt', 'lt']);
  await expect(row.getByLabel('Condition 1 ref_value').locator('option')).toHaveText(['none', 'clear', 'partly_cloudy', 'rain']);
  await row.getByLabel('Condition 1 ref_value').selectOption('rain');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('<bind_flag_if_eq subject="weather" ref_value="rain" flag="hidden" />');

  // --- The canvas accepts the second binding and follows the set: hidden while it rains, shown when clear ---
  await expect.poll(async () => (await frameInfo(page)).stale).toBe(false);
  await expect.poll(() => litIn(page, NOTE)).toBe(0);
  await choose('dry');
  await expect.poll(() => litIn(page, NOTE)).toBeGreaterThan(0);
  await choose('wet');
  await expect.poll(() => litIn(page, NOTE)).toBe(0);

  // --- Another subject: rain is none of mode's values, so the reference moves to its first ---
  await row.getByLabel('Condition 1 subject').selectOption('mode');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('<bind_flag_if_eq subject="mode" ref_value="off" flag="hidden" />');

  // --- Undo the subject, and the canvas is back to following weather ---
  await model(page, SCREEN, 'undo');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('<bind_flag_if_eq subject="weather" ref_value="rain" flag="hidden" />');
  await expect.poll(() => litIn(page, NOTE)).toBe(0);

  // --- Saved and reloaded: the row is read back by name ---
  await save(page, SCREEN);
  expect(session.read(SCREEN)).toContain('<bind_flag_if_eq subject="weather" ref_value="rain" flag="hidden" />');
  await page.reload();
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await clickCanvas(page, 10, 50);
  await expect(page.locator('.property-panel .element-flags .flag-row').first().getByLabel('Condition 1 ref_value')).toHaveValue('rain');
});

test('a bound number’s format is typed beneath its binding, refused in the validator’s words, drawn, emptied away, and survives a reload', async ({ page }) => {
  session = await startDesign({ fixture: ENUM_FIXTURE, files: { [SCREEN]: HOME, 'samples/wet.json': set('rain') } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await clickCanvas(page, 10, 50);
  expect((await selectedNames(page)).names).toEqual(['note']);
  const field = page.locator('.property-panel .field[data-field="bind_text_fmt"]');
  const format = field.getByRole('textbox', { name: 'bind_text_fmt' });
  await expect(format).toHaveValue('%d');
  await expect.poll(() => litIn(page, NOTE)).toBeGreaterThan(0);
  const plain = await litIn(page, NOTE);

  // --- Refused as typed, and nothing written: the reason is below the text, which keeps its width ---
  const width = (await format.boundingBox())?.width;
  await format.fill('%s');
  await expect(field.locator('.field-problem.draft')).toContainText("'%s' in 'bind_text_fmt' expects string");
  expect((await format.boundingBox())?.width).toBe(width);
  await format.press('Enter');
  expect(await bufferText(page, SCREEN)).toContain('bind_text_fmt="%d"');
  await format.fill('mm');
  await expect(field.locator('.field-problem.draft')).toContainText('has no conversion');

  // --- Accepted: written, and the canvas draws it ---
  await format.fill('%d mm');
  await expect(field.locator('.field-problem')).toHaveCount(0);
  await format.press('Enter');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('bind_text="weather" bind_text_fmt="%d mm"');
  await expect.poll(() => litIn(page, NOTE)).toBeGreaterThan(plain);

  // --- Emptied: the attribute goes, and the number is drawn plain ---
  await format.fill('');
  await format.press('Enter');
  await expect.poll(() => bufferText(page, SCREEN)).not.toContain('bind_text_fmt');
  await expect.poll(() => litIn(page, NOTE)).toBe(plain);
  await model(page, SCREEN, 'undo');
  await expect(format).toHaveValue('%d mm');

  // --- Unbound: the format goes with the binding, and its field with it ---
  await page.locator('.property-panel .field[data-field="bind_text"] select').selectOption('');
  await expect.poll(() => bufferText(page, SCREEN)).not.toContain('bind_text');
  await expect(field).toHaveCount(0);
  await model(page, SCREEN, 'undo');

  // --- Saved and reloaded ---
  await save(page, SCREEN);
  await page.reload();
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await clickCanvas(page, 10, 50);
  await expect(format).toHaveValue('%d mm');
});
