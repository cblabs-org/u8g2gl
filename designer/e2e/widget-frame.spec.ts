/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-frame.spec.ts
 * Purpose: The fluid free frame (ui_spec §7.2), from the panels alone: a drop,
 *          drag or resize that puts a child past the free frame's right or
 *          bottom edge grows the frame to contain it; a child tied to an edge
 *          and a usage frame never grow; and a child that takes a declared
 *          prop reads as bound to it, never as undeclared.
 * Description: The departures project with `wd_grow`: a free box, a label tied
 *              to the right edge, and a label whose font is its `font` prop.
 *              It is unused, so it opens on the free frame, until a test adds a
 *              screen that uses it. Each test starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dragCanvas, dropTag, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const WIDGET = 'widgets/wd_grow/wd_grow.xml';

const MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_grow">
    <api>
        <prop name="font" type="font" default="u8g2_font_6x10_mr" />
    </api>
    <view>
        <u8g2gl_box name="free_box" x="10" y="2" width="8" height="6" filled="true" />
        <u8g2gl_label name="edge" right="0" y="0" width="20" height="10" font="u8g2_font_6x10_mr" text="E" />
        <u8g2gl_label name="named" x="0" y="12" width="30" height="10" font="$font" text="F" />
    </view>
</widget>
`;

let session: DesignSession;

// start
// A server on a fresh copy with the widget, and any further files.
async function start(page: Page, files: Readonly<Record<string, string>> = {}): Promise<void> {
  session = await startDesign({ files: { [WIDGET]: MANIFEST, ...files } });
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${WIDGET}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_grow');
}

test.afterEach(async () => {
  await session.stop();
});

// display
// The frame the canvas draws.
async function display(page: Page): Promise<{ width: number; height: number } | undefined> {
  return page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().display);
}

// shrinkTo
// Sets the free frame's size with its steppers.
async function shrinkTo(page: Page, width: number, height: number): Promise<void> {
  await page.getByLabel('Frame width', { exact: true }).fill(String(width));
  await page.getByLabel('Frame height', { exact: true }).fill(String(height));
  await expect.poll(() => display(page)).toEqual({ width, height });
}

test('the free frame starts at the cap, and a drop or drag past its edge grows it to fit, never past the cap', async ({ page }) => {
  await start(page);
  await expect.poll(() => display(page)).toEqual({ width: 256, height: 64 });
  await shrinkTo(page, 60, 30);

  // A drop near the right edge: the 16×8 box reaches 71, and the frame grows to it.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_box', 55, 4);
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('x="55" y="4" width="16" height="8"');
  await expect.poll(() => display(page)).toEqual({ width: 71, height: 30 });

  // A drag of the free box down past the bottom edge grows the height to fit.
  await dragCanvas(page, [13, 4], [13, 28]);
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<u8g2gl_box name="free_box" x="10" y="26"');
  await expect.poll(() => display(page)).toEqual({ width: 71, height: 32 });

  // Nothing was written but the elements: the frame is view state.
  expect(await bufferText(page, WIDGET)).not.toContain('71');
});

test('a child tied to the right edge never grows the frame, and the frame never shrinks on its own', async ({ page }) => {
  await start(page);
  await shrinkTo(page, 60, 30);
  // The edge label sits at 40..59; dragging it keeps right=, which moves with the edge.
  await dragCanvas(page, [50, 4], [58, 4]);
  await expect.poll(async () => bufferText(page, WIDGET)).not.toBe(MANIFEST);
  expect(await bufferText(page, WIDGET)).toMatch(/name="edge" right="-?\d+"/);
  // Growth would come on the run after the edit's: wait past it.
  await page.waitForTimeout(300);
  expect(await display(page)).toEqual({ width: 60, height: 30 });
  // Undone, nothing is past the edge: the frame stays as it is.
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), WIDGET);
  await expect.poll(async () => bufferText(page, WIDGET)).toBe(MANIFEST);
  expect(await display(page)).toEqual({ width: 60, height: 30 });
});

test('a usage frame never grows: a child dragged past its edge is a reported overflow', async ({ page }) => {
  await start(page, {
    'screens/screen_grow.xml': '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="grow">\n    <view>\n        <wd_grow name="g" x="0" y="0" width="60" height="24" />\n    </view>\n</screen>\n',
  });
  await expect.poll(() => display(page)).toEqual({ width: 60, height: 24 });
  await dragCanvas(page, [13, 4], [13, 22]);
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<u8g2gl_box name="free_box" x="10" y="20"');
  await page.waitForTimeout(200);
  expect(await display(page)).toEqual({ width: 60, height: 24 });
  await expect
    .poll(async () => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().map((row) => row.message).join('\n')))
    .toContain("in instance 'g' of <wd_grow>");
});

test('a font taken from the widget’s font prop reads as bound to the prop, not undeclared', async ({ page }) => {
  await start(page);
  const entry = page.locator('.sidebar li', { has: page.locator(`.file[data-path="${WIDGET}"]`) });
  await expect(entry.locator('.disclosure')).toHaveAttribute('aria-expanded', 'true');
  await entry.getByRole('treeitem', { name: /^named\b/ }).click();
  const font = page.locator('.property-panel .field[data-field="font"]');
  const select = font.getByRole('combobox', { name: 'font', exact: true });
  await expect(select.locator('option:checked')).toHaveText('from prop font');
  await expect(font).not.toContainText('not declared');
  await expect(font.locator('.from-prop-value')).toContainText('from prop font');
});
