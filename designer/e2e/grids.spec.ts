/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/grids.spec.ts
 * Purpose: The canvas's grids and rulers as each browser draws them (ui_spec
 *          §8): a grid line is on the first screen pixel of the display pixel
 *          it starts, at every zoom and screen density; neither touches the
 *          frame; and the rulers agree with the status bar and stay in view.
 * Description: A screen of 1-pixel stripes, so the edges of the display's
 *              pixels can be read off a screenshot and compared with where the
 *              grid's lines are in another.
 */

import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './support/menu-bar';
import { startDesign, type DesignSession } from './support/design-session';
import { canvasPixels, clickCanvas, devicePoint, nextFrames, openFile, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const FILE = 'screens/screen_other.xml';
const STRIPES = Array.from({ length: 16 }, (_, i) => `    <u8g2gl_vline name="v${i}" x="${112 + 2 * i}" y="4" height="24" />\n    <u8g2gl_hline name="h${i}" x="112" y="${31 + 2 * i}" width="24" />`);
const SCREEN = ['<screen name="other">', '  <view>', ...STRIPES, '    <u8g2gl_box name="far" x="200" y="20" width="16" height="16" />', '  </view>', '</screen>', ''].join('\n');

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the striped screen, frozen, and waits until it is drawn. */
async function open(page: Page): Promise<void> {
  session = await startDesign({ files: { [FILE]: SCREEN } });
  await openShell(page, session.url);
  await openFile(page, FILE);
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.bounds.get().has('far'))).toBe(true);
  await page.getByRole('button', { name: /live/ }).click();
}

/** Sets the view through its settings, as the menu and "fit" do: 5 and 7 are factors only "fit" gives. */
async function look(page: Page, zoom: number, grids: { readonly pixels: boolean; readonly tiles: boolean }): Promise<void> {
  await page.evaluate(({ zoom, grids }) => {
    const { view } = (window as unknown as TestHandle).__u8g2gl;
    view.zoom.set(zoom);
    view.pixelGrid.set(grids.pixels);
    view.tileGrid.set(grids.tiles);
  }, { zoom, grids });
  await nextFrames(page, 2);
}

/**
 * Along one line of the screen across the stripes: where the picture's colour
 * changes without the grids, and where the grids change it.
 */
async function edgesAndLines(page: Page, across: boolean, zoom: number, grids: { readonly pixels: boolean; readonly tiles: boolean }): Promise<{ edges: number[]; lines: number[] }> {
  // Through the middle of a pixel, clear of the grid's lines the other way.
  const from = await devicePoint(page, across ? 113 : 114, across ? 14 : 32);
  const clip = across ? { x: Math.floor(from.x), y: Math.floor(from.y), width: 24 * zoom, height: 1 } : { x: Math.floor(from.x), y: Math.floor(from.y), width: 1, height: 20 * zoom };
  const shots: string[] = [];
  for (const shown of [{ pixels: false, tiles: false }, grids]) {
    await look(page, zoom, shown);
    shots.push((await page.screenshot({ clip, scale: 'device' })).toString('base64'));
  }
  return page.evaluate(async ({ shots, across }) => {
    const read = async (shot: string): Promise<number[]> => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
      return Array.from({ length: across ? width : height }, (_, i) => {
        const at = 4 * (across ? i : i * width);
        return (data[at]! << 16) | (data[at + 1]! << 8) | data[at + 2]!;
      });
    };
    // More than the trace a neighbour's colour leaves where the browser blends.
    const apart = (a: number, b: number): boolean => [16, 8, 0].some((shift) => Math.abs(((a >> shift) & 255) - ((b >> shift) & 255)) > 12);
    const [plain, lined] = [await read(shots[0]!), await read(shots[1]!)];
    return {
      edges: plain.flatMap((colour, i) => (i > 0 && colour !== plain[i - 1] ? [i] : [])),
      lines: lined.flatMap((colour, i) => (i > 0 && apart(colour, plain[i]!) ? [i] : [])),
    };
  }, { shots, across });
}

