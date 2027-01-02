/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/icon-menu.spec.ts
 * Purpose: An icon menu and page dots built in the designer alone: dropped from
 *          the Palette, each icon chosen by its picture from a font and from
 *          images, and seen to change on the canvas. No XML is typed.
 * Description: A copy of the departures project with one empty screen and three
 *              images, on the canvas the package ships.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, litIn, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_weather.xml';
const SCREEN_TEXT = `<?xml version="1.0" encoding="UTF-8"?>
<screen name="weather">
    <view>
    </view>
</screen>
`;
/** Where the menu is dropped, as it lands: the display is 256x64, and the menu as tall. */
const MENU = { x: 90, y: 0, width: 128, height: 64 };

/** An 8x8 image: a frame, a bar or a square, told apart by what they light. */
const image = (name: string, rows: readonly string[]): string =>
  `#define ${name}_width 8\n#define ${name}_height 8\nstatic unsigned char ${name}_bits[] = { ${rows.join(', ')} };\n`;
const IMAGES: Readonly<Record<string, string>> = {
  'images/frame.xbm': image('frame', ['0xff', '0x81', '0x81', '0x81', '0x81', '0x81', '0x81', '0xff']),
  'images/bar.xbm': image('bar', ['0x00', '0x00', '0x00', '0xff', '0xff', '0x00', '0x00', '0x00']),
  'images/dot.xbm': image('dot', ['0x00', '0x00', '0x18', '0x3c', '0x3c', '0x18', '0x00', '0x00']),
};

/** The departures project's declarations, and the three images. */
const GLOBALS = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace(
  '</globals>',
  '    <images>\n        <xbm name="frame" src="images/frame.xbm" />\n        <xbm name="bar" src="images/bar.xbm" />\n        <xbm name="dot" src="images/dot.xbm" />\n    </images>\n</globals>',
);

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** One field of the selected element. */
const field = (page: Page, name: string) =>
  page.getByRole('complementary', { name: 'Properties' }).locator(`[data-field="${name}"]`);

/** Chooses the picture called `icon` for one caption. */
async function choose(page: Page, prop: string, caption: string, icon: string): Promise<void> {
  await field(page, prop).getByRole('button', { name: `Icon for ${caption}` }).click();
  await field(page, prop).getByRole('group', { name: `Icons for ${caption}` }).getByRole('button', { name: icon, exact: true }).click();
}

test('a menu is dropped, its icons chosen from a font and then from images, and its options moved with them', async ({ page }) => {
  session = await startDesign({
    files: { [SCREEN]: SCREEN_TEXT, 'globals.xml': GLOBALS, ...IMAGES },
  });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  // --- Dropped near a corner, it is whole on the display, with three icons ---
  await dropTag(page, 'u8g2gl_icon_menu', MENU.x, 50);
  await expect(page.locator('.panel-subtitle')).toHaveText('icon_menu_1');
  await expect.poll(() => litIn(page, MENU)).toBeGreaterThan(400);
  const house = await litIn(page, MENU);

  // --- Another character for the first, seen on the canvas ---
  await choose(page, 'glyphs', 'Home', '64 @');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('glyphs="@BA"');
  await expect.poll(() => litIn(page, MENU)).not.toBe(house);

  // --- An option moved down takes its icon along, and one added has one ---
  await field(page, 'options').getByRole('button', { name: 'Move option 1 down' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('options="Settings|Home|Alerts" glyphs="B@A"');
  await field(page, 'options').getByRole('button', { name: 'Add option' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('glyphs="B@AA"');
  await field(page, 'options').getByRole('button', { name: 'Remove option 4' }).click();
  await field(page, 'dots').getByRole('switch').click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('dots="true"');

  // --- Images in place of the characters, whose font goes with them ---
  await expect(field(page, 'images').getByRole('button', { name: 'Use images' })).toBeDisabled();
  await field(page, 'glyphs').getByRole('button', { name: 'Reset glyphs' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).not.toContain('icon_font');
  await field(page, 'images').getByRole('button', { name: 'Use images' }).click();
  await choose(page, 'images', 'Home', 'bar');
  await choose(page, 'images', 'Alerts', 'dot');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('images="frame|bar|dot"');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect.poll(() => litIn(page, MENU)).toBeGreaterThan(50);

  // --- And back: characters start with their font ---
  await field(page, 'images').getByRole('button', { name: 'Reset images' }).click();
  await field(page, 'glyphs').getByRole('button', { name: 'Use characters of a font' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toMatch(/glyphs="[^"]+" icon_font="u8g2_font_open_iconic_embedded_4x_t"/);

  // --- Dots on their own ---
  await page.keyboard.press('Escape');
  await dropTag(page, 'u8g2gl_page_dots', 2, 2);
  expect(await bufferText(page, SCREEN)).toContain('<u8g2gl_page_dots');
});
