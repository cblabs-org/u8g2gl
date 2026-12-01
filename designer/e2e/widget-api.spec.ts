/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-api.spec.ts
 * Purpose: The `<api>` editor (ui_spec §7.2), end to end from the
 *          panels: with nothing selected in widget context the panel lists the
 *          widget's props, adds, edits, reorders and removes them, renames one
 *          across every file that uses it, refuses to remove one still in
 *          use, holds a C++ widget's props to their defaults and help, and
 *          edits the free frame's prop values as view state.
 * Description: The departures project with a composite, `wd_status`, used on
 *              two screens. Each test starts its own server on a fresh copy.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const WIDGET = 'widgets/wd_status/wd_status.xml';
const STATUS = 'screens/screen_status.xml';
const OTHER = 'screens/screen_other.xml';

const FILES: Readonly<Record<string, string>> = {
  [WIDGET]: `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_status">
    <api>
        <prop name="title" type="subject" default="row0_dest" />
        <prop name="badge" type="string" default="OK" />
    </api>
    <view>
        <u8g2gl_label name="title" x="0" y="0" right="30" height="10"
                      font="u8g2_font_6x10_mr" bind_text="$title" />
        <u8g2gl_label name="badge" right="2" y="0" width="24" height="10"
                      font="u8g2_font_6x10_mr" text="$badge" align="right" />
    </view>
</widget>
`,
  [STATUS]: `<?xml version="1.0" encoding="UTF-8"?>
<screen name="status">
    <view>
        <wd_status name="wide" x="0" y="0" width="200" height="12" badge="Late" />
    </view>
</screen>
`,
  [OTHER]: `<?xml version="1.0" encoding="UTF-8"?>
<screen name="other">
    <view>
        <wd_status name="lower" x="0" y="30" width="160" height="12" badge="Gone" />
    </view>
</screen>
`,
};

let session: DesignSession;

test.beforeEach(async () => {
  session = await startDesign({ files: FILES });
});

test.afterEach(async () => {
  await session.stop();
});

// openWidget
// Opens the composite's manifest from the Explorer, with nothing selected.
async function openWidget(page: Page, path = WIDGET): Promise<void> {
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${path}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText(/^widget /);
  await expect(page.locator('.property-panel .widget-api')).toBeVisible();
}

// row
// The props table's row for a prop.
function row(page: Page, prop: string) {
  return page.locator(`.property-panel .widget-api .api-row[data-prop="${prop}"]`);
}

test('the props table lists each prop, and add, a default, help and reorder are each one edit to the <api>', async ({ page }) => {
  await openWidget(page);
  await expect(page.locator('.property-panel .widget-api .api-row')).toHaveCount(2);
  await expect(row(page, 'title').getByLabel('title type')).toHaveValue('subject');

  await page.getByRole('button', { name: 'Add prop' }).click();
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<prop name="prop_1" type="string" />');

  await row(page, 'prop_1').getByLabel('prop_1 type').selectOption('int');
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<prop name="prop_1" type="int" />');
  // The default becomes an int field once the type is int: wait for its steppers.
  await expect(row(page, 'prop_1').getByRole('button', { name: 'prop_1 default + 1' })).toBeVisible();
  const value = row(page, 'prop_1').getByLabel('prop_1 default', { exact: true });
  await value.fill('7');
  await value.press('Enter');
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<prop name="prop_1" type="int" default="7" />');
  const help = row(page, 'prop_1').getByLabel('prop_1 help');
  await help.fill('Spacing');
  await help.press('Enter');
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<prop name="prop_1" type="int" default="7" help="Spacing" />');

  await row(page, 'prop_1').getByRole('button', { name: 'Move prop_1 up' }).click();
  await expect.poll(async () => (await bufferText(page, WIDGET)).indexOf('prop_1')).toBeLessThan((await bufferText(page, WIDGET)).indexOf('name="badge"'));

  // Saved, the file on disk is exactly what the table wrote.
  const written = await bufferText(page, WIDGET);
  await page.evaluate(async (path) => (window as unknown as TestHandle).__u8g2gl.save(path), WIDGET);
  expect(session.read(WIDGET)).toBe(written);
});

