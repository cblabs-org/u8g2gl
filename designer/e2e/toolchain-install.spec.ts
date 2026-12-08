/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/toolchain-install.spec.ts
 * Purpose: "Install toolchain…" end to end: where the designer has no
 *          Emscripten it offers the install in the status bar and beside Run,
 *          the confirmation states the size, the source and the destination,
 *          Cancel downloads nothing, and Install streams its progress into
 *          Output and rebuilds the project renderer, after which Run is
 *          available.
 * Description: Every test serves with `fake-install-server.mjs`, the built
 *              CLI's own server on a fake host, so no test can reach the
 *              network: git and emsdk are imitated and logged. The install
 *              that rebuilds links the runner's managed Emscripten into the
 *              session's cache, so the rebuild really compiles; it skips
 *              without one.
 */

import { expect, test } from '@playwright/test';
import { managedToolchainAvailable, startDesign, type DesignSession } from './support/design-session';
import { openShell } from './support/shell';

let session: DesignSession | undefined;

test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

test('with no Emscripten the designer offers Install toolchain… in the status bar and beside Run', async ({ page }) => {
  session = await startDesign({ fakeInstall: { linkRunnerToolchain: false } });
  await openShell(page, session.url);
  const status = page.locator('.status-item.wasm');
  await expect(status).toHaveAttribute('data-wasm', 'none', { timeout: 30_000 });
  await expect(status).toContainText('no toolchain');
  await expect(page.locator('.install-toolchain-status')).toHaveText('Install toolchain…');
  await expect(page.locator('.run-button')).toBeDisabled();
  await expect(page.locator('.run-button')).toHaveAttribute('data-reason', /^no toolchain: Install toolchain…/);
  await expect(page.locator('.install-toolchain-run')).toHaveText('Install toolchain…');
});

test('the confirmation states size, source and destination, and Cancel downloads nothing', async ({ page }) => {
  session = await startDesign({ fakeInstall: { linkRunnerToolchain: false } });
  await openShell(page, session.url);
  await page.locator('.install-toolchain-status').click();

  const dialog = page.getByRole('dialog', { name: 'Install toolchain' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('h4')).toHaveText('Install Emscripten 5.0.3?');
  await expect(dialog.locator('.toolchain-size')).toHaveText('about 1.3 GB installed, about 2 GB once in use');
  await expect(dialog.locator('.toolchain-source')).toContainText('https://github.com/emscripten-core/emsdk.git');
  await expect(dialog.locator('.toolchain-source')).toContainText('emsdk then downloads the compiler');
  await expect(dialog.locator('.toolchain-destination')).toContainText(`${session.project.replace(/project$/, '')}home/cache/emsdk-5.0.3`);
  await expect(dialog.getByRole('button', { name: 'Install' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.install-toolchain-status')).toHaveText('Install toolchain…');
  // Nothing was asked of git or emsdk, and the server has no install to report.
  await page.waitForTimeout(500);
  expect(session.installRuns()).toEqual([]);

  // Escape closes it too, equally silently.
  await page.locator('.install-toolchain-run').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(session.installRuns()).toEqual([]);
});

test('Install streams its progress into Output, rebuilds the project renderer, and Run becomes available', async ({ page }) => {
  test.skip(!managedToolchainAvailable(), 'skipped, no managed Emscripten 5.0.3 to link (u8g2gl toolchain status)');
  test.setTimeout(420_000);
  session = await startDesign({ fakeInstall: { linkRunnerToolchain: true } });
  await openShell(page, session.url);
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'none', { timeout: 30_000 });

  await page.locator('.install-toolchain-status').click();
  await page.getByRole('dialog', { name: 'Install toolchain' }).getByRole('button', { name: 'Install' }).click();
  await expect(page.locator('.install-toolchain-status')).toHaveText('Installing toolchain…');
  await expect(page.locator('.install-toolchain-status')).toBeDisabled();

  // Progress arrives line by line: the installer's steps and emsdk's own output.
  const output = page.locator('pre.output');
  await expect(output).toContainText('toolchain: Cloning emsdk 5.0.3 from https://github.com/emscripten-core/emsdk.git', { timeout: 10_000 });
  await expect(output).toContainText('toolchain: Downloading: 100% (fake)');
  await expect(output).toContainText('toolchain: Emscripten 5.0.3 is installed', { timeout: 10_000 });
  await expect(output).toContainText('toolchain: installed; rebuilding the project renderer');
  const step = (run: { command: string; args: readonly string[] }): string =>
    run.command === 'git' ? (run.args.includes('clone') ? 'git clone' : 'git rev-parse') : `emsdk ${run.args[0] ?? ''}`;
  expect(session.installRuns().map(step)).toEqual(['git clone', 'git rev-parse', 'emsdk install', 'emsdk activate']);

  // The rebuild: the project renderer replaces the placeholders, and Run is no
  // longer refused for want of a toolchain.
  await expect(page.locator('.status-item.wasm')).toHaveAttribute('data-wasm', 'current', { timeout: 400_000 });
  await expect(page.locator('.install-toolchain')).toHaveCount(0);
  await expect(page.locator('.run-button')).not.toHaveAttribute('data-reason', /no toolchain/);
});
