/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/hybrid-widgets.spec.ts
 * Purpose: Layout + C++ widgets in the real shell (ui_spec §7.2, §10): the
 *          Explorer marks each element the class reaches with its member
 *          declaration; deleting such an element from the canvas lists each
 *          use in the widget's C++ and writes only on confirm, never touching
 *          the C++; the canvas draws the view with the
 *          class running — a child the class hides is hidden — and Layout only,
 *          remembered across a reload, shows the view alone; a canvas edit
 *          writes the XML geometry; Run gives parity; a panel edit of a
 *          widget's setter prop reaches its class and changes the canvas; and
 *          a C++ error is a Problem at its line that opens the read-only
 *          source there. A prop bound with prop= follows a sample set's
 *          subject through the class's setter.
 * Description: The generator's hybrid fixture: `wd_meter` (caption, a panel
 *              holding value, and a rule) twice on the home screen, and
 *              `wd_pair`, whose class hides its title; and the status-bar
 *              example, whose `connected` prop is a setter. The marks and the guard
 *              come from the manifests and the sources, so those tests need no
 *              toolchain; drawing, Run and the build's errors need the
 *              project's editor Wasm, so the Emscripten the CLI selects, and skip
 *              without it. Each test starts its own server.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { toolchainAvailable, HYBRID_FIXTURE, startDesign, STATUS_BAR_FIXTURE, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, litIn, openFile, openShell, selectedNames } from './support/shell';

const METER = 'widgets/wd_meter/wd_meter.xml';
const PAIR = 'widgets/wd_pair/wd_pair.xml';
const PAIR_CPP = 'widgets/wd_pair/wd_pair.cpp';
const SCREEN = 'screens/screen_home.xml';
/** Where the pair's title is drawn on the home screen, when it is drawn. */
const PAIR_TITLE = { x: 0, y: 28, width: 60, height: 10 };
/** Where each meter's value is drawn on the home screen, when it is drawn. */
const LEFT_VALUE = { x: 2, y: 12, width: 40, height: 10 };
const RIGHT_VALUE = { x: 66, y: 12, width: 40, height: 10 };

/** The 1-based line of wd_pair.cpp that hides the title. */
const HIDE_LINE = readFileSync(join(HYBRID_FIXTURE, PAIR_CPP), 'utf8').split('\n').findIndex((line) => line.includes('title->set_hidden(true);')) + 1;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

// entry
// A Widgets entry's list item, by the path its row opens.
function entry(page: Page, path: string): Locator {
  return page.getByRole('complementary', { name: 'Project', exact: true }).locator('li.screen-entry', { has: page.locator(`.file[data-path="${path}"]`) });
}

// expand
// Opens an entry's disclosure, if it is not open already.
async function expand(page: Page, path: string): Promise<void> {
  const disclosure = entry(page, path).locator('.disclosure');
  if ((await disclosure.getAttribute('aria-expanded')) !== 'true') await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
}

// row
// An element's row under a widget's entry.
function row(page: Page, path: string, name: string): Locator {
  return entry(page, path).getByRole('treeitem', { name, exact: true });
}

// guard
// The member guard's question.
function guard(page: Page): Locator {
  return page.getByRole('alertdialog');
}

// projectRenderer
// Waits until the project's editor Wasm is current, so its classes run.
async function projectRenderer(page: Page): Promise<void> {
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
}

test('the Explorer marks each element a layout + C++ widget’s class reaches with its member declaration', async ({ page }) => {
  session = await startDesign({ fixture: HYBRID_FIXTURE });
  await openShell(page, session.url);
  await expect(entry(page, METER).locator('.kind-badge')).toHaveText('layout + C++');
  await expand(page, METER);
  await expect(row(page, METER, 'caption').locator('.member-mark')).toHaveText('u8g2gl_label* caption');
  await expect(row(page, METER, 'panel').locator('.member-mark').first()).toHaveText('u8g2gl_obj* panel');
  await expect(row(page, METER, 'value').locator('.member-mark')).toHaveText('u8g2gl_label* value');
  // A drawing element has no object, so no member: it keeps its tag.
  await expect(row(page, METER, 'rule').locator('.member-mark')).toHaveCount(0);
  await expect(row(page, METER, 'rule').locator('.element-tag')).toHaveText('u8g2gl_hline');
  await expand(page, PAIR);
  await expect(row(page, PAIR, 'inner').locator('.member-mark')).toHaveText('wd_meter* inner');
});

