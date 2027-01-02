/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/panel-layout.test.ts
 * Purpose: The property panel's layout, from manifests alone ([UD-5]): on the
 *          departures project's framework, project and drawing elements, the
 *          geometry is pinned first in pairs, the element's own props follow in
 *          its declaration order, and what it inherits from u8g2gl_obj is
 *          set apart under *From u8g2gl_obj* ([Q-10]) — except on a drawing
 *          element, which inherits nothing ([D-18]). And the facts the fields
 *          read: attributes as written, each diagnostic on its attribute.
 * Description: The fixture project is read from disk and built into a model
 *              with the designer's own `ProjectModelCache`, so the registry is
 *              the one the panel sees.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { parseCst } from '@u8g2gl/core/cst/index.js';
import type { SubjectDecl } from '@u8g2gl/core/schema/globals.js';
import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import { buildManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { ProjectModelCache } from '../../src/project/project-model';
import { fieldState } from '../../src/panel/field-state';
import { panelLayout, sharedLayout, type PanelLayout } from '../../src/panel/panel-layout';
import { ELEMENT_PROBLEMS, elementFacts, namedCstElements } from '../../src/panel/element-facts';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'cli', 'test', 'fixtures', 'departures-project');
const SCREEN = 'screens/screen_departures.xml';

/** Every XML file of the fixture, by project path, skipping generated output. */
function fixtureTexts(): Map<string, string> {
  const texts = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        if (!entry.startsWith('generated')) walk(path);
      } else if (entry.endsWith('.xml')) {
        texts.set(relative(FIXTURE, path).split(sep).join('/'), readFileSync(path, 'utf8'));
      }
    }
  };
  walk(FIXTURE);
  return texts;
}

const MODEL = new ProjectModelCache().build(fixtureTexts());

/** A tag's layout, as section id → its rows' field keys. */
function layoutOf(tag: string): PanelLayout {
  const manifest = MODEL.manifests.get(tag);
  if (manifest === undefined) throw new Error(`no manifest for ${tag}`);
  return panelLayout(manifest);
}

/** The layout as section id → rows of keys, for exact comparison. */
function keys(layout: PanelLayout): Record<string, string[][]> {
  return Object.fromEntries(layout.sections.map((section) => [section.id, section.rows.map((row) => row.map((spec) => spec.key))]));
}

test('a framework widget: geometry pinned first in pairs, its own props in declaration order, the rest From u8g2gl_obj', () => {
  const layout = layoutOf('u8g2gl_label');
  expect(layout.origin).toBe('framework');
  expect(layout.drawing).toBe(false);
  expect(keys(layout)).toEqual({
    // overflow, the box's clip (§11.3), on its own row after the pairs.
    geometry: [['x', 'y'], ['width', 'height'], ['overflow']],
    // Declared order: text, font, align, valign, long_mode...; font and align
    // override u8g2gl_obj's, so they are the label's own. bind_text is
    // redeclared too. The Style field comes first: no manifest declares it.
    element: [['style'], ['text'], ['font'], ['align'], ['valign'], ['long_mode'], ['scroll_px_per_sec'], ['initial_delay_ms'], ['static_dwell_ms'], ['line_spacing'], ['max_lines'], ['rotation'], ['scale'], ['bind_text'], ['bind_text_fmt']],
    inherited: [
      ['hidden'],
      ['disabled'],
      ['draw_color'],
      ['invert'],
      ['padding'],
      ['border'],
      ['radius'],
      ['font_mode'],
      ['bitmap_mode'],
      ['bind_x'],
      ['bind_y'],
      ['bind_width'],
      ['bind_height'],
    ],
  });
  expect(layout.sections.find((s) => s.id === 'inherited')?.title).toBe('From u8g2gl_obj');
});

test('a project widget: its own props first, everything from u8g2gl_obj in the inherited group', () => {
  const layout = layoutOf('wd_service_list');
  expect(layout.origin).toBe('project');
  const sections = keys(layout);
  expect(sections.geometry).toEqual([['x', 'y'], ['width', 'height'], ['overflow']]);
  expect(sections.element).toEqual([['style'], ['font'], ['max_rows'], ['max_cols'], ['max_cell_chars'], ['scroll_dwell_ms'], ['scroll_duration_ms']]);
  // Q-10: a project widget inherits text props it may not draw, shown apart.
  expect(sections.inherited?.flat()).toEqual(expect.arrayContaining(['align', 'font_mode', 'bind_x', 'draw_color']));
  // D-1 WO2b: bind_text is the label's and the button's, so it is not inherited from u8g2gl_obj.
  expect(sections.inherited?.flat()).not.toContain('bind_text');
  expect(sections.inherited?.flat()).not.toContain('font');
  // The author's help, as written ([Q-19]: the panel never endorses it).
  const maxRows = layout.sections.flatMap((s) => s.rows.flat()).find((spec) => spec.key === 'max_rows');
  expect(maxRows).toMatchObject({ type: 'int', default: '16', help: 'Row capacity. Determines allocated RAM.', source: 'wd_service_list' });
});

