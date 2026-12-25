/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/small-screen.static.ts
 * Purpose: The hosted demo on a phone (H-1 H9b), in all three engines: it says
 *          the designer needs a larger screen, shows the finished screen of
 *          the project the link names, fetches neither the framework Wasm nor
 *          Monaco, and still opens the designer when asked.
 * Description: Against `dist-static/`, as static-designer.static.ts. A phone is
 *              its viewport size: upright and on its side.
 *
 * Exports: none; Playwright tests.
 */

import { expect, test } from '@playwright/test';

for (const [way, viewport] of [
  ['upright', { width: 375, height: 812 }],
  ['on its side', { width: 812, height: 375 }],
] as const) {
  test(`a phone ${way} is shown the finished screen, and fetches no designer @cross-browser`, async ({ page, browserName }) => {
    const heavy: string[] = [];
    page.on('request', (request) => {
      if (/\.wasm$|monaco-runtime/.test(new URL(request.url()).pathname)) heavy.push(request.url());
    });
    await page.setViewportSize(viewport);
    await page.goto('./?sample=departures');
    await expect(page.getByRole('heading', { name: 'Best on a larger screen' })).toBeVisible();
    const picture = page.getByRole('img', { name: 'The finished screen of “Departures board”' });
    await expect(picture).toBeVisible();
    expect(await picture.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([256, 64]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling').toBe(true);
    await page.waitForLoadState('networkidle');
    expect(heavy, 'the designer itself is not fetched').toEqual([]);
    const shot = test.info().outputPath(`small-screen-${browserName}.png`);
    await page.screenshot({ path: shot });
    await test.info().attach('small-screen', { path: shot, contentType: 'image/png' });
  });
}

test('the empty project has no picture, and the designer opens when asked @cross-browser', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./?sample=empty');
  await expect(page.getByRole('heading', { name: 'Best on a larger screen' })).toBeVisible();
  await expect(page.getByRole('img')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open it here anyway' }).click();
  await expect(page.getByRole('region', { name: 'Demo' })).toBeVisible();
});
