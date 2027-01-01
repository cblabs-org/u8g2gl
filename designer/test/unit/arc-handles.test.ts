/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/arc-handles.test.ts
 * Purpose: An arc in the designer (ui_spec §8): the Palette and the
 *          property panel offer it from its manifest alone; its outline is the
 *          drawn extent of its sweep; a box handle resizes it by the
 *          partial-reach rule, with the opposite edge kept on its pixel at
 *          every radius; its two end handles sit on the arc and a drag of one
 *          writes that angle in whole degrees, as one undo stop; a bound or
 *          computed angle refuses its handle with the reason.
 * Description: `DragEdit` end to end over a stand-in Monaco model, with the
 *              placements and boxes the live pipeline gives the canvas. The
 *              expected boxes come from the resolver's port of u8g2_draw_arc,
 *              which `cli/test/resolver/arc-extent.test.ts` checks against
 *              real U8G2.
 */

import { expect, test } from '@playwright/test';
import { parseCst } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { FRAMEWORK_MANIFESTS } from '@u8g2gl/data/manifests.js';
import { buildManifestRegistry, parseFrameworkManifests } from '@u8g2gl/core/manifest/index.js';
import { arcPixelBox } from '@u8g2gl/core/resolver/index.js';
import { arcAngleAt, arcAngleRefusals, arcEndPoints } from '../../src/editing/arc-angles';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { DragEdit, type DragKind } from '../../src/editing/drag-edit';
import { paletteGroups } from '../../src/palette/palette-entries';
import { paletteIcon } from '../../src/palette/palette-icons';
import { panelLayout } from '../../src/panel/panel-layout';
import { handleRefusalReasons } from '../../src/editing/line-ends';
import type { Handle } from '../../src/editing/resize-rules';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { FakeModel } from './support/fake-model';

const SCREEN = 'screens/screen_home.xml';

/** The project around the screen: a 128 × 64 display and one int subject. */
const PROJECT: readonly [string, string][] = [
  [
    'u8g2gl.xml',
    '<u8g2gl schema="1.0" name="arcs" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n',
  ],
  ['globals.xml', '<globals>\n  <subjects>\n    <int name="level" value="135" />\n  </subjects>\n</globals>\n'],
];

/** A box in device pixels, as the canvas draws an outline. */
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// run
// The live pipeline over a screen text: each element's placement and box.
function run(text: string): { placements: ReadonlyMap<string, Placement>; bounds: ReadonlyMap<string, Rect>; display: ReturnType<typeof runTextPipeline>['display'] } {
  const result = runTextPipeline({
    texts: new Map([...PROJECT, [SCREEN, text]]),
    cache: new ProjectModelCache(),
    assets: { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set(), failedImages: new Set() },
    activeFile: SCREEN,
  });
  return { placements: result.placements, bounds: result.bounds, display: result.display };
}

/** A screen of `elements`, where each is drawn, and a drag over it. */
interface Setup {
  readonly model: FakeModel;
  readonly placements: ReadonlyMap<string, Placement>;
  drag(kind: DragKind, name: string): DragEdit;
  /** The box `name` is drawn in now, from the model's current text. */
  box(name: string): Rect | undefined;
}

// setup
// A 128 × 64 screen holding `elements`, with each element's placement and box
// as the live pipeline gives them.
function setup(elements: string): Setup {
  const text = `<screen name="home">\n  <view>\n${elements}\n  </view>\n</screen>\n`;
  const { placements, bounds, display } = run(text);
  const model = new FakeModel(text);
  const editor = new CanvasEditor((file) => (file === SCREEN ? model : undefined));
  return {
    model,
    placements,
    drag: (kind, name) => new DragEdit(editor, { file: SCREEN, names: [name], bounds, placements, display }, kind),
    box: (name) => run(model.text).bounds.get(name),
  };
}

// arc
// One arc element's markup.
function arc(attributes: string): string {
  return `    <u8g2gl_arc name="a" ${attributes} />`;
}

// resize
// One whole resize gesture by `handle`, ended at (dx, dy) device pixels.
function resize(shape: Setup, handle: Handle, dx: number, dy: number): readonly string[] {
  const gesture = shape.drag({ kind: 'resize', name: 'a', handle }, 'a');
  const frame = gesture.to(dx, dy, 4, false);
  gesture.end();
  return frame.refusals;
}

// angleDrag
// One whole drag of an arc's end handle, ended at (dx, dy) device pixels from
// where the handle was.
function angleDrag(shape: Setup, end: 'start' | 'end', dx: number, dy: number): readonly string[] {
  const gesture = shape.drag({ kind: 'angle', name: 'a', end }, 'a');
  const frame = gesture.to(dx, dy, 4, false);
  gesture.end();
  return frame.refusals;
}

