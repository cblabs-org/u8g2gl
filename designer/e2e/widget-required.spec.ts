/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-required.spec.ts
 * Purpose: A widget frame that leaves out a prop the widget requires and gives
 *          no default for (ui_spec §7.2, §11.6), from the panels alone. The
 *          reproduction: a frame saved from the free frame with no font. It is
 *          a Problem in samples/widget-previews.json at the frame; it is not
 *          drawn, and says why; Run is unavailable, saying why; the panel
 *          marks the field required, and a value draws it. And Save frame…
 *          on a widget that has a usage seeds the font from it, so the saved
 *          frame draws and Run gives parity, alone and with the gallery.
 * Description: The departures project. `wd_caption` (added here, unused)
 *              requires a `font` with no default; `wd_train_formation`
 *              requires one too, and is used on the departures screen. The
 *              Run test builds with Emscripten 5.0.3 and skips without it.
 */

import { expect, test, type Page } from '@playwright/test';
import { toolchainAvailable, startDesign, type DesignSession } from './support/design-session';
import { openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const CAPTION = 'widgets/wd_caption/wd_caption.xml';
const FORMATION = 'widgets/wd_train_formation/wd_train_formation.xml';
const PREVIEWS = 'samples/widget-previews.json';

const MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_caption">
    <api>
        <prop name="font" type="font" required="true" />
    </api>
    <view>
        <u8g2gl_label name="text" x="0" y="0" width="40" height="10" font="$font" text="Hi" />
    </view>
</widget>
`;

let session: DesignSession | undefined;

test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// state
// The canvas's frame state.
async function state(page: Page): Promise<{ stale: boolean; banner?: string; lit: number }> {
  return page.evaluate(() => {
    const frame = (window as unknown as TestHandle).__u8g2gl.loop.frameState.get();
    return { stale: frame.stale, ...(frame.banner !== undefined ? { banner: frame.banner } : {}), lit: frame.lit };
  });
}

// onDisk
// The saved-frames file as the server has it.
function onDisk(): { widgets: Record<string, Array<{ name: string; props: Record<string, unknown> }>> } | undefined {
  try {
    return JSON.parse(session?.read(PREVIEWS) ?? '') as ReturnType<typeof onDisk>;
  } catch {
    return undefined;
  }
}

// saveFrame
// Saves the free frame shown under a name, from the toolbar.
async function saveFrame(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Save frame…' }).click();
  await page.getByLabel('Frame name').fill(name);
  await page.locator('.frame-name').getByRole('button', { name: 'Save', exact: true }).click();
}

test('a frame saved without a required font is a Problem at the frame, is not drawn, cannot be run, and draws once given one', async ({ page }) => {
  session = await startDesign({ files: { [CAPTION]: MANIFEST } });
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${CAPTION}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_caption');

  // --- The free frame of an unused widget: not drawn, and the field is marked required ---
  await expect.poll(async () => (await state(page)).banner).toMatch(/^The free frame leaves out the required prop font, which has no default/);
  const font = page.locator('.property-panel [data-section="free-values"] .field[data-field="font"]');
  await expect(font).toHaveAttribute('data-missing', 'true');
  await expect(font.locator('.field-required')).toHaveText('required');

  // --- The reproduction: saved with no font ---
  await saveFrame(page, 'bare');
  await expect.poll(() => onDisk()?.widgets.wd_caption).toEqual([{ name: 'bare', width: 256, height: 64, props: {} }]);
  const problems = (): Promise<Array<{ file: string; line: number; code: string; message: string }>> =>
    page.evaluate(() =>
      (window as unknown as TestHandle).__u8g2gl.problems
        .get()
        .filter((row) => row.code === 'U8G2GL_PREVIEW_REQUIRED')
        .map((row) => ({ file: row.file, line: row.line, code: row.code, message: row.message })),
    );
  await expect.poll(problems).toEqual([
    { file: PREVIEWS, line: 5, code: 'U8G2GL_PREVIEW_REQUIRED', message: expect.stringContaining("the frame 'bare' leaves out the required prop font") },
  ]);
  // Not drawn, saying why; Run is unavailable, saying why, before any other reason.
  await expect.poll(async () => (await state(page)).banner).toMatch(/^The saved frame 'bare' leaves out the required prop font/);
  await expect(page.locator('.run-button')).toHaveAttribute('data-reason', /^the saved frame 'bare' leaves out the required prop font/);
  // Its gallery tile says the same, and is not drawn.
  await page.getByRole('button', { name: '▦ Gallery' }).click();
  const tile = page.locator('.widget-gallery .gallery-tile');
  await expect(tile).toHaveCount(1);
  await expect(tile).toContainText("the saved frame 'bare' leaves out the required prop font");
  await expect(tile).toHaveAttribute('data-lit', '');
  await tile.click();

  // --- Given a font in the panel, it draws; Update writes it, and the Problem clears ---
  await font.getByRole('combobox', { name: 'font', exact: true }).selectOption('u8g2_font_6x10_mr');
  await expect.poll(async () => (await state(page)).stale).toBe(false);
  await expect.poll(async () => (await state(page)).lit).toBeGreaterThan(0);
  await page.locator('.property-panel').getByRole('button', { name: 'Update frame' }).click();
  await expect.poll(() => onDisk()?.widgets.wd_caption?.[0]?.props).toEqual({ font: 'u8g2_font_6x10_mr' });
  await expect.poll(problems).toEqual([]);
});

test('Save frame… seeds the required font from the first usage, so the saved frame draws and Run gives parity, alone and in the gallery', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ toolchain: true });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await page.click(`.sidebar .file[data-path="${FORMATION}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_train_formation');

  // --- The reproduction's steps: the free frame, a row, Save frame… ---
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'Free frame' });
  await page.getByLabel('Frame width', { exact: true }).fill('128');
  await page.getByLabel('Frame height', { exact: true }).fill('32');
  const rows = page.locator('.property-panel [data-section="frame-rows"]');
  await rows.getByRole('button', { name: '+ Row' }).click();
  await saveFrame(page, 'one first class');
  // The font was taken from the departures screen's formation.
  await expect.poll(() => onDisk()?.widgets.wd_train_formation?.[0]?.props.font).toBe('u8g2_font_6x10_mr');
  await expect.poll(async () => (await state(page)).lit).toBeGreaterThan(0);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().filter((row) => row.file === 'samples/widget-previews.json').length))
    .toBe(0);

  // --- Run, then Run over the gallery: the usage and the saved frame ---
  const verdict = page.locator('.verdict');
  await expect(page.locator('.run-button')).toHaveAttribute('data-availability', 'ready');
  await page.locator('.run-button').click();
  await expect(verdict).toHaveAttribute('data-verdict', 'parity', { timeout: 300_000 });
  await page.getByRole('button', { name: '▦ Gallery' }).click();
  await expect(page.locator('.widget-gallery .gallery-tile')).toHaveCount(2);
  await page.locator('.run-button').click();
  await expect(verdict).toContainText(/^✓ parity · 2 cases · \d+ s ago$/, { timeout: 300_000 });
});
