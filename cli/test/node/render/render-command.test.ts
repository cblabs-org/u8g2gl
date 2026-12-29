/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/render/render-command.test.ts
 * Purpose: `u8g2gl render` up to the drawing: its command line, everything it
 *          refuses, the PNG it makes of a frame, and what it will and will not
 *          write over.
 * Description: Nothing here needs the editor Wasm, which the CLI's tests are
 *              run without. A refusal is reached with a Wasm that does not
 *              exist, so a case that gets as far as drawing fails. What needs
 *              a drawn screen is in designer/test/unit/render-command.test.ts,
 *              and that the pixels are the canvas's in render-parity.test.ts
 *              beside it.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { locateFrameworkWasm } from '../../../src/node/render/framework-wasm.js';
import { encodePng, isRenderedPng, type Frame } from '../../../src/node/render/png.js';
import { DEFAULT_FOLDER, DEFAULT_SCALE, MAX_AT_MS, MAX_SCALE, parseRenderArgs, runRenderCommand, type RenderArgs } from '../../../src/node/render/render-command.js';
import { planImage, writeImages } from '../../../src/node/render/write-images.js';
import { loadProject } from '../../../src/node/load-project.js';
import { makeTempDir, removeTempDirs, writeFiles } from '../design/temp-project.js';

afterAll(removeTempDirs);

const DEFAULTS: RenderArgs = { path: undefined, target: undefined, screen: undefined, focus: undefined, samples: undefined, at: 0, scale: DEFAULT_SCALE, out: DEFAULT_FOLDER };
const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
/** Ten display pixels by two, the first and last lit. */
const FRAME: Frame = { buffer: Uint8Array.from({ length: 16 }, (_, x) => (x === 0 ? 1 : x === 9 ? 2 : 0)), width: 10, height: 2 };

// project
// A project of two screens and the files given, in its own folder.
function project(files: Readonly<Record<string, string>> = {}): string {
  const root = makeTempDir('render');
  writeFiles(root, {
    'u8g2gl.xml': `<u8g2gl schema="1.0" name="board" version="1.0.0">\n  <targets>\n    <target name="main"><display setup="${SETUP}" /></target>\n  </targets>\n</u8g2gl>\n`,
    'screens/screen_home.xml': '<screen name="home">\n  <view>\n  </view>\n</screen>\n',
    'screens/screen_menu.xml': '<screen name="menu">\n  <view>\n  </view>\n</screen>\n',
    ...files,
  });
  return root;
}

// refusal
// Runs render with no Wasm to draw with, and returns what it said.
async function refusal(root: string, args: Partial<RenderArgs>, json = false): Promise<{ code: number; out: string; err: string; cwd: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const cwd = makeTempDir('render-cwd');
  const code = await runRenderCommand(
    loadProject(root, { label: root }),
    { ...DEFAULTS, ...args },
    {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
      cwd,
      json,
      color: false,
      generatorVersion: '0.0.0',
      wasm: { packageRoot: cwd, sourceTree: null },
    },
  );
  expect(readdirSync(cwd), 'nothing is written by a refusal').toEqual([]);
  return { code, out: out.join('\n'), err: err.join('\n'), cwd };
}

describe('parseRenderArgs()', () => {
  it.each([
    [[], {}],
    [['proj'], { path: 'proj' }],
    [['--screen', 'home', 'proj', '--samples', 'night'], { path: 'proj', screen: 'home', samples: 'night' }],
    [['proj', '--focus', 'eggs'], { path: 'proj', focus: 'eggs' }],
    [['--at', '0', '--scale', '1'], { at: 0, scale: 1 }],
    [['--at', String(MAX_AT_MS), '--scale', String(MAX_SCALE)], { at: MAX_AT_MS, scale: MAX_SCALE }],
    [['--out', 'pictures', '--target', 'small'], { out: 'pictures', target: 'small' }],
  ])('parses %j', (args, expected) => {
    expect(parseRenderArgs(args)).toEqual({ ...DEFAULTS, ...expected });
  });

  it.each([
    [['--at', '1.5'], /--at takes a whole number from 0 to 600000; got '1.5'/],
    [['--at', String(MAX_AT_MS + 1)], /--at takes a whole number/],
    [['--scale', '0'], /--scale takes a whole number from 1 to 16; got '0'/],
    [['--scale', '17'], /--scale takes a whole number/],
    [['--scale', 'big'], /--scale takes a whole number/],
    [['--at', '-1'], /--at requires a value/],
    [['--screen'], /--screen requires a value/],
    [['--focus', '--json'], /--focus requires a value/],
    [['--frame'], /Unknown option for render: --frame/],
    [['a', 'b'], /render takes one path; got 'a' and 'b'/],
  ])('refuses %j', (args, message) => {
    expect(parseRenderArgs(args)).toEqual({ error: expect.stringMatching(message) });
  });
});