test('a drawing element: no inherited group, its own props in declaration order', () => {
  const box = layoutOf('u8g2gl_box');
  expect(box.drawing).toBe(true);
  expect(keys(box)).toEqual({
    geometry: [
      ['x', 'y'],
      ['width', 'height'],
    ],
    element: [['filled'], ['radius'], ['draw_color'], ['bind_x'], ['bind_y'], ['bind_width'], ['bind_height']],
  });
  // A line declares none of the geometry props, so it has no geometry section.
  expect(keys(layoutOf('u8g2gl_line'))).toEqual({ element: [['x1'], ['y1'], ['x2'], ['y2'], ['draw_color']] });
});

test('field specs carry what the editors need: enum members, draw colours, a binding’s subject types', () => {
  const fields = new Map(layoutOf('u8g2gl_label').sections.flatMap((s) => s.rows.flat()).map((spec) => [spec.key, spec]));
  expect(fields.get('long_mode')).toMatchObject({ type: 'enum', options: ['clip', 'dots', 'scroll', 'scroll_circular', 'wrap'], default: 'clip' });
  expect(fields.get('valign')).toMatchObject({ type: 'enum', options: ['top', 'center', 'bottom'], default: 'center', source: 'u8g2gl_label' });
  const bar = new Map(layoutOf('u8g2gl_progress_bar').sections.flatMap((s) => s.rows.flat()).map((spec) => [spec.key, spec]));
  expect(bar.get('border')).toMatchObject({ type: 'int', default: '1', source: 'u8g2gl_progress_bar' });
  expect(fields.get('draw_color')).toMatchObject({ type: 'color', options: ['0', '1', 'xor'], source: 'u8g2gl_obj' });
  expect(fields.get('font')).toMatchObject({ type: 'font', required: true, source: 'u8g2gl_label' });
  expect(fields.get('bind_text')).toMatchObject({ kind: 'binding', type: 'subject', subjectTypes: ['string', 'int'] });
  expect(fields.get('bind_x')).toMatchObject({ kind: 'binding', subjectTypes: ['int'], source: 'u8g2gl_obj' });
});

test('a binding’s format has a field of its own after it, offered only while every element shown binds a number', () => {
  for (const tag of ['u8g2gl_label', 'u8g2gl_button', 'u8g2gl_checkbox', 'u8g2gl_radio']) {
    const order = layoutOf(tag).sections.flatMap((s) => s.rows.flat()).map((spec) => spec.key);
    expect(order[order.indexOf('bind_text') + 1], tag).toBe('bind_text_fmt');
  }
  const spec = layoutOf('u8g2gl_label').sections.flatMap((s) => s.rows.flat()).find((field) => field.key === 'bind_text_fmt');
  if (spec === undefined) throw new Error('no bind_text_fmt');
  const subjects = [{ name: 'level', type: 'int' }, { name: 'title', type: 'string' }] as unknown as readonly SubjectDecl[];
  const state = (...labels: readonly string[]): ReturnType<typeof fieldState> => {
    const view = labels.map((attributes, i) => `<u8g2gl_label name="l${i}" ${attributes} />`).join('');
    const facts = elementFacts(parseCst(`<screen name="s"><view>${view}</view></screen>`, 's.xml').cst, labels.map((_, i) => `l${i}`), [], new Map());
    return fieldState(spec, facts, { wellFormed: true, box: undefined, subjects, props: [{ name: 'heading', type: 'subject', values: [], value: 'title' }] });
  };
  expect(state('bind_text="level"')).toMatchObject({ formatted: { name: 'level', type: 'int' } });
  expect(state('bind_text="level"').unused).toBeUndefined();
  // A string is drawn as it is, no binding formats nothing, and a selection needs all of them to.
  for (const labels of [['text="Hi"'], ['bind_text="title"'], ['bind_text="$heading"'], ['bind_text="level"', 'text="Hi"']]) expect(state(...labels).unused, labels.join()).toBe(true);
  // A widget's prop nothing in the frame gives a value may yet be a number.
  expect(state('bind_text="$other"').unused).toBeUndefined();
  // One already written still counts as written, so the panel shows it to be removed.
  expect(state('bind_text="title" bind_text_fmt="%d"')).toMatchObject({ unused: true, written: true });
});

