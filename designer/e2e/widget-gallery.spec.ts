/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-gallery.spec.ts
 * Purpose: Saved frames and the gallery (ui_spec §7.2), from the panels alone:
 *          a frame saved from the free frame lands in
 *          `samples/widget-previews.json` and in the picker; it can be renamed,
 *          updated and deleted; an edit on disk shows at once; a saved frame
 *          is a fixed size, so a child past its edge is hatched and reported;
 *          and the gallery shows every saved frame and usage at once, a click
 *          on a tile choosing it.
 * Description: The departures project with `wd_tile`, a box and a bar, used
 *              once by an added screen at 64×16. Each test starts its own
 *              server.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const WIDGET = 'widgets/wd_tile/wd_tile.xml';
const PREVIEWS = 'samples/widget-previews.json';

const MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_tile">
    <api>
        <prop name="fill" type="bool" default="true" />
    </api>
    <view>
        <u8g2gl_box name="dot" x="2" y="2" width="8" height="6" filled="$fill" />
        <u8g2gl_box name="bar" x="0" y="10" width="40" height="2" filled="true" />
    </view>
</widget>
`;

const SCREEN = '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="tiles">\n    <view>\n        <wd_tile name="t" x="0" y="0" width="64" height="16" />\n    </view>\n</screen>\n';

let session: DesignSession;

// start
// A server on a fresh copy with the widget and its screen, and any further files.
async function start(page: Page, files: Readonly<Record<string, string>> = {}): Promise<void> {
  session = await startDesign({ files: { [WIDGET]: MANIFEST, 'screens/screen_tiles.xml': SCREEN, ...files } });
  await openShell(page, session.url);
  await page.click(`.sidebar .file[data-path="${WIDGET}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_tile');
}

test.afterEach(async () => {
  await session.stop();
});

// display
// The frame the canvas draws.
async function display(page: Page): Promise<{ width: number; height: number } | undefined> {
  return page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().display);
}

// onDisk
// The saved-frames file as the server has it, parsed; undefined while it does not exist.
function onDisk(): { widgets: Record<string, { name: string; width: number; height: number; props: Record<string, unknown> }[]> } | undefined {
  try {
    return JSON.parse(session.read(PREVIEWS)) as ReturnType<typeof onDisk>;
  } catch {
    return undefined;
  }
}

// frameOptions
// The frame picker's options, as shown.
async function frameOptions(page: Page): Promise<string[]> {
  return page.getByLabel('Frame', { exact: true }).locator('option').allTextContents();
}

// saveFrame
// Saves the free frame shown under a name, from the toolbar.
async function saveFrame(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Save frame…' }).click();
  await page.getByLabel('Frame name').fill(name);
  await page.locator('.frame-name').getByRole('button', { name: 'Save', exact: true }).click();
}

