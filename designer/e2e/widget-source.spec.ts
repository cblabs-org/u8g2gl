/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-source.spec.ts
 * Purpose: How a widget is built, shown in the real shell (ui_spec §6, §7.2):
 *          its Explorer entry's Layout and Source groups, its kind badge, the
 *          banner a C++ widget's canvas shows, and a shared code folder listed
 *          under Widgets. A C++ widget's `.cpp` must open read-only from its
 *          row, by pointer and by keys, rather than the entry saying it has
 *          nothing to show.
 * Description: The departures project, whose three widgets are C++ only,
 *              with a layout widget and a shared code folder written into the
 *              copy. Nothing here needs the project's own editor Wasm: the
 *              rows, badges and banner come from the manifests and the
 *              listing, not from what the C++ draws.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { openShell } from './support/shell';

const CPP_WIDGET = 'widgets/wd_probe_box/wd_probe_box.xml';
const CPP_SOURCE = 'widgets/wd_probe_box/wd_probe_box.cpp';
const LAYOUT_WIDGET = 'widgets/wd_tag/wd_tag.xml';
const SHARED = 'widgets/db_legacy';

const FILES: Readonly<Record<string, string>> = {
  [LAYOUT_WIDGET]: `<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_tag">
    <api/>
    <view>
        <u8g2gl_box name="edge" x="0" y="0" width="20" height="8" />
    </view>
</widget>
`,
  [`${SHARED}/legacy.cpp`]: '#include "legacy.hpp"\n',
  [`${SHARED}/legacy.hpp`]: '#pragma once\n',
};

let session: DesignSession;

test.beforeEach(async () => {
  session = await startDesign({ files: FILES });
});

test.afterEach(async () => {
  await session.stop();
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

// rowLabels
// The accessible names of an entry's tree rows, in order.
async function rowLabels(page: Page, path: string): Promise<(string | null)[]> {
  return entry(page, path)
    .getByRole('treeitem')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('aria-label')));
}

test('a C++ widget lists its Source, header first, and its .cpp opens read-only from its row; its menu views and opens', async ({ page }) => {
  await openShell(page, session.url);
  const widget = entry(page, CPP_WIDGET);
  await expect(widget.locator('.kind-badge')).toHaveText('C++');
  await expect(widget.locator('.kind-badge')).toHaveAttribute('title', /its class draws it/);
  await expand(page, CPP_WIDGET);

  // --- No Layout group, no "No named elements": its Source instead ---
  expect(await rowLabels(page, CPP_WIDGET)).toEqual(['Source', 'wd_probe_box.hpp', 'wd_probe_box.cpp']);
  await expect(widget).not.toContainText('No named elements');

  // --- A click opens the file read-only ---
  await widget.locator(`[role="treeitem"][data-path="${CPP_SOURCE}"] .element-row`).click();
  await expect(page.locator('.dv-tab', { hasText: 'wd_probe_box.cpp (read-only)' })).toBeVisible();
  await expect(page.locator(`.editor-host[data-source-path="${CPP_SOURCE}"] .view-lines`)).toContainText('wd_probe_box');

  // --- Its context menu: View source and Open in editor ---
  await widget.locator(`[role="treeitem"][data-path="${CPP_SOURCE}"] .element-row`).click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'wd_probe_box.cpp actions' });
  await expect(menu.getByRole('menuitem')).toHaveText(['View source', 'Open in editor']);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('the keys reach the Source rows: Down moves, Left and Right close and open the group, Enter opens the file', async ({ page }) => {
  await openShell(page, session.url);
  await expand(page, CPP_WIDGET);
  const widget = entry(page, CPP_WIDGET);
  const group = widget.locator('[role="treeitem"][data-group="source"]');
  await expect(widget.locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1);
  await group.focus();

  // --- Left closes the group, Right opens it, Down walks into its rows ---
  await page.keyboard.press('ArrowLeft');
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await expect(widget.locator(`[data-path="${CPP_SOURCE}"]`)).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(widget.locator(`[role="treeitem"][data-path="${CPP_SOURCE}"]`)).toBeFocused();

  // --- Enter opens it read-only; Shift+F10 opens its menu ---
  await page.keyboard.press('Enter');
  await expect(page.locator('.dv-tab', { hasText: 'wd_probe_box.cpp (read-only)' })).toBeVisible();
  await widget.locator(`[role="treeitem"][data-path="${CPP_SOURCE}"]`).focus();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menu', { name: 'wd_probe_box.cpp actions' })).toBeVisible();
  await page.keyboard.press('Escape');

  // --- The group's state is remembered across a reload ---
  await group.focus();
  await page.keyboard.press('ArrowLeft');
  await page.reload();
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expand(page, CPP_WIDGET);
  await expect(entry(page, CPP_WIDGET).locator('[role="treeitem"][data-group="source"]')).toHaveAttribute('aria-expanded', 'false');
});

test('a C++ widget shows a banner above its frame, with View source; a layout widget shows none and is badged layout', async ({ page }) => {
  await openShell(page, session.url);

  // --- The C++ widget: the banner, outside the frame's pixels ---
  await page.click(`.sidebar .file[data-path="${CPP_WIDGET}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_probe_box');
  const banner = page.locator('.cpp-banner');
  await expect(banner).toContainText('wd_probe_box draws itself in C++: it has no layout to edit here.');
  const bannerBox = await banner.boundingBox();
  const frameBox = await page.locator('.canvas-frame canvas.frame').boundingBox();
  expect(bannerBox).not.toBeNull();
  expect(frameBox).not.toBeNull();
  if (bannerBox !== null && frameBox !== null) expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(frameBox.y);
  await expect(page.locator('.property-panel .panel-title .kind-badge')).toHaveText('C++');
  await banner.getByRole('button', { name: 'View source' }).click();
  await expect(page.locator('.dv-tab', { hasText: 'wd_probe_box.cpp (read-only)' })).toBeVisible();

  // --- The layout widget: no banner, its Layout group, its badge ---
  await page.click(`.sidebar .file[data-path="${LAYOUT_WIDGET}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_tag');
  await expect(page.locator('.cpp-banner')).toHaveCount(0);
  await expect(entry(page, LAYOUT_WIDGET).locator('.kind-badge')).toHaveText('layout');
  await expect(page.locator('.property-panel .panel-title .kind-badge')).toHaveText('layout');
  await expand(page, LAYOUT_WIDGET);
  expect(await rowLabels(page, LAYOUT_WIDGET)).toEqual(['Layout', 'edge']);
});

test('a folder under widgets/ with no manifest is shared code under Widgets, its files its Source, and not under Other files', async ({ page }) => {
  await openShell(page, session.url);
  const explorer = page.getByRole('complementary', { name: 'Project', exact: true });
  const group = (title: string): Locator => explorer.locator('.file-group').filter({ has: page.getByRole('heading', { name: title }) });
  const shared = group('Widgets').locator(`.file[data-path="${SHARED}"]`);
  await expect(shared.locator('.file-label')).toHaveText('db_legacy');
  await expect(shared.locator('.kind-badge')).toHaveText('shared code');
  await expect(group('Other files')).toHaveCount(0);

  // --- Its row shows its files, which open read-only ---
  await shared.click();
  expect(await rowLabels(page, SHARED)).toEqual(['Source', 'legacy.hpp', 'legacy.cpp']);
  await entry(page, SHARED).locator(`[data-path="${SHARED}/legacy.cpp"] .element-row`).click();
  await expect(page.locator('.dv-tab', { hasText: 'legacy.cpp (read-only)' })).toBeVisible();
});
