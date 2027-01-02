/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/screen-callbacks.spec.ts
 * Purpose: The functions a screen names for opening and closing (§12.4), set
 *          from its properties, and listed by the input preview as the device
 *          would call them.
 * Description: The real server over a copy of the departures project on schema
 *              1.0, with two screens of this spec's own.
 */

import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { bufferText, openFile, openShell } from './support/shell';

const HOME = 'screens/screen_home.xml';
const ASK = 'screens/screen_ask.xml';
const screen = (name: string, button: string, event: string): string => `<screen name="${name}">
    <view>
        <u8g2gl_button name="${button}" x="0" y="0" width="60" height="16" font="u8g2_font_6x10_mr" text="${button}">
            ${event}
        </u8g2gl_button>
        <focus_ring><focus name="${button}" /></focus_ring>
    </view>
</screen>
`;
/** The project on schema 1.0, which has neither attribute. */
const PROJECT = readFileSync(join(PROJECT_FIXTURE, 'u8g2gl.xml'), 'utf8').replace(/schema="[^"]*"/, 'schema="1.0"');

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

test('a screen is given its functions, a wrong name is refused beside its field, and the preview lists each call in order', async ({ page }) => {
  session = await startDesign({
    files: {
      'u8g2gl.xml': PROJECT,
      [HOME]: screen('home', 'go', '<screen_load_event screen="ask" />'),
      [ASK]: screen('ask', 'back', '<screen_back_event />'),
    },
  });
  await openShell(page, session.url);
  await openFile(page, HOME);
  await page.getByRole('button', { name: /live/ }).click();
  const section = page.locator('[data-section="screen-callbacks"]');
  const set = async (moment: string, name: string): Promise<void> => {
    const field = section.getByRole('textbox', { name: moment, exact: true });
    await field.fill(name);
    await field.press('Enter');
  };

  // --- Both on home, which makes the project a 1.2 one ---
  await set('When it opens', 'start_scan');
  await set('When it closes', 'stop_scan');
  await expect.poll(() => bufferText(page, HOME)).toContain('<screen name="home" on_open="start_scan" on_close="stop_scan">');
  await expect.poll(() => bufferText(page, 'u8g2gl.xml')).toContain('schema="1.2"');

  // --- A name that is a C++ keyword is reported beside the field, and an empty one is none ---
  await openFile(page, ASK);
  await expect(section.getByRole('textbox', { name: 'When it opens', exact: true })).toHaveValue('');
  await set('When it opens', 'switch');
  await expect(section.locator('[data-attribute="on_open"] .field-problem')).toContainText('switch');
  await set('When it opens', '');
  await expect.poll(() => bufferText(page, ASK)).toContain('<screen name="ask">');
  await expect(section.locator('.field-problem')).toHaveCount(0);
  await set('When it opens', 'write_question');
  await expect.poll(() => bufferText(page, ASK)).toContain('on_open="write_question"');

  // --- The preview runs none of them, and lists what the device would call ---
  await openFile(page, HOME);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await page.getByRole('button', { name: '◎ Preview input' }).click();
  const calls = page.locator('.input-preview-callbacks');
  await expect(calls).toHaveText('callback start_scan(home, open)');
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect(calls).toHaveText('callback stop_scan(home, close), write_question(ask, open)');
  await page.getByRole('button', { name: 'Press', exact: true }).click();
  await expect(calls).toHaveText('callback start_scan(home, open)');
});
