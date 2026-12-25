/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/problem-help.spec.ts
 * Purpose: "Learn more" on a Problems row, in all three engines: it goes to
 *          its code's entry in the manual, in a new tab, by mouse and by
 *          keyboard, without opening the row's file; the row beside it still
 *          opens its file; and however narrow the panel, nothing in it is cut
 *          off sideways (ui_spec §13).
 * Description: The manual's address is never fetched: the browser context
 *              answers it with a page of the test's own, and what it was
 *              asked for is what the test checks.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';

const SCREEN = 'screens/screen_departures.xml';
const BARE = 'screens/screen_bare.xml';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// openWithProblems
// Opens the departures project with an unknown font on its screen and a second
// screen with no <view>, whose row carries a fix as well as the link.
async function openWithProblems(page: Page): Promise<void> {
  const original = readFileSync(join(PROJECT_FIXTURE, SCREEN), 'utf8');
  const broken = original.replace('height="13" font="u8g2_font_helvR08_tr"', 'height="13" font="no_such_font"');
  expect(broken).not.toBe(original);
  session = await startDesign({ files: { [SCREEN]: broken, [BARE]: '<screen name="bare">\n</screen>\n' } });
  await page.goto(session.url);
  await expect(page.locator('.problem[data-code="U8G2GL_UNKNOWN_FONT"]')).toBeVisible({ timeout: 20_000 });
}

// answerManual
// Answers the manual's site from the test, so nothing leaves the machine.
//   returns the addresses asked for, as they are asked
async function answerManual(context: BrowserContext): Promise<string[]> {
  const asked: string[] = [];
  await context.route('https://u8g2gl.com/**', async (route) => {
    asked.push(route.request().url());
    await route.fulfill({ contentType: 'text/html', body: '<title>manual</title>' });
  });
  return asked;
}

test('Learn more opens the code’s entry in a new tab and not the file; the row still opens its file @cross-browser', async ({ page, context }) => {
  const asked = await answerManual(context);
  await openWithProblems(page);
  const row = page.locator('.problem[data-code="U8G2GL_UNKNOWN_FONT"]');
  const where = (await row.locator('.where').textContent()) ?? '';
  const link = page.getByRole('link', { name: `Learn more about U8G2GL_UNKNOWN_FONT at ${where}`, exact: true });
  await expect(link).toHaveText('Learn more');
  await expect(link).toHaveAttribute('href', 'https://u8g2gl.com/help#unknown_font');
  await expect(link).toHaveAttribute('rel', 'noreferrer noopener');
  await expect(row.locator('a')).toHaveCount(0);

  // --- The mouse: a new tab, and the file stays closed ---
  const editor = page.locator(`.editor-host[data-editor-path="${SCREEN}"]`);
  const clicked = context.waitForEvent('page');
  await link.click();
  const byMouse = await clicked;
  await expect(byMouse).toHaveURL('https://u8g2gl.com/help#unknown_font');
  await byMouse.close();
  await expect(editor).toHaveCount(0);

  // --- The keyboard: the link takes focus and Enter follows it ---
  await link.focus();
  await expect(link).toBeFocused();
  const entered = context.waitForEvent('page');
  await page.keyboard.press('Enter');
  const byKey = await entered;
  await expect(byKey).toHaveURL('https://u8g2gl.com/help#unknown_font');
  await byKey.close();
  await expect(editor).toHaveCount(0);
  expect(asked.every((url) => url.startsWith('https://u8g2gl.com/help'))).toBe(true);
  expect(asked).toHaveLength(2);

  // --- The row itself ---
  await row.click();
  await expect(editor.locator('.monaco-editor')).toBeVisible();
});

test('Tab goes from a row to its Learn more @cross-browser', async ({ page, browserName }) => {
  await openWithProblems(page);
  const row = page.locator('.problem[data-code="U8G2GL_UNKNOWN_FONT"]');
  await row.focus();
  // Safari's Tab passes over links unless a setting says otherwise; Option-Tab
  // is its key for every control.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(page.locator('.problems li', { has: row }).getByRole('link')).toBeFocused();
});

test('however narrow the panel, no row runs past its edge @cross-browser', async ({ page }) => {
  await openWithProblems(page);
  const list = page.locator('.problems');
  const fix = list.getByRole('button', { name: 'Add <view>' }).first();
  await expect(fix).toBeVisible();
  // The shell's side columns are fixed, so the window sets the panel's width.
  // Dockview stops a group at 100 px, the narrowest the panel can be.
  for (const [width, panel] of [[1400, 846], [900, 346], [654, 100]] as const) {
    await page.setViewportSize({ width, height: 820 });
    await expect.poll(async () => Math.round((await list.boundingBox())?.width ?? 0), { message: `the panel at a ${width} px window` }).toBe(panel);
    const past = await list.evaluate((element) => {
      const edge = element.getBoundingClientRect().left + element.clientWidth;
      const parts = Array.from(element.querySelectorAll('.problem > span, a, button'));
      return { scrolls: element.scrollWidth > element.clientWidth, over: parts.filter((part) => part.getBoundingClientRect().right > edge + 0.5).map((part) => part.textContent) };
    });
    expect(past, `at ${panel} px`).toEqual({ scrolls: false, over: [] });
  }
  // Still there to be used at the narrowest.
  await fix.scrollIntoViewIfNeeded();
  await expect(fix).toBeInViewport();
});
