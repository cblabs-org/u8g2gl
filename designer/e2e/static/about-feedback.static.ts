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
  else expect([facts.Version, facts.Build]).toEqual([committedVersion(), expect.stringMatching(/^[0-9a-f]{8}$/)]);
  await box.getByRole('button', { name: 'Copy details' }).click();
  await expect(box.getByRole('status')).toHaveText('Copied to the clipboard.');
  const details = (await copied(page)) ?? '';
  expect(details).toBe(Object.entries(facts).map(([name, value]) => `${name}: ${value}`).join('\n'));

  await page.keyboard.press('Escape');
  await expectAboutKeyboard(page, await openAbout(page));
  await expectFeedback(page, details);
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