test('an image’s size is its image’s: width and height are read-only once one is chosen, and neither can be bound', () => {
  const specs = layoutOf('u8g2gl_xbm').sections.flatMap((section) => section.rows.flat());
  const byKey = new Map(specs.map((spec) => [spec.key, spec]));
  expect([byKey.has('bind_x'), byKey.has('bind_width'), byKey.has('bind_height')]).toEqual([true, false, false]);
  const disabled = (key: string, src: string): string | undefined => {
    const spec = byKey.get(key);
    if (spec === undefined) throw new Error(`no ${key}`);
    const facts = elementFacts(parseCst(`<screen name="s"><view><u8g2gl_xbm name="a" width="8" height="8" src="${src}" /></view></screen>`, 's.xml').cst, ['a'], [], new Map());
    return fieldState(spec, facts, { wellFormed: true, box: undefined }).disabled;
  };
  expect(disabled('width', 'logo')).toBe('An image is drawn at its own size: choosing the image in src sets width.');
  expect(disabled('x', 'logo')).toBeUndefined();
  // A widget's own prop names the image, so the size may name props too.
  expect(disabled('width', '$icon')).toBeUndefined();
});

test('several elements share only the fields every one has, in the first one’s order', () => {
  const shared = sharedLayout([layoutOf('u8g2gl_label'), layoutOf('u8g2gl_clock')]);
  const all = shared.sections.flatMap((s) => s.rows.flat()).map((spec) => spec.key);
  expect(all).toContain('font');
  expect(all).toContain('x');
  expect(all).not.toContain('text');
  expect(all).not.toContain('format');
  // A label and a box share geometry, the box's radius, which is an int too, and the colour.
  const mixed = sharedLayout([layoutOf('u8g2gl_label'), layoutOf('u8g2gl_box')]);
  expect(keys(mixed)).toEqual({ geometry: [['x', 'y'], ['width', 'height']], inherited: [['draw_color'], ['radius'], ['bind_x'], ['bind_y'], ['bind_width'], ['bind_height']] });
});

test('the facts: attributes as written, by name, and each diagnostic on the attribute it points at', () => {
  const text = fixtureTexts().get(SCREEN) ?? '';
  const { cst } = parseCst(text, SCREEN);
  expect([...namedCstElements(cst).keys()]).toEqual(['plat_box', 'plat_label', 'plat_num', 'header_sep', 'row0', 'message_bar', 'formation', 'services', 'sys_clock']);
  const at = (needle: string): { line: number; column: number } => cst.lines.locate(text.indexOf(needle));
  const diagnostics: Diagnostic[] = [
    { code: 'X', severity: 'error', file: SCREEN, ...at('font="u8g2_font_6x10_mr" max_rows="1"'), message: 'bad font' },
    { code: 'Y', severity: 'warning', file: SCREEN, ...at('<wd_service_list name="row0"'), message: 'about the element' },
    { code: 'Z', severity: 'error', file: 'elsewhere.xml', line: 1, column: 1, message: 'another file' },
  ];
  const [row0] = elementFacts(cst, ['row0'], diagnostics, new Map([['row0', { x: 32, y: 0, width: 224, height: 16 }]]));
  expect(row0?.tag).toBe('wd_service_list');
  expect(row0?.attributes.get('max_rows')).toBe('1');
  expect(row0?.attributes.has('max_cols')).toBe(false);
  expect(row0?.problems.get('font')).toEqual([{ severity: 'error', message: 'bad font' }]);
  expect(row0?.problems.get(ELEMENT_PROBLEMS)).toEqual([{ severity: 'warning', message: 'about the element' }]);
  expect(row0?.placed).toEqual({ x: 32, y: 0, width: 224, height: 16 });
  // A name not in the text is left out, in selection order otherwise.
  expect(elementFacts(cst, ['sys_clock', 'gone', 'plat_box'], [], new Map()).map((f) => f.name)).toEqual(['sys_clock', 'plat_box']);
});

