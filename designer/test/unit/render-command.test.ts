/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/render-command.test.ts
 * Purpose: `u8g2gl render`, run as an author runs it, on projects it draws:
 *          the documented JSON, the same bytes twice, what a second run does,
 *          a sketch, a font and an image of the project's own, and each screen
 *          on its own.
 * Description: Runs the built CLI in a folder of its own. It is here, not in
 *              the CLI's tests, because drawing needs the framework's editor
 *              Wasm, which CI builds before the designer's unit tests and not
 *              for the CLI's. The pixels are checked in render-parity.test.ts.
 */

import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CLI = join(REPOSITORY, 'cli/dist/node/cli.js');
const SETTINGS = join(REPOSITORY, 'examples/03_SettingsMenu/src/u8g2gl');
/** A project with fonts, images and hidden elements of its own. */
const FIXTURE = join(REPOSITORY, 'test/generated_fixture');
const DEPARTURES = join(REPOSITORY, 'examples/02_DeparturesBoard/src/u8g2gl');

let cwd: string;
test.beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'u8g2gl-render-'));
});
test.afterEach(() => rmSync(cwd, { recursive: true, force: true }));

// render
// The built CLI's render, in this test's folder.
function render(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  return spawnSync(process.execPath, [CLI, 'render', ...args], { cwd, encoding: 'utf8' });
}

// image
// A file in this test's folder.
const image = (path: string): Buffer => readFileSync(join(cwd, path));

test('--json has the documented shape, and nothing else', () => {
  const { status, stdout } = render(DEPARTURES, '--samples', 'morning_peak', '--json');
  expect(status).toBe(0);
  const report = JSON.parse(stdout) as { screens: { elements: { name: string }[] }[] };
  expect(report).toEqual({
    target: 'main',
    samples: 'morning_peak',
    at: 0,
    scale: 4,
    screens: [
      {
        name: 'main',
        source: 'screens/screen_main.xml',
        file: 'u8g2gl-render/main.png',
        action: 'created',
        width: 256,
        height: 64,
        elements: expect.any(Array),
        notes: [],
      },
    ],
    diagnostics: [],
    errors: 0,
    warnings: 0,
  });
  const elements = report.screens[0]?.elements ?? [];
  expect(elements[0]).toEqual({ name: 'label_1', tag: 'u8g2gl_label', rect: { x: 0, y: 0, width: 200, height: 10 }, status: 'drawn' });
  // A widget made of other elements is one entry, under its own tag.
  expect(elements.find((element) => element.name === 'service_row_1')).toEqual({
    name: 'service_row_1',
    tag: 'wd_service_row',
    rect: { x: 0, y: 14, width: 256, height: 10 },
    status: 'drawn',
  });
});

test('an element your own C++ draws is a placeholder, named in the text and the JSON', () => {
  const project = join(REPOSITORY, 'examples/04_LayoutCppWidget');
  const { screens } = JSON.parse(render(project, '--json').stdout) as { screens: { elements: { name: string; status: string }[]; notes: string[] }[] };
  expect(screens[0]?.elements.filter((element) => element.status === 'placeholder').map((element) => element.name)).toEqual(['zone_list_1']);
  expect(screens[0]?.notes).toEqual([expect.stringMatching(/^Drawn as empty boxes, because your own C\+\+ draws them: zone_list_1\. 'u8g2gl design'/)]);
  expect(render(project).stdout).toMatch(/because your own C\+\+ draws them: zone_list_1/);
});

test('an element the runtime leaves out is reported hidden', () => {
  const { screens } = JSON.parse(render(FIXTURE, '--screen', 'gauges', '--json').stdout) as { screens: { elements: { name: string; status: string }[] }[] };
  const status = new Map(screens[0]?.elements.map((element) => [element.name, element.status]));
  expect(status.get('ghost')).toBe('hidden');
  expect(status.get('dial')).toBe('drawn');
});

test('two runs give the same bytes, and the second changes nothing', () => {
  const args = [DEPARTURES, '--samples', 'morning_peak', '--at', '4500'];
  expect(render(...args, '--out', 'one').status).toBe(0);
  expect(render(...args, '--out', 'two').status).toBe(0);
  expect(image('one/main.png').equals(image('two/main.png'))).toBe(true);
  expect(render(...args, '--out', 'two').stdout).toMatch(/unchanged: two\/main\.png/);
  expect(render(DEPARTURES, '--out', 'two').stdout).toMatch(/updated: two\/main\.png/);
});

test('a screen drawn alone is the one drawn with the others, at any time', () => {
  expect(render(SETTINGS, '--at', '1500').status).toBe(0);
  const files = readdirSync(join(cwd, 'u8g2gl-render')).sort();
  expect(files).toEqual(['about.png', 'brightness.png', 'main.png']);
  for (const file of files) {
    expect(render(SETTINGS, '--at', '1500', '--screen', file.replace('.png', ''), '--out', `alone/${file}`).status).toBe(0);
    expect(image(`alone/${file}`).equals(image(`u8g2gl-render/${file}`)), file).toBe(true);
  }
});

test('one file in the way refuses them all, and nothing is written', () => {
  mkdirSync(join(cwd, 'mine'));
  writeFileSync(join(cwd, 'mine/main.png'), 'my own picture');
  const { status, stdout } = render(SETTINGS, '--out', 'mine', '--json');
  expect(status).toBe(1);
  expect(JSON.parse(stdout)).toMatchObject({ screens: [], errors: 1, diagnostics: [{ code: 'U8G2GL_RENDER_FILE_IN_THE_WAY', message: expect.stringContaining('mine/main.png') }] });
  expect(readdirSync(join(cwd, 'mine'))).toEqual(['main.png']);
  expect(image('mine/main.png').toString()).toBe('my own picture');
});

test('a sketch is found from its own folder', () => {
  const sketch = join(cwd, 'Board');
  mkdirSync(join(sketch, 'src'), { recursive: true });
  cpSync(SETTINGS, join(sketch, 'src/u8g2gl'), { recursive: true });
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, 'render', '--screen', 'about', '--json'], { cwd: sketch, encoding: 'utf8' });
  expect(status, stderr).toBe(0);
  expect(stderr).toMatch(/Using the U8G2GL project in src\/u8g2gl\//);
  expect(JSON.parse(stdout)).toMatchObject({ screens: [{ name: 'about', file: 'u8g2gl-render/about.png' }] });
});

test("the project's own <bdf> fonts and images are drawn", () => {
  const project = join(cwd, 'project');
  cpSync(FIXTURE, project, { recursive: true });
  const screen = join(project, 'screens/screen_bounds.xml');
  const text = readFileSync(screen, 'utf8');
  // draw
  // The bounds screen's image, with a part of its XML replaced.
  const draw = (name: string, from: string | RegExp, to: string): Buffer => {
    expect(text).toMatch(from);
    writeFileSync(screen, text.replace(from, to));
    const { status, stdout } = render(project, '--screen', 'bounds', '--out', `${name}.png`, '--json');
    expect(status, stdout).toBe(0);
    // A font that did not reach the module is a note on the screen.
    expect((JSON.parse(stdout) as { screens: { notes: string[] }[] }).screens[0]?.notes).toEqual([]);
    return image(`${name}.png`);
  };
  const own = draw('own', 'name="bounds"', 'name="bounds"');
  expect(draw('font', 'font="font_arrow_mini"', 'font="font_4x6"').equals(own), 'its own font').toBe(false);
  expect(draw('image', /<u8g2gl_xbm name="logo"[^>]*>/, '').equals(own), 'its own image').toBe(false);
});
