/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/render-command.test.ts
 * Purpose: `u8g2gl render`, run as an author runs it, on projects it draws:
 *          the documented JSON, the same bytes twice, what a second run does,
 *          a sketch, a font and an image of the project's own, each screen on
 *          its own, and `--focus` on an element that can and cannot have it.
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
import { inflateSync } from 'node:zlib';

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

// focusProject
// A project whose one screen has a stop of each kind: a widget made of other
// elements, a button inside a container, a switch, a progress bar, and buttons
// the data hides and disables.
function focusProject(): string {
  const project = join(cwd, 'focus');
  const font = 'font="u8g2_font_5x7_tr"';
  const files: Record<string, string> = {
    'u8g2gl.xml': '<u8g2gl schema="1.0" name="focus" version="1.0.0"><targets><target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target></targets></u8g2gl>',
    'globals.xml':
      '<globals><subjects><bool name="on" value="true" /><int name="level" value="40" /><bool name="ready" value="false" /></subjects>' +
      '<fonts><builtin name="u8g2_font_5x7_tr" /></fonts><styles><style name="framed" border="1" /></styles></globals>',
    'samples/ready.json': '{ "u8g2gl_samples": 1, "values": { "ready": true } }',
    'widgets/wd_card/wd_card.xml': `<widget name="wd_card"><view><u8g2gl_button name="inner" x="0" y="0" width="60" height="12" ${font} text="Card" /></view></widget>`,
    'screens/screen_main.xml': `<screen name="main"><view>
      <u8g2gl_switch name="onoff" x="0" y="0" width="24" height="12" bind_value="on"><event_cb trigger="value_changed" callback="on_changed" /></u8g2gl_switch>
      <u8g2gl_progress_bar name="bar" x="30" y="0" width="60" height="10" bind_value="level" />
      <wd_card name="card" x="0" y="16" width="64" height="16" focus_style="framed" />
      <u8g2gl_obj name="box" x="66" y="16" width="60" height="16">
        <u8g2gl_button name="nested" x="2" y="2" width="50" height="12" ${font} text="Nested"><screen_back_event trigger="press" /></u8g2gl_button>
      </u8g2gl_obj>
      <u8g2gl_button name="late" x="0" y="34" width="60" height="12" ${font} text="Late"><bind_flag_if_eq subject="ready" ref_value="false" flag="hidden" /></u8g2gl_button>
      <u8g2gl_button name="off" x="64" y="34" width="60" height="12" ${font} text="Off"><bind_flag_if_eq subject="ready" ref_value="false" flag="disabled" /></u8g2gl_button>
      <u8g2gl_button name="last" x="0" y="50" width="60" height="12" ${font} text="Last" />
      <focus_ring wrap="false"><focus name="onoff" /><focus name="bar" /><focus name="card" /><focus name="nested" /><focus name="late" /><focus name="off" /><focus name="last" /></focus_ring>
    </view></screen>`,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  }
  return project;
}

// pixels
// An image drawn at `--scale 1` as rows of 0 and 1.
function pixels(path: string): string[] {
  const png = image(path);
  const rows: string[] = [];
  let at = 8;
  while (png.toString('latin1', at + 4, at + 8) !== 'IDAT') at += png.readUInt32BE(at) + 12;
  const data = inflateSync(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  for (let y = 0; y < 64; y++) rows.push([...data.subarray(y * 17 + 1, y * 17 + 17)].map((byte) => byte.toString(2).padStart(8, '0')).join(''));
  return rows;
}

test('--focus highlights the element and changes nothing else, whatever it is', () => {
  const project = focusProject();
  expect(render(project, '--scale', '1', '--samples', 'ready', '--out', 'none.png').status).toBe(0);
  const none = pixels('none.png');
  for (const name of ['onoff', 'bar', 'card', 'nested', 'late', 'off', 'last']) {
    const { status, stdout, stderr } = render(project, '--scale', '1', '--samples', 'ready', '--focus', name, '--out', `${name}.png`, '--json');
    expect(status, stderr).toBe(0);
    const { focus, screens } = JSON.parse(stdout) as { focus: string; screens: { elements: { name: string; rect: { x: number; y: number; width: number; height: number } }[] }[] };
    expect(focus).toBe(name);
    const rect = screens[0]?.elements.find((element) => element.name === name)?.rect;
    if (rect === undefined) throw new Error(`${name} is not in the report`);
    const drawn = pixels(`${name}.png`);
    let changed = 0;
    drawn.forEach((row, y) =>
      [...row].forEach((pixel, x) => {
        if (pixel === none[y]?.[x]) return;
        changed++;
        expect(x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height, `${name}: ${x},${y}`).toBe(true);
      }),
    );
    expect(changed, name).toBeGreaterThan(0);
  }
  expect(render(project, '--focus', 'last', '--samples', 'ready', '--at', '20').stdout).toMatch(/^Drew 1 screen\(s\) for target 'main' at 20 ms, with the focus on 'last', with the sample set 'ready':/);
});

test('--focus refuses what the data hides or disables, and still passes over it', () => {
  const project = focusProject();
  for (const name of ['late', 'off']) {
    const { status, stdout } = render(project, '--focus', name, '--json');
    expect(status).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ screens: [], errors: 1, diagnostics: [{ code: 'U8G2GL_CANNOT_FOCUS', message: expect.stringMatching(`^'${name}' on screen 'main' is hidden or disabled with the values drawn`) }] });
  }
  expect(readdirSync(cwd)).toEqual(['focus']);
  expect(render(project, '--focus', 'last').status).toBe(0);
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

// The pictures in the hosted designer's chooser (test/samples/README.md says how to draw one again).
for (const [sample, ...options] of [['alarm', '--focus', 'hour'], ['sliders', '--focus', 'heating'], ['menu', '--focus', 'menu'], ['gauges'], ['charts', '--samples', 'playing'], ['icons', '--focus', 'menu']] as const) {
  test(`the ${sample} sample's picture is what render draws now`, () => {
    const samples = join(REPOSITORY, 'test/samples', sample);
    expect(render(join(samples, 'project'), '--scale', '1', ...options, '--out', 'picture.png').status).toBe(0);
    expect(image('picture.png').equals(readFileSync(join(samples, 'picture.png')))).toBe(true);
  });
}
