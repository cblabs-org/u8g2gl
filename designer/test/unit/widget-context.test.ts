/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/widget-context.test.ts
 * Purpose: The widget context's rules on text, without a browser (ui_spec
 *          §7.2): the live pipeline shows the
 *          active manifest's widget in its frame, keyed by the names written
 *          in its `<view>`; every lookup by name sees only that `<view>`, so a
 *          `<prop>` of the same name is never touched; *from prop* offers
 *          props of a type the field takes; the frame is per-browser view
 *          state; Run says why when it is off; a drop lands in the manifest.
 * Description: A project whose `wd_meter` is used twice on one screen, and
 *              whose `wd_spare` is used nowhere and has a defect its template
 *              fixes. Its prop `caption` shares its name with its label.
 */

import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { namedElements } from '../../src/documents/element-at';
import { planInsert } from '../../src/editing/insert-element';
import { findElement } from '../../src/editing/placement-rules';
import { attributeEdits } from '../../src/panel/commit-edits';
import { namedCstElements } from '../../src/panel/element-facts';
import { fieldState } from '../../src/panel/field-state';
import { compatibleProps, propReference, type WidgetProp } from '../../src/panel/from-prop';
import type { FieldSpec } from '../../src/panel/panel-layout';
import { runTextPipeline, widgetOfFile, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { usageKey, WidgetFrames, WIDGET_FRAMES_KEY, type FrameChoice } from '../../src/project/widget-frames';
import { runAvailability } from '../../src/test-run/verdict';

const METER = 'widgets/wd_meter/wd_meter.xml';
const SPARE = 'widgets/wd_spare/wd_spare.xml';
const SCREEN = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

const TEXTS: ReadonlyMap<string, string> = new Map([
  [
    'u8g2gl.xml',
    '<u8g2gl schema="1.0" name="widgets" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n',
  ],
  ['globals.xml', '<globals>\n  <subjects>\n    <string name="title" value="Hi" max_len="8" />\n  </subjects>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n'],
  [
    METER,
    [
      '<widget name="wd_meter">',
      '  <api>',
      '    <prop name="caption" type="string" default="Lvl" />',
      '    <prop name="inset" type="int" default="2" />',
      '    <prop name="feed" type="subject" default="title" />',
      '  </api>',
      '  <view>',
      '    <u8g2gl_label name="caption" right="$inset" y="0" width="20" height="10" font="u8g2_font_6x10_mr" text="$caption" />',
      '    <u8g2gl_box name="bar" x="0" y="11" width="#parent_width" height="1" filled="true" />',
      '  </view>',
      '</widget>',
      '',
    ].join('\n'),
  ],
  [
    SPARE,
    '<widget name="wd_spare">\n  <api />\n  <view>\n    <u8g2gl_label name="text" x="0" y="0" width="20" height="10" font="no_such_font" text="x" />\n  </view>\n</widget>\n',
  ],
  [
    SCREEN,
    '<screen name="home">\n  <view>\n    <wd_meter name="wide" x="0" y="0" width="100" height="12" caption="W" />\n    <wd_meter name="narrow" x="0" y="20" width="60" height="16" inset="5" />\n  </view>\n</screen>\n',
  ],
]);

// run
// The live pipeline with the given active file and frame choice.
function run(activeFile: string, choice?: FrameChoice, texts: ReadonlyMap<string, string> = TEXTS): TextPipelineResult {
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile, frameOf: () => choice });
}

test('a widget manifest puts the canvas in widget context, on its first usage, keyed by its <view> names', () => {
  const result = run(METER);
  expect(widgetOfFile(result.model, METER)).toBe('wd_meter');
  expect(result.widget?.tag).toBe('wd_meter');
  expect(result.widget?.usages.map(usageKey)).toEqual(['home/wide', 'home/narrow']);
  expect(result.widget?.usage).toBe('home/wide');
  expect(result.display).toEqual({ width: 100, height: 12 });
  expect(result.screenFile).toBe(METER);
  expect(result.scene).toBeDefined();
  // right="$inset" with inset 2: 100 − 2 − 20.
  expect(result.bounds.get('caption')).toEqual({ x: 78, y: 0, width: 20, height: 10 });
  expect(result.placed.get('caption')).toEqual({ x: 78, y: 0, width: 20, height: 10 });
  expect([...result.bounds.keys()].sort()).toEqual(['bar', 'caption']);
  expect([...result.widget!.values]).toEqual([
    ['caption', 'W'],
    ['inset', '2'],
    ['feed', 'title'],
  ]);
  expect(result.collectionData).toBeUndefined();
});

