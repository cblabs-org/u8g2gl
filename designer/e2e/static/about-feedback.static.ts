/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/about-feedback.static.ts
 * Purpose: Help's About and the Feedback menu in the hosted designer (ui_spec
 *          §6), where a tester has no command to ask for the version.
 * Description: Against `dist-static/`, as static-designer.static.ts. The local
 *              designer's are ../about-feedback.spec.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { expect, test, type Page } from '@playwright/test';
import { committedVersion, copied, expectAboutKeyboard, expectFeedback, factsShown, openAbout, stubClipboard } from '../support/foot';

// openDemo
// Loads the demo and waits for its first live frame.
async function openDemo(page: Page): Promise<void> {
  await page.goto('./?sample=departures');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

test('About tells one build from the next, Copy details copies it, and Feedback sends that alone @cross-browser', async ({ page }) => {
  await stubClipboard(page, 'keep');
  await openDemo(page);
  const box = await openAbout(page);
  const facts = await factsShown(box);
  expect(facts.Designer).toBe('hosted');
  // Built at a release's tag it gives the tag's version, and needs no commit.
  if (facts.Build === undefined) expect(facts.Version?.split('-')[0]).toBe(committedVersion());
  else expect([facts.Version, facts.Build]).toEqual([`${committedVersion()} pre-release`, expect.stringMatching(/^[0-9a-f]{8}$/)]);
  await box.getByRole('button', { name: 'Copy details' }).click();
  await expect(box.getByRole('status')).toHaveText('Copied to the clipboard.');
  const details = (await copied(page)) ?? '';
  expect(details).toBe(Object.entries(facts).map(([name, value]) => `${name}: ${value}`).join('\n'));

  await page.keyboard.press('Escape');
  await expectAboutKeyboard(page, await openAbout(page));
  await expectFeedback(page, details);
});

test('a build that is no stable release says so across the top, with the version About gives and a way to report a problem @cross-browser', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openDemo(page);
  const facts = await factsShown(await openAbout(page));
  await page.keyboard.press('Escape');
  const banner = page.getByRole('complementary', { name: 'Pre-release' });
  // Built at a stable release's tag, which this may be, there is none.
  if (/^\d+\.\d+\.\d+$/.test(facts.Version ?? '')) {
    await expect(banner).toHaveCount(0);
    return;
  }
  await expect(banner).toHaveText(`${facts.Version} Things may change. Report a problem`);
  // The same form, and the same facts, as Help's own entry.
  const link = banner.getByRole('link', { name: 'Report a problem' });
  await expect(link).toHaveAttribute('target', '_blank');
  const href = new URL((await link.getAttribute('href')) ?? '');
  expect([href.origin, href.pathname, href.searchParams.get('template')]).toEqual(['https://github.com', '/cblabs-org/u8g2gl/issues/new', 'bug.yml']);
  expect(href.searchParams.get('details')).toBe(Object.entries(facts).map(([name, value]) => `${name}: ${value}`).join('\n'));
  // It takes one line above the menus, and the page still fits the window.
  const [top, menus] = [await banner.boundingBox(), await page.getByRole('menubar', { name: 'Main menu' }).boundingBox()];
  expect(top?.y).toBe(0);
  expect(top?.height).toBeLessThan(30);
  expect(menus?.y).toBeGreaterThanOrEqual(top?.height ?? Infinity);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
});

test('a browser that refuses the clipboard is told so, and the box fits the shortest window @cross-browser', async ({ page }) => {
  await stubClipboard(page, 'refuse');
  await page.setViewportSize({ width: 1024, height: 450 });
  await openDemo(page);
  const box = await openAbout(page);
  await box.getByRole('button', { name: 'Copy details' }).click();
  await expect(box.getByRole('status')).toHaveText('The clipboard refused the copy; select the text instead.');
  for (const button of await box.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(box).toHaveCount(0);
});
