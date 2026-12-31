/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/align-resize-png.test.ts
 * Purpose: One element lined up with its container or the display, for every
 *          element in the Palette; a resize from the middle, for each way an
 *          element is placed, with Alt coming and going during the drag; and
 *          the picture saved, pixel for pixel the one `u8g2gl render` makes.
 * Description: Screens run through the live pipeline, so rectangles are the
 *              canvas's. The PNGs are read back with Node's zlib.
 */

import { expect, test } from '@playwright/test';
import { inflateSync } from 'node:zlib';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { encodePng } from '../../../cli/src/node/render/png';
import { framePng } from '../../src/canvas/frame-png';
import { alignAvailability, alignEdits, alignLabel, type AlignCommand } from '../../src/editing/align';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { DragEdit, type DragKind } from '../../src/editing/drag-edit';
import { planInsert } from '../../src/editing/insert-element';
import { runTextPipeline, type Rect, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { viewMenu, type PictureSaver } from '../../src/ui/view-menu-items';
import { ViewSettings } from '../../src/canvas/view-settings';
import { FakeModel } from './support/fake-model';

const HOME = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const PROJECT = '<u8g2gl schema="1.0" name="centre" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n';
const GLOBALS = '<globals>\n  <subjects>\n    <int name="level" value="3" />\n  </subjects>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n';
const DISPLAY: Rect = { x: 0, y: 0, width: 128, height: 64 };
const SIX: readonly AlignCommand[] = ['left', 'hcentre', 'right', 'top', 'vcentre', 'bottom'];
const screen = (body: string): string => `<screen name="home">\n  <view>\n    ${body}\n  </view>\n</screen>\n`;
const textsOf = (text: string): Map<string, string> => new Map([['u8g2gl.xml', PROJECT], ['globals.xml', GLOBALS], [HOME, text]]);

/** The live pipeline over one screen. */
function run(text: string): TextPipelineResult {
  return runTextPipeline({ texts: textsOf(text), cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: HOME });
}

// --- One element's alignment ---

/** One command on one element, in what it is in: the text after, and why it stayed. */
function align(text: string, name: string, command: AlignCommand, around: Rect): { after: string; refusals: readonly string[] } {
  const result = run(text);
  const { edits, refusals } = alignEdits(parseCst(text, HOME).cst, [name], result.bounds, result.placements, command, around);
  return { after: applyEdits(text, edits), refusals };
}

/** Whether a rectangle is where a command puts it; a centre is to the nearest pixel. */
function isAligned(rect: Rect, command: AlignCommand, around: Rect): boolean {
  if (command === 'left') return rect.x === around.x;
  if (command === 'top') return rect.y === around.y;
  if (command === 'right') return rect.x + rect.width === around.x + around.width;
  if (command === 'bottom') return rect.y + rect.height === around.y + around.height;
  const [middle, target] =
    command === 'hcentre' ? [rect.x + rect.width / 2, around.x + around.width / 2] : [rect.y + rect.height / 2, around.y + around.height / 2];
  return Math.abs(middle - target) <= 0.5;
}

test('each of the six buttons lines up one element of every kind in the Palette with the display', () => {
  const empty = screen('<u8g2gl_box name="other" x="60" y="30" width="4" height="4" />');
  const base = run(empty);
  const tried: string[] = [];
  for (const tag of base.model.manifests.tags) {
    const plan = planInsert({ tag, file: HOME, x: 37, y: 11, texts: textsOf(empty), base, assets: NO_ASSETS });
    if (plan.kind === 'refused') continue;
    const text = applyEdits(empty, plan.edits);
    const before = run(text);
    if (before.errors > 0 || !before.bounds.has(plan.name)) continue;
    for (const command of SIX) {
      const { after, refusals } = align(text, plan.name, command, DISPLAY);
      expect(refusals, `${tag} ${command}`).toEqual([]);
      const rect = run(after).bounds.get(plan.name)!;
      expect(isAligned(rect, command, DISPLAY), `${tag} ${command}: ${JSON.stringify(rect)}`).toBe(true);
    }
    tried.push(tag);
  }
  expect(tried.length).toBeGreaterThan(15);
});

test('an element in a container lines up with the container, whose own place it is written from', () => {
  const text = screen('<u8g2gl_obj name="g" x="20" y="10" width="40" height="30"><u8g2gl_box name="b" x="5" y="5" width="10" height="10" /></u8g2gl_obj>');
  const around = run(text).bounds.get('g')!;
  const written = (command: AlignCommand): string => /name="b" (x="\d+" y="\d+")/.exec(align(text, 'b', command, around).after)![1]!;
  expect(SIX.map(written)).toEqual(['x="0" y="5"', 'x="15" y="5"', 'x="30" y="5"', 'x="5" y="0"', 'x="5" y="10"', 'x="5" y="20"']);
});

test('one element that cannot move says why; in place already, it writes nothing', () => {
  const bound = screen('<u8g2gl_box name="b" x="9" y="0" bind_x="level" width="10" height="10" />');
  const refused = align(bound, 'b', 'left', DISPLAY);
  expect(refused.after).toBe(bound);
  expect(refused.refusals.join()).toContain('x is bound to `level`');
  expect(align(bound, 'b', 'top', DISPLAY)).toEqual({ after: bound, refusals: [] });
});

test('one element has the six buttons and not the two that distribute, and their labels say what it lines up with', () => {
  const text = screen('<u8g2gl_box name="b" x="9" y="0" width="10" height="10" />');
  const { bounds, placements } = run(text);
  const cst = parseCst(text, HOME).cst;
  expect([...alignAvailability(cst, ['b'], bounds, placements, DISPLAY)].sort()).toEqual([...SIX].sort());
  expect(alignAvailability(cst, ['b'], bounds, placements)).toEqual([]);
  expect(alignLabel('left', "'g'")).toBe("Align to the left edge of 'g'");
  expect(alignLabel('left', undefined)).toBe('Align left edges');
});

// --- Resize from the middle ---

const RIGHT = { horizontal: 'end', vertical: undefined } as const;
const LEFT = { horizontal: 'start', vertical: undefined } as const;
const BOTTOM = { horizontal: undefined, vertical: 'end' } as const;
const BOTTOM_RIGHT = { horizontal: 'end', vertical: 'end' } as const;

/** A drag over a screen of one element, whose name is `e`. */
function drag(element: string, kind: DragKind): { model: FakeModel; gesture: DragEdit; line: () => string } {
  const text = screen(element);
  const result = run(text);
  const model = new FakeModel(text);
  const gesture = new DragEdit(new CanvasEditor(() => model), { file: HOME, names: ['e'], bounds: result.bounds, placements: result.placements, display: DISPLAY }, kind);
  return { model, gesture, line: () => model.text.split('\n')[2]!.trim() };
}
const resize = (handle: Extract<DragKind, { kind: 'resize' }>['handle']): DragKind => ({ kind: 'resize', name: 'e', handle });

test('with Alt both edges move, for each way a box is placed', () => {
  const cases: readonly (readonly [string, DragKind, number, number, string])[] = [
    ['x="50" y="23" width="21" height="11"', resize(BOTTOM_RIGHT), 3, 2, 'x="47" y="21" width="27" height="15"'],
    ['x="50" y="23" width="21" height="11"', resize(LEFT), -3, 0, 'x="47" y="23" width="27" height="11"'],
    ['right="50" y="23" width="21" height="11"', resize(RIGHT), 3, 0, 'right="47" y="23" width="27" height="11"'],
    ['x="50" right="47" y="23" height="11"', resize(RIGHT), 3, 0, 'x="47" right="44" y="23" height="11"'],
    // Centred by its attribute: the size alone.
    ['hcenter="true" y="23" width="21" height="11"', resize(RIGHT), 3, 0, 'hcenter="true" y="23" width="27" height="11"'],
  ];
  for (const [before, kind, dx, dy, after] of cases) {
    const { gesture, line } = drag(`<u8g2gl_box name="e" ${before} />`, kind);
    expect(gesture.to(dx, dy, 100, false, true).refusals, before).toEqual([]);
    expect(line(), before).toBe(`<u8g2gl_box name="e" ${after} />`);
  }
});

test('it stops at a pixel or two of size, and with Shift keeps the ratio', () => {
  const small = drag('<u8g2gl_box name="e" x="50" y="23" width="20" height="11" />', resize(BOTTOM_RIGHT));
  small.gesture.to(-90, -90, 100, false, true);
  expect(small.line()).toBe('<u8g2gl_box name="e" x="59" y="28" width="2" height="1" />');
  const ratio = drag('<u8g2gl_box name="e" x="50" y="23" width="20" height="10" />', resize(RIGHT));
  ratio.gesture.to(4, 0, 100, true, true);
  expect(ratio.line()).toBe('<u8g2gl_box name="e" x="46" y="21" width="28" height="14" />');
});

test('Alt pressed and let go during a drag changes it at once, both ways, as one undo stop', () => {
  for (const element of [
    '<u8g2gl_box name="e" x="50" y="23" width="21" height="11" />',
    '<u8g2gl_circle name="e" x="60" y="30" radius="10" />',
    '<u8g2gl_triangle name="e" x0="40" y0="20" x1="60" y1="20" x2="50" y2="40" />',
  ]) {
    const plain = drag(element, resize(RIGHT));
    plain.gesture.to(4, 0, 100, false);
    const centred = drag(element, resize(RIGHT));
    centred.gesture.to(4, 0, 100, false, true);
    expect(centred.line()).not.toBe(plain.line());

    const both = drag(element, resize(RIGHT));
    const before = both.model.text;
    both.gesture.to(4, 0, 100, false);
    both.gesture.to(4, 0, 100, false, true);
    expect(both.line()).toBe(centred.line());
    both.gesture.to(4, 0, 100, false, false);
    expect(both.line()).toBe(plain.line());
    both.gesture.to(0, 0, 100, false, true);
    expect(both.line()).toBe(element);
    both.gesture.to(4, 0, 100, false, true);
    both.gesture.end();
    expect(both.model.stopCount).toBe(1);
    both.model.undo();
    expect(both.model.text).toBe(before);
  }
});

test('a circle grows round its centre, a triangle about the middle of its box, and a line from both ends', () => {
  const circle = drag('<u8g2gl_circle name="e" x="60" y="30" radius="10" />', resize(BOTTOM_RIGHT));
  const start = run(circle.model.text).bounds.get('e')!;
  circle.gesture.to(4, 1, 100, false, true);
  expect(circle.line()).toBe('<u8g2gl_circle name="e" x="60" y="30" radius="14" />');
  const end = run(circle.model.text).bounds.get('e')!;
  expect([end.x, end.y, end.width]).toEqual([start.x - 4, start.y - 4, start.width + 8]);

  const triangle = drag('<u8g2gl_triangle name="e" x0="40" y0="20" x1="60" y1="20" x2="50" y2="40" />', resize(BOTTOM));
  triangle.gesture.to(0, 5, 100, false, true);
  expect(triangle.line()).toBe('<u8g2gl_triangle name="e" x0="40" y0="15" x1="60" y1="15" x2="50" y2="45" />');

  const line = drag('<u8g2gl_hline name="e" x="40" y="20" width="21" />', { kind: 'end', name: 'e', end: 'end' });
  line.gesture.to(5, 9, 100, true, true);
  expect(line.line()).toBe('<u8g2gl_hline name="e" x="35" y="20" width="31" />');
});

test('the middle stays put for every element in the Palette that can be resized, with Shift and without', () => {
  const empty = screen('<u8g2gl_box name="other" x="2" y="2" width="4" height="4" />');
  const base = run(empty);
  const tried: string[] = [];
  for (const tag of base.model.manifests.tags) {
    const plan = planInsert({ tag, file: HOME, x: 50, y: 24, texts: textsOf(empty), base, assets: NO_ASSETS });
    if (plan.kind === 'refused') continue;
    const text = applyEdits(empty, plan.edits);
    const before = run(text);
    const from = before.bounds.get(plan.name);
    if (before.errors > 0 || from === undefined) continue;
    for (const shift of [false, true]) {
      const model = new FakeModel(text);
      const start = { file: HOME, names: [plan.name], bounds: before.bounds, placements: before.placements, display: DISPLAY };
      const gesture = new DragEdit(new CanvasEditor(() => model), start, { kind: 'resize', name: plan.name, handle: BOTTOM_RIGHT });
      const { refusals } = gesture.to(4, 4, 100, shift, true);
      if (model.text === text) {
        // Not resizable at all, by Alt or otherwise: it says why.
        expect(refusals.length, tag).toBeGreaterThan(0);
        continue;
      }
      const to = run(model.text).bounds.get(plan.name)!;
      expect([to.x * 2 + to.width, to.y * 2 + to.height], `${tag}${shift ? ' with Shift' : ''}`).toEqual([from.x * 2 + from.width, from.y * 2 + from.height]);
      if (!shift) tried.push(tag);
    }
  }
  expect(tried.length, tried.join()).toBeGreaterThan(10);
});

test('a centred element says to hold Alt, and one whose size is bound or worked out still refuses', () => {
  const plain = drag('<u8g2gl_box name="e" hcenter="true" y="23" width="21" height="11" />', resize(RIGHT));
  expect(plain.gesture.to(3, 0, 100, false).refusals).toEqual(['x is centred by `hcenter="true"`; hold Alt to resize it from its middle']);
  const worked = drag('<u8g2gl_box name="e" hcenter="true" y="23" width="2 * 10" height="11" />', resize(RIGHT));
  expect(worked.gesture.to(3, 0, 100, false).refusals).toEqual(['x is centred by `hcenter="true"`']);
  expect(worked.gesture.to(3, 0, 100, false, true).refusals).toEqual(['width is computed from `2 * 10`']);
  expect(worked.line()).toContain('width="2 * 10"');
});

// --- The picture ---

/** A PNG's chunks by type, with the pixel data decompressed. */
function chunksOf(bytes: Uint8Array): Record<string, string> {
  const file = Buffer.from(bytes);
  const chunks: Record<string, string> = {};
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const data = file.subarray(at + 8, at + 8 + length);
    chunks[type] = (type === 'IDAT' ? inflateSync(data) : data).toString('hex');
    at += length + 12;
  }
  return chunks;
}