const RIGHT = { horizontal: 'end', vertical: undefined } as const;
const LEFT = { horizontal: 'start', vertical: undefined } as const;
const TOP = { horizontal: undefined, vertical: 'start' } as const;
const BOTTOM = { horizontal: undefined, vertical: 'end' } as const;

test('the Palette and the property panel offer an arc from its manifest alone: its name, icon and every field', () => {
  const framework = parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests;
  const registry = buildManifestRegistry({ framework, project: [] });
  const sections = paletteGroups(registry).flatMap((group) => group.sections);
  const section = sections.find((candidate) => candidate.entries.some((entry) => entry.tag === 'u8g2gl_arc'));
  const entry = section?.entries.find((candidate) => candidate.tag === 'u8g2gl_arc');
  expect(section?.category).toBe('Drawing');
  expect(entry).toMatchObject({ tag: 'u8g2gl_arc', label: 'Arc', icon: 'loader-circle' });
  expect(paletteIcon(entry?.icon, section?.category)).toBe('loader-circle');

  const manifest = registry.get('u8g2gl_arc');
  expect(manifest).toBeDefined();
  if (manifest === undefined) return;
  const fields = new Map(panelLayout(manifest).sections.flatMap((s) => s.rows.flat()).map((spec) => [spec.key, spec]));
  expect(fields.get('radius')).toMatchObject({ type: 'int', required: true });
  expect(fields.get('start_angle')).toMatchObject({ type: 'int', default: '0' });
  expect(fields.get('end_angle')).toMatchObject({ type: 'int', default: '360' });
  expect(fields.get('arc_width')).toMatchObject({ type: 'int', default: '1' });
  expect(fields.get('bind_end_angle')).toMatchObject({ kind: 'binding', subjectTypes: ['int'] });
  expect(fields.get('bind_start_angle')).toMatchObject({ kind: 'binding', subjectTypes: ['int'] });
});

test('an arc’s outline is the drawn extent of its sweep, not its whole circle', () => {
  for (const [start, end, width] of [
    [0, 90, 1],
    [135, 45, 3],
    [200, 250, 1],
    [0, 360, 2],
  ] as const) {
    const shape = setup(arc(`x="64" y="32" radius="20" start_angle="${start}" end_angle="${end}" arc_width="${width}"`));
    const pixels = arcPixelBox(20, start, end, width);
    expect(pixels).toBeDefined();
    if (pixels === undefined) continue;
    expect(shape.box('a')).toEqual({ x: 64 + pixels.minX, y: 32 + pixels.minY, width: pixels.maxX - pixels.minX + 1, height: pixels.maxY - pixels.minY + 1 });
  }
});

test('a quarter arc’s box starts at its centre, so the far handle grows the radius by the whole delta', () => {
  const shape = setup(arc('x="40" y="20" radius="10" start_angle="0" end_angle="90"'));
  expect(resize(shape, RIGHT, 5, 0)).toEqual([]);
  // The box reaches 0 before the centre and 10 after: the radius takes all 5, the centre stays.
  expect(shape.model.text).toContain('name="a" x="40" y="20" radius="15"');
  expect(shape.model.stopCount).toBe(1);
  shape.model.undo();
  expect(shape.model.text).toContain('name="a" x="40" y="20" radius="10" start_angle="0"');
});

test('a partial reach shares the delta by the fraction each side reaches, and the opposite edge stays on its pixel', () => {
  // 135 → 45 clockwise sweeps over the top: the box reaches the whole radius
  // above the centre and only part of it below, on both sides.
  for (const [handle, dx, dy, keep] of [
    [BOTTOM, 0, 7, 'top'],
    [BOTTOM, 0, -6, 'top'],
    [TOP, 0, -9, 'bottom'],
    [TOP, 0, 5, 'bottom'],
    [RIGHT, 8, 0, 'left'],
    [LEFT, -4, 0, 'right'],
  ] as const) {
    for (const radius of [12, 20]) {
      const shape = setup(arc(`x="64" y="40" radius="${radius}" start_angle="135" end_angle="45" arc_width="2"`));
      const before = shape.box('a');
      expect(resize(shape, handle, dx, dy)).toEqual([]);
      const after = shape.box('a');
      expect(before).toBeDefined();
      expect(after).toBeDefined();
      if (before === undefined || after === undefined) continue;
      const edge = (rect: Rect): number =>
        keep === 'top' ? rect.y : keep === 'bottom' ? rect.y + rect.height : keep === 'left' ? rect.x : rect.x + rect.width;
      expect(edge(after), `${keep} edge after ${dx},${dy} at radius ${radius}`).toBe(edge(before));
      // The moving edge lands within a pixel of the pointer: the radius is whole.
      const moved = (rect: Rect): number =>
        keep === 'top' ? rect.y + rect.height : keep === 'bottom' ? rect.y : keep === 'left' ? rect.x + rect.width : rect.x;
      expect(Math.abs(moved(after) - (moved(before) + dx + dy))).toBeLessThanOrEqual(1);
    }
  }
});

