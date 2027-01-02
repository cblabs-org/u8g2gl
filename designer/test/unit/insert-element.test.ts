/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/insert-element.test.ts
 * Purpose: What a drop from the Palette writes: one new line in the screen —
 *          a minimal diff — with a generated name, the drop point relative to
 *          its container, a size where the manifest declares one, and the
 *          required props at their defaults or simplest values; endpoints and
 *          radii seeded from the drop point; the container the innermost one
 *          with element children, never a leaf; and a refusal, with the
 *          validator's reason, when the insert would not validate. A label
 *          in a project that declares no font takes the default font and
 *          declares it, rather than being refused. Applied
 *          through the canvas's edit path, it is one undo stop.
 * Description: In-memory projects run through the live pipeline, so the
 *              placements, rectangles and diagnostics the planner reads are
 *              the ones the canvas would have.
 */

import { expect, test } from '@playwright/test';
import { applyEdits } from '@u8g2gl/core/cst/index.js';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { INSERT_ICONS, INSERT_OPTIONS, INSERT_SIZE, planInsert, type InsertPlan } from '../../src/editing/insert-element';
import { runTextPipeline, type CompiledAssets, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { DEFAULT_LABEL_FONT } from '@u8g2gl/core/fonts/index.js';
import { ringMembers, withoutRingMembers } from '../../src/panel/focus-ring';
import { withBuiltinFont } from '../../src/forms/globals-file';
import { FakeModel } from './support/fake-model';

const SCREEN = 'screens/screen_home.xml';
const PROJECT = '<u8g2gl schema="1.0" name="insert" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n';
const GLOBALS = '<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

/** The texts of a project whose screen holds `elements`. */
function project(elements: string, globals = GLOBALS): Map<string, string> {
  return new Map([
    ['u8g2gl.xml', PROJECT],
    ['globals.xml', globals],
    [SCREEN, `<screen name="home">\n  <view>\n${elements}\n  </view>\n</screen>\n`],
  ]);
}

/** Plans dropping `tag` at (x, y) on that project. */
function drop(texts: Map<string, string>, tag: string, x: number, y: number): { plan: InsertPlan; base: TextPipelineResult } {
  const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
  return { plan: planInsert({ tag, file: SCREEN, x, y, texts, base, assets: NO_ASSETS }), base };
}

/** The text after an insert plan, which must be an insert. */
function after(texts: Map<string, string>, plan: InsertPlan): string {
  if (plan.kind !== 'insert') throw new Error(`refused: ${plan.reason}`);
  return applyEdits(texts.get(SCREEN) ?? '', plan.edits);
}

/** The lines `after` has that `before` does not, when every other line is unchanged. */
function addedLines(before: string, afterText: string): string[] {
  const a = before.split('\n');
  // Without the focus ring a control joins, which has tests of its own below.
  const b = afterText.replace(/\n+ *<focus_ring[^]*?<\/focus_ring>/, '').split('\n');
  const added = b.filter((line) => !a.includes(line));
  expect(b.length - a.length).toBe(added.length);
  expect(b.filter((line) => a.includes(line))).toEqual(a);
  return added;
}

const BOX = '    <u8g2gl_box name="box_1" x="0" y="0" width="10" height="10" filled="true" />';

for (const kind of ['checkbox', 'slider', 'spinbox', 'radio', 'selector', 'list', 'chart', 'battery', 'signal', 'page_dots', 'spinner']) {
  test(`an element that a later schema added is not refused for the number that lands with it: ${kind}`, () => {
    const texts = project(BOX);
    const { plan } = drop(texts, `u8g2gl_${kind}`, 30, 20);
    expect(addedLines(texts.get(SCREEN) ?? '', after(texts, plan))[0]).toContain(`<u8g2gl_${kind} name="${kind}_1" x="30" y="20"`);
  });
}

test('a control or a gauge lands big enough to use, with nothing said about its size', () => {
  const texts = project(BOX);
  const sizes: Record<string, string> = { gauge: '40x40', slider: '60x8', spinbox: '60x10', checkbox: '60x10', radio: '60x10', selector: '60x10', list: '60x36' };
  for (const [kind, size] of Object.entries(sizes)) {
    const { plan } = drop(texts, `u8g2gl_${kind}`, 4, 4);
    const landed = after(texts, plan);
    const line = addedLines(texts.get(SCREEN) ?? '', landed)[0] ?? '';
    expect(/ width="(\d+)" height="(\d+)"/.exec(line)?.slice(1).join('x'), kind).toBe(size);
    const files = new Map([...texts, ['u8g2gl.xml', PROJECT.replace('schema="1.0"', 'schema="1.1"')], [SCREEN, landed]]);
    const { diagnostics } = runTextPipeline({ texts: files, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
    expect(diagnostics.filter((found) => /TOO_(WIDE|NARROW|SMALL)/.test(found.code)), kind).toEqual([]);
  }
});

test('a selector and a list start with options to change, and room for them', () => {
  const texts = project(BOX);
  const line = (tag: string): string | undefined => addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, tag, 4, 12).plan))[0];
  expect(line('u8g2gl_selector')).toBe(`    <u8g2gl_selector name="selector_1" x="4" y="12" width="60" height="10" font="u8g2_font_6x10_mr" options="${INSERT_OPTIONS}" />`);
  expect(line('u8g2gl_list')).toBe(`    <u8g2gl_list name="list_1" x="4" y="12" width="60" height="36" font="u8g2_font_6x10_mr" options="${INSERT_OPTIONS}" />`);
});

