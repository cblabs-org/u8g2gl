/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/demo-download.static.ts
 * Purpose: Demo mode (H-1 H4) as a visitor meets it, in all three engines:
 *          the sample chooser, "Nothing is kept", "Keep this project" with
 *          "Join the beta" disabled, the warning before leaving with changes,
 *          the hand-off's Download project, and the check that matters: for
 *          each bundled sample, open it, change it, download the zip, and its
 *          `generated/` equals what the CLI's `u8g2gl generate` writes for the
 *          zip's own project files, byte for byte. Nothing leaves the page's
 *          origin in any of it (§11.1).
 * Description: Downloads are saved by Playwright, unpacked with the system's
 *              `unzip`, and the project files (everything but `generated/`)
 *              are given to the built CLI (`cli/dist/node/cli.js`) in a
 *              separate folder; the two `generated/` trees are compared file by
 *              file. A project with `<bdf>` fonts and an `<xbm>` image (the
 *              CLI's integration fixture) is served in place of a sample, so
 *              bdfconv's Wasm runs in each engine too. The demo's screenshot,
 *              `demo-<engine>.png`, is attached to the report.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { openScreen, select, setField } from '../support/scenario-steps';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const VERSION = (JSON.parse(readFileSync(join(REPO, 'cli', 'package.json'), 'utf8')) as { version: string }).version;

/** The CLI's project with <bdf> fonts and an <xbm> image. */
const ASSET_PROJECT = join(REPO, 'cli', 'test', 'integration', 'fixtures', 'valid-project');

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

// openDemo
// Loads the demo on a sample and waits for its first live frame.
//   sample — the sample's id
async function openDemo(page: Page, sample: string): Promise<void> {
  await page.goto(`./?sample=${sample}`);
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// filesOf
// Every file under a folder, by `/` path relative to it.
//   root — the folder
function filesOf(root: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.set(relative(root, path).split(sep).join('/'), readFileSync(path));
    }
  };
  if (existsSync(root)) walk(root);
  return files;
}

// downloadAndUnpack
// Clicks a download button, saves the zip, unpacks it with the system's unzip,
// and returns the archive's one top folder.
//   page   — the test's page
//   click  — what starts the download
//   folder — where to save and unpack, under the test's output
async function downloadAndUnpack(page: Page, click: () => Promise<void>, folder: string): Promise<{ name: string; root: string }> {
  const dir = test.info().outputPath(folder);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const download = page.waitForEvent('download');
  await click();
  const file = join(dir, (await download).suggestedFilename());
  await (await download).saveAs(file);
  expect(execFileSync('unzip', ['-t', file], { encoding: 'utf8' })).toContain('No errors detected');
  const out = join(dir, 'unpacked');
  execFileSync('unzip', ['-q', file, '-d', out]);
  const tops = readdirSync(out);
  expect(tops, 'one top folder').toHaveLength(1);
  return { name: (await download).suggestedFilename(), root: join(out, tops[0] ?? '') };
}

// expectGeneratedMatchesCli
// The zip's generated/ equals `u8g2gl generate` run on the zip's own project
// files, byte for byte: a copy without generated/, given to the built CLI.
//   root  — the unpacked project
//   label — the sample, for messages
function expectGeneratedMatchesCli(root: string, label: string): void {
  const cliProject = `${root}-cli`;
  rmSync(cliProject, { recursive: true, force: true });
  for (const [path, bytes] of filesOf(root)) {
    if (path.startsWith('generated/')) continue;
    mkdirSync(dirname(join(cliProject, path)), { recursive: true });
    execFileSync('cp', [join(root, path), join(cliProject, path)]);
    expect(readFileSync(join(cliProject, path)).equals(bytes)).toBe(true);
  }
  execFileSync(process.execPath, [CLI, 'generate', cliProject], { stdio: 'pipe' });
  const fromCli = filesOf(join(cliProject, 'generated'));
  const fromZip = filesOf(join(root, 'generated'));
  expect(fromCli.size, `${label}: the CLI generated files`).toBeGreaterThan(0);
  expect([...fromZip.keys()].sort(), `${label}: the same generated files`).toEqual([...fromCli.keys()].sort());
  for (const [path, bytes] of fromCli) {
    expect(fromZip.get(path)?.equals(bytes), `${label}: generated/${path} is byte for byte the CLI's`).toBe(true);
  }
  // The generator version stamped is this checkout's CLI's.
  const stamped = [...fromZip.values()].map((bytes) => bytes.toString('utf8')).join('\n');
  expect(stamped).toContain(VERSION);
}

test.beforeAll(() => {
  expect(existsSync(CLI), "the built CLI (run 'npm run build' in cli/)").toBe(true);
});

