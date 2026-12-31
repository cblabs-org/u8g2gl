/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/about-feedback.spec.ts
 * Purpose: Help's About and the Feedback menu in the local designer (ui_spec
 *          §6): the version is the one `u8g2gl --version` prints, and what a
 *          report is given names the build and nothing of the project.
 * Description: Against the real `u8g2gl design`, from this checkout. The
 *              hosted designer's are static/about-feedback.static.ts's.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { REPO, startDesign, type DesignSession } from './support/design-session';
import { copied, expectAboutKeyboard, expectFeedback, factsShown, openAbout, stubClipboard } from './support/foot';
import { openShell } from './support/shell';

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

test('About gives the version the CLI prints, marked pre-release, Copy details copies it, and Feedback sends that alone @cross-browser', async ({ page }) => {
  session = await startDesign();
  await stubClipboard(page, 'keep');
  await openShell(page, session.url);
  const box = await openAbout(page);
  const facts = await factsShown(box);
  const printed = execFileSync(process.execPath, [join(REPO, 'cli', 'dist', 'node', 'cli.js'), '--version'], { encoding: 'utf8' }).trim();
  expect(facts.Version, 'a checkout is no release').toBe(`${printed} pre-release`);
  expect(facts.Build).toMatch(/^[0-9a-f]{8}$/);
  expect(facts.Designer).toBe('local (u8g2gl design)');

  await box.getByRole('button', { name: 'Copy details' }).click();
  await expect(box.getByRole('status')).toHaveText('Copied to the clipboard.');
  const details = (await copied(page)) ?? '';
  expect(details).toBe(Object.entries(facts).map(([name, value]) => `${name}: ${value}`).join('\n'));

  await page.keyboard.press('Escape');
  await expectAboutKeyboard(page, await openAbout(page));
  await expectFeedback(page, details);
});
