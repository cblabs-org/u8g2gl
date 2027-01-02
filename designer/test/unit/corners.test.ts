/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/corners.test.ts
 * Purpose: Editing a shape that lists its corners (a polygon): a corner drags
 *          alone, an edge's handle adds one and drags it, the box's handles
 *          scale them all, from a side or from the middle, and a move changes
 *          only x and y; each is one undo stop and keeps the list's spacing.
 *          Also where the edges' handles sit, and what each action of the
 *          property panel's list writes.
 * Description: `DragEdit` end to end over a stand-in Monaco model, with the
 *              placements and boxes the live pipeline gives the canvas.
 */

import { expect, test } from '@playwright/test';
import { parseCst } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { DragEdit, type DragKind } from '../../src/editing/drag-edit';
import { cornerPoints, edgeHandles, editCorners } from '../../src/editing/corners';
import type { Handle } from '../../src/editing/resize-rules';
import { resizeRefusalReasons } from '../../src/editing/shape-resize-rules';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { FakeModel } from './support/fake-model';

const SCREEN = 'screens/screen_home.xml';

/** The project around the screen: a 128 × 64 display and one int subject. */
const PROJECT: readonly [string, string][] = [
  [
    'u8g2gl.xml',
    '<u8g2gl schema="1.1" name="shapes" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n',
  ],
  ['globals.xml', '<globals>\n  <subjects>\n    <int name="level" value="5" />\n  </subjects>\n</globals>\n'],
];

/** A screen of `elements`, where each is drawn, and a drag over it. */
interface Setup {
  readonly model: FakeModel;
  readonly placements: ReadonlyMap<string, Placement>;
  drag(kind: DragKind, name: string): DragEdit;
}

// setup
// A 128 × 64 screen holding `elements`, with each element's placement and box
// as the live pipeline gives them.
function setup(elements: string): Setup {
  const text = `<screen name="home">\n  <view>\n${elements}\n  </view>\n</screen>\n`;
  const result = runTextPipeline({
    texts: new Map([...PROJECT, [SCREEN, text]]),
    cache: new ProjectModelCache(),
    assets: { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set(), failedImages: new Set() },
    activeFile: SCREEN,
  });
  const { placements, bounds } = result;
  const model = new FakeModel(text);
  const editor = new CanvasEditor((file) => (file === SCREEN ? model : undefined));
  return {
    model,
    placements,
    drag: (kind, name) => new DragEdit(editor, { file: SCREEN, names: [name], bounds, placements, display: result.display }, kind),
  };
}

// drag
// One whole gesture on the shape `p`, ended at (dx, dy) device pixels.
function drag(shape: Setup, kind: DragKind, dx: number, dy: number, alt = false): readonly string[] {
  const gesture = shape.drag(kind, 'p');
  // Halfway first, as a hand does: the end must not depend on the way there.
  gesture.to(Math.round(dx / 2), Math.round(dy / 2), 4, false, alt);
  const frame = gesture.to(dx, dy, 4, false, alt);
  gesture.end();
  return frame.refusals;
}

/** What the shape's `points` say now. */
const points = (shape: Setup): string => /points="([^"]*)"/.exec(shape.model.text)?.[1] ?? '';

// A box of 40 by 20 at (10, 10), spelled with a gap in the middle.
const LIST = '0,0 40,0   40,20 0,20';
const BOX = `    <u8g2gl_polygon name="p" x="10" y="10" points="${LIST}" />`;
const BOTTOM_RIGHT: Handle = { horizontal: 'end', vertical: 'end' };
const LEFT: Handle = { horizontal: 'start', vertical: undefined };

test('a polygon’s corners are drawn from its x and y', () => {
  expect(cornerPoints(setup(BOX).placements.get('p'))).toEqual([
    { x: 10, y: 10 },
    { x: 50, y: 10 },
    { x: 50, y: 30 },
    { x: 10, y: 30 },
  ]);
  expect(cornerPoints(undefined)).toEqual([]);
});

test('a corner drags alone, as one undo stop, and the list keeps its spacing', () => {
  const shape = setup(BOX);
  expect(drag(shape, { kind: 'vertex', name: 'p', index: 2 }, 7, 5)).toEqual([]);
  expect(points(shape)).toBe('0,0 40,0   47,25 0,20');
  expect(shape.model.stopCount).toBe(1);
  shape.model.undo();
  expect(points(shape)).toBe(LIST);
});

test('an edge’s handle adds a corner where it is, and drags it, as one undo stop', () => {
  const shape = setup(BOX);
  const [top] = edgeHandles(cornerPoints(shape.placements.get('p')), 4);
  if (top === undefined) throw new Error('the top edge has no handle');
  // The middle of the top is the box's own handle, so this is a third along.
  expect(top).toEqual({ after: 0, x: 23, y: 10 });
  drag(shape, { kind: 'corner', name: 'p', edge: top }, 2, -7);
  expect(points(shape)).toBe('0,0 15,-7 40,0 40,20 0,20');
  expect(shape.model.stopCount).toBe(1);
  shape.model.undo();
  expect(points(shape)).toBe(LIST);
});

