/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/choice-controls.spec.ts
 * Purpose: A radio button, a selector and a list built and worked in the
 *          designer alone: dropped from the Palette, their options edited as a
 *          list and never as a text with separators, bound to one enum subject
 *          whose names they offer, and put in the ring; then used in the input
 *          preview, where moving changes nothing until the press that chooses.
 * Description: A copy of the departures project with one screen and an enum
 *              subject added; nothing is typed as XML.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SETTINGS = 'screens/screen_settings.xml';
const SETTINGS_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="settings">
    <view>
        <u8g2gl_label name="full" x="0" y="50" width="60" height="12" font="u8g2_font_6x10_mr" text="Full">
            <bind_flag_if_not_eq subject="fan" ref_value="High" flag="hidden" />
        </u8g2gl_label>
    </view>
</screen>
`;
const GLOBALS_TEXT = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace(
  '    <subjects>\n',
  '    <subjects>\n        <enum name="fan" values="Auto,Low,High" />\n',
);
/** Where the label is drawn, once the fan is at High. */
const FULL = { x: 0, y: 50, width: 60, height: 12 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The panel's region. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });
/** The input preview's state, on the toolbar. */
const previewState = (page: Page) => page.locator('.input-preview-state');

/** Writes a field of the selected element, as someone typing in it does. */
async function setField(page: Page, name: string, value: string): Promise<void> {
  const field = panel(page).locator(`[data-field="${name}"]`).locator('input').first();
  await field.fill(value);
  await field.press('Enter');
}

/** Presses one of the preview's buttons. */
async function send(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name, exact: true }).click();
}

test('a radio button, a selector and a list are dropped, given options, bound and used with no XML typed @cross-browser', async ({ page }) => {
  session = await startDesign({ files: { [SETTINGS]: SETTINGS_TEXT, 'globals.xml': GLOBALS_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SETTINGS);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const field = (name: string) => panel(page).locator(`[data-field="${name}"]`);
  const written = async (name: string): Promise<string | undefined> => new RegExp(`name="${name}"[^>]*`).exec(await bufferText(page, SETTINGS))?.[0];

  // --- A radio button takes one of the subject's names ---
  await dropTag(page, 'u8g2gl_radio', 4, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('radio_1');
  await setField(page, 'text', 'High');
  await setField(page, 'width', '56');
  await panel(page).getByRole('combobox', { name: 'bind_value' }).selectOption('fan');
  await field('value').getByRole('combobox').selectOption('High');
  expect(await written('radio_1')).toContain('value="High" ');
  expect(await written('radio_1')).toContain('bind_value="fan"');

  // --- A selector starts with options, which are a list to edit ---
  await dropTag(page, 'u8g2gl_selector', 4, 18);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('selector_1');
  const options = field('options');
  await expect(options.getByRole('textbox')).toHaveCount(3);
  await options.getByRole('textbox', { name: 'Option 2' }).fill('3|4');
  await options.getByRole('textbox', { name: 'Option 2' }).press('Enter');
  await options.getByRole('button', { name: 'Move option 3 up' }).click();
  await options.getByRole('button', { name: 'Remove option 1' }).click();
  await options.getByRole('button', { name: 'Add option' }).click();
  expect(await written('selector_1')).toContain('options="Three|3\\|4|Option 3"');
  // Its starting value is chosen by what the option says.
  await field('value').getByRole('combobox').selectOption({ label: '3|4' });
  expect(await written('selector_1')).toContain('value="1"');

  // --- With none, one bound to an enum subject shows its names ---
  await options.locator('..').getByRole('button', { name: 'Reset options' }).click();
  await panel(page).getByRole('combobox', { name: 'bind_value' }).selectOption('fan');
  await expect(options).toContainText('Shows the names of fan: Auto, Low, High.');
  await dropTag(page, 'u8g2gl_list', 66, 2);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('list_1');
  await field('options').getByRole('button', { name: 'Remove option 3' }).click();
  await panel(page).getByRole('combobox', { name: 'bind_value' }).selectOption('fan');
  await expect(field('options').locator('.field-problem')).toContainText('The last ones cannot be chosen.');
  await field('options').getByRole('button', { name: 'Add option' }).click();
  await expect(panel(page).locator('.field-problem')).toHaveCount(0);

  if (process.env.U8G2GL_PICTURES !== undefined) await page.screenshot({ path: `${process.env.U8G2GL_PICTURES}/choices.png` });

  // --- In the ring, where none needs an event ---
  await page.keyboard.press('Escape');
  await page.locator('.canvas-frame').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('Escape');
  const ring = panel(page).locator('[data-section="focus-ring"]');
  for (const name of ['selector_1', 'radio_1', 'list_1']) {
    await ring.getByRole('combobox', { name: 'Element to add to the ring' }).selectOption(name);
    await ring.getByRole('button', { name: 'Add to ring' }).click();
    await expect(ring.locator(`[data-member="${name}"]`)).toBeVisible();
    await expect(ring.locator(`[data-member="${name}"] .field-problem`)).toHaveCount(0);
  }

  // --- In the preview, moving only highlights and the press chooses ---
  await expect.poll(() => litIn(page, FULL)).toBe(0);
  await page.getByRole('button', { name: '◎ Preview input' }).click();
  await expect(previewState(page)).toContainText('focus: selector_1');
  await send(page, 'Press');
  await expect(previewState(page)).toContainText('adjusting: selector_1');
  await send(page, 'Next');
  await send(page, 'Next');
  expect(await litIn(page, FULL)).toBe(0);
  await send(page, 'Press');
  await expect.poll(() => litIn(page, FULL)).toBeGreaterThan(0);
  // The list follows the subject, and chooses another.
  await send(page, 'Next');
  await send(page, 'Next');
  await expect(previewState(page)).toContainText('focus: list_1');
  await send(page, 'Press');
  await send(page, 'Previous');
  await expect.poll(() => litIn(page, FULL)).toBeGreaterThan(0);
  await send(page, 'Press');
  await expect.poll(() => litIn(page, FULL)).toBe(0);
  // The radio button is one press.
  await send(page, 'Previous');
  await expect(previewState(page)).toContainText('focus: radio_1');
  await send(page, 'Press');
  await expect.poll(() => litIn(page, FULL)).toBeGreaterThan(0);
});

test('a list set to hold rows takes them from a sample set, and one with options does not ask for any', async ({ page }) => {
  const list = (name: string, y: number, rest: string): string =>
    `        <u8g2gl_list name="${name}" x="0" y="${y}" width="60" height="24" font="u8g2_font_6x10_mr" ${rest} />\n`;
  session = await startDesign({
    files: {
      [SETTINGS]: `<?xml version="1.0" encoding="UTF-8"?>\n<screen name="settings">\n    <view>\n${list('nets', 0, 'rows="4" max_len="8"')}${list('menu', 30, 'options="A|B"')}    </view>\n</screen>\n`,
      'samples/two.json': JSON.stringify({ u8g2gl_samples: 1, values: {}, rows: { [SETTINGS]: { nets: [{ text: 'Home' }, { text: 'Guest' }] } } }),
    },
  });
  await openShell(page, session.url);
  await openFile(page, SETTINGS);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  const nets = { x: 0, y: 0, width: 60, height: 24 };
  await expect.poll(() => litIn(page, nets)).toBeGreaterThan(0);
  await expect.poll(() => litIn(page, { x: 0, y: 30, width: 60, height: 24 })).toBeGreaterThan(0);
  await page.getByRole('combobox', { name: 'Sample set' }).selectOption({ label: 'no sample set' });
  await expect.poll(() => litIn(page, nets)).toBe(0);
  await expect(page.getByRole('button', { name: /Problems/ }).first()).not.toContainText(/[1-9]/);
});
