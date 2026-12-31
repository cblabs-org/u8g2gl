/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/sketch-zip.static.ts
 * Purpose: "Download Arduino sketch" (H-1 B4), as a visitor gets it from the
 *          Generate box: one folder the Arduino IDE opens, holding the same
 *          project and C++ as the other download, `u8g2gl init --arduino`'s
 *          starter for the project's own display, and what to install. The
 *          sketches are kept for the job that compiles them for an ESP32.
 * Description: Four projects: a simple one; one with a C++ widget; the
 *              Settings sample, whose button calls the application; and one
 *              where nothing is as init leaves it, with two targets, another
 *              first screen and another output directory. The
 *              others are served in place of a sample. With `U8G2GL_SKETCH_ZIPS` set, Chromium's
 *              zips are copied to that folder, which CI hands to
 *              `scripts/compile-examples.mjs sketches`. The box's picture,
 *              `generate-box.png`, is attached to the report.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseFrom } from '../support/menu-bar';
import { generateButton } from '../support/side-bar';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const RUNTIME = JSON.parse(readFileSync(join(REPO, 'cli', 'src', 'data', 'runtime-version.json'), 'utf8')) as { major: number; minor: number; patch: number };

/** Files by `/` path, as text: every project here is text alone. */
type Files = Readonly<Record<string, string>>;

const bar = (page: Page): Locator => page.getByRole('region', { name: 'Demo' });
const box = (page: Page): Locator => page.getByRole('dialog', { name: 'Generate', exact: true });

/** Requests that left the page's origin, per test. */
let offOrigin: string[] = [];
test.beforeEach(({ page, baseURL }) => {
  offOrigin = [];
  const own = new URL(baseURL ?? '').origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.origin !== own) offOrigin.push(request.url());
  });
});
test.afterEach(() => {
  expect(offOrigin, 'nothing leaves the page').toEqual([]);
});

// filesOf
// Every file under a folder, generated directories left out if asked.
function filesOf(root: string, sourceOnly = false): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (sourceOnly && name === 'generated') continue;
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return files;
}

const SMOKE = filesOf(join(REPO, 'test', 'scenarios', 'smoke', 'project'), true);
const CPP_WIDGET = filesOf(join(REPO, 'examples', '04_LayoutCppWidget', 'src', 'u8g2gl'), true);
/** The simple project with nothing left as init has it. */
const VARIANT: Files = {
  'u8g2gl.xml': `<?xml version="1.0" encoding="UTF-8"?>
<u8g2gl schema="1.0" name="two_panels" version="0.1.0">
    <targets>
        <target name="front">
            <display setup="U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI" rotation="R2" />
        </target>
        <target name="back">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />
        </target>
    </targets>
    <output dir="code/ui" />
</u8g2gl>
`,
  'globals.xml': SMOKE['globals.xml'] ?? '',
  'screens/screen_home.xml': (SMOKE['screens/screen_main.xml'] ?? '').replace('name="main"', 'name="home"'),
};