test('a chart starts as a line, tall enough to read', () => {
  const texts = project(BOX);
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_chart', 4, 12).plan))).toEqual([
    '    <u8g2gl_chart name="chart_1" x="4" y="12" width="60" height="30" type="line" />',
  ]);
});

test('a battery, a signal and a spinner start at the size their manifests give, the signal as a fan', () => {
  const texts = project(BOX);
  const line = (tag: string): string | undefined => addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, tag, 4, 12).plan))[0];
  expect(line('u8g2gl_battery')).toBe('    <u8g2gl_battery name="battery_1" x="4" y="12" width="16" height="9" />');
  expect(line('u8g2gl_signal')).toBe('    <u8g2gl_signal name="signal_1" x="4" y="12" width="16" height="12" type="wifi" />');
  expect(line('u8g2gl_spinner')).toBe('    <u8g2gl_spinner name="spinner_1" x="4" y="12" width="16" height="16" type="dots" />');
});

test('an icon menu starts with icons to change, from a font it declares, and whole on the display wherever it is dropped', () => {
  const texts = project(BOX);
  const { plan } = drop(texts, 'u8g2gl_icon_menu', 30, 20);
  expect(plan).toMatchObject({ kind: 'insert', declareFonts: [INSERT_ICONS.font] });
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, plan))).toEqual([
    `    <u8g2gl_icon_menu name="icon_menu_1" x="0" y="0" width="128" height="64" font="u8g2_font_6x10_mr" options="${INSERT_ICONS.options}" glyphs="${INSERT_ICONS.characters}" icon_font="${INSERT_ICONS.font}" />`,
  ]);
});

test('a label dropped on the screen is one new line: name, drop point, the default width, the first global font and its height', () => {
  const texts = project(BOX);
  const { plan } = drop(texts, 'u8g2gl_label', 30, 20);
  expect(plan.kind).toBe('insert');
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, plan))).toEqual([
    `    <u8g2gl_label name="label_1" x="30" y="20" width="${INSERT_SIZE.width}" height="10" font="u8g2_font_6x10_mr" />`,
  ]);
});

test('an element dropped with a font is as tall as that font; a font of unknown height leaves the insert size', () => {
  const builtin = (name: string): string => `<globals>\n  <fonts>\n    <builtin name="${name}" />\n  </fonts>\n</globals>\n`;
  const heightOf = (texts: Map<string, string>, tag: string, assets: CompiledAssets = NO_ASSETS): string | undefined => {
    const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets, activeFile: SCREEN });
    const line = addedLines(texts.get(SCREEN) ?? '', after(texts, planInsert({ tag, file: SCREEN, x: 30, y: 20, texts, base, assets })))[0];
    return / height="(\d+)"/.exec(line ?? '')?.[1];
  };
  // Shorter and taller than the insert size, and for every element that needs a font.
  expect(heightOf(project(BOX, builtin('u8g2_font_5x7_tr')), 'u8g2gl_label')).toBe('7');
  for (const tag of ['u8g2gl_label', 'u8g2gl_button', 'u8g2gl_clock']) expect(heightOf(project(BOX), tag), tag).toBe('10');
  // No font: the insert size, whatever the project declares.
  expect(heightOf(project(BOX), 'u8g2gl_box')).toBe(String(INSERT_SIZE.height));
  // A <bdf> font's height is its compiled header's, once it is compiled.
  const bdf = project(BOX, '<globals>\n  <fonts>\n    <bdf name="tiny" src="fonts/tiny.bdf" />\n  </fonts>\n</globals>\n');
  const bytes = new Uint8Array(23);
  bytes[10] = 13;
  const compiled = { ...NO_ASSETS, fonts: new Map([['tiny', { bytes }]]) } as unknown as CompiledAssets;
  expect(heightOf(bdf, 'u8g2gl_label', compiled)).toBe('13');
  expect(heightOf(bdf, 'u8g2gl_label')).toBe(String(INSERT_SIZE.height));
});

