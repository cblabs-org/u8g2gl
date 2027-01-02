/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/static-designer.static.ts
 * Purpose: The static designer (H-1 H3) as a visitor meets it, in all three
 *          engines: every bundled sample opens and redraws on an edit; a label
 *          dropped from the Palette is as tall as its font; what
 *          the static host cannot do is not on screen; a project with C++
 *          widgets is handed off to the local designer (hosting_design §4);
 *          and nothing the page loads leaves its own origin (§11.1).
 * Description: Against `dist-static/`, which playwright.static.config.ts
 *              serves with no design server. Each test drives the UI only, as
 *              an author would, and reads the canvas from its pixels. The C++
 *              project is the hybrid scenario's, served in place of a sample
 *              through a route, so no C++ sample has to ship. Every test
 *              fails on a request off the page's origin. The hand-off test
 *              leaves a screenshot, `hand-off-<engine>.png`, in its output
 *              directory under `test-results/static/`, attached to the report.
 *
 * Exports: none; Playwright tests.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { canvasPixels, dropTag } from '../support/shell';
import { openScreen, select, setField } from '../support/scenario-steps';
import { openMenu } from '../support/menu-bar';
import { viewButton } from '../support/side-bar';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The C++ project the hand-off is tested with: the hybrid scenario's. */
const CPP_PROJECT = join(REPO, 'test', 'scenarios', 'hybrid', 'project');

/** The bundled samples, as the build lists them. */
interface SampleIndex {
  readonly samples: ReadonlyArray<{ readonly id: string; readonly name: string }>;
}

/** Requests that left the page's origin, per test. */
let offOrigin: string[] = [];

test.beforeEach(({ page, baseURL }) => {
  offOrigin = [];
  const own = new URL(baseURL ?? '').origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return;
    if (url.origin !== own) offOrigin.push(request.url());
  });
});

test.afterEach(() => {
  expect(offOrigin, 'no request leaves the page origin (hosting_design §11.1)').toEqual([]);
});