test('deleting a member the class uses lists each use and writes only on confirm; the C++ is never touched', async ({ page }) => {
  session = await startDesign({ fixture: HYBRID_FIXTURE });
  await openShell(page, session.url);
  await openFile(page, PAIR);
  const before = await bufferText(page, PAIR);
  const cpp = session.read(PAIR_CPP);
  await expand(page, PAIR);
  const remove = async (): Promise<void> => {
    await row(page, PAIR, 'title').locator('.element-row').click();
    await page.locator('.canvas-frame').focus();
    await page.keyboard.press('Delete');
  };

  // --- Cancelled: nothing written ---
  await remove();
  await expect(guard(page)).toBeVisible();
  await expect(guard(page).locator('.member-use', { hasText: `${PAIR_CPP}:${HIDE_LINE}` })).toContainText('title->set_hidden(true);');
  expect(await bufferText(page, PAIR)).toBe(before);
  await guard(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(guard(page)).toHaveCount(0);
  expect(await bufferText(page, PAIR)).toBe(before);

  // --- Confirmed: the element goes from the XML; the C++ stays as it was ---
  await remove();
  await guard(page).getByRole('button', { name: 'Delete anyway' }).click();
  await expect.poll(() => bufferText(page, PAIR)).not.toContain('name="title"');
  expect(await bufferText(page, PAIR)).toContain('name="inner"');
  expect(session.read(PAIR_CPP)).toBe(cpp);
});

test('deleting a container asks for the members it takes; a drawing element is deleted at once', async ({ page }) => {
  session = await startDesign({ fixture: HYBRID_FIXTURE });
  await openShell(page, session.url);
  await openFile(page, METER);
  const before = await bufferText(page, METER);
  await expand(page, METER);

  // --- The rule is no member: deleted at once ---
  await row(page, METER, 'rule').locator('.element-row').click();
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press('Delete');
  await expect(guard(page)).toHaveCount(0);
  await expect.poll(() => bufferText(page, METER)).not.toContain('name="rule"');
  const withoutRule = await bufferText(page, METER);

  // --- The panel takes value with it: both are listed, and Cancel keeps them ---
  await row(page, METER, 'panel').locator('.element-row').first().click();
  await page.locator('.canvas-frame').focus();
  await page.keyboard.press('Delete');
  await expect(guard(page)).toBeVisible();
  await expect(guard(page).locator('.member-use', { hasText: 'panel->set_width(get_width());' })).toHaveCount(1);
  await expect(guard(page).locator('.member-use', { hasText: 'value->set_hidden(!shown);' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(guard(page)).toHaveCount(0);
  expect(await bufferText(page, METER)).toBe(withoutRule);
  expect(before).not.toBe(withoutRule);
});

test('the canvas runs the class, Layout only shows the view alone and is remembered, an edit writes the XML, and Run gives parity', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: HYBRID_FIXTURE, toolchain: true });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  const toggle = page.locator('.layout-only-toggle');

  // --- The class runs: the pair's title, which its class hides, is not drawn ---
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => litIn(page, PAIR_TITLE)).toBe(0);

  // --- Layout only: the title as designed; remembered across a reload ---
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => litIn(page, PAIR_TITLE)).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await projectRenderer(page);
  await expect(page.locator('.layout-only-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => litIn(page, PAIR_TITLE)).toBeGreaterThan(0);
  await page.locator('.layout-only-toggle').click();
  await expect.poll(() => litIn(page, PAIR_TITLE)).toBe(0);

  // --- A canvas edit writes the XML geometry ---
  await openFile(page, SCREEN);
  await clickCanvas(page, 100, 20);
  expect((await selectedNames(page)).names).toEqual(['right']);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => bufferText(page, SCREEN)).toContain('<wd_meter name="right" x="65" y="0"');

  // --- Run: the firmware target, with the classes, matches the canvas ---
  await expect(page.locator('.run-button')).toHaveAttribute('data-availability', 'ready');
  await page.locator('.run-button').click();
  await expect(page.locator('.verdict')).toHaveAttribute('data-verdict', 'parity', { timeout: 300_000 });
});