for (const sample of ['smoke', 'settings', 'departures']) {
  test(`${sample}: open, change, download, and generated/ is byte for byte u8g2gl generate @cross-browser`, async ({ page }) => {
    await openDemo(page, sample);
    // Every sample's main screen starts with label_1: move it, so the
    // download holds an edit the bundled sample does not.
    await openScreen(page, 'main');
    await select(page, 'label_1');
    await setField(page, 'y', '2');
    const { name, root } = await downloadAndUnpack(
      page,
      () => page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download .zip with generated code' }).click(),
      sample,
    );
    expect(name).toMatch(/\.zip$/);
    expect(readFileSync(join(root, 'screens', 'screen_main.xml'), 'utf8')).toMatch(/name="label_1"[^>]*y="2"|y="2"[^>]*name="label_1"/);
    expectGeneratedMatchesCli(root, sample);
  });
}

test('the empty project is refused, as u8g2gl generate refuses it: its target has no display yet @cross-browser', async ({ page }) => {
  // u8g2gl init's project names no display until one is chosen, and the CLI
  // writes nothing for it; the demo downloads nothing and says why.
  await page.goto('./?sample=empty');
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  const bar = page.getByRole('region', { name: 'Demo' });
  await bar.getByRole('button', { name: 'Download .zip with generated code' }).click();
  await expect(bar.getByRole('alert')).toHaveText('Generation refused: 1 error(s). Nothing was downloaded; see Problems.');
});

test('a project with <bdf> fonts and an <xbm> image: bdfconv runs in the page, and generated/ is the CLI\'s @cross-browser', async ({ page }) => {
  const files = Object.fromEntries([...filesOf(ASSET_PROJECT)].map(([path, bytes]) => [path, bytes.toString('utf8')]));
  await page.route('**/samples/assets.json', (route) => route.fulfill({ json: { files } }));
  await openDemo(page, 'assets');
  const { root } = await downloadAndUnpack(
    page,
    () => page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download .zip with generated code' }).click(),
    'assets',
  );
  expect(readdirSync(join(root, 'generated'))).toContain('ui_fonts.cpp');
  expectGeneratedMatchesCli(root, 'bdf-and-xbm');
});

test('the demo bar: the chooser, "Nothing is kept", and Keep this project with Join the beta disabled @cross-browser', async ({ page, browserName }) => {
  await openDemo(page, 'settings');
  const bar = page.getByRole('region', { name: 'Demo' });
  await expect(bar.getByRole('note')).toHaveText('Nothing is kept. This project lives only in this tab.');
  const chooser = bar.getByRole('combobox', { name: 'Sample' });
  await expect(chooser).toHaveValue('settings');
  // The bundled samples in the index's order, then the empty project.
  expect(await chooser.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value))).toEqual([
    'smoke',
    'departures',
    'settings',
    'empty',
  ]);
  await expect(chooser.locator('option')).toHaveText(['First screen', 'Departures board', 'Settings menu', 'Empty project']);

  // --- Keep this project: the download, and Join the beta, disabled ---
  await bar.getByRole('button', { name: 'Keep this project' }).click();
  const keep = page.getByRole('dialog', { name: 'Keep this project' });
  await expect(keep).toBeVisible();
  await expect(keep.getByRole('button', { name: 'Join the beta (coming soon)' })).toBeDisabled();
  await expect(keep.getByRole('button', { name: 'Download .zip with generated code' })).toBeEnabled();
  const shot = test.info().outputPath(`demo-${browserName}.png`);
  await page.screenshot({ path: shot });
  await test.info().attach(`demo-${browserName}`, { path: shot, contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await expect(keep).toHaveCount(0);

  // --- The chooser opens another sample, by the URL ---
  await chooser.selectOption('empty');
  await expect(page).toHaveURL(/\?sample=empty$/);
  await expect(page.getByRole('region', { name: 'Demo' }).getByRole('combobox', { name: 'Sample' })).toHaveValue('empty');
});

test('leaving with changes not downloaded asks first; after a download it does not @cross-browser', async ({ page }) => {
  await openDemo(page, 'smoke');
  await openScreen(page, 'main');
  await select(page, 'label_1');
  await setField(page, 'y', '3');
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.dismiss();
  });
  // A reload the visitor cancels keeps the page, and the edit.
  await page.evaluate(() => {
    location.reload();
  }).catch(() => undefined);
  await expect.poll(() => asked).toEqual(['beforeunload']);

  // A download keeps the work, so the next reload goes ahead unasked.
  await downloadAndUnpack(
    page,
    () => page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download .zip with generated code' }).click(),
    'kept',
  );
  asked.length = 0;
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  await page.reload();
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  expect(asked.filter((type) => type === 'beforeunload')).toEqual([]);
});

test("the hand-off's Download project downloads the project's own files, with no generated code @cross-browser", async ({ page }) => {
  await openDemo(page, 'departures');
  await page.getByRole('button', { name: '▶ Run…' }).click();
  const handOff = page.getByRole('dialog', { name: 'Run needs the local designer' });
  const { name, root } = await downloadAndUnpack(page, () => handOff.getByRole('button', { name: 'Download project' }).click(), 'hand-off');
  expect(name).toMatch(/-project\.zip$/);
  const files = [...filesOf(root).keys()].sort();
  expect(files).toContain('u8g2gl.xml');
  expect(files.filter((path) => path.startsWith('generated/'))).toEqual([]);
});
