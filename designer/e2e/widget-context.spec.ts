/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-context.spec.ts
 * Purpose: The widget context (ui_spec §7.2): opening a widget's manifest
 *          edits its `<view>` on the canvas, as a screen is edited, in a frame
 *          that is one of the project's usages or a free frame the author
 *          sizes, and that is never written. Everything here is done through
 *          the panels, as an author would: the Explorer, the canvas, its
 *          toolbar and the property panel.
 * Description: The departures project with a composite, `wd_status`, used
 *              twice on a screen of its own at two widths: a title from a
 *              subject prop, a badge anchored with `right=`, and a rule as
 *              wide as its parent. Its C++ widgets show the C++ note. Each
 *              test starts its own server on a fresh copy.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, dragCanvas, dropTag, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

/** The composite under test. */
const WIDGET = 'widgets/wd_status/wd_status.xml';
/** The screen that uses it twice. */
const SCREEN = 'screens/screen_status.xml';

const FILES: Readonly<Record<string, string>> = {
  [WIDGET]: `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_status">
    <api>
        <prop name="title" type="subject" default="row0_dest" />
        <prop name="badge" type="string" default="OK" />
    </api>
    <view>
        <u8g2gl_label name="title" x="0" y="0" right="30" height="10"
                      font="u8g2_font_6x10_mr" bind_text="$title" />
        <u8g2gl_label name="badge" right="2" y="0" width="24" height="10"
                      font="u8g2_font_6x10_mr" text="$badge" align="right" />
        <u8g2gl_box name="rule" x="0" y="11" width="#parent_width" height="1" filled="true" />
    </view>
</widget>
`,
  [SCREEN]: `<?xml version="1.0" encoding="UTF-8"?>
<screen name="status">
    <view>
        <wd_status name="wide" x="0" y="0" width="200" height="12" badge="Late" />
        <wd_status name="narrow" x="0" y="20" width="120" height="12" title="row0_status" />
    </view>
</screen>
`,
};

let session: DesignSession;

test.beforeEach(async () => {
  session = await startDesign({ files: FILES });
});

test.afterEach(async () => {
  await session.stop();
});

// workspace
// Reads the page's workspace through the test build's handle.
async function canvasState(page: Page): Promise<{ widget: string | undefined; display: { width: number; height: number } | undefined; bounds: Record<string, { x: number; y: number; width: number; height: number }> }> {
  return page.evaluate(() => {
    const workspace = (window as unknown as TestHandle).__u8g2gl;
    return {
      widget: workspace.loop.widget.get()?.tag,
      display: workspace.loop.frameState.get().display,
      bounds: Object.fromEntries(workspace.loop.bounds.get()),
    };
  });
}

// openWidget
// Opens the composite's manifest from the Explorer and waits for its frame.
async function openWidget(page: Page): Promise<void> {
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${WIDGET}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_status');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
}

// selectFromTree
// Selects an element of the open widget from its Explorer tree.
async function selectFromTree(page: Page, name: string): Promise<void> {
  const entry = page.locator('.sidebar li', { has: page.locator(`.file[data-path="${WIDGET}"]`) });
  const disclosure = entry.locator('.disclosure');
  if ((await disclosure.getAttribute('aria-expanded')) !== 'true') await disclosure.click();
  await entry.getByRole('treeitem', { name: new RegExp(`^${name}\\b`) }).click();
  await expect(page.locator('.property-panel .panel-subtitle')).toHaveText(name);
}

test('opening a widget shows it on the canvas in its first usage, and each usage at its own size', async ({ page }) => {
  await openWidget(page);
  const picker = page.getByLabel('Frame', { exact: true });
  await expect(picker.locator('option')).toHaveText(['status › wide · 200×12', 'status › narrow · 120×12', 'Free frame']);
  expect((await canvasState(page)).display).toEqual({ width: 200, height: 12 });
  // The badge is anchored 2 from the right edge: it moves with the frame.
  expect((await canvasState(page)).bounds.badge).toMatchObject({ x: 174, width: 24 });

  await picker.selectOption({ label: 'status › narrow · 120×12' });
  await expect.poll(async () => (await canvasState(page)).display).toEqual({ width: 120, height: 12 });
  expect((await canvasState(page)).bounds.badge).toMatchObject({ x: 94 });

  // Changing the frame writes nothing.
  expect(await bufferText(page, WIDGET)).toBe(FILES[WIDGET]);
  await expect(page.locator(`.sidebar .file[data-path="${WIDGET}"]`)).not.toHaveClass(/dirty/);
});

