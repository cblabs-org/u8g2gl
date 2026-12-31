/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/checkbox.spec.ts
 * Purpose: A settings screen built and worked in the designer alone: a checkbox
 *          dropped from the Palette, captioned, bound and put in the ring, then
 *          ticked in the input preview, where a label bound to the same subject
 *          follows. And adjusting a value (design_spec §12.5): the preview says
 *          when next and previous change the focused element's value.
 * Description: The first test is a copy of the departures project with one
 *              screen and a bool subject added; nothing is typed as XML. The
 *              second is the C++ guide's project, whose volume bar is a class
 *              of its own, so it needs the Emscripten the CLI selects and skips
 *              without it. The
 *              built-in ones that are adjusted are range-controls.spec.ts's.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CPP_GUIDE_FIXTURE, PROJECT_FIXTURE, startDesign, toolchainAvailable, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SETTINGS = 'screens/screen_settings.xml';
const SETTINGS_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="settings">
    <view>
        <u8g2gl_label name="state" x="0" y="50" width="60" height="12" font="u8g2_font_6x10_mr" text="Sound on">
            <bind_flag_if_eq subject="sound" ref_value="false" flag="hidden" />
        </u8g2gl_label>
    </view>
</screen>
`;
const GLOBALS_TEXT = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace(
  '    <subjects>\n',
  '    <subjects>\n        <bool name="sound" value="false" />\n',
);
/** Where the label is drawn, once the checkbox is ticked. */
const STATE = { x: 0, y: 50, width: 60, height: 12 };

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The panel's region. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });
/** The input preview's state, on the toolbar. */
const previewState = (page: Page) => page.locator('.input-preview-state');

test('a checkbox is dropped, captioned, bound and ticked with no XML typed @cross-browser', async ({ page }) => {
  session = await startDesign({ files: { [SETTINGS]: SETTINGS_TEXT, 'globals.xml': GLOBALS_TEXT } });
  await openShell(page, session.url);
  await openFile(page, SETTINGS);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');

  // --- Dropped: drawn, and the project is on the schema it needs ---
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_checkbox', 4, 4);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('checkbox_1');
  await expect.poll(() => litIn(page, { x: 0, y: 0, width: 100, height: 40 })).toBeGreaterThan(0);
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toContain('schema="1.1"');

  // --- Captioned and bound from its panel ---
  const text = panel(page).locator('[data-field="text"]').getByRole('textbox');
  await text.fill('Sound');
  await text.press('Enter');
  await panel(page).getByRole('combobox', { name: 'bind_value' }).selectOption('sound');
  const written = await bufferText(page, SETTINGS);
  expect(written).toMatch(/<u8g2gl_checkbox name="checkbox_1"[^>]* text="Sound"/);
  expect(written).toMatch(/<u8g2gl_checkbox name="checkbox_1"[^>]* bind_value="sound"/);

  // --- In the ring, where it needs no event ---
  await page.keyboard.press('Escape');
  await page.locator('.canvas-frame').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('Escape');
  const ring = panel(page).locator('[data-section="focus-ring"]');
  await ring.getByRole('combobox', { name: 'Element to add to the ring' }).selectOption('checkbox_1');
  await ring.getByRole('button', { name: 'Add to ring' }).click();
  await expect(ring.locator('[data-member="checkbox_1"]')).toBeVisible();
  await expect(ring.locator('[data-member="checkbox_1"] .field-problem')).toHaveCount(0);

  // --- Ticked in the preview: the label bound to the same subject appears ---
  await expect.poll(() => litIn(page, STATE)).toBe(0);
  await page.getByRole('button', { name: '◎ Preview input' }).click();
  await expect(previewState(page)).toHaveAttribute('data-focused', 'checkbox_1');
  await expect(previewState(page)).toHaveAttribute('data-adjusting', 'false');
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect.poll(() => litIn(page, STATE)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect.poll(() => litIn(page, STATE)).toBe(0);
});

test('the preview says when next and previous change the focused element’s value', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: CPP_GUIDE_FIXTURE, toolchain: true });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await openFile(page, 'screens/screen_sound.xml');
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  /** The bar's sixth step: lit at 6, clear at the 5 it starts on. */
  const sixth = { x: 66, y: 4, width: 6, height: 6 };
  await expect.poll(() => litIn(page, sixth)).toBe(0);

  await page.getByRole('button', { name: '◎ Preview input' }).click();
  await expect(previewState(page)).toContainText('focus: volume');
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect(previewState(page)).toContainText('adjusting: volume');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('.input-preview-callbacks')).toContainText('on_volume(volume, value_changed)');
  await expect(previewState(page)).toHaveAttribute('data-focused', 'volume');
  await expect.poll(() => litIn(page, sixth)).toBe(36);
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect(previewState(page)).toContainText('focus: volume');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(previewState(page)).toHaveAttribute('data-focused', 'done');
});