test('a circle keeps its rule under the partial-reach rule: half the delta, the centre moved with it', () => {
  const shape = setup('    <u8g2gl_circle name="a" x="30" y="30" radius="5" />');
  resize(shape, RIGHT, 4, 0);
  expect(shape.model.text).toContain('name="a" x="32" y="32" radius="7"');
});

test('an arc’s radius stays at least one pixel', () => {
  const shape = setup(arc('x="40" y="20" radius="10" start_angle="0" end_angle="90"'));
  resize(shape, RIGHT, -100, 0);
  expect(shape.model.text).toContain('name="a" x="40" y="20" radius="1"');
});

test('an arc’s end handles sit on the middle of its thickness at each end’s angle, start first', () => {
  const shape = setup(arc('x="64" y="32" radius="20" start_angle="0" end_angle="90" arc_width="3"'));
  // The middle of a 3-pixel ring of radius 20 is radius 19.
  expect(arcEndPoints(shape.placements.get('a'))).toEqual([
    { x: 83, y: 32 },
    { x: 64, y: 51 },
  ]);
  // Unwritten angles are their defaults, 0 → 360: both ends at 3 o'clock.
  const ring = setup(arc('x="64" y="32" radius="20"'));
  expect(arcEndPoints(ring.placements.get('a'))).toEqual([
    { x: 84, y: 32 },
    { x: 84, y: 32 },
  ]);
  // Not an arc: no end handles.
  const circle = setup('    <u8g2gl_circle name="c" x="30" y="30" radius="5" />');
  expect(arcEndPoints(circle.placements.get('c'))).toEqual([]);
});

test('a gauge has the same two handles, on the circle that fits its box, and each drag writes its angle', () => {
  const shape = setup('    <u8g2gl_gauge name="a" x="10" y="8" width="41" height="60" />');
  // Radius 20 about (30, 37), and the default sweep, 135 to 45.
  expect(arcEndPoints(shape.placements.get('a'))).toEqual([
    { x: 16, y: 51 },
    { x: 44, y: 51 },
  ]);
  // To 9 o'clock, 14 up; and to 3 o'clock, which the end writes as 360.
  expect(angleDrag(shape, 'start', -6, -14)).toEqual([]);
  expect(shape.model.text).toContain('start_angle="180"');
  expect(angleDrag(shape, 'end', 6, -14)).toEqual([]);
  expect(shape.model.text).toContain('end_angle="360"');
  expect(shape.model.stopCount).toBe(2);

  const padded = setup('    <u8g2gl_gauge name="a" x="0" y="0" width="41" height="41" padding="5" start_angle="180" end_angle="360" />');
  expect(arcEndPoints(padded.placements.get('a'))).toEqual([
    { x: 5, y: 20 },
    { x: 35, y: 20 },
  ]);
  const tiny = setup('    <u8g2gl_gauge name="a" x="0" y="0" width="2" height="2" />');
  expect(arcEndPoints(tiny.placements.get('a'))).toEqual([]);
});

test('the Palette offers a gauge, and its panel the three styles', () => {
  const registry = buildManifestRegistry({ framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests, project: [] });
  const section = paletteGroups(registry).flatMap((group) => group.sections).find((candidate) => candidate.entries.some((entry) => entry.tag === 'u8g2gl_gauge'));
  expect(section?.category).toBe('Indicators');
  const entry = section?.entries.find((candidate) => candidate.tag === 'u8g2gl_gauge');
  expect(entry).toMatchObject({ label: 'Gauge', icon: 'gauge' });
  expect(paletteIcon(entry?.icon, section?.category)).toBe('gauge');
  const fields = new Map(panelLayout(registry.get('u8g2gl_gauge')!).sections.flatMap((s) => s.rows.flat()).map((spec) => [spec.key, spec]));
  expect(fields.get('gauge_style')).toMatchObject({ type: 'enum', default: 'needle', options: ['needle', 'line', 'arc'] });
  expect(fields.get('start_angle')).toMatchObject({ type: 'int', default: '135' });
  expect(fields.get('track')).toMatchObject({ type: 'bool', default: 'true' });
  expect(fields.get('bind_value')).toMatchObject({ kind: 'binding', subjectTypes: ['int'] });
});

