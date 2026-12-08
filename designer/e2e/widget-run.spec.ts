/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-run.spec.ts
 * Purpose: Run for a widget on its own, and overflow at the frame cap
 *          (ui_spec §7.2), from the panels alone: Run on a widget's frame
 *          builds the firmware target from that frame's synthetic screen and
 *          gives parity, and a firmware pixel flipped inside the frame is a
 *          mismatch; with the gallery shown it checks every tile and
 *          reports each one; and an element past the free frame's edge even
 *          at the cap is a Problem at its line, which clears when it is fixed.
 * Description: The departures project. `wd_train_formation` is a C++
 *              collection, run in a saved frame with rows, and beside its
 *              usage in the gallery. The Run tests build with Emscripten 5.0.3
 *              and skip without it; the overflow test needs no toolchain. Each
 *              test starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import { toolchainAvailable, startDesign, type DesignSession } from './support/design-session';
import { openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const FORMATION = 'widgets/wd_train_formation/wd_train_formation.xml';
const PREVIEWS = 'samples/widget-previews.json';

/** A saved frame of the formation with two carriages. */
const FRAMES = `{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_train_formation": [
      {
        "name": "two cars",
        "width": 128,
        "height": 32,
        "props": { "font": "u8g2_font_6x10_mr", "max_carriages": 4 },
        "rows": {
          ".": [
            { "number": 1, "class_type": "first", "wheelchair": true, "bike": false, "loading_pct": 20 },
            { "number": 2, "class_type": "standard", "wheelchair": false, "bike": true, "loading_pct": 90 }
          ]
        }
      }
    ]
  }
}
`;

let session: DesignSession | undefined;

test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** The Run button and the verdict. */
function run(page: Page): { button: ReturnType<Page['locator']>; verdict: ReturnType<Page['locator']> } {
  return { button: page.locator('.run-button'), verdict: page.locator('.verdict') };
}

// openFormation
// A session with the saved frame, the project renderer current, and the formation's manifest open on that frame.
async function openFormation(page: Page): Promise<void> {
  session = await startDesign({ toolchain: true, files: { [PREVIEWS]: FRAMES } });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await page.click(`.sidebar .file[data-path="${FORMATION}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_train_formation');
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'two cars · 128×32' });
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().lit)).toBeGreaterThan(0);
}

test('Run on a widget’s saved frame builds its synthetic screen with its rows and gives parity', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  await openFormation(page);
  await expect(run(page).button).toHaveAttribute('data-availability', 'ready');
  const posted: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/build/test-run')) posted.push(request.postData() ?? '');
  });
  await run(page).button.click();
  await expect(run(page).verdict).toHaveAttribute('data-verdict', 'parity', { timeout: 300_000 });
  const body = JSON.parse(posted[0] ?? '{}') as { widget: { tag: string; frames: Array<{ width: number; height: number }> }; sets: Array<{ name: string; rows: Record<string, unknown> }> };
  expect(body.widget.tag).toBe('wd_train_formation');
  expect(body.widget.frames.map((f) => [f.width, f.height])).toEqual([[128, 32]]);
  // The frame's rows reach the firmware through the same set, on the synthetic instance.
  expect(Object.keys(body.sets[0]?.rows ?? {})).toEqual(['widget_frame_1']);
  // Nothing in the project was written.
  expect(session?.read(PREVIEWS)).toBe(FRAMES);

  // The comparison is real: one firmware pixel flipped inside the frame is a
  // mismatch, at the frame's own coordinates, overlaid on the frame shown.
  await page.evaluate(() => Object.assign(window, { 'u8g2gl:flip-harness-pixel': true }));
  await run(page).button.click();
  await expect(run(page).verdict).toHaveAttribute('data-verdict', 'mismatch', { timeout: 300_000 });
  await expect(run(page).verdict).toHaveText('≠ 1 px differ at 0 ms');
  await expect(page.locator('.diff-info')).toHaveAttribute('data-pixels', '1');
  expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.testRun.mismatch.get()?.pixels)).toEqual([{ x: 0, y: 0 }]);
});

test('Run with the gallery shown checks every tile and reports each one', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  await openFormation(page);
  await page.getByRole('button', { name: '▦ Gallery' }).click();
  await expect(page.locator('.widget-gallery .gallery-tile')).toHaveCount(2);
  await run(page).button.click();
  await expect(run(page).verdict).toHaveAttribute('data-verdict', 'parity', { timeout: 300_000 });
  await expect(run(page).verdict).toContainText(/^✓ parity · 2 cases · \d+ s ago$/);
  const cases = page.getByRole('list', { name: 'Verdict per frame' }).getByRole('listitem');
  await expect(cases).toHaveCount(2);
  await expect(cases.nth(0)).toHaveAttribute('data-frame', 'departures › formation · 256×32');
  await expect(cases.nth(1)).toHaveAttribute('data-frame', 'two cars · 128×32');
  for (const index of [0, 1]) await expect(cases.nth(index)).toHaveAttribute('data-verdict', 'parity');
});

test('an element past the free frame’s edge even at the frame cap is a Problem at its line, and clears when fixed', async ({ page }) => {
  const widget = 'widgets/wd_wide/wd_wide.xml';
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_wide">
    <api />
    <view>
        <u8g2gl_box name="long" x="0" y="0" width="300" height="4" filled="true" />
    </view>
</widget>
`;
  session = await startDesign({ files: { [widget]: manifest } });
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${widget}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_wide');
  const problems = (): Promise<Array<{ file: string; line: number; message: string }>> =>
    page.evaluate(() =>
      (window as unknown as TestHandle).__u8g2gl.problems
        .get()
        .filter((row) => row.message.includes('frame cap'))
        .map((row) => ({ file: row.file, line: row.line, message: row.message })),
    );
  await expect.poll(problems).toEqual([
    { file: widget, line: 5, message: expect.stringContaining('in the free frame of <wd_wide> at the frame cap, 256×64)') },
  ]);
  // Hatched, as an overflow on a screen is.
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().hatched)).toEqual(['long']);
  // Fixed in the text, it clears.
  await page.evaluate((path) => {
    const workspace = (window as unknown as TestHandle).__u8g2gl;
    workspace.documents.replaceText(path, (workspace.documents.textOf(path) ?? '').replace('width="300"', 'width="200"'));
  }, widget);
  await expect.poll(problems).toEqual([]);
});
