/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/side-bar.static.ts
 * Purpose: The side bar (ui_spec §6) in the hosted demo, in all three engines:
 *          its menus from the keyboard, its panel closed and remembered, what
 *          a sample with no C++ says about its renderer, and that the panels
 *          and the display picker fit a window of 1024 by 768.
 * Description: Against `dist-static/`, as static-designer.static.ts. What each
 *              entry of the menu does is demo-download.static.ts's and
 *              folder.static.ts's; what it offers where is
 *              test/unit/project-menu.test.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { expect, test, type Page } from '@playwright/test';
import { openProjectMenu, viewButton } from '../support/side-bar';

/** A small laptop's window. */
const SMALL_WINDOW = { width: 1024, height: 768 };

// openDemo
// Loads the demo on a sample and waits for its first live frame.
async function openDemo(page: Page, sample: string): Promise<void> {
  await page.goto(`./?sample=${sample}`);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// focused
// The label of the menu entry, or the name of the button, that has focus.
const focused = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.textContent ?? '');

// tooWide
// What inside an element is wider than its box, and so is cut off or scrolled.
//   selector — the element
function tooWide(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((within) => {
    const root = document.querySelector(within);
    if (root === null) return [`no ${within}`];
    return [root, ...Array.from(root.querySelectorAll('*'))]
      .filter((element) => element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1)
      .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
  }, selector);
}

test('the menu is worked from the keyboard: arrows, Home, End, a submenu, Escape, and focus back on its button @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  const button = page.getByRole('button', { name: 'Menu', exact: true });
  await expect(button).toHaveAttribute('aria-haspopup', 'menu');
  await button.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Project menu' });
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => focused(page)).toBe('New');
  await page.keyboard.press('ArrowUp');
  expect(await focused(page)).toBe('Reset layout');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('New project in a folder…');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('Open a sample›');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => focused(page)).toBe('First screen');
  await page.keyboard.press('End');
  expect(await focused(page)).toBe('Settings menu');
  await page.keyboard.press('Escape');
  expect(await focused(page)).toBe('Open a sample›');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(await focused(page)).toBe('Menu');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/sample=smoke$/);
});

test('the button closes the menu it opened, and Help is links that open apart from this page @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  const menu = await openProjectMenu(page);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(menu).toHaveCount(0);

  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const entries = page.getByRole('menu', { name: 'Help' }).getByRole('menuitem');
  await expect(entries).toHaveText(['Quickstart', 'Tutorials', 'Reference', 'Messages explained', 'About U8G2GL']);
  const links = entries.and(page.locator('a'));
  await expect(links).toHaveCount(4);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(link).toHaveAttribute('href', /^https:/);
  }

  // --- Enter follows one, in a tab of its own; the site is not contacted here ---
  await page.context().route('https://**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>there</title>' }));
  const opened = page.context().waitForEvent('page');
  await page.keyboard.press('Enter');
  const there = await opened;
  await there.waitForURL(/quickstart/);
  expect(await there.evaluate(() => [window.opener === null, document.referrer])).toEqual([true, '']);
  await there.close();
  await expect(page.getByRole('menu', { name: 'Help' })).toHaveCount(0);
  await page.context().unrouteAll({ behavior: 'ignoreErrors' });
});

test('a second press on the open view gives its room to the canvas, and the browser remembers it @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  const width = async (): Promise<number> => (await page.locator('main.editor-area').boundingBox())?.width ?? 0;
  const open = await width();
  await viewButton(page, 'Data').click();
  await viewButton(page, 'Data').click();
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await expect(viewButton(page, 'Data')).toHaveAttribute('aria-expanded', 'false');
  expect(await width()).toBe(open + 230);

  await page.reload();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await viewButton(page, 'Data').click();
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Data', exact: true })).toBeVisible();

  // --- Something else's value opens as a first visit does ---
  await page.evaluate(() => localStorage.setItem('u8g2gl.side-bar', '{"view":"flow","open":7}'));
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Project', exact: true })).toBeVisible();
});

test('a browser that refuses storage still opens, closes and changes the panel @cross-browser', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('refused', 'SecurityError');
      },
    });
  });
  await openDemo(page, 'smoke');
  await viewButton(page, 'Project').click();
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await viewButton(page, 'Add').click();
  await expect(page.getByRole('complementary', { name: 'Add', exact: true })).toBeVisible();
});

test('a sample with no C++ says the built-in renderer is all it needs, with no warning and no install @cross-browser', async ({ page }) => {
  await openDemo(page, 'departures');
  const status = page.locator('.status-item.wasm');
  await expect(status).toHaveText('● editor Wasm: built-in renderer, all this project needs');
  const [shown, plain] = await status.evaluate((item) => [getComputedStyle(item).color, getComputedStyle(item.parentElement ?? item).color]);
  expect(shown, 'the bar’s own colour, not the warning’s').toBe(plain);
  await expect(page.getByRole('button', { name: /Install/ })).toHaveCount(0);
});