test('a panel edit of a layout + C++ widget’s setter prop reaches its class, changes the canvas, and Run gives parity', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  session = await startDesign({ fixture: STATUS_BAR_FIXTURE, toolchain: true });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  // The Wi-Fi icon's top arc, drawn only while connected; the title, slid
  // into the icon's place offline, leaves this pixel clear.
  const arc = { x: 1, y: 1, width: 1, height: 1 };

  // --- Offline as written: the class hid the icon ---
  await expect.poll(() => litIn(page, arc)).toBe(0);

  // --- The panel's switch writes the prop, and the class's setter shows the icon ---
  await clickCanvas(page, 50, 5);
  expect((await selectedNames(page)).names).toEqual(['bar']);
  const connected = page.getByRole('complementary', { name: 'Properties' }).locator('[data-field="connected"]').getByRole('switch', { name: 'connected' });
  await expect(connected).toHaveAttribute('aria-checked', 'false');
  await connected.click();
  await expect.poll(() => bufferText(page, SCREEN)).toContain('connected="true"');
  await expect.poll(() => litIn(page, arc)).toBe(1);

  // --- Run: the firmware target calls the same setter, and matches the canvas ---
  await expect(page.locator('.run-button')).toHaveAttribute('data-availability', 'ready');
  await page.locator('.run-button').click();
  await expect(page.locator('.verdict')).toHaveAttribute('data-verdict', 'parity', { timeout: 300_000 });
});

test('a layout + C++ widget’s prop bound with prop= follows a sample set’s subject on the canvas, through its class', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  // The right meter binds `online` to the bool subject link_up (true as
  // declared); its generated bind_online() calls set_online(), which hides the
  // value while offline. The set gives link_up false.
  const offline = `${JSON.stringify({ u8g2gl_samples: 1, values: { link_up: false } }, null, 2)}\n`;
  session = await startDesign({ fixture: HYBRID_FIXTURE, toolchain: true, files: { 'samples/offline.json': offline } });
  await openShell(page, session.url);
  await projectRenderer(page);
  await openFile(page, SCREEN);
  const choose = (name: string | undefined): Promise<void> =>
    page.evaluate((name) => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose(name), name);

  // --- No set: the declared value, online, draws the right meter's value ---
  await choose(undefined);
  await expect.poll(() => litIn(page, RIGHT_VALUE)).toBeGreaterThan(0);

  // --- The set takes the link down: the class hides the value ---
  await choose('offline');
  await expect.poll(() => litIn(page, RIGHT_VALUE)).toBe(0);
  await expect.poll(() => litIn(page, LEFT_VALUE)).toBeGreaterThan(0);

  // --- And back ---
  await choose(undefined);
  await expect.poll(() => litIn(page, RIGHT_VALUE)).toBeGreaterThan(0);
  expect(session.read(SCREEN)).toBe(readFileSync(join(HYBRID_FIXTURE, SCREEN), 'utf8'));
});

test('a C++ error in a layout + C++ widget’s class is a Problem at its line, and opens the read-only source there', async ({ page }) => {
  test.skip(!toolchainAvailable(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(600_000);
  const broken = readFileSync(join(HYBRID_FIXTURE, PAIR_CPP), 'utf8').replace('title->set_hidden(true);', 'titel->set_hidden(true);');
  session = await startDesign({ fixture: HYBRID_FIXTURE, toolchain: true, files: { [PAIR_CPP]: broken } });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'failed', { timeout: 400_000 });
  const problem = page.locator('.problem', { hasText: `${PAIR_CPP}:${HIDE_LINE}:` });
  await expect(problem).toHaveCount(1);
  await problem.click();
  await expect(page.locator('.dv-tab', { hasText: 'wd_pair.cpp (read-only)' })).toBeVisible();
  // The source opens with its caret on the error's line: Monaco marks the
  // caret's line, which is level with the line holding the error.
  const host = page.locator(`.editor-host[data-source-path="${PAIR_CPP}"]`);
  await expect(host.locator('.view-line', { hasText: 'titel->set_hidden(true);' })).toBeVisible();
  await expect
    .poll(() =>
      host.evaluate((element) => {
        const caret = element.querySelector<HTMLElement>('.view-overlays .current-line')?.parentElement;
        const line = Array.from(element.querySelectorAll<HTMLElement>('.view-line')).find((l) => l.textContent?.includes('titel->set_hidden(true);'));
        return caret !== undefined && caret !== null && line !== undefined && caret.style.top === line.style.top;
      }),
    )
    .toBe(true);
});