test('a label dropped into a project that declares no font uses the default font and declares it in globals.xml', () => {
  // globals.xml with no fonts, and no globals.xml at all: the same plan.
  for (const texts of [project(BOX, '<globals>\n</globals>\n'), new Map([...project(BOX)].filter(([path]) => path !== 'globals.xml'))]) {
    const { plan } = drop(texts, 'u8g2gl_label', 30, 20);
    expect(plan, plan.kind === 'refused' ? plan.reason : '').toMatchObject({ kind: 'insert', declareFonts: [DEFAULT_LABEL_FONT] });
    expect(addedLines(texts.get(SCREEN) ?? '', after(texts, plan))).toEqual([
      `    <u8g2gl_label name="label_1" x="30" y="20" width="${INSERT_SIZE.width}" height="10" font="${DEFAULT_LABEL_FONT}" />`,
    ]);
    // Both edits made, the project has no error: the font is declared and used.
    const globals = withBuiltinFont(texts.get('globals.xml'), DEFAULT_LABEL_FONT) ?? '';
    const both = new Map([...texts, ['globals.xml', globals], [SCREEN, after(texts, plan)]]);
    const run = runTextPipeline({ texts: both, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
    expect(run.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  }
  // A project that declares a font uses it and declares nothing.
  const { plan } = drop(project(BOX), 'u8g2gl_label', 30, 20);
  expect(plan).toMatchObject({ kind: 'insert' });
  expect(plan.kind === 'insert' ? plan.declareFonts : 'refused').toEqual([]);
  // An element with no font prop declares nothing, fonts or none.
  const box = drop(project(BOX, '<globals>\n</globals>\n'), 'u8g2gl_box', 30, 20).plan;
  expect(box).toMatchObject({ kind: 'insert' });
  expect(box.kind === 'insert' ? box.declareFonts : 'refused').toEqual([]);
});

test('a drawing element gets its manifest defaults only where required; a second insert of a tag takes the next free name', () => {
  const texts = project(BOX);
  const { plan } = drop(texts, 'u8g2gl_box', 40, 8);
  // box_1 is taken; the box's width and height have no default, so they get the insert size.
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, plan))).toEqual(['    <u8g2gl_box name="box_2" x="40" y="8" width="16" height="8" />']);
});

test('endpoints and radii are seeded from the drop point, spanning the insert size', () => {
  const texts = project(BOX);
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_line', 50, 30).plan))).toEqual([
    '    <u8g2gl_line name="line_1" x1="50" y1="30" x2="65" y2="37" />',
  ]);
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_triangle', 50, 30).plan))).toEqual([
    '    <u8g2gl_triangle name="triangle_1" x0="50" y0="30" x1="65" y1="37" x2="50" y2="37" />',
  ]);
  // A shape that lists its corners starts as a five-sided one, its box at the drop.
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_polygon', 50, 30).plan))).toEqual([
    '    <u8g2gl_polygon name="polygon_1" x="50" y="30" points="8,0 16,6 13,15 3,15 0,6" />',
  ]);
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_circle', 50, 30).plan))).toEqual([
    '    <u8g2gl_circle name="circle_1" x="50" y="30" radius="4" />',
  ]);
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_ellipse', 50, 30).plan))).toEqual([
    '    <u8g2gl_ellipse name="ellipse_1" x="50" y="30" rx="8" ry="4" />',
  ]);
});

test('every insert the planner offers validates: the project after it has no new error', () => {
  for (const tag of ['u8g2gl_label', 'u8g2gl_box', 'u8g2gl_line', 'u8g2gl_pixel', 'u8g2gl_progress_bar', 'u8g2gl_clock', 'u8g2gl_obj']) {
    const texts = project(BOX);
    const { plan } = drop(texts, tag, 60, 30);
    const next = new Map(texts).set(SCREEN, after(texts, plan));
    const result = runTextPipeline({ texts: next, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
    expect(result.diagnostics.filter((d) => d.severity === 'error'), tag).toEqual([]);
  }
});

test('a drop on an element with element children goes into it, relative to its corner; a drop on a leaf goes to the screen', () => {
  const group = [
    '    <u8g2gl_obj name="group" x="40" y="20" width="60" height="30">',
    '      <u8g2gl_box name="inner" x="2" y="2" width="4" height="4" filled="true" />',
    '    </u8g2gl_obj>',
    BOX,
  ].join('\n');
  const texts = project(group);
  // Inside the group: after its last child, at the drop point less the group's corner.
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_box', 50, 30).plan))).toEqual([
    '      <u8g2gl_box name="box_2" x="10" y="10" width="16" height="8" />',
  ]);
  const into = after(texts, drop(texts, 'u8g2gl_box', 50, 30).plan).split('\n');
  expect(into.indexOf('      <u8g2gl_box name="box_2" x="10" y="10" width="16" height="8" />')).toBe(into.indexOf('    </u8g2gl_obj>') - 1);
  // On the leaf box_1, which has no children: the screen, as its last child.
  const onLeaf = after(texts, drop(texts, 'u8g2gl_box', 3, 3).plan).split('\n');
  expect(onLeaf.indexOf('    <u8g2gl_box name="box_2" x="3" y="3" width="16" height="8" />')).toBe(onLeaf.indexOf('  </view>') - 1);
});