test('resizing the free frame moves the anchored children with its edge, by steppers and by the handle', async ({ page }) => {
  await openWidget(page);
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'Free frame' });
  // An unused size opens at the display's.
  await expect.poll(async () => (await canvasState(page)).display).toEqual({ width: 256, height: 64 });
  const width = page.getByLabel('Frame width', { exact: true });
  await width.fill('150');
  await expect.poll(async () => (await canvasState(page)).display?.width).toBe(150);
  const before = (await canvasState(page)).bounds;
  expect(before.badge?.x).toBe(124);
  expect(before.rule?.width).toBe(150);

  await page.getByRole('button', { name: 'Frame width + 1' }).click();
  await expect.poll(async () => (await canvasState(page)).bounds.badge?.x).toBe(125);

  // The handle on the frame's corner: a drag of ten device pixels widens it by ten.
  const handle = page.getByRole('separator', { name: 'Resize the free frame' });
  const box = await handle.boundingBox();
  const canvas = await page.locator('.canvas-frame canvas.frame').boundingBox();
  if (box === null || canvas === null) throw new Error('the handle or the canvas is not laid out');
  const zoom = canvas.width / 151;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 10 * zoom, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await canvasState(page)).display?.width).toBe(161);
  const after = (await canvasState(page)).bounds;
  expect(after.badge?.x).toBe(135);
  expect(after.rule?.width).toBe(161);
  expect(after.title?.x).toBe(0);
  expect(await bufferText(page, WIDGET)).toBe(FILES[WIDGET]);
});