test('a frame saved from the free frame is written to samples/, listed after the usages, and renamed and deleted from the toolbar', async ({ page }) => {
  await start(page);
  // --- Opens on its usage; the free frame is resized and saved ---
  await expect.poll(() => display(page)).toEqual({ width: 64, height: 16 });
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'Free frame' });
  await page.getByLabel('Frame width', { exact: true }).fill('48');
  await page.getByLabel('Frame height', { exact: true }).fill('14');
  await expect.poll(() => display(page)).toEqual({ width: 48, height: 14 });
  await saveFrame(page, 'narrow');
  await expect.poll(() => onDisk()?.widgets.wd_tile).toEqual([{ name: 'narrow', width: 48, height: 14, props: {} }]);
  // The saved frame is shown, and listed after the usage and before the free frame.
  await expect.poll(() => frameOptions(page)).toEqual(['tiles › t · 64×16', 'narrow · 48×14', 'Free frame']);
  await expect(page.locator('.widget-frame')).toHaveAttribute('data-frame-kind', 'saved');
  // A saved frame is a fixed size: no steppers, no handle.
  await expect(page.getByLabel('Frame width', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('separator', { name: 'Resize the free frame' })).toHaveCount(0);
  // Saving the project's XML was not touched: the frame is design-time data only.
  expect(session.read(WIDGET)).toBe(MANIFEST);

  // --- Rename ---
  await page.getByRole('button', { name: 'Rename…' }).click();
  await page.getByLabel('Frame name').fill('slim');
  await page.locator('.frame-name').getByRole('button', { name: 'Rename', exact: true }).click();
  await expect.poll(() => onDisk()?.widgets.wd_tile?.map((f) => f.name)).toEqual(['slim']);
  await expect.poll(() => frameOptions(page)).toContain('slim · 48×14');

  // --- Update from the free frame: its size and values ---
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'Free frame' });
  await page.getByLabel('Frame width', { exact: true }).fill('50');
  await expect.poll(() => display(page)).toEqual({ width: 50, height: 14 });
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'slim · 48×14' });
  await page.getByRole('button', { name: 'Update from free frame' }).click();
  await expect.poll(() => onDisk()?.widgets.wd_tile).toEqual([{ name: 'slim', width: 50, height: 14, props: {} }]);
  await expect.poll(() => display(page)).toEqual({ width: 50, height: 14 });

  // --- Delete, asked first ---
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('group', { name: 'Delete the saved frame' }).getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => onDisk()?.widgets).toEqual({});
  await expect.poll(() => frameOptions(page)).toEqual(['tiles › t · 64×16', 'Free frame']);
});

test('editing a saved frame’s values changes the preview at once, and only Update writes them', async ({ page }) => {
  await start(page, {
    [PREVIEWS]: '{\n  "u8g2gl_widget_previews": 1,\n  "widgets": {\n    "wd_tile": [\n      { "name": "open", "width": 40, "height": 12, "props": { "fill": true } }\n    ]\n  }\n}\n',
  });
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'open · 40×12' });
  await expect.poll(() => display(page)).toEqual({ width: 40, height: 12 });
  const lit = (): Promise<number> => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().lit);
  await expect.poll(lit).toBe(48 + 80);
  const before = session.read(PREVIEWS);
  // Nothing selected: the panel shows the saved frame's values.
  const values = page.locator('.property-panel [data-section="free-values"]');
  await expect(values.locator('h3')).toHaveText('Frame values: open');
  await values.locator('.field[data-field="fill"]').getByRole('switch').click();
  // The dot is drawn as an outline now: the preview changed, the file did not.
  await expect.poll(lit).toBe(24 + 80);
  expect(session.read(PREVIEWS)).toBe(before);
  const update = page.locator('.property-panel').getByRole('button', { name: 'Update frame' });
  await update.click();
  await expect.poll(() => onDisk()?.widgets.wd_tile?.[0]?.props).toEqual({ fill: false });
  await expect(update).toHaveCount(0);
});

test('an edit to samples/widget-previews.json on disk shows in the picker at once', async ({ page }) => {
  // A sample set, so samples/ exists for the file to appear in.
  await start(page, { 'samples/typical.json': '{ "u8g2gl_samples": 1, "values": {}, "rows": {} }\n' });
  await expect.poll(() => frameOptions(page)).toEqual(['tiles › t · 64×16', 'Free frame']);
  session.write(PREVIEWS, '{ "u8g2gl_widget_previews": 1, "widgets": { "wd_tile": [ { "name": "from disk", "width": 30, "height": 12 } ] } }\n');
  await expect.poll(() => frameOptions(page)).toEqual(['tiles › t · 64×16', 'from disk · 30×12', 'Free frame']);
  session.write(PREVIEWS, '{ "u8g2gl_widget_previews": 1, "widgets": { "wd_tile": [ { "name": "edited", "width": 31, "height": 12 } ] } }\n');
  await expect.poll(() => frameOptions(page)).toEqual(['tiles › t · 64×16', 'edited · 31×12', 'Free frame']);
  // A file that does not check is a Problem located in the JSON; the designer carries on.
  session.write(PREVIEWS, '{ "u8g2gl_widget_previews": 1, "widgets": { "wd_tile": [ { "name": "x", "width": 9999, "height": 12 } ] } }\n');
  await expect
    .poll(async () => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().filter((row) => row.file === 'samples/widget-previews.json').map((row) => row.message)))
    .toEqual([expect.stringContaining('widgets.wd_tile[0].width: must be a whole number from 1 to 256')]);
  await expect.poll(() => frameOptions(page)).toEqual(['tiles › t · 64×16', 'Free frame']);
});