test('the angle a pointer gives follows the arc’s convention: 0 at 3 o’clock, clockwise, whole degrees', () => {
  const centre = { x: 10, y: 10 };
  // The centre pixel's middle is (10.5, 10.5).
  expect(arcAngleAt(centre, { x: 20.5, y: 10.5 }, 'start')).toBe(0);
  expect(arcAngleAt(centre, { x: 10.5, y: 20.5 }, 'start')).toBe(90);
  expect(arcAngleAt(centre, { x: 0.5, y: 10.5 }, 'start')).toBe(180);
  expect(arcAngleAt(centre, { x: 10.5, y: 0.5 }, 'start')).toBe(270);
  expect(arcAngleAt(centre, { x: 20.5, y: 20.5 }, 'start')).toBe(45);
  // The end is written in 1–360, so 3 o'clock is 360 for it.
  expect(arcAngleAt(centre, { x: 20.5, y: 10.5 }, 'end')).toBe(360);
  expect(arcAngleAt(centre, { x: 10.5, y: 10.5 }, 'end')).toBeUndefined();
});

test('dragging the end handle writes the end angle in whole degrees, as one undo stop', () => {
  const shape = setup(arc('x="64" y="32" radius="20" start_angle="0" end_angle="90"'));
  // The end handle is at (64, 52); 20 left and 20 up of it is 9 o'clock.
  expect(angleDrag(shape, 'end', -20, -20)).toEqual([]);
  expect(shape.model.text).toContain('name="a" x="64" y="32" radius="20" start_angle="0" end_angle="180"');
  expect(shape.model.stopCount).toBe(1);
  shape.model.undo();
  expect(shape.model.text).toContain('start_angle="0" end_angle="90"');
});

test('dragging the start handle writes the start angle, and many moves are still one undo stop', () => {
  const shape = setup(arc('x="64" y="32" radius="20" start_angle="0" end_angle="270"'));
  const gesture = shape.drag({ kind: 'angle', name: 'a', end: 'start' }, 'a');
  // The start handle is at (84, 32). Around to 6 o'clock, through 45°.
  gesture.to(0, 10, 4, false);
  gesture.to(-10, 10, 4, false);
  gesture.to(-20, 20, 4, false);
  gesture.end();
  expect(shape.model.text).toContain('start_angle="90" end_angle="270"');
  expect(shape.model.stopCount).toBe(1);
});

test('the end of an arc that starts at 0, dragged to 3 o’clock, is the whole ring, not an empty sweep', () => {
  const shape = setup(arc('x="64" y="32" radius="20" start_angle="0" end_angle="90"'));
  angleDrag(shape, 'end', 20, -20);
  expect(shape.model.text).toContain('start_angle="0" end_angle="360"');
});

test('an unwritten angle is inserted by its drag, and a drag back where it began leaves the text as it was', () => {
  const text = arc('x="64" y="32" radius="20"');
  const shape = setup(text);
  // The end, at its default 360, sits at (84, 32); 20 left and 20 down is 6 o'clock.
  angleDrag(shape, 'end', -20, 20);
  expect(shape.model.text).toContain('end_angle="90"');
  const back = setup(text);
  const gesture = back.drag({ kind: 'angle', name: 'a', end: 'end' }, 'a');
  gesture.to(-20, 20, 4, false);
  gesture.to(0, 0, 4, false);
  gesture.end();
  expect(back.model.text).toContain(text.trim());
});

test('a bound or computed angle refuses its handle with the reason, writes nothing, and the panel says so', () => {
  const bound = setup(arc('x="64" y="32" radius="20" start_angle="0" end_angle="90" bind_end_angle="level"'));
  expect(angleDrag(bound, 'end', -20, -20)).toEqual(['end_angle is bound to `level`']);
  expect(bound.model.text).toContain('end_angle="90" bind_end_angle="level"');
  // The other end still follows.
  expect(angleDrag(bound, 'start', 0, 20)).toEqual([]);
  expect(bound.model.text).toContain('start_angle="45"');

  const computed = setup(arc('x="64" y="32" radius="20" start_angle="10 + 20" end_angle="90"'));
  expect(angleDrag(computed, 'start', 0, 10)).toEqual(['start_angle is computed from `10 + 20`']);
  expect(computed.model.text).toContain('start_angle="10 + 20"');

  const cst = parseCst(bound.model.text, SCREEN).cst;
  expect(arcAngleRefusals(cst, 'a', bound.placements.get('a'))).toEqual(['end_angle is bound to `level`']);
  expect(handleRefusalReasons(cst, 'a', bound.placements.get('a'))).toEqual(['end_angle is bound to `level`']);
  const plain = setup(arc('x="64" y="32" radius="20"'));
  expect(handleRefusalReasons(parseCst(plain.model.text, SCREEN).cst, 'a', plain.placements.get('a'))).toEqual([]);
});