describe('what render refuses', () => {
  it('refuses a target with no display, saying how to choose one', async () => {
    const root = project({ 'u8g2gl.xml': '<u8g2gl schema="1.0" name="board" version="1.0.0">\n  <targets>\n    <target name="main" />\n  </targets>\n</u8g2gl>\n' });
    const { code, err } = await refusal(root, {});
    expect(code).toBe(1);
    expect(err).toMatch(/Target 'main' has no display yet: choose one in the designer's display picker, or write <display setup="U8G2_…" \/> inside the <target>/);
    expect(err).toMatch(/Nothing was drawn: 1 error\(s\)/);
  });

  it("refuses a project's errors, in JSON as in text", async () => {
    const root = project({ 'screens/screen_home.xml': '<screen name="home">\n  <view>\n    <u8g2gl_lable name="a" />\n  </view>\n</screen>\n' });
    const { code, out } = await refusal(root, {}, true);
    expect(code).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ screens: [], errors: 1, diagnostics: [{ code: 'U8G2GL_UNKNOWN_WIDGET', file: 'screens/screen_home.xml' }] });
  });

  it('refuses an unknown target', async () => {
    expect(await refusal(project(), { target: 'other' })).toMatchObject({ code: 1, err: expect.stringContaining('other') });
  });

  it('refuses an unknown screen, naming the nearest and all there are', async () => {
    const { code, err } = await refusal(project(), { screen: 'hme' });
    expect(code).toBe(1);
    expect(err).toBe("Error: Unknown screen 'hme'. Did you mean: home? The project has: home, menu.");
  });

  it('refuses an unknown sample set, naming the nearest and all there are, and not the saved widget frames', async () => {
    const set = '{ "u8g2gl_samples": 1 }';
    const root = project({ 'samples/night.json': set, 'samples/day.json': set, 'samples/widget-previews.json': '{}' });
    const { code, out } = await refusal(root, { samples: 'nihgt' }, true);
    expect(code).toBe(1);
    expect(JSON.parse(out)).toMatchObject({
      screens: [],
      errors: 1,
      diagnostics: [{ code: 'U8G2GL_UNKNOWN_SAMPLE_SET', message: "Unknown sample set 'nihgt'. Did you mean: night? The project has: day, night." }],
    });
    expect((await refusal(project(), { samples: 'night' })).err).toBe("Error: Unknown sample set 'night': the project has none in samples/.");
    expect((await refusal(root, { samples: '../u8g2gl' })).err).toMatch(/Unknown sample set '..\/u8g2gl'/);
  });

  it('refuses a sample set that is not JSON, at its line', async () => {
    const { code, err } = await refusal(project({ 'samples/night.json': '{\n  "values": oops\n}' }), { samples: 'night' });
    expect(code).toBe(1);
    expect(err).toMatch(/samples\/night\.json:2:/);
  });

  describe('--focus', () => {
    const FONT = 'font="u8g2_font_6x10_tr"';
    // button
    // A button on its own line of the screen.
    const button = (name: string): string => `    <u8g2gl_button name="${name}" x="0" y="0" width="60" height="12" ${FONT} text="Go" />\n`;
    const root = project({
      'globals.xml': '<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_tr" />\n  </fonts>\n</globals>\n',
      'widgets/wd_card/wd_card.xml': `<widget name="wd_card">\n  <view>\n${button('inner')}  </view>\n</widget>\n`,
      'screens/screen_home.xml':
        `<screen name="home">\n  <view>\n${button('start')}${button('back')}${button('spare')}` +
        '    <u8g2gl_hline name="rule" x="0" y="20" width="60" />\n    <wd_card name="card" x="0" y="30" width="60" height="12" />\n' +
        '    <focus_ring>\n      <focus name="start" />\n      <focus name="back" />\n    </focus_ring>\n  </view>\n</screen>\n',
      'screens/screen_menu.xml': `<screen name="menu">\n  <view>\n${button('back')}    <focus_ring>\n      <focus name="back" />\n    </focus_ring>\n  </view>\n</screen>\n`,
      'screens/screen_plain.xml': `<screen name="plain">\n  <view>\n${button('alone')}  </view>\n</screen>\n`,
    });

    it.each([
      ['a misspelling', { focus: 'strat' }, "Unknown element 'strat'. Did you mean: start? The focus ring of the project has: start, back."],
      ['a misspelling on one screen', { focus: 'bck', screen: 'menu' }, "Unknown element 'bck'. Did you mean: back? The focus ring of screen 'menu' has: back."],
      ['one that is on another screen', { focus: 'start', screen: 'menu' }, "Screen 'menu' has no element 'start'. It is in the focus ring of: home."],
      ['one not in the ring', { focus: 'spare' }, `'spare' is not in the focus ring of screen 'home', so it never has the focus. Add it to the <focus_ring>, with <focus name="spare" />.`],
      ['one on a screen with no ring', { focus: 'alone' }, `'alone' is not in the focus ring of screen 'plain', so it never has the focus. Add a <focus_ring> to its <view>, with <focus name="alone" />.`],
      ['anything on a screen with no ring', { focus: 'start2', screen: 'plain' }, "Nothing can have the focus, because screen 'plain' has no focus ring. Add a <focus_ring> to a screen's <view>, listing the elements the buttons move through."],
      ['a shape', { focus: 'rule' }, "'rule' on screen 'home' is a <u8g2gl_hline>, a shape, which cannot have the focus."],
      ['one inside a widget', { focus: 'inner' }, "'inner' is inside the widget 'card' on screen 'home'. A focus ring holds only elements written in the screen, so give the focus to 'card', with a focus_style that has a border."],
    ])('refuses %s', async (_what, args, message) => {
      expect(await refusal(root, args)).toMatchObject({ code: 1, err: `Error: ${message}` });
      const { code, out } = await refusal(root, args, true);
      expect(code).toBe(1);
      expect(JSON.parse(out)).toMatchObject({ screens: [], errors: 1, diagnostics: [{ code: 'U8G2GL_CANNOT_FOCUS', message }] });
    });

    it('refuses a name several screens have, as a usage error, and one screen settles it', async () => {
      expect(await refusal(root, { focus: 'back' })).toMatchObject({ code: 2, err: "Error: The focus ring of 2 screens has 'back': home, menu. Add --screen <name> to say which to draw." });
      // As far as the module, which is not there: the screen was found, and it is one, so one file will do.
      expect((await refusal(root, { focus: 'back', screen: 'menu', out: 'one.png' })).err).toMatch(/missing the module/);
      expect((await refusal(root, { focus: 'start', out: 'one.png' })).err).toMatch(/missing the module/);
    });
  });

  it('refuses one file for several screens, as a usage error', async () => {
    const { code, err } = await refusal(project(), { out: 'all.png' });
    expect(code).toBe(2);
    expect(err).toMatch(/the project has 2 screens: home, menu\. Add --screen <name>/);
  });

  it('says what to do when the module that draws is missing', async () => {
    expect(await refusal(project(), {})).toMatchObject({ code: 1, err: expect.stringMatching(/missing the module that draws screens.*npm install u8g2gl/) });
    const { code, out } = await refusal(project(), {}, true);
    expect(code).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ screens: [], errors: 1, warnings: 0, diagnostics: [{ code: 'U8G2GL_BROKEN_INSTALL', message: expect.stringContaining('npm install u8g2gl') }] });
    const checkout = makeTempDir('render-tree');
    expect(() => locateFrameworkWasm({ packageRoot: checkout, sourceTree: checkout })).toThrow(/npm run build:wasm/);
  });
});

