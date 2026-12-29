/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/foot.ts
 * Purpose: Feedback and About (ui_spec §6) as both designers must have them,
 *          said once: the served tests and the hosted ones differ only in the
 *          facts they expect.
 * Description: Clicks and keys over a Playwright `Page`. The clipboard is
 *              replaced in the page, because only Chromium lets a test read it.
 *
 * Exports:
 * - committedVersion():  The version in cli/package.json
 * - commitBuilt():       The commit the designer is built from
 * - stubClipboard():     Keep what is copied, or refuse it, in the page
 * - copied():            What was copied last
 * - openAbout():         Open Help's About from the keyboard
 * - factsShown():        The facts the box shows, by name
 * - expectAboutKeyboard(): The box holds the keyboard, and gives it back
 * - expectFeedback():    The Feedback menu, and that its links carry the facts alone
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { REPO } from './design-session';

/** @brief The version in cli/package.json, which a checkout's CLI prints. */
export function committedVersion(): string {
  return (JSON.parse(readFileSync(join(REPO, 'cli', 'package.json'), 'utf8')) as { version: string }).version;
}

/** @brief The checkout's commit, as a build made from it shows it. */
export function commitBuilt(): string {
  return execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim();
}

/** @brief Before the page loads: keeps what it copies, or refuses to copy. */
export async function stubClipboard(page: Page, answer: 'keep' | 'refuse'): Promise<void> {
  await page.addInitScript((refuses) => {
    const writeText = async (text: string): Promise<void> => {
      if (refuses) throw new DOMException('refused', 'NotAllowedError');
      document.documentElement.dataset.copied = text;
    };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  }, answer === 'refuse');
}

/** @brief What the page copied last. */
export function copied(page: Page): Promise<string | undefined> {
  return page.evaluate(() => document.documentElement.dataset.copied);
}

/** @brief Opens Help's About from the keyboard, and returns the box. */
export async function openAbout(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Help', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Quickstart' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'About U8G2GL' })).toBeFocused();
  await page.keyboard.press('Enter');
  const box = page.getByRole('dialog', { name: 'About U8G2GL' });
  await expect(box).toBeVisible();
  await expect(page.getByRole('menu')).toHaveCount(0);
  return box;
}

/** @brief The facts the box shows, by name. */
export async function factsShown(box: Locator): Promise<Record<string, string>> {
  const [names, values] = [await box.locator('dt').allTextContents(), await box.locator('dd').allTextContents()];
  return Object.fromEntries(names.map((name, index) => [name, values[index] ?? '']));
}

/** @brief The box holds the keyboard: Tab goes round it, and Escape gives the focus back to Help. */
export async function expectAboutKeyboard(page: Page, box: Locator): Promise<void> {
  await expect(box).toHaveAttribute('aria-modal', 'true');
  const stops = ['Release notes', 'Licence', 'GitHub', 'U8g2', 'Close', 'Copy details'];
  await expect(box.locator('a, button')).toHaveText(stops);
  await expect(box.getByRole('button', { name: 'Copy details' })).toBeFocused();
  for (const stop of stops) {
    await page.keyboard.press('Tab');
    await expect(box.locator('a, button').filter({ hasText: new RegExp(`^${stop}$`) })).toBeFocused();
  }
  await page.keyboard.press('Shift+Tab');
  await expect(box.getByRole('button', { name: 'Close' })).toBeFocused();
  for (const link of await box.getByRole('link').all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Help', exact: true })).toBeFocused();
}

/**
 * @brief The Feedback menu, and that its links carry the build's facts and nothing else.
 * @param details The facts as Copy details copies them.
 */
export async function expectFeedback(page: Page, details: string): Promise<void> {
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Feedback' });
  const entries = menu.getByRole('menuitem');
  await expect(entries).toHaveText(['Report a bug', 'Suggest a feature']);
  await expect(menu).toHaveAccessibleDescription('Issues are public, and need a GitHub account.');
  for (const [index, form] of ['bug.yml', 'feature.yml'].entries()) {
    const entry = entries.nth(index);
    await expect(entry).toHaveAttribute('target', '_blank');
    await expect(entry).toHaveAttribute('rel', 'noopener noreferrer');
    const url = new URL((await entry.getAttribute('href')) ?? '');
    expect(url.origin + url.pathname).toBe('https://github.com/cblabs-org/u8g2gl/issues/new');
    // Every part of the link, so nothing of the project's can be in it.
    expect([...url.searchParams]).toEqual([['template', form], ['details', details]]);
    expect(url.hash).toBe('');
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Feedback', exact: true })).toBeFocused();
}