test('an insert that would not validate is refused with the validator’s reason, and writes nothing', () => {
  // No image declared: an xbm's required src has nothing to name.
  const { plan } = drop(project(BOX), 'u8g2gl_xbm', 30, 20);
  expect(plan).toEqual({ kind: 'refused', reason: "Missing required attribute 'src' on <u8g2gl_xbm>." });
  // An unknown tag is refused before anything else.
  expect(drop(project(BOX), 'u8g2gl_nothing', 30, 20).plan.kind).toBe('refused');
});

test('an image is inserted at its own size', () => {
  const globals = GLOBALS.replace('</globals>', '  <images>\n    <convert name="logo" src="logo.png" width="24" height="10" />\n  </images>\n</globals>');
  const texts = project(BOX, globals);
  expect(addedLines(texts.get(SCREEN) ?? '', after(texts, drop(texts, 'u8g2gl_xbm', 30, 20).plan))).toEqual([
    '    <u8g2gl_xbm name="xbm_1" x="30" y="20" width="24" height="10" src="logo" />',
  ]);
});

test('a refusal is judged on errors the insert adds, not ones the project already had', () => {
  // The project already has an error elsewhere (an xbm with no src); a label still inserts.
  const broken = `${BOX}\n    <u8g2gl_xbm name="art" x="0" y="20" width="8" height="8" />`;
  expect(drop(project(broken), 'u8g2gl_label', 30, 20).plan.kind).toBe('insert');
});

test('applied through the canvas editor, an insert is one undo stop: one undo restores the text exactly', () => {
  const texts = project(BOX);
  const { plan } = drop(texts, 'u8g2gl_label', 30, 20);
  const model = new FakeModel(texts.get(SCREEN) ?? '');
  const editor = new CanvasEditor(() => model);
  if (plan.kind !== 'insert') throw new Error('refused');
  expect(editor.apply(SCREEN, (text) => (text === plan.text ? plan.edits : []))).toBe(true);
  expect(model.getValue()).toBe(after(texts, plan));
  model.undo();
  expect(model.getValue()).toBe(texts.get(SCREEN));
});

test('a control joins the end of the focus ring, in the one edit; what is no control does not', () => {
  const texts = project('');
  const first = drop(texts, 'u8g2gl_button', 10, 10).plan;
  expect(first.kind === 'insert' ? first.edits.length : 0).toBe(1);
  const once = after(texts, first);
  expect(once).toMatch(/<u8g2gl_button name="button_1"[^]*<focus_ring wrap="true">\n\s*<focus name="button_1" \/>\n\s*<\/focus_ring>/);

  // The next goes before the ring in the view, and last in the ring.
  const second = new Map(texts).set(SCREEN, once);
  const twice = after(second, drop(second, 'u8g2gl_slider', 10, 40).plan);
  expect(twice).toMatch(/name="button_1"[^]*<u8g2gl_slider name="slider_1"[^]*<focus_ring[^]*name="button_1" \/>\n\s*<focus name="slider_1" \/>/);

  const third = new Map(texts).set(SCREEN, twice);
  const label = after(third, drop(third, 'u8g2gl_label', 60, 20).plan);
  expect(label.match(/<focus /g)).toHaveLength(2);
  expect(label.indexOf('<u8g2gl_label')).toBeLessThan(label.indexOf('<focus_ring'));
});

test('an element that goes takes its place in the ring with it, and the ring goes with its last', () => {
  const texts = project('');
  const one = after(texts, drop(texts, 'u8g2gl_button', 10, 10).plan);
  const next = new Map(texts).set(SCREEN, one);
  const two = after(next, drop(next, 'u8g2gl_slider', 10, 40).plan);
  expect(ringMembers(two, SCREEN)).toEqual(['button_1', 'slider_1']);
  expect(ringMembers(withoutRingMembers(two, SCREEN, ['button_1']), SCREEN)).toEqual(['slider_1']);
  expect(withoutRingMembers(two, SCREEN, ['button_1', 'slider_1', 'gone'])).not.toContain('focus_ring');
});