test('the picture is the one the command line makes, at each size and at a width that is no whole tile', async () => {
  for (const [width, height] of [[128, 64], [37, 13]] as const) {
    const buffer = Uint8Array.from({ length: Math.ceil(width / 8) * 8 * Math.ceil(height / 8) }, (_, i) => (i * 73 + (i >> 3)) & 0xff);
    for (const scale of [1, 4, 8]) {
      const saved = chunksOf(await framePng({ buffer, width, height }, scale));
      const rendered = chunksOf(encodePng({ buffer, width, height }, scale));
      expect(saved.tEXt).not.toBe(rendered.tEXt);
      expect({ ...saved, tEXt: '' }).toEqual({ ...rendered, tEXt: '' });
    }
  }
});

test('the menu offers three sizes, says when hidden elements are in the picture, and is off with no frame', () => {
  const saved: number[] = [];
  const entry = (picture: Partial<PictureSaver>) =>
    viewMenu(new ViewSettings(), { size: { width: 128, height: 64 }, hiding: false, save: (scale) => saved.push(scale), ...picture }, () => {}).find((item) => item.id === 'png')!;
  const sizes = entry({}).items!;
  expect(sizes.map((item) => item.label)).toEqual(['1× (128 × 64 pixels)', '4× (512 × 256 pixels)', '8× (1024 × 512 pixels)']);
  for (const item of sizes) item.onSelect?.();
  expect(saved).toEqual([1, 4, 8]);
  expect(entry({ hiding: true }).label).toBe('Save as PNG (with hidden elements)');
  expect(entry({ size: undefined })).toMatchObject({ disabled: true });
});