// openStatic
// Loads the static designer, on a sample if given, and waits for its first live frame.
//   sample — the sample's id; the default project when omitted
async function openStatic(page: Page, sample?: string): Promise<void> {
  await page.goto(sample === undefined ? './' : `./?sample=${sample}`);
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// projectFiles
// Every file of a project folder, by project-relative POSIX path.
//   root — the folder
function projectFiles(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return files;
}

test('every bundled sample opens, takes an edit, and the canvas redraws @cross-browser', async ({ page, request }) => {
  const index = (await (await request.get('./samples/index.json')).json()) as SampleIndex;
  expect(index.samples.map((sample) => sample.id)).toEqual(['smoke', 'departures', 'settings', 'alarm', 'sliders', 'menu', 'gauges', 'charts', 'icons']);
  expect(index.samples.map((sample) => sample.name)).toEqual(['First screen', 'Departures board', 'Settings menu', 'Alarm clock', 'Sliders', 'Menu and lists', 'Gauges', 'Charts', 'Icon menu']);
  for (const sample of index.samples) {
    await test.step(sample.id, async () => {
      await openStatic(page, sample.id);
      await expect(page.locator('.status-item.wasm')).toHaveText(/built-in renderer/);
      // A label of its main screen, which is not at y 2.
      const label = { alarm: 'title', sliders: 'cap_volume', menu: 'cap_fan', gauges: 'cap_fuel', charts: 'cap_heart', icons: 'menu' }[sample.id] ?? 'label_1';
      await openScreen(page, 'main');
      await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
      const before = await canvasPixels(page);
      await select(page, label);
      await setField(page, 'y', '2');
      await expect.poll(() => canvasPixels(page), { message: `${sample.id}: the canvas redraws after the edit` }).not.toBe(before);
      await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
    });
  }
});

test('the properties wait for the XML editor, so an early edit is not lost @cross-browser', async ({ page }) => {
  // No document can take an edit until Monaco has loaded, so hold it back.
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/monaco-runtime-[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await openStatic(page, 'smoke');
  await openScreen(page, 'main');
  await select(page, 'label_1');
  const y = page.getByRole('complementary', { name: 'Properties' }).getByRole('textbox', { name: 'y', exact: true });
  await expect(y).toBeDisabled();
  release();
  await expect(y).toBeEnabled();
  await setField(page, 'y', '2');
});

test('a label dropped from the Palette is as tall as its font @cross-browser', async ({ page }) => {
  await openStatic(page, 'smoke');
  await openScreen(page, 'main');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  // The drop selects what it inserted, so the panel shows the new label.
  await dropTag(page, 'u8g2gl_label', 10, 40);
  // The sample's one font, u8g2_font_6x10_tr, is 10 pixels tall.
  const properties = page.getByRole('complementary', { name: 'Properties' });
  await expect(properties.getByText('label_2', { exact: true })).toBeVisible();
  await expect(properties.getByRole('textbox', { name: 'height', exact: true })).toHaveValue('10');
});

test('the arc in the settings sample is drawn by the framework Wasm and redraws when its sweep is edited @cross-browser', async ({ page }) => {
  // <u8g2gl_arc> is a runtime 0.29 primitive: this shows the bundled
  // framework module is the one that draws it, with no server behind it.
  await openStatic(page, 'settings');
  await openScreen(page, 'brightness');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
  await expect(page.locator('.output, .problems').getByText(/u8g2gl_arc/)).toHaveCount(0);
  const before = await canvasPixels(page);
  await select(page, 'arc_1');
  await setField(page, 'end_angle', '0');
  await expect.poll(() => canvasPixels(page), { message: 'the arc redraws after its end angle moves' }).not.toBe(before);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');
});

test('what the static host cannot do is not on screen: Open, Reveal, the toolchain, Run @cross-browser', async ({ page }) => {
  await openStatic(page);
  // --- The Explorer's menu: no Open in editor, no Reveal; Copy path stays ---
  const entry = page.getByRole('complementary', { name: 'Project', exact: true }).locator('.file[data-path="u8g2gl.xml"]');
  await entry.click({ button: 'right' });
  const items = page.getByRole('menu', { name: /actions$/ }).getByRole('menuitem');
  await expect(items).toHaveText(['Copy path']);
  await page.keyboard.press('Escape');

  // --- No toolchain offer, no session banner ---
  await expect(page.getByRole('button', { name: /Install toolchain/ })).toHaveCount(0);
  await expect(page.locator('.session-banner')).toHaveCount(0);

  // --- Run hands off rather than running ---
  await page.getByRole('button', { name: '▶ Run…' }).click();
  const handOff = page.getByRole('dialog', { name: 'Run needs the local designer' });
  await expect(handOff).toBeVisible();
  await handOff.getByRole('button', { name: 'Continue in the browser' }).click();
  await expect(handOff).toHaveCount(0);
});

test('a project with C++ widgets opens with the hand-off to the local designer @cross-browser', async ({ page, browserName }) => {
  await page.route('**/samples/hybrid.json', (route) => route.fulfill({ json: { files: projectFiles(CPP_PROJECT) } }));
  await page.goto('./?sample=hybrid');
  const handOff = page.getByRole('dialog', { name: 'This project needs the local designer' });
  await expect(handOff).toBeVisible({ timeout: 20_000 });
  await expect(handOff).toContainText('hybrid has widgets drawn by C++');
  await expect(handOff.locator('.hand-off-command code')).toHaveText('npx u8g2gl design');
  await expect(handOff.getByRole('button', { name: 'Download project' })).toBeEnabled(); // demo mode's download (H4)
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  const shot = test.info().outputPath(`hand-off-${browserName}.png`);
  await page.screenshot({ path: shot });
  await test.info().attach('hand-off', { path: shot, contentType: 'image/png' });

  // --- Continue: the canvas, its C++ widget a placeholder, and the way back in the status bar ---
  await handOff.getByRole('button', { name: 'Continue in the browser' }).click();
  await expect(handOff).toHaveCount(0);
  await expect(page.locator('.placeholder-note')).toBeVisible();
  await page.getByRole('button', { name: 'C++ widgets: use the local designer…' }).click();
  await expect(handOff).toBeVisible();
});

test('the project font, a built-in, is drawn from the static fonts @cross-browser', async ({ page }) => {
  const font = page.waitForResponse((response) => response.url().endsWith('/fonts/builtin/u8g2_font_6x10_tr.bin'));
  await openStatic(page, 'smoke');
  expect((await font).status()).toBe(200);
  await expect(page.locator('.status-item.asset-note')).toHaveCount(0);
  await expect.poll(async () => Number(await page.locator('.canvas-frame').getAttribute('data-lit'))).toBeGreaterThan(0);
});

test('nothing leaves the page origin, with the XML editor, every view, every menu, About and the hand-off opened @cross-browser', async ({ page }) => {
  // The afterEach check is the assertion; this test opens everything a
  // visitor can open, so every lazily loaded part is fetched under it.
  await openStatic(page, 'settings');
  await page.getByRole('button', { name: '▶ Run…' }).click();
  const handOff = page.getByRole('dialog', { name: 'Run needs the local designer' });
  await expect(handOff).toBeVisible();
  await handOff.getByRole('button', { name: 'Continue in the browser' }).click();
  await page.getByRole('complementary', { name: 'Project', exact: true }).locator('.file[data-path="u8g2gl.xml"]').click();
  await expect(page.locator('.editor-host[data-editor-path="u8g2gl.xml"] .monaco-editor')).toBeVisible({ timeout: 20_000 });
  for (const view of ['Add', 'Fonts', 'Data', 'Project'] as const) {
    await viewButton(page, view).click();
    await expect(page.getByRole('complementary', { name: view, exact: true })).toBeVisible();
  }
  // Help's links lead away, and only when one is chosen.
  await openMenu(page, 'File');
  await page.keyboard.press('Escape');
  await openMenu(page, 'Help');
  await page.getByRole('menuitem', { name: 'About U8G2GL' }).click();
  await expect(page.getByRole('dialog', { name: 'About U8G2GL' })).toBeVisible();
  await page.keyboard.press('Escape');
  await openMenu(page, 'Help');
  await page.keyboard.press('Escape');
  await page.waitForLoadState('networkidle');
});

test('an unknown sample is said in a sentence, not a blank page @cross-browser', async ({ page }) => {
  await page.goto('./?sample=no-such-sample');
  await expect(page.locator('#root.fatal')).toHaveText("There is no sample called 'no-such-sample'.");
});
