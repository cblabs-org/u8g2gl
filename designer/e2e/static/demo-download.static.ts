/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/demo-download.static.ts
 * Purpose: Demo mode (H-1 H4) as a visitor meets it, in all three engines:
 *          the project menu, "Nothing is kept", "Keep this project" with
 *          "Create a free account", the warning before leaving with changes,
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
 *              bdfconv's Wasm runs in each engine too. "Open a zip…" (H4c) is
 *              held to the round trip: a download opened and downloaded again
 *              is the same file, byte for byte. A screen saved as a PNG is
 *              held to `u8g2gl render` of the same project. The demo's screenshot,
 *              `demo-<engine>.png`, is attached to the report.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { openScreen, select, setField } from '../support/scenario-steps';
import { chooseFrom, openMenu } from '../support/menu-bar';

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

test('the demo bar and its menu: the project, the openings, "Nothing is kept", and Keep this project with Create a free account @cross-browser', async ({ page, browserName }) => {
  await openDemo(page, 'settings');
  const bar = page.getByRole('region', { name: 'Demo' });
  await expect(bar.getByRole('note')).toHaveText('Nothing is kept. This project lives only in this tab.');
  await expect(bar.locator('.project-name')).toHaveText('settings');
  await expect(bar.locator('.project-state')).toHaveText('No changes');
  // The bundled samples in the index's order; the empty project is New.
  const menu = await openMenu(page, 'File');
  await expect(menu.getByRole('menuitem')).toHaveText([
    'New', 'New project in a folder…', 'Open a sample›', 'Open a zip…', 'Open a folder…', 'Save project…', 'Download Arduino sketch', 'Download .zip with generated code', 'Save as PNG›',
  ]);
  await menu.getByRole('menuitem', { name: 'Open a sample' }).click();
  await expect(page.getByRole('menu', { name: 'Open a sample' }).getByRole('menuitem')).toHaveText(['First screen', 'Departures board', 'Settings menu', 'Alarm clock', 'Sliders', 'Menu and lists', 'Gauges', 'Charts', 'Icon menu']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // --- Keep this project: the download, and Create a free account ---
  await bar.getByRole('button', { name: 'Keep this project' }).click();
  const keep = page.getByRole('dialog', { name: 'Keep this project' });
  await expect(keep).toBeVisible();
  await expect(keep.getByRole('button', { name: 'Create a free account', exact: true })).toBeEnabled();
  await expect(keep.getByRole('button', { name: 'Download .zip with generated code' })).toBeEnabled();
  const shot = test.info().outputPath(`demo-${browserName}.png`);
  await page.screenshot({ path: shot });
  await test.info().attach(`demo-${browserName}`, { path: shot, contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await expect(keep).toHaveCount(0);

  // --- The menu opens another sample, and a new project, by the URL ---
  await chooseFrom(page, 'File', 'Open a sample', 'First screen');
  await expect(page).toHaveURL(/\?sample=smoke$/);
  await expect(bar.locator('.project-name')).toHaveText('smoke');
  await chooseFrom(page, 'File', 'New');
  await expect(page).toHaveURL(/\?sample=empty$/);
  await expect(bar.locator('.project-name')).toHaveText('my_project');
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

// picture
// A PNG's size and pixels: its header and its data, decompressed.
function picture(file: string): string {
  const bytes = readFileSync(file);
  const parts: string[] = [];
  for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12) {
    const type = bytes.toString('latin1', at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at));
    if (type !== 'tEXt') parts.push(type, (type === 'IDAT' ? inflateSync(data) : data).toString('hex'));
  }
  return parts.join(' ');
}

test('a screen saved as a PNG from the File menu is the picture u8g2gl render makes @cross-browser', async ({ page }) => {
  await openDemo(page, 'departures');
  await openScreen(page, 'main');
  // Render's defaults: the moment the screen appears, and no sample set.
  await page.getByRole('button', { name: /live/ }).click();
  await page.locator('.sample-switcher select').selectOption({ label: 'no sample set' });
  await openMenu(page, 'File');
  await page.getByRole('menuitem', { name: 'Save as PNG', exact: true }).click();
  const started = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /^4×/ }).click();
  const download = await started;
  expect(download.suggestedFilename()).toBe('main.png');
  const saved = test.info().outputPath('saved.png');
  await download.saveAs(saved);

  const bar = page.getByRole('region', { name: 'Demo' });
  const { root } = await downloadAndUnpack(page, () => bar.getByRole('button', { name: 'Download .zip with generated code' }).click(), 'rendered');
  const rendered = test.info().outputPath('render.png');
  execFileSync(process.execPath, [CLI, 'render', root, '--screen', 'main', '--scale', '4', '--out', rendered], { stdio: 'pipe' });
  expect(picture(saved)).toBe(picture(rendered));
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

// chooseZip
// Gives the "Open a zip" page a file, as its file picker does.
async function chooseZip(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a zip…' }).click();
  await (await chooser).setFiles(file);
}

// savedZip
// The one zip downloadAndUnpack() saved in a folder.
function savedZip(folder: string): string {
  const dir = test.info().outputPath(folder);
  return join(dir, readdirSync(dir).find((name) => name.endsWith('.zip')) ?? '');
}

for (const sample of ['smoke', 'departures', 'settings']) {
  test(`${sample}: change, download, open that zip, and downloading again gives the same bytes @cross-browser`, async ({ page }) => {
    // --- A changed project, downloaded, so leaving asks nothing ---
    await openDemo(page, sample);
    await openScreen(page, 'main');
    await select(page, 'label_1');
    await setField(page, 'y', '2');
    const bar = page.getByRole('region', { name: 'Demo' });
    const download = (): Promise<void> => bar.getByRole('button', { name: 'Download .zip with generated code' }).click();
    await downloadAndUnpack(page, download, 'first');

    // --- Opened again, from the menu ---
    await chooseFrom(page, 'File', 'Open a zip…');
    await chooseZip(page, savedZip('first'));
    await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
    await expect(page).toHaveURL(/\?open=zip$/);
    await expect(bar.locator('.project-name')).toHaveText(sample);
    await expect(page).toHaveTitle(new RegExp(sample));

    // --- The same project, and it can be edited and downloaded like any other ---
    await downloadAndUnpack(page, download, 'second');
    expect(readFileSync(savedZip('second')).equals(readFileSync(savedZip('first')))).toBe(true);
    await openScreen(page, 'main');
    await select(page, 'label_1');
    await setField(page, 'y', '3');
    const { root } = await downloadAndUnpack(page, download, 'third');
    expect(readFileSync(join(root, 'screens', 'screen_main.xml'), 'utf8')).toMatch(/name="label_1"[^>]*y="3"|y="3"[^>]*name="label_1"/);
    expectGeneratedMatchesCli(root, sample);

    // --- On to a new project from the menu ---
    await chooseFrom(page, 'File', 'New');
    await expect(page).toHaveURL(/\?sample=empty$/);
  });
}

test('a wrong file is refused and another can be tried; a whole Arduino sketch opens, dropped on the page @cross-browser', async ({ page }) => {
  await page.goto('./?open=zip');
  const refusal = page.getByRole('alert');
  await chooseZip(page, { name: 'photo.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip at all, nor long') });
  await expect(refusal).toHaveText('That file isn’t a zip.');
  await chooseZip(page, { name: 'big.zip', mimeType: 'application/zip', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await expect(refusal).toContainText('up to 10 MB');

  // --- The first example's sketch, zipped by the system (deflated), and dropped ---
  const zip = join(test.info().outputPath(), 'sketch.zip');
  mkdirSync(dirname(zip), { recursive: true });
  execFileSync('zip', ['-q', '-r', zip, '01_FirstScreen'], { cwd: join(REPO, 'examples') });
  const data = await page.evaluateHandle((bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], 'sketch.zip', { type: 'application/zip' }));
    return transfer;
  }, readFileSync(zip).toString('base64'));
  await page.dispatchEvent('main', 'drop', { dataTransfer: data });
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await expect(page.getByRole('region', { name: 'Demo' }).locator('.demo-left-out')).toContainText('outside the project');

  // --- Nothing of it was stored: a reload asks again ---
  expect(await page.evaluate(async () => [document.cookie, sessionStorage.length, (await indexedDB.databases()).length])).toEqual(['', 0, 0]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Open a zip' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to the samples' }).click();
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
});

test('a zip with C++ widgets opens, with the hand-off to the local designer', async ({ page }) => {
  const zip = join(test.info().outputPath(), 'hybrid.zip');
  mkdirSync(dirname(zip), { recursive: true });
  execFileSync('zip', ['-q', '-r', zip, 'u8g2gl'], { cwd: join(REPO, 'examples', '04_LayoutCppWidget', 'src') });
  await page.goto('./?open=zip');
  await chooseZip(page, zip);
  await expect(page.getByRole('dialog', { name: 'This project needs the local designer' })).toBeVisible();
});

test('changes not downloaded are asked about before the zip page', async ({ page }) => {
  await openDemo(page, 'smoke');
  await openScreen(page, 'main');
  await select(page, 'label_1');
  await setField(page, 'y', '2');
  const asked = new Promise<string>((resolve) => page.once('dialog', (dialog) => {
    resolve(dialog.type());
    void dialog.dismiss();
  }));
  await chooseFrom(page, 'File', 'Open a zip…');
  expect(await asked).toBe('beforeunload');
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page).toHaveURL(/sample=smoke/);
});
