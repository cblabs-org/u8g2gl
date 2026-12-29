/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/shown-screen.spec.ts
 * Purpose: Which screen the canvas shows is the author's choice, and only
 *          opening a screen or a widget makes it (ui_spec §6). Opening a file
 *          with no screen of its own, such as a sample set, used to send the
 *          canvas back to the project's first screen (issue 214).
 * Description: The departures project with a second screen, a widget and a
 *              sample set of the second screen's own. The first screen is never
 *              the one shown, so a canvas that falls back to it is caught. The
 *              canvas, the Explorer's tree, the Data dropdown's screen and the
 *              set it names are read after every step, and must agree.
 */

import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { startDesign, type DesignSession } from './support/design-session';
import { canvasPixels, nextFrames, openFile, openShell } from './support/shell';

/** The project's first screen, which the canvas opens on. */
const FIRST = 'screens/screen_departures.xml';
/** The second screen, the one the tests choose. */
const SECOND = 'screens/screen_status.xml';
const WIDGET = 'widgets/wd_badge/wd_badge.xml';
const SET = 'samples/typical.json';
const PREVIEWS = 'samples/widget-previews.json';
/** Every document with no screen of its own. */
const SCREENLESS = [SET, PREVIEWS, 'globals.xml', 'u8g2gl.xml'] as const;

const FONT = 'font="u8g2_font_6x10_mr"';
const FILES: Readonly<Record<string, string>> = {
  [SECOND]: `<?xml version="1.0" encoding="UTF-8"?>
<screen name="status">
    <view>
        <u8g2gl_button name="go" x="0" y="0" width="60" height="14" ${FONT} text="Go" />
        <u8g2gl_label name="title" x="0" y="20" width="120" height="12" ${FONT} text="Status" />
    </view>
</screen>
`,
  [WIDGET]: `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_badge">
    <view>
        <u8g2gl_box name="plate" x="0" y="0" width="20" height="10" filled="true" />
    </view>
</widget>
`,
  [SET]: `${JSON.stringify({ u8g2gl_samples: 1, screens: [SECOND], values: { platform: '4' } }, null, 2)}\n`,
  [PREVIEWS]: `${JSON.stringify({ u8g2gl_widget_previews: 1, widgets: {} }, null, 2)}\n`,
};

let session: DesignSession;

test.beforeEach(async () => {
  session = await startDesign({ files: FILES });
});

test.afterEach(async () => {
  await session.stop();
});

/** What each part of the designer takes the shown screen or widget to be. */
interface Shown {
  readonly canvas: string | undefined;
  readonly widget: string | undefined;
  readonly setScreen: string | undefined;
  readonly set: string | undefined;
}

/** @brief Reads what the canvas and the sample-data choice show, once the canvas has settled. */
async function shown(page: Page): Promise<Shown> {
  await nextFrames(page, 3);
  return page.evaluate(async () => {
    const workspace = (window as unknown as TestHandle).__u8g2gl;
    await workspace.loop.settled();
    return {
      canvas: workspace.canvasFile.get(),
      widget: workspace.loop.widget.get()?.tag,
      setScreen: workspace.activeSampleSet.screen.get(),
      set: workspace.activeSampleSet.name.get(),
    };
  });
}

/** The second screen, shown with its own set. */
const ON_SECOND: Shown = { canvas: SECOND, widget: undefined, setScreen: SECOND, set: 'typical' };

test('opening a file with no screen of its own leaves the shown screen as it was', async ({ page }) => {
  // --- Step 1: Choose the second screen, with the frame still ---
  await openShell(page, session.url);
  await openFile(page, SECOND);
  expect(await shown(page)).toEqual(ON_SECOND);
  await page.getByRole('button', { name: /live/ }).click();
  await nextFrames(page, 3);
  const pixels = await canvasPixels(page);

  // --- Step 2: Each opens in its own tab, and the canvas stays ---
  for (const path of SCREENLESS) {
    await openFile(page, path);
    expect.soft(await shown(page), path).toEqual(ON_SECOND);
    expect.soft(await canvasPixels(page), path).toBe(pixels);
  }

  // --- Step 3: An element chosen in the shown screen's tree is outlined and in the panel ---
  await openFile(page, SET);
  await page.evaluate((file) => (window as unknown as TestHandle).__u8g2gl.selection.select(file, ['title'], 'tree'), SECOND);
  await expect(page.getByRole('complementary', { name: 'Properties' })).toContainText('title');
  expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.selectionCount.get())).toBe(1);

  // --- Step 4: Opening a screen still shows it ---
  await openFile(page, FIRST);
  expect(await shown(page)).toMatchObject({ canvas: FIRST, setScreen: FIRST, set: undefined });
});

test('closing the last tab leaves the shown screen as it was', async ({ page }) => {
  await openShell(page, session.url);
  await openFile(page, SECOND);
  await openFile(page, SET);
  for (const name of ['typical.json', 'screen_status.xml']) {
    await page.locator('.dv-tab', { hasText: name }).locator('.dv-default-tab-action').click();
    await expect(page.locator('.dv-tab', { hasText: name })).toHaveCount(0);
    expect(await shown(page), name).toEqual(ON_SECOND);
  }
});

test("a widget stays on the canvas while its C++, or a file with no screen, is open", async ({ page }) => {
  await openShell(page, session.url);
  await openFile(page, SECOND);
  await openFile(page, WIDGET);
  const onWidget = await shown(page);
  expect(onWidget.widget).toBe('wd_badge');
  for (const path of SCREENLESS) {
    await openFile(page, path);
    expect.soft(await shown(page), path).toEqual(onWidget);
  }
  await openFile(page, SECOND);
  expect(await shown(page)).toEqual(ON_SECOND);
  // A widget's C++ opens read-only in a tab of its own, never a document.
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.openFile({ path: 'widgets/wd_probe_box/wd_probe_box.cpp' }));
  await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'wd_probe_box.cpp' })).toBeVisible();
  expect(await shown(page)).toEqual(ON_SECOND);
});

test('stopping an input preview started beside a sample file returns to the shown screen', async ({ page }) => {
  await openShell(page, session.url);
  await openFile(page, SECOND);
  await openFile(page, SET);
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.startPreview());
  // The author opens the first screen while the preview runs, then stops it.
  await openFile(page, FIRST);
  expect((await shown(page)).canvas).toBe(FIRST);
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.stopPreview());
  expect(await shown(page)).toEqual(ON_SECOND);
  expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.activeFile.get())).toBe(SET);
});