/** Every grid line against the edges of the pixels it is drawn over, across and down, at every zoom. */
async function checkLines(page: Page, density: number): Promise<void> {
  // An outline has edges of its own, which are not the pixels'.
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.outlines.set(false));
  for (const zoom of [4, 5, 6, 7, 8]) {
    await look(page, zoom, { pixels: false, tiles: false });
    for (const across of [true, false]) {
      const { edges, lines } = await edgesAndLines(page, across, zoom, { pixels: true, tiles: false });
      expect(edges.length, `stripes at ${zoom}×`).toBeGreaterThan(12);
      expect(lines, `${across ? 'columns' : 'rows'} at ${zoom}×`).toEqual(edges);
    }
  }
  // Tiles alone, at 3×, where no pixel grid shows: some of the edges, 8 pixels apart.
  await look(page, 3, { pixels: false, tiles: false });
  const { edges, lines } = await edgesAndLines(page, true, 3, { pixels: true, tiles: true });
  expect(lines.length, 'tiles at 3×').toBeGreaterThanOrEqual(2);
  expect(edges).toEqual(expect.arrayContaining(lines));
  expect(lines[1]! - lines[0]!).toBe(8 * Math.round(3 * density));
  // Smaller, neither: the lines would crowd the text.
  for (const zoom of [1, 2]) {
    await look(page, zoom, { pixels: true, tiles: true });
    await expect(page.locator('canvas.grid.columns'), `at ${zoom}×`).toBeHidden();
  }
}

for (const density of [1, 2]) {
  test.describe(`at a density of ${density}`, () => {
    test.use({ deviceScaleFactor: density });

    test('each grid line is where a pixel begins, at every zoom @cross-browser', async ({ page }) => {
      await open(page);
      await checkLines(page, density);
    });
  });
}

for (const density of [1.25, 1.5]) {
  test(`each grid line is where a pixel begins, on a screen scaled to ${density * 100}%`, async ({ playwright }) => {
    // A browser of its own, told the screen's density as the system would tell
    // it: Playwright's emulation rounds sizes to CSS pixels, which such a
    // screen's browser does not.
    const browser = await playwright.chromium.launch({ headless: true, args: [`--force-device-scale-factor=${density}`, '--window-size=1400,900'] });
    try {
      const page = await browser.newPage({ viewport: null, deviceScaleFactor: undefined, isMobile: undefined });
      await open(page);
      expect(await page.evaluate(() => window.devicePixelRatio)).toBe(density);
      await checkLines(page, density);
    } finally {
      await browser.close();
    }
  });
}

/** The colour of a ruler at a device pixel's middle, `inset` CSS pixels in from its edge beside the display. */
async function rulerAt(page: Page, ruler: 'top' | 'left', pixel: number, inset: number): Promise<number[]> {
  const point = await devicePoint(page, pixel, pixel);
  return page.evaluate(({ ruler, point, inset }) => {
    const canvas = document.querySelector<HTMLCanvasElement>(`.ruler.${ruler}`)!;
    const box = canvas.getBoundingClientRect();
    const ratio = canvas.width / box.width;
    const [x, y] = ruler === 'top' ? [point.x - box.left, box.height - inset] : [box.width - inset, point.y - box.top];
    return [...canvas.getContext('2d')!.getImageData(Math.floor(x * ratio), Math.floor(y * ratio), 1, 1).data];
  }, { ruler, point, inset });
}

test('the switches are in the View menu, and the grids and rulers leave the frame as it was @cross-browser', async ({ page }) => {
  await open(page);
  await page.getByLabel('Zoom').selectOption('4');
  const before = await canvasPixels(page);
  const choose = async (name: RegExp): Promise<void> => {
    await openMenu(page, 'View');
    await page.getByRole('menuitemcheckbox', { name }).click();
  };
  // All on at first.
  await expect(page.locator('canvas.grid.columns')).toBeVisible();
  await expect(page.locator('.ruler.top')).toBeVisible();
  await choose(/^Rulers/);
  await expect(page.locator('.ruler.top')).toBeHidden();
  await choose(/^Pixel grid/);
  await expect(page.locator('canvas.grid.columns')).toBeVisible();
  await choose(/^Tile grid/);
  await expect(page.locator('canvas.grid.columns')).toBeHidden();
  expect(await canvasPixels(page)).toBe(before);

  await choose(/^Tile grid/);

  await page.reload();
  await expect(page.locator('canvas.grid.columns')).toBeVisible();
  await expect(page.locator('.ruler.left')).toBeHidden();
  await openMenu(page, 'View');
  await expect(page.getByRole('menuitemcheckbox', { name: /^Pixel grid/ })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('menuitemcheckbox', { name: /^Tile grid/ })).toHaveAttribute('aria-checked', 'true');
});