describe('the PNG', () => {
  // read
  // A PNG's chunks, by type.
  const read = (png: Buffer): Map<string, Buffer> => {
    const chunks = new Map<string, Buffer>();
    for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) chunks.set(png.toString('latin1', at + 4, at + 8), png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
    return chunks;
  };

  it('is one bit a pixel in the designer’s two colours, scaled with no smoothing', () => {
    const chunks = read(encodePng(FRAME, 3));
    const header = chunks.get('IHDR') as Buffer;
    expect([header.readUInt32BE(0), header.readUInt32BE(4), ...header.subarray(8)]).toEqual([30, 6, 1, 3, 0, 0, 0]);
    expect([...(chunks.get('PLTE') as Buffer)]).toEqual([0x14, 0x14, 0x14, 0xff, 0xd8, 0x4f]);
    const rows = [...inflateSync(chunks.get('IDAT') as Buffer)];
    // Each row: a filter byte of 0, then 30 pixels in four bytes. The first
    // display row lights x 0 to 2, the second x 27 to 29.
    const [top, bottom] = [[0, 0b11100000, 0, 0, 0], [0, 0, 0, 0, 0b00011100]];
    expect(rows).toEqual([...top, ...top, ...top, ...bottom, ...bottom, ...bottom]);
  });

  it('is the same bytes every time, and is known again', () => {
    expect(encodePng(FRAME, 4).equals(encodePng(FRAME, 4))).toBe(true);
    expect(isRenderedPng(encodePng(FRAME, 4))).toBe(true);
    const other = Buffer.from(encodePng(FRAME, 4).toString('latin1').replace('u8g2gl render', 'another thing'), 'latin1');
    expect(isRenderedPng(other)).toBe(false);
    expect(isRenderedPng(encodePng(FRAME, 4).subarray(0, 33))).toBe(false);
    expect(isRenderedPng(new Uint8Array())).toBe(false);
  });
});