test('the last edge’s handle adds its corner at the end', () => {
  const shape = setup(BOX);
  const edge = edgeHandles(cornerPoints(shape.placements.get('p')), 4).find((handle) => handle.after === 3);
  if (edge === undefined) throw new Error('the left edge has no handle');
  drag(shape, { kind: 'corner', name: 'p', edge }, 5, 0);
  expect(points(shape)).toBe('0,0 40,0 40,20 0,20 5,13');
});

test('a box handle scales every corner about the opposite edges, and x and y stay', () => {
  const shape = setup(BOX);
  drag(shape, { kind: 'resize', name: 'p', handle: BOTTOM_RIGHT }, 20, 10);
  expect(points(shape)).toBe('0,0 60,0   60,30 0,30');
  expect(shape.model.text).toContain('x="10" y="10"');
  expect(shape.model.stopCount).toBe(1);
});

test('a list written over several lines comes back on one', () => {
  const shape = setup(BOX.replace(LIST, '0,0 40,0\n    40,20 0,20'));
  drag(shape, { kind: 'vertex', name: 'p', index: 0 }, 1, 2);
  expect(points(shape)).toBe('1,2 40,0 40,20 0,20');
});

test('a left handle keeps the right edge', () => {
  const shape = setup(BOX);
  drag(shape, { kind: 'resize', name: 'p', handle: LEFT }, 11, 0);
  expect(points(shape)).toBe('11,0 40,0   40,20 11,20');
});

test('with Alt a resize is from the middle', () => {
  const shape = setup(BOX);
  drag(shape, { kind: 'resize', name: 'p', handle: BOTTOM_RIGHT }, 5, 3, true);
  expect(points(shape)).toBe('-5,-3 45,-3   45,23 -5,23');
});

test('a move changes x and y and no corner', () => {
  const shape = setup(BOX);
  drag(shape, { kind: 'move' }, 7, 5);
  expect(shape.model.text).toContain('x="17" y="15"');
  expect(points(shape)).toBe(LIST);
});

test('a bound x stops no corner: the corners are the shape’s own', () => {
  const shape = setup(BOX.replace('x="10"', 'x="10" bind_x="level"'));
  expect(resizeRefusalReasons(parseCst(shape.model.text, SCREEN).cst, 'p', shape.placements.get('p'))).toEqual([]);
});

test('a list with a mistake in it has no handles, and nothing is written', () => {
  const shape = setup(BOX.replace('40,20', '40,20.5'));
  expect(cornerPoints(shape.placements.get('p'))).toEqual([]);
});

test('edges too short on the screen have no handle, and nor has a full list', () => {
  const small = [
    { x: 0, y: 0 },
    { x: 30, y: 1 },
    { x: 31, y: 4 },
  ];
  expect(edgeHandles(small, 4).map((handle) => handle.after)).toEqual([0, 2]);
  expect(edgeHandles(small, 12).map((handle) => handle.after)).toEqual([0, 1, 2]);
  const full = Array.from({ length: 64 }, (_, i) => ({ x: i * 20, y: (i % 2) * 20 }));
  expect(edgeHandles(full, 4)).toEqual([]);
  expect(edgeHandles(full.slice(1), 4).length).toBe(63);
});

test('the panel’s actions: add, remove, move and set', () => {
  const list = '0,0 20,0 10,15 2,9';
  expect(editCorners(list, { kind: 'add', after: 0 })).toBe('0,0 10,0 20,0 10,15 2,9');
  // After the last one: between it and the first.
  expect(editCorners(list, { kind: 'add', after: 3 })).toBe('0,0 20,0 10,15 2,9 1,5');
  expect(editCorners(list, { kind: 'remove', index: 1 })).toBe('0,0 10,15 2,9');
  expect(editCorners(list, { kind: 'move', index: 1, by: 1 })).toBe('0,0 10,15 20,0 2,9');
  expect(editCorners(list, { kind: 'set', index: 2, corner: { x: -1, y: 4 } })).toBe('0,0 20,0 -1,4 2,9');
});

test('an action that cannot be done leaves the list as it is', () => {
  const three = '0,0 20,0 10,15';
  expect(editCorners(three, { kind: 'remove', index: 0 })).toBe(three);
  expect(editCorners(three, { kind: 'move', index: 0, by: -1 })).toBe(three);
  expect(editCorners(three, { kind: 'set', index: 3, corner: { x: 0, y: 0 } })).toBe(three);
  const full = Array.from({ length: 64 }, (_, i) => `${i},${i}`).join(' ');
  expect(editCorners(full, { kind: 'add', after: 0 })).toBe(full);
  expect(editCorners('0,0 1', { kind: 'add', after: 0 })).toBe('0,0 1');
});