test('the toolbar’s Grid and Rulers buttons switch what the View menu does', async ({ page }) => {
  await open(page);
  const button = (name: string) => page.getByRole('group', { name: 'Show on the canvas' }).getByRole('button', { name });
  const pressed = async (name: string, on: boolean): Promise<void> => expect(button(name)).toHaveAttribute('aria-pressed', String(on));
  await pressed('Grid', true);
  await button('Rulers').click();
  await pressed('Rulers', false);
  await expect(page.locator('.ruler.top')).toBeHidden();

  // One grid left on still counts as on, and the button clears both.
  await openMenu(page, 'View');
  await page.getByRole('menuitemcheckbox', { name: /^Pixel grid/ }).click();
  await pressed('Grid', true);
  await button('Grid').click();
  await pressed('Grid', false);
  await expect(page.locator('canvas.grid.columns')).toBeHidden();
  await button('Grid').click();
  await openMenu(page, 'View');
  for (const name of [/^Pixel grid/, /^Tile grid/]) await expect(page.getByRole('menuitemcheckbox', { name })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menuitemcheckbox', { name: /^Rulers/ })).toHaveAttribute('aria-checked', 'false');
});

test('the rulers mark the pointer’s pixel and the selection, and stay in view when scrolled @cross-browser', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.view.rulers.set(true));
  for (const zoom of ['fit', '6×']) {
    await page.getByLabel('Zoom').selectOption({ label: zoom });
    await page.locator('.canvas-stage').evaluate((stage) => stage.scrollTo(stage.scrollWidth, 0));
    await nextFrames(page, 3);
    // Selected: x 200 to 215, y 20 to 35.
    await clickCanvas(page, 208, 28);
    const at = await devicePoint(page, 230, 40);
    await page.mouse.move(at.x, at.y);
    await expect(page.locator('.canvas-pointer')).toHaveText('230,40');
    await nextFrames(page, 3);

    const isPointer = (c: number[]): boolean => c[0]! > 220 && c[1]! > 150 && c[2]! < 60;
    const isSelected = (c: number[]): boolean => c[2]! > 100 && c[2]! > c[0]! + 40;
    expect(isPointer(await rulerAt(page, 'top', 230, 4)), `pointer at ${zoom}`).toBe(true);
    expect(isPointer(await rulerAt(page, 'left', 40, 4)), `pointer down at ${zoom}`).toBe(true);
    // At the outer edge, past the numbers and all but their marks.
    for (const [ruler, inside, outside] of [['top', [200, 215], [199, 216]], ['left', [20, 35], [19, 36]]] as const) {
      for (const pixel of inside) expect(isSelected(await rulerAt(page, ruler, pixel, 17.5)), `${ruler} ${pixel} at ${zoom}`).toBe(true);
      for (const pixel of outside) expect(isSelected(await rulerAt(page, ruler, pixel, 17.5)), `${ruler} ${pixel} at ${zoom}`).toBe(false);
    }

    // Both in view, inside the stage.
    const stage = (await page.locator('.canvas-stage').boundingBox())!;
    for (const name of ['top', 'left']) {
      const box = (await page.locator(`.ruler.${name}`).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(stage.x);
      expect(box.y).toBeGreaterThanOrEqual(stage.y);
      expect(box.x + box.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
    }
  }
});

test('fit leaves the rulers their room, and the display’s first pixel can always be seen', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.view.rulers.set(true));
  await nextFrames(page, 3);
  const stage = (await page.locator('.canvas-stage').boundingBox())!;
  const frame = (await page.locator('canvas.frame').boundingBox())!;
  expect(frame.x + frame.width).toBeLessThan(stage.x + stage.width);
  await page.getByLabel('Zoom').selectOption('8');
  await page.locator('.canvas-stage').evaluate((s) => s.scrollTo(0, 0));
  await nextFrames(page, 3);
  const first = await devicePoint(page, 0, 0);
  const top = (await page.locator('.ruler.top').boundingBox())!;
  const left = (await page.locator('.ruler.left').boundingBox())!;
  expect(first.y).toBeGreaterThan(top.y + top.height);
  expect(first.x).toBeGreaterThan(left.x + left.width);
});