test('a drag keeps right=, as a one-line edit to the manifest, and the screen that uses it shows the change', async ({ page }) => {
  await openWidget(page);
  // The badge at x 174..197 in the 200-wide frame: drag it 10 to the left.
  await dragCanvas(page, [185, 5], [175, 5]);
  await expect.poll(async () => bufferText(page, WIDGET)).not.toBe(FILES[WIDGET]);
  const after = await bufferText(page, WIDGET);
  const changed = after.split('\n').filter((line, i) => line !== FILES[WIDGET]!.split('\n')[i]);
  expect(changed).toHaveLength(1);
  expect(changed[0]).toContain('right="12"');
  expect(changed[0]).not.toMatch(/\bx="/);
  // The selection is the manifest's element, by its name there.
  expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.selection.current.get().names)).toEqual(['badge']);

  // The screen draws the widget's new layout as soon as it is shown.
  await page.click(`.sidebar .file[data-path="${SCREEN}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('status');
  await expect.poll(async () => (await canvasState(page)).widget).toBeUndefined();
  const scene = await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.lastRun.get()?.result.scene ?? '');
  const badge = (JSON.parse(scene) as { screens: { name: string; elements: { name?: string; rect?: number[] }[] }[] }).screens
    .find((screen) => screen.name === 'status')
    ?.elements.find((element) => element.name === 'wide_badge');
  expect(badge?.rect?.[0]).toBe(164);

  // Saved, the file on disk is exactly what the canvas wrote.
  await page.click(`.sidebar .file[data-path="${WIDGET}"]`);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await expect.poll(() => session.read(WIDGET)).toBe(after);
});

test('a Palette drop lands in the widget’s <view>, shows in its Explorer tree, and Delete and undo take it back', async ({ page }) => {
  await openWidget(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_box', 40, 1);
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('<u8g2gl_box name="box_1" x="40" y="1"');
  const added = await bufferText(page, WIDGET);
  expect(added.indexOf('box_1')).toBeGreaterThan(added.indexOf('<view>'));
  expect(added.indexOf('box_1')).toBeLessThan(added.indexOf('</view>'));

  await page.getByRole('button', { name: 'Project', exact: true }).click();
  const entry = page.locator('.sidebar li', { has: page.locator(`.file[data-path="${WIDGET}"]`) });
  // The widget on the canvas expands when first shown, as a screen does.
  await expect(entry.locator('.disclosure')).toHaveAttribute('aria-expanded', 'true');
  // The element rows, under the widget's Layout group.
  await expect(entry.locator('[role="treeitem"][data-row^="element:"]')).toHaveText([/^title/, /^badge/, /^rule/, /^box_1/]);

  await clickCanvas(page, 41, 2);
  expect(await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.selection.current.get().names)).toEqual(['box_1']);
  await page.keyboard.press('Delete');
  await expect.poll(async () => bufferText(page, WIDGET)).toBe(FILES[WIDGET]);
  // Undo is the manifest's own model's, as for a screen.
  await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), WIDGET);
  await expect.poll(async () => bufferText(page, WIDGET)).toBe(added);
});

test('from prop binds a field to one of the widget’s props, of a type it takes, and a value replaces it', async ({ page }) => {
  await openWidget(page);
  await selectFromTree(page, 'badge');
  const text = page.locator('.property-panel .field[data-field="text"]');
  // The text takes a string prop: badge, written as $badge, previewed at the frame's value.
  await expect(text.locator('.from-prop-value')).toContainText('from prop badge');
  await expect(text.locator('.from-prop-value')).toContainText('Late in this frame');
  await expect(text.getByLabel('text from prop').locator('option')).toHaveText(['from prop ▾', 'badge']);

  // A value in the field's own control replaces the $name.
  await text.getByLabel('text', { exact: true }).fill('NEW');
  await text.getByLabel('text', { exact: true }).press('Enter');
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('text="NEW"');
  await expect(text.locator('.from-prop-value')).toHaveCount(0);
  // ...and from prop writes it back.
  await text.getByLabel('text from prop').selectOption('badge');
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('text="$badge"');

  // bind_text takes a subject prop only.
  const bind = page.locator('.property-panel .field[data-field="bind_text"]');
  await expect(bind.getByLabel('bind_text from prop').locator('option')).toHaveText(['from prop ▾', 'title']);
  await bind.getByLabel('bind_text from prop').selectOption('title');
  await expect.poll(async () => bufferText(page, WIDGET)).toContain('bind_text="$title"');
  await expect(bind.locator('.from-prop-value')).toContainText('row0_dest in this frame');
  // Every edit was one attribute, written by the panel.
  const written = await bufferText(page, WIDGET);
  expect(written).toBe(FILES[WIDGET]!.replace('text="$badge" align="right"', 'text="$badge" align="right" bind_text="$title"'));
});

test('widget context has no Input and no input preview, each saying why; Run is judged as on a screen', async ({ page }) => {
  await openWidget(page);
  await selectFromTree(page, 'title');
  await expect(page.locator('.property-panel [data-section="input"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '◎ Preview input' })).toBeDisabled();
  // Run checks the widget's frame (ui_spec §7.2): here it is off only for want of a toolchain, as a screen's would be.
  const run = page.locator('.canvas-toolbar .run-button');
  await expect(run).toBeDisabled();
  await expect(run).toHaveAttribute('title', /no toolchain/);
});

test('a widget drawn by C++ shows what is drawn and says its drawing cannot be edited here', async ({ page }) => {
  await openShell(page, session.url);
  await page.click('.sidebar .file[data-path="widgets/wd_probe_box/wd_probe_box.xml"]');
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_probe_box');
  const note = page.locator('.property-panel .widget-cpp');
  await expect(note).toContainText("wd_probe_box is drawn by C++. The canvas shows what it draws, which can't be edited here.");
  await expect(note.getByRole('button', { name: 'View source' })).toHaveCount(2);
  await expect(note.getByRole('button', { name: 'Open in editor' })).toHaveCount(2);
  await note.getByRole('button', { name: 'View source' }).first().click();
  await expect(page.locator('.dv-tab', { hasText: /wd_probe_box\.(cpp|hpp) \(read-only\)/ })).toBeVisible();
});