test('a usage chosen by key, and a free frame with its values over the defaults', () => {
  const narrow = run(METER, { kind: 'usage', key: 'home/narrow' });
  expect(narrow.display).toEqual({ width: 60, height: 16 });
  expect(narrow.bounds.get('caption')?.x).toBe(35);

  const free = run(METER, { kind: 'free', width: 80, height: 14, values: { inset: '10' } });
  expect(free.widget?.usage).toBeUndefined();
  expect(free.display).toEqual({ width: 80, height: 14 });
  expect(free.bounds.get('caption')?.x).toBe(50);
  expect(free.widget?.values.get('caption')).toBe('Lvl');

  // A remembered usage that no longer exists falls back to the first.
  expect(run(METER, { kind: 'usage', key: 'home/gone' }).widget?.usage).toBe('home/wide');
  // A frame past the cap is held to the largest display.
  expect(run(METER, { kind: 'free', width: 999, height: 1, values: {} }).display).toEqual({ width: 128, height: 1 });
});

test('an unused widget opens on the free frame at the frame cap, and its defect is reported once', () => {
  const result = run(SPARE);
  expect(result.widget?.usages).toEqual([]);
  expect(result.widget?.usage).toBeUndefined();
  expect(result.display).toEqual({ width: 128, height: 64 });
  const fonts = result.diagnostics.filter((d) => d.code === 'U8G2GL_UNKNOWN_FONT' && d.file === SPARE);
  expect(fonts).toHaveLength(1);
});

test('a screen tab returns the canvas to its screen', () => {
  const result = run(SCREEN);
  expect(result.widget).toBeUndefined();
  expect(result.screen).toBe('home');
  expect(result.screenFile).toBe(SCREEN);
});

test('every lookup by name sees only the <view>, so the prop named like an element is never touched', () => {
  const text = TEXTS.get(METER)!;
  expect(namedElements(text)?.map((span) => `${span.tag}:${span.name}`)).toEqual(['u8g2gl_label:caption', 'u8g2gl_box:bar']);
  const { cst } = parseCst(text, METER);
  expect(findElement(cst, 'caption')?.name).toBe('u8g2gl_label');
  expect([...namedCstElements(cst).keys()]).toEqual(['caption', 'bar']);
  const edited = applyEdits(text, attributeEdits(text, METER, ['caption'], 'y', '3'));
  expect(edited).toContain('<u8g2gl_label name="caption" right="$inset" y="3"');
  expect(edited).toContain('<prop name="caption" type="string" default="Lvl" />');
});

test('a drop on the widget lands in its <view>, judged against every usage', () => {
  const base = run(METER, { kind: 'free', width: 100, height: 30, values: {} });
  const plan = planInsert({ tag: 'u8g2gl_box', file: METER, x: 2, y: 1, texts: TEXTS, base, assets: NO_ASSETS });
  expect(plan.kind, plan.kind === 'refused' ? plan.reason : '').toBe('insert');
  if (plan.kind !== 'insert') return;
  const after = applyEdits(TEXTS.get(METER)!, plan.edits);
  const view = after.slice(after.indexOf('<view>'), after.indexOf('</view>'));
  expect(view).toContain(`<u8g2gl_box name="${plan.name}" x="2" y="1"`);
  // Low in a tall free frame, but below the 12-pixel usage: refused, saying where.
  const low = planInsert({ tag: 'u8g2gl_box', file: METER, x: 2, y: 15, texts: TEXTS, base, assets: NO_ASSETS });
  expect(low).toMatchObject({ kind: 'refused', reason: expect.stringContaining("in instance 'wide' of <wd_meter>") });
});