test('renaming a prop says which files change first, then renames it in the <view> and on every instance, across two screens', async ({ page }) => {
  await openWidget(page);
  const name = row(page, 'badge').getByLabel('badge name');
  await name.fill('tag');
  await name.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Rename prop badge to tag' });
  await expect(dialog.locator('li')).toHaveText([`${WIDGET} 2 changes`, `${OTHER} 1 change`, `${STATUS} 1 change`]);
  // Nothing is written before it is confirmed.
  expect(await bufferText(page, WIDGET)).toBe(FILES[WIDGET]);
  await dialog.getByRole('button', { name: 'Rename' }).click();

  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<prop name="tag" type="string" default="OK" />');
  expect(await bufferText(page, WIDGET)).toContain('text="$tag"');
  expect(await bufferText(page, STATUS)).toContain('height="12" tag="Late"');
  expect(await bufferText(page, OTHER)).toContain('height="12" tag="Gone"');
  // Each file is its own undo stop.
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), OTHER);
  expect(await bufferText(page, OTHER)).toBe(FILES[OTHER]);
  expect(await bufferText(page, STATUS)).toContain('tag="Late"');
});

test('removing a prop still in use is refused, naming where; an unused one is removed', async ({ page }) => {
  await openWidget(page);
  await row(page, 'badge').getByRole('button', { name: 'Remove badge' }).click();
  const refusal = page.locator('.property-panel .widget-api .api-refusal');
  await expect(refusal).toContainText('badge is still used');
  await expect(refusal).toContainText(`${OTHER}:4`);
  await expect(refusal).toContainText(`${WIDGET}:11`);
  expect(await bufferText(page, WIDGET)).toBe(FILES[WIDGET]);

  await page.getByRole('button', { name: 'Add prop' }).click();
  await expect(row(page, 'prop_1')).toBeVisible();
  await row(page, 'prop_1').getByRole('button', { name: 'Remove prop_1' }).click();
  await expect.poll(async () => bufferText(page, WIDGET)).toBe(FILES[WIDGET]);

  // The refusal was this widget's, for that attempt: another widget's table never shows it.
  await row(page, 'badge').getByRole('button', { name: 'Remove badge' }).click();
  await expect(refusal).toBeVisible();
  await page.click('.sidebar .file[data-path="widgets/wd_service_list/wd_service_list.xml"]');
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_service_list');
  await expect(page.locator('.property-panel .widget-api')).toBeVisible();
  await expect(refusal).toHaveCount(0);
  await page.click(`.sidebar .file[data-path="${WIDGET}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_status');
  await expect(refusal).toHaveCount(0);
});

test('the free frame’s prop values are edited in the panel and never written', async ({ page }) => {
  await openWidget(page);
  const badge = page.locator('.property-panel .free-values').getByLabel('badge', { exact: true });
  await badge.fill('Hello');
  await badge.press('Enter');
  await expect(page.getByLabel('Frame', { exact: true })).toHaveValue('\n(free)');
  await expect
    .poll(async () => page.evaluate(() => [...((window as unknown as TestHandle).__u8g2gl.loop.widget.get()?.values ?? [])]))
    .toContainEqual(['badge', 'Hello']);
  expect(await bufferText(page, WIDGET)).toBe(FILES[WIDGET]);
});

test('a widget with C++ edits only its props’ defaults and help, and says why', async ({ page }) => {
  await openWidget(page, 'widgets/wd_service_list/wd_service_list.xml');
  const api = page.locator('.property-panel .widget-api');
  await expect(api).toContainText("its class's interface");
  await expect(page.getByRole('button', { name: 'Add prop' })).toBeDisabled();
  const first = api.locator('.api-row').first();
  const prop = await first.getAttribute('data-prop');
  await expect(first.getByLabel(`${prop} name`)).toBeDisabled();
  await expect(first.getByLabel(`${prop} type`)).toBeDisabled();
  await expect(first.getByLabel(`${prop} help`)).toBeEnabled();
});