test('a binding overloaded down a chain belongs to the nearest manifest that declared an overload', () => {
  const widget = (name: string, extendsTag: string | undefined, type: string) => ({
    name,
    ...(extendsTag !== undefined ? { extends: extendsTag } : {}),
    api: { props: [], bindings: [{ name: 'bind_t', type, setter: 'bind_t' }], elements: [] },
  });
  const registry = buildManifestRegistry({
    framework: [],
    project: [widget('wd_root', undefined, 'string'), widget('wd_mid', 'wd_root', 'int'), { name: 'wd_leaf', extends: 'wd_mid', api: { props: [], bindings: [], elements: [] } }],
  });
  const leaf = registry.get('wd_leaf');
  if (leaf === undefined) throw new Error('no wd_leaf');
  const spec = panelLayout(leaf).sections.flatMap((s) => s.rows.flat()).find((f) => f.key === 'bind_t');
  expect(spec).toMatchObject({ source: 'wd_mid', subjectTypes: ['string', 'int'] });
});

test('the child events an element fires, read-only, inherited first; a binding’s help is its manifest’s (D-1 WO2b)', () => {
  expect(layoutOf('u8g2gl_clock').events.map((event) => [event.name, event.source])).toEqual([
    ['press', 'u8g2gl_obj'],
    ['long_press', 'u8g2gl_obj'],
    ['focus_gained', 'u8g2gl_obj'],
    ['focus_lost', 'u8g2gl_obj'],
    ['minute_changed', 'u8g2gl_clock'],
    ['time_unknown', 'u8g2gl_clock'],
  ]);
  expect(layoutOf('u8g2gl_clock').events.every((event) => (event.help ?? '') !== '')).toBe(true);
  expect(layoutOf('u8g2gl_box').events).toEqual([]);
  // Several elements share the events they all fire.
  expect(sharedLayout([layoutOf('u8g2gl_label'), layoutOf('u8g2gl_clock')]).events.map((event) => event.name)).toEqual([
    'press',
    'long_press',
    'focus_gained',
    'focus_lost',
  ]);
  // A clock takes no bind_text any more, and its bind_time says what it does.
  const clock = new Map(layoutOf('u8g2gl_clock').sections.flatMap((s) => s.rows.flat()).map((spec) => [spec.key, spec]));
  expect(clock.has('bind_text')).toBe(false);
  expect(clock.get('bind_time')?.help).toMatch(/^Sets the time shown, from a time subject/);
});

test('a property the element does nothing with is marked, unless another selected element uses it', () => {
  const unused = (layout: PanelLayout): string[] =>
    layout.sections.flatMap((section) => section.rows.flat()).filter((spec) => spec.unused === true).map((spec) => spec.key);
  expect(unused(layoutOf('u8g2gl_label'))).toEqual(['padding', 'bitmap_mode']);
  expect(unused(layoutOf('u8g2gl_button'))).toEqual(['valign', 'bitmap_mode']);
  expect(unused(sharedLayout([layoutOf('u8g2gl_label'), layoutOf('u8g2gl_button')]))).toEqual(['bitmap_mode']);
  expect(unused(layoutOf('wd_service_list'))).toEqual([]);
});

test('a property that depends on another is unused until that one has its value, by default or as written', () => {
  const specs = new Map(layoutOf('u8g2gl_chart').sections.flatMap((section) => section.rows.flat()).map((spec) => [spec.key, spec]));
  const offered = (attributes: string): string[] => {
    const facts = elementFacts(parseCst(`<screen name="s"><view><u8g2gl_chart name="a" ${attributes} /></view></screen>`, 's.xml').cst, ['a'], [], new Map());
    return ['min_value', 'smallest_range', 'decimals', 'bar_gap', 'peaks', 'peak_fall_px_per_sec'].filter((key) => {
      const spec = specs.get(key);
      if (spec === undefined) throw new Error(`no ${key}`);
      return fieldState(spec, facts, { wellFormed: true, box: undefined }).unused !== true;
    });
  };
  expect(offered('type="line"')).toEqual(['min_value']);
  expect(offered('type="trace" scale="auto" show_range="true"')).toEqual(['min_value', 'smallest_range', 'decimals']);
  expect(offered('type="bar"')).toEqual(['min_value', 'bar_gap', 'peaks']);
  expect(offered('type="bar" peaks="true"')).toEqual(['min_value', 'bar_gap', 'peaks', 'peak_fall_px_per_sec']);
});

test('glyph and glyphs each name the other', () => {
  const specs = new Map(layoutOf('u8g2gl_glyph').sections.flatMap((section) => section.rows.flat()).map((spec) => [spec.key, spec]));
  expect(specs.get('glyph')?.excludes).toEqual(['glyphs']);
  expect(specs.get('glyphs')?.excludes).toEqual(['glyph']);
});