test('the side bar fits: Generate above the line, Feedback and Help in reach at the foot, down to the shortest window, with wide fonts @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  // Letter spacing widens every font alike, so this does not depend on which are installed.
  await page.addStyleTag({ content: '* { letter-spacing: 1px !important; }' });
  for (const size of [SMALL_WINDOW, { width: 1024, height: 450 }]) {
    await page.setViewportSize(size);
    const fit = await page.evaluate(() => {
      const bar = document.querySelector('.activity-bar');
      const buttons = Array.from(document.querySelectorAll<HTMLElement>('.activity'));
      const cut = buttons.filter((button) => {
        const text = document.createRange();
        text.selectNodeContents(button);
        const [inner, outer] = [text.getBoundingClientRect(), button.getBoundingClientRect()];
        return inner.left < outer.left || inner.right > outer.right || inner.top < outer.top || inner.bottom > outer.bottom;
      });
      const [help, feedback, last] = [-1, -2, -3].map((at) => buttons.at(at)?.getBoundingClientRect());
      const line = document.querySelector('.activity-line')?.getBoundingClientRect();
      return {
        names: buttons.map((button) => button.textContent),
        cut: cut.map((button) => button.textContent),
        lineAfterGenerate: line !== undefined && line.top >= (buttons[1]?.getBoundingClientRect().bottom ?? Infinity),
        spare: (feedback?.top ?? 0) - (last?.bottom ?? 0),
        over: (help?.bottom ?? Infinity) - (bar?.getBoundingClientRect().bottom ?? 0),
      };
    });
    expect(fit.names).toEqual(['Menu', 'Generate', 'Project', 'Add', 'Data', 'Fonts', 'Feedback', 'Help']);
    expect(fit.cut).toEqual([]);
    expect(fit.lineAfterGenerate).toBe(true);
    expect(fit.spare, `the foot is clear of the views at ${size.height}`).toBeGreaterThanOrEqual(0);
    expect(fit.over).toBeLessThanOrEqual(0);
  }
});

test('at 1024 by 768 the bar, the Fonts and Data panels and the display picker fit @cross-browser', async ({ page }) => {
  await page.setViewportSize(SMALL_WINDOW);
  await openDemo(page, 'departures');
  expect(await tooWide(page, '.demo-bar')).toEqual([]);
  expect(await tooWide(page, '.activity-bar')).toEqual([]);
  const help = await page.getByRole('button', { name: 'Help', exact: true }).boundingBox();
  expect((help?.y ?? 0) + (help?.height ?? 0)).toBeLessThanOrEqual(SMALL_WINDOW.height);
  await viewButton(page, 'Fonts').click();
  await expect(page.locator('.font-option').first()).toBeVisible();
  expect((await tooWide(page, '.fonts-view')).filter((entry) => !entry.startsWith('input'))).toEqual([]);
  await viewButton(page, 'Data').click();
  await expect(page.locator('.samples-table-wrap')).toBeVisible();
  // Its table scrolls in its own box by design (any number of sets, the subject
  // kept in view), and with wider fonts than a Mac's one set is enough: the panel itself must not.
  const scrolls = ['input', 'div.samples-table-wrap'];
  expect((await tooWide(page, '.samples-view')).filter((entry) => !scrolls.some((name) => entry.startsWith(name)))).toEqual([]);
  // Scrolled as far as it goes, the last set's field is wholly inside the panel and the subject is still there.
  const table = page.locator('.samples-table-wrap');
  await table.evaluate((element) => element.scrollTo({ left: element.scrollWidth }));
  await expect(table.getByRole('textbox').first()).toBeInViewport({ ratio: 1 });
  await expect(table.getByRole('rowheader').first()).toBeInViewport({ ratio: 1 });

  // --- The picker, beside the XML, with a display part chosen and then chosen ---
  await openDemo(page, 'empty');
  await viewButton(page, 'Project').click();
  await page.getByRole('button', { name: 'Choose a display…' }).click();
  await expect(page.locator('.display-steps')).toBeVisible();
  await page.getByLabel('Controller').selectOption('SSD1306');
  await page.getByLabel('Size and variant').selectOption({ index: 3 });
  await page.locator('.display-option').first().click();
  const use = page.getByRole('button', { name: 'Use this display' });
  await expect(use).toBeInViewport();
  expect(await tooWide(page, '.display-steps')).toEqual([]);
  // Nothing lies over the options: the chosen one is the topmost thing where it is drawn.
  const option = page.locator('.display-option[aria-selected="true"]');
  await option.scrollIntoViewIfNeeded();
  expect(await option.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 6));
  })).toBe(true);
  await use.click();
  await expect(page.locator('.canvas-frame, .display-setup').first()).toBeVisible();
});