/** A field of a type, as panel-layout.ts makes one. */
function field(key: string, type: FieldSpec['type'], options: readonly string[] = []): FieldSpec {
  return { key, kind: 'prop', type, subjectTypes: [], options, default: undefined, required: false, help: undefined, source: 'u8g2gl_label' };
}

const PROPS: readonly WidgetProp[] = [
  { name: 'caption', type: 'string', values: [], value: 'W' },
  { name: 'inset', type: 'int', values: [], value: '2' },
  { name: 'feed', type: 'subject', values: [], value: 'title' },
  { name: 'side', type: 'enum', values: ['left', 'right'], value: 'left' },
  { name: 'odd', type: 'enum', values: ['left', 'diagonal'], value: 'left' },
];

test('from prop offers only props of a type the field takes, and reads a whole $name back', () => {
  expect(compatibleProps(field('x', 'int'), PROPS)).toEqual(['inset']);
  expect(compatibleProps(field('bind_text', 'subject'), PROPS)).toEqual(['feed']);
  expect(compatibleProps(field('text', 'string'), PROPS)).toEqual(['caption']);
  expect(compatibleProps(field('align', 'enum', ['left', 'center', 'right']), PROPS)).toEqual(['side']);
  expect(compatibleProps(field('font', 'font'), PROPS)).toEqual([]);
  expect(propReference('$inset')).toBe('inset');
  expect(propReference('$inset * 2')).toBeUndefined();
  expect(propReference('4')).toBeUndefined();

  const facts = [{ name: 'caption', tag: 'u8g2gl_label', attributes: new Map([['right', '$inset'], ['text', '$caption']]), problems: new Map(), placed: undefined }];
  const text = fieldState(field('text', 'string'), facts, { wellFormed: true, box: undefined, props: PROPS });
  expect(text).toMatchObject({ prop: 'caption', propValue: 'W', propChoices: ['caption'] });
  const onScreen = fieldState(field('text', 'string'), facts, { wellFormed: true, box: undefined });
  expect(onScreen.propChoices).toBeUndefined();
  expect(onScreen.prop).toBeUndefined();
});

test('the frame is remembered per browser and project, and an unreadable choice is forgotten', () => {
  const stored = new Map<string, string>();
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) };
  const frames = new WidgetFrames(storage);
  frames.load('demo');
  frames.choose('wd_meter', { kind: 'free', width: 50, height: 20, values: { caption: 'A' } });
  frames.choose('wd_other', { kind: 'usage', key: 'home/wide' });
  const again = new WidgetFrames(storage);
  again.load('demo');
  expect(again.choiceOf('wd_meter')).toEqual({ kind: 'free', width: 50, height: 20, values: { caption: 'A' } });
  expect(again.choiceOf('wd_other')).toEqual({ kind: 'usage', key: 'home/wide' });

  stored.set(`${WIDGET_FRAMES_KEY}broken`, JSON.stringify({ wd_meter: { kind: 'free', width: 'wide' }, wd_ok: { kind: 'usage', key: 'a/b' } }));
  const broken = new WidgetFrames(storage);
  broken.load('broken');
  expect(broken.choiceOf('wd_meter')).toBeUndefined();
  expect(broken.choiceOf('wd_ok')).toEqual({ kind: 'usage', key: 'a/b' });
  stored.set(`${WIDGET_FRAMES_KEY}garbage`, 'not json');
  const garbage = new WidgetFrames(storage);
  garbage.load('garbage');
  expect(garbage.choices.get().size).toBe(0);
});

test('Run in widget context is refused only with a reason of its own, before anything else', () => {
  const availability = runAvailability({ cannotBuild: 'no-emscripten', wasm: 'none', placeholders: 0, wellFormed: true, live: true, widgetRefusal: 'the gallery has no frame to run' });
  expect(availability).toEqual({ state: 'unavailable', reason: 'the gallery has no frame to run' });
  // Without one, widget context is judged as a screen is.
  expect(runAvailability({ cannotBuild: undefined, wasm: 'current', placeholders: 0, wellFormed: true, live: true })).toEqual({ state: 'ready' });
});