describe('where images go', () => {
  const png = encodePng(FRAME, 1);
  // write
  // Plans and writes one image called home.png.
  const write = (folder: string, bytes = png): string => {
    const image = planImage(folder, 'home.png', bytes, folder);
    writeImages(folder, [image]);
    return image.action;
  };

  it('creates the folder, then replaces only an image it made', () => {
    const folder = join(makeTempDir('render-out'), 'a', 'b');
    expect(write(folder)).toBe('created');
    expect(write(folder)).toBe('unchanged');
    expect(write(folder, encodePng(FRAME, 2))).toBe('updated');
    writeFileSync(join(folder, 'home.png'), 'my own picture');
    expect(() => write(folder)).toThrow(/home\.png was not made by 'u8g2gl render', so it is not replaced/);
    expect(readFileSync(join(folder, 'home.png'), 'utf8')).toBe('my own picture');
  });

  it('refuses a folder in a file’s place, and a file in the folder’s', () => {
    const folder = makeTempDir('render-out');
    mkdirSync(join(folder, 'home.png'));
    expect(() => write(folder)).toThrow(/was not made by/);
    writeFileSync(join(folder, 'taken'), '');
    expect(() => write(join(folder, 'taken'))).toThrow(/could not be written/);
  });

  it('never writes through a link, even to an image it made or to nothing', () => {
    const folder = makeTempDir('render-out');
    const outside = join(makeTempDir('render-outside'), 'theirs.png');
    symlinkSync(outside, join(folder, 'home.png'));
    expect(() => write(folder)).toThrow(/the destination is a symlink/);
    expect(existsSync(outside)).toBe(false);
    writeFileSync(outside, png);
    expect(() => write(folder, encodePng(FRAME, 2))).toThrow(/the destination is a symlink/);
    expect(readFileSync(outside).equals(png)).toBe(true);
  });

  it('does not write where a file appeared after the check', () => {
    const folder = makeTempDir('render-out');
    const image = planImage(folder, 'home.png', png, folder);
    writeFileSync(join(folder, 'home.png'), 'just saved');
    expect(() => writeImages(folder, [image])).toThrow(/could not be written/);
    expect(readFileSync(join(folder, 'home.png'), 'utf8')).toBe('just saved');
  });
});