// openProject
// The demo on a project served in place of a sample, its hand-off closed.
async function openProject(page: Page, files: Files): Promise<void> {
  await page.route('**/samples/given.json', (route) => route.fulfill({ json: { files } }));
  await page.goto('./?sample=given');
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  if (Object.keys(files).some((path) => path.endsWith('.cpp'))) {
    await expect(page.getByRole('dialog', { name: 'This project needs the local designer' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
}

// download
// Saves what a click downloads and unpacks it with the system's unzip.
//   as — a folder of the test's output for it
async function download(page: Page, click: () => Promise<void>, as: string): Promise<{ readonly zip: string; readonly folder: string; readonly files: Record<string, string> }> {
  const started = page.waitForEvent('download');
  await click();
  const saved = await started;
  const zip = test.info().outputPath(as, saved.suggestedFilename());
  await saved.saveAs(zip);
  const out = test.info().outputPath(as, 'unpacked');
  execFileSync('unzip', ['-q', zip, '-d', out]);
  const tops = readdirSync(out);
  expect(tops, 'one top folder').toHaveLength(1);
  return { zip, folder: tops[0] ?? '', files: filesOf(join(out, tops[0] ?? '')) };
}

// sketchOf
// The sketch from the Generate box, checked for what every one has: the other
// download's files under src/u8g2gl/, a starter, a README and nothing else.
async function sketchOf(page: Page, name: string): Promise<{ readonly files: Record<string, string>; readonly ino: string; readonly zip: string }> {
  await generateButton(page).click();
  const sketch = await download(page, () => box(page).getByRole('button', { name: 'Download Arduino sketch' }).click(), 'sketch');
  // What to install, said once the sketch is made; Got it has the focus.
  const install = page.getByRole('dialog', { name: 'Before you compile' });
  await expect(install.getByRole('listitem')).toHaveText([/^U8g2, by oliver/, new RegExp(`^U8G2GL, version ${RUNTIME.major}\\.${RUNTIME.minor}\\.${RUNTIME.patch} or a later`)]);
  await expect(install.getByRole('link')).toHaveAttribute('href', /^https:\/\/github\.com\/cblabs-org\/u8g2gl\/releases/);
  await expect(install.getByRole('button', { name: 'Got it' })).toBeFocused();
  const said = test.info().outputPath('before-you-compile.png');
  await page.screenshot({ path: said });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(bar(page).locator('.project-state')).toHaveText('Downloaded');
  expect(sketch.zip).toMatch(new RegExp(`/${name}-arduino\\.zip$`));
  expect(sketch.folder).toBe(name);

  const project = await download(page, () => bar(page).getByRole('button', { name: 'Download .zip with generated code' }).click(), 'project');
  const { [`${name}.ino`]: ino, 'README.md': readme, ...rest } = sketch.files;
  expect(rest).toEqual(Object.fromEntries(Object.entries(project.files).map(([path, text]) => [`src/u8g2gl/${path}`, text])));
  expect(readme).toContain(`${RUNTIME.major}.${RUNTIME.minor}.${RUNTIME.patch}`);
  expect(readme).toContain('https://github.com/cblabs-org/u8g2gl/releases');
  expect(readme).toContain(`${name}.ino`);
  expect(ino?.startsWith('// BEFORE YOU COMPILE: this sketch needs two libraries.\n')).toBe(true);

  const keep = process.env.U8G2GL_SKETCH_ZIPS;
  if (keep !== undefined && keep !== '' && test.info().project.name === 'chromium') {
    mkdirSync(resolve(keep), { recursive: true });
    copyFileSync(sketch.zip, join(resolve(keep), `${name}-arduino.zip`));
  }
  return { files: sketch.files, ino: ino ?? '', zip: sketch.zip };
}

test('a simple project: the starter is init’s own, and the zip opens here again @cross-browser', async ({ page }) => {
  await openProject(page, SMOKE);
  await generateButton(page).click();
  const shot = test.info().outputPath('generate-box.png');
  await page.screenshot({ path: shot });
  await test.info().attach('generate-box', { path: shot, contentType: 'image/png' });
  await page.keyboard.press('Escape');
  const { ino, zip } = await sketchOf(page, 'smoke');
  const display = /setup="([^"]+)"/.exec(SMOKE['u8g2gl.xml'] ?? '')?.[1] ?? '';
  const parent = test.info().outputPath('init');
  mkdirSync(parent, { recursive: true });
  execFileSync(process.execPath, [CLI, 'init', 'smoke', '--arduino', '--display', display], { cwd: parent, stdio: 'pipe' });
  // But for the comment at the top: here the generated code is there already.
  const code = (text: string | undefined): string | undefined => text?.slice(text.indexOf('#include'));
  expect(code(ino)).toBe(code(readFileSync(join(parent, 'smoke', 'smoke.ino'), 'utf8')));
  expect(ino).not.toContain('u8g2gl generate');

  await chooseFrom(page, 'File', 'Open a zip…');
  await page.locator('input[type="file"]').setInputFiles(zip);
  await expect(bar(page).locator('.project-name')).toHaveText('smoke');
  await expect(bar(page)).toContainText('2 files outside the project weren’t opened');
});

test('a project with a C++ widget: its class goes too', async ({ page }) => {
  await openProject(page, CPP_WIDGET);
  const { files } = await sketchOf(page, 'hybrid');
  expect(Object.keys(files)).toContain('src/u8g2gl/widgets/wd_zone_list/wd_zone_list.cpp');
});

test('two targets, another first screen and output directory: the sketch is for the first target, and right @cross-browser', async ({ page }) => {
  await openProject(page, VARIANT);
  const { files, ino } = await sketchOf(page, 'two_panels');
  expect(files['src/u8g2gl/code/ui/ui.hpp']).toBeDefined();
  expect(ino).toContain('#include "src/u8g2gl/code/ui/ui.hpp"');
  expect(ino).toContain('#include "src/u8g2gl/code/ui/u8g2gl_generated_config.h"');
  expect(ino).toContain('U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(');
  expect(ino).toContain("target 'front'");
  expect(ino).toContain('&ui_screen_home);');
  expect(ino).not.toContain('SSD1306');
});

test('the settings menu starts on its main screen, not on the first by name, and has the function its button calls', async ({ page }) => {
  await page.goto('./?sample=settings');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  const { ino } = await sketchOf(page, 'settings');
  expect(ino).toContain('&ui_screen_main);');
  expect(ino).toContain('void on_units_pressed(u8g2gl_obj&, u8g2gl_trigger_t) {\n}\n');
});