test('a saved frame never grows: a child past its edge is hatched and reported, naming the frame', async ({ page }) => {
  await start(page, {
    [PREVIEWS]: '{ "u8g2gl_widget_previews": 1, "widgets": { "wd_tile": [ { "name": "short", "width": 30, "height": 12 } ] } }\n',
  });
  await page.getByLabel('Frame', { exact: true }).selectOption({ label: 'short · 30×12' });
  await expect.poll(() => display(page)).toEqual({ width: 30, height: 12 });
  await expect
    .poll(async () => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().map((row) => row.message).join('\n')))
    .toContain("in the saved frame 'short' of <wd_tile>, 30×12");
  await expect.poll(async () => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().hatched)).toEqual(['bar']);
  await page.waitForTimeout(200);
  expect(await display(page)).toEqual({ width: 30, height: 12 });
});

test('the gallery shows every saved frame and usage at once, and a click on a tile chooses it', async ({ page }) => {
  await start(page, {
    [PREVIEWS]:
      '{ "u8g2gl_widget_previews": 1, "widgets": { "wd_tile": [ { "name": "small", "width": 40, "height": 12 }, { "name": "hollow", "width": 44, "height": 14, "props": { "fill": false } } ] } }\n',
  });
  await page.getByRole('button', { name: '▦ Gallery' }).click();
  const tiles = page.locator('.widget-gallery .gallery-tile');
  await expect(tiles).toHaveCount(3);
  await expect(tiles.locator('.gallery-label')).toHaveText(['tiles › t · 64×16', 'small · 40×12', 'hollow · 44×14']);
  // Each tile is drawn through its own frame's preview: the filled dot is 48
  // pixels, its outline 24, and the bar 80 in every frame.
  await expect(tiles.nth(0)).toHaveAttribute('data-lit', String(48 + 80));
  await expect(tiles.nth(1)).toHaveAttribute('data-lit', String(48 + 80));
  await expect(tiles.nth(2)).toHaveAttribute('data-lit', String(24 + 80));
  // The single frame is hidden while the gallery shows.
  await expect(page.locator('.canvas-frame-wrap')).toBeHidden();

  // A click makes that frame current and leaves the gallery.
  await tiles.nth(2).click();
  await expect(page.locator('.widget-gallery')).toHaveCount(0);
  await expect.poll(() => display(page)).toEqual({ width: 44, height: 14 });
  await expect(page.getByLabel('Frame', { exact: true })).toHaveValue('\n(saved)hollow');

  // An edit in the single view is redrawn in every tile when the gallery next shows.
  await page.evaluate((path) => {
    const workspace = (window as unknown as TestHandle).__u8g2gl;
    const text = workspace.documents.textOf(path) ?? '';
    workspace.documents.replaceText(path, text.replace('width="40" height="2"', 'width="20" height="2"'));
  }, WIDGET);
  await page.getByRole('button', { name: '▦ Gallery' }).click();
  await expect(tiles.nth(0)).toHaveAttribute('data-lit', String(48 + 40));
  await expect(tiles.nth(1)).toHaveAttribute('data-lit', String(48 + 40));
  await expect(tiles.nth(2)).toHaveAttribute('data-lit', String(24 + 40));
});
