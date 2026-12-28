/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/new-widget.spec.ts
 * Purpose: New widget… (ui_spec §7.2) end to end, from the panels
 *          alone: create a layout widget from the Explorer, lay it out on its
 *          free frame, which starts at the cap, then place it on a screen from
 *          the Palette, sized from its content's reach. Layout + C++ is the
 *          default kind and writes its class's stubs with the manifest, which
 *          the project's editor build compiles as written; so does C++; and a
 *          stub that would overwrite a file is refused, naming it.
 * Description: The departures project. Each test starts its own server on a
 *              fresh copy. The editor build needs the Emscripten the CLI selects,
 *              and that test skips without it.
 */

import { expect, test, type Page } from '@playwright/test';
import { toolchainAvailable, startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, openShell } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const PATH = 'widgets/wd_clockface/wd_clockface.xml';
const SCREEN = 'screens/screen_departures.xml';

let session: DesignSession;

test.afterEach(async () => {
  await session.stop();
});

// placeholders
// The classes the canvas's Wasm could not build, drawn as placeholders.
function placeholders(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().placeholders.map((p) => p.class));
}

// read
// A project file's text, or empty while it does not exist.
function read(path: string): string {
  try {
    return session.read(path);
  } catch {
    return '';
  }
}

test('New widget… writes the manifest, opens it on its free frame, and the Palette places it on a screen at once', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  await page.getByRole('button', { name: 'New widget…' }).click();
  const form = page.getByRole('form', { name: 'New widget' });
  await form.getByRole('radio', { name: 'Layout', exact: true }).check();
  // A name an element already has is refused before anything is written.
  await form.getByLabel('Widget name').fill('wd_service_list');
  await expect(form.getByRole('alert')).toContainText('already an element');
  await expect(form.getByRole('button', { name: 'Create' })).toBeDisabled();

  await form.getByLabel('Widget name').fill('wd_clockface');
  await form.getByRole('button', { name: 'Create' }).click();

  // Written at once, and open in widget context on the free frame at the cap.
  await expect.poll(() => read(PATH)).toContain('<widget name="wd_clockface">');
  expect(read('widgets/wd_clockface/wd_clockface.cpp')).toBe('');
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_clockface');
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.loop.frameState.get().display)).toEqual({ width: 256, height: 64 });

  // Laid out from the Palette, into its <view>: a 16×8 box at 2,2, not at
  // the corner, so it reaches 18×10.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'u8g2gl_box', 2, 2);
  await expect.poll(async () => bufferText(page, PATH)).toMatch(/<view>\s*<u8g2gl_box name="box_\d+" x="2" y="2" width="16" height="8"/);

  // Placed on a screen from the Palette straight away.
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.click(`.sidebar .file[data-path="${SCREEN}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).not.toHaveText(/^widget /);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.palette-tag[data-tag="wd_clockface"]')).toBeVisible();
  // Sized from its content's reach, 18×10, so the box fits inside it.
  await dropTag(page, 'wd_clockface', 200, 20);
  await expect.poll(async () => bufferText(page, SCREEN)).toMatch(/<wd_clockface name="clockface_\d+" x="200" y="20" width="18" height="10"/);
});

test('Layout + C++ is the default: its stubs are written with the manifest and the editor builds them as written; so does C++', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ toolchain: true });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });

  // --- Layout + C++, the default ---
  await page.getByRole('button', { name: 'New widget…' }).click();
  const form = page.getByRole('form', { name: 'New widget' });
  await expect(form.getByRole('radio', { name: 'Layout + C++' })).toBeChecked();
  await form.getByLabel('Widget name').fill('wd_gauge');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect.poll(() => read('widgets/wd_gauge/wd_gauge.xml')).toContain('<widget name="wd_gauge" extends="u8g2gl_obj">');
  expect(read('widgets/wd_gauge/wd_gauge.hpp')).toContain('class wd_gauge : public wd_gauge_view {');
  expect(read('widgets/wd_gauge/wd_gauge.cpp')).toContain('void wd_gauge::on_view_ready() {');
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_gauge');
  await expect(page.locator('.property-panel .panel-title .kind-badge, [aria-label="Properties"] .panel-title .kind-badge').first()).toHaveText('layout + C++');
  // The project's editor build picks the new class up and compiles it as
  // written: until it has, the old Wasm draws the widget as a placeholder.
  await expect.poll(() => placeholders(page), { timeout: 400_000 }).toEqual([]);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().filter((row) => row.severity === 'error').length)).toBe(0);

  // --- C++ ---
  await page.getByRole('button', { name: 'New widget…' }).click();
  await form.getByRole('radio', { name: 'C++', exact: true }).check();
  await form.getByLabel('Widget name').fill('wd_dial');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect.poll(() => read('widgets/wd_dial/wd_dial.xml')).toContain('<widget name="wd_dial" extends="u8g2gl_obj">');
  expect(read('widgets/wd_dial/wd_dial.xml')).not.toContain('<view>');
  expect(read('widgets/wd_dial/wd_dial.hpp')).toContain('class wd_dial : public u8g2gl_obj {');
  await expect(page.locator('.cpp-banner')).toContainText('wd_dial draws itself in C++');
  await expect.poll(() => placeholders(page), { timeout: 400_000 }).toEqual([]);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await expect.poll(() => page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().filter((row) => row.severity === 'error').length)).toBe(0);
});

test('a stub New widget… would write over an existing file is refused, naming it, and nothing is written', async ({ page }) => {
  session = await startDesign({ files: { 'widgets/wd_gauge/wd_gauge.cpp': '// kept\n' } });
  await openShell(page, session.url);
  await page.getByRole('button', { name: 'New widget…' }).click();
  const form = page.getByRole('form', { name: 'New widget' });
  await form.getByLabel('Widget name').fill('wd_gauge');
  await expect(form.getByRole('alert')).toHaveText('widgets/wd_gauge/wd_gauge.cpp already exists: New widget… never writes over a file.');
  await expect(form.getByRole('button', { name: 'Create' })).toBeDisabled();
  expect(read('widgets/wd_gauge/wd_gauge.cpp')).toBe('// kept\n');
  expect(read('widgets/wd_gauge/wd_gauge.xml')).toBe('');
});
