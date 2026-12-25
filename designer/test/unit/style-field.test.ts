/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/style-field.test.ts
 * Purpose: The property panel's Style field (§10, ui_spec §9.1): which elements
 *          have it (every element the validator accepts `style=` on, so not a
 *          drawing element), what choosing and clearing it writes, a name no
 *          style declares, and a required prop a named style supplies, which
 *          the panel shows as the style's exactly when `validate` accepts the
 *          element without it.
 * Description: On the departures project, given two styles: a global `big`
 *              that sets a font, and `boxed`, which does not. The validator is
 *              the CLI's own `validate`, run on the model the designer builds,
 *              so the panel's rule is checked against it rather than restated.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { validate } from '@u8g2gl/core/validator/index.js';
import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import { styleScope } from '@u8g2gl/core/validator/validate-widget-props.js';
import { ProjectModelCache } from '../../src/project/project-model';
import { panelLayout, sharedLayout, STYLE_FIELD, type FieldSpec, type PanelLayout } from '../../src/panel/panel-layout';
import { attributeEdits } from '../../src/panel/commit-edits';
import { elementFacts, namedCstElements } from '../../src/panel/element-facts';
import { fieldState, sameFieldState } from '../../src/panel/field-state';
import { styleSupplies } from '../../src/panel/style-supply';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'cli', 'test', 'fixtures', 'departures-project');
const SCREEN = 'screens/screen_departures.xml';
const FONT = 'u8g2_font_6x10_mr';
/** plat_label as the fixture writes it, font and all. */
const PLAT_LABEL = '<u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" font="u8g2_font_helvR08_tr"';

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

const BASE = fixtureTexts();
const GLOBALS = (BASE.get('globals.xml') ?? '').replace(
  '</globals>',
  `    <styles>\n        <style name="big" font="${FONT}" />\n        <style name="boxed" border="true" />\n    </styles>\n</globals>`,
);
const SCREEN_TEXT = BASE.get(SCREEN) ?? '';

/** The project with the styles, and plat_label's open tag rewritten as given. */
function project(platLabel: string = PLAT_LABEL): { texts: Map<string, string>; screen: string } {
  const screen = SCREEN_TEXT.replace(PLAT_LABEL, platLabel);
  const texts = new Map(BASE);
  texts.set('globals.xml', GLOBALS);
  texts.set(SCREEN, screen);
  return { texts, screen };
}

const MODEL = new ProjectModelCache().build(project().texts);

/** A tag's layout. */
function layoutOf(tag: string): PanelLayout {
  const manifest = MODEL.manifests.get(tag);
  if (manifest === undefined) throw new Error(`no manifest for ${tag}`);
  return panelLayout(manifest);
}

/** Every field key of a layout, in order. */
const keysOf = (layout: PanelLayout): string[] => layout.sections.flatMap((section) => section.rows.flat()).map((spec) => spec.key);

/** The validator's diagnostics in the screen, for plat_label's open tag rewritten as given. */
function diagnosticsFor(platLabel: string): { diagnostics: Diagnostic[]; screen: string } {
  const { texts, screen } = project(platLabel);
  const model = new ProjectModelCache().build(texts);
  const { diagnostics } = validate({ project: model.project, globals: model.globals, screens: model.screens, manifests: model.manifests, catalogue: [] });
  return { diagnostics: diagnostics.filter((diagnostic) => diagnostic.file === SCREEN), screen };
}

/** plat_label's `font` field state, with what its styles supply, in the screen given. */
function fontField(screen: string, diagnostics: readonly Diagnostic[] = []) {
  const { cst } = parseCst(screen, SCREEN);
  const element = namedCstElements(cst).get('plat_label');
  if (element === undefined) throw new Error('no plat_label');
  const supplies = new Map([['plat_label', styleSupplies(element, styleScope(MODEL.globals, MODEL.screens[0]))]]);
  const spec = layoutOf('u8g2gl_label')
    .sections.flatMap((section) => section.rows.flat())
    .find((candidate): candidate is FieldSpec => candidate.key === 'font');
  if (spec === undefined) throw new Error('no font field');
  return fieldState(spec, elementFacts(cst, ['plat_label'], diagnostics, new Map()), { wellFormed: true, box: undefined, supplies });
}

test('every element with an object has the Style field first in its own section; a drawing element has none', () => {
  // Framework widgets and a project widget: first in Properties.
  for (const tag of ['u8g2gl_label', 'u8g2gl_clock', 'u8g2gl_progress_bar', 'wd_service_list']) {
    const element = layoutOf(tag).sections.find((section) => section.id === 'element');
    expect(element?.rows[0], tag).toEqual([STYLE_FIELD]);
  }
  // Drawing elements: the validator refuses a style there (§13.5).
  for (const tag of ['u8g2gl_box', 'u8g2gl_line']) {
    expect(layoutOf(tag).drawing, tag).toBe(true);
    expect(keysOf(layoutOf(tag)), tag).not.toContain('style');
  }
  // Several elements share it only when each has it.
  expect(keysOf(sharedLayout([layoutOf('u8g2gl_label'), layoutOf('u8g2gl_clock')]))).toContain('style');
  expect(keysOf(sharedLayout([layoutOf('u8g2gl_label'), layoutOf('u8g2gl_box')]))).not.toContain('style');
  // It is typed style, so its choices are the styles in scope, and it is not required.
  expect(STYLE_FIELD).toMatchObject({ key: 'style', kind: 'prop', type: 'style', required: false, default: undefined });
});

test('the validator agrees: style= is accepted on a label and a project widget, refused on a drawing element', () => {
  expect(diagnosticsFor(PLAT_LABEL.replace('<u8g2gl_label name="plat_label"', '<u8g2gl_label name="plat_label" style="boxed"')).diagnostics).toEqual([]);
  const row0 = SCREEN_TEXT.replace('<wd_service_list name="row0"', '<wd_service_list name="row0" style="boxed"');
  const texts = new Map(project().texts);
  texts.set(SCREEN, row0);
  const model = new ProjectModelCache().build(texts);
  expect(validate({ project: model.project, globals: model.globals, screens: model.screens, manifests: model.manifests, catalogue: [] }).diagnostics.filter((d) => d.file === SCREEN)).toEqual([]);
  const box = SCREEN_TEXT.replace(/<u8g2gl_box name="plat_box"/, '<u8g2gl_box name="plat_box" style="boxed"');
  expect(box).not.toBe(SCREEN_TEXT);
  texts.set(SCREEN, box);
  const boxed = new ProjectModelCache().build(texts);
  const refused = validate({ project: boxed.project, globals: boxed.globals, screens: boxed.screens, manifests: boxed.manifests, catalogue: [] }).diagnostics;
  expect(refused.some((d) => d.file === SCREEN && /no object to apply one to/.test(d.message))).toBe(true);
});

test('choosing a style writes style= on the element, one edit; choosing none removes it', () => {
  const written = applyEdits(SCREEN_TEXT, attributeEdits(SCREEN_TEXT, SCREEN, ['plat_label'], 'style', 'big'));
  expect(written).toContain(`${PLAT_LABEL} text="Plat" align="center" style="big" />`);
  const changed = applyEdits(written, attributeEdits(written, SCREEN, ['plat_label'], 'style', 'boxed'));
  expect(changed).toContain('align="center" style="boxed" />');
  const cleared = applyEdits(changed, attributeEdits(changed, SCREEN, ['plat_label'], 'style', undefined));
  expect(cleared).toBe(SCREEN_TEXT);
  // On several elements, one list of edits.
  expect(attributeEdits(SCREEN_TEXT, SCREEN, ['plat_label', 'sys_clock'], 'style', 'boxed')).toHaveLength(2);
});

test('a style no one declares shows as written, with the validator’s problem on the field', () => {
  const { diagnostics, screen } = diagnosticsFor(PLAT_LABEL.replace('<u8g2gl_label name="plat_label"', '<u8g2gl_label name="plat_label" style="bigg"'));
  expect(diagnostics.map((d) => d.message)).toEqual(["Unknown style 'bigg' referenced on <u8g2gl_label>."]);
  const { cst } = parseCst(screen, SCREEN);
  const state = fieldState(STYLE_FIELD, elementFacts(cst, ['plat_label'], diagnostics, new Map()), { wellFormed: true, box: undefined });
  expect(state).toMatchObject({ value: 'bigg', written: true, mixed: false });
  expect(state.problems).toEqual([{ severity: 'error', message: "Unknown style 'bigg' referenced on <u8g2gl_label>." }]);
});

test('a required font a named style supplies is not missing: the field shows it as the style’s, as validate accepts', () => {
  // --- The label with style="big" and no font of its own: valid, and the font is the style's ---
  const styled = PLAT_LABEL.replace('<u8g2gl_label name="plat_label"', '<u8g2gl_label name="plat_label" style="big"').replace(' font="u8g2_font_helvR08_tr"', '');
  const valid = diagnosticsFor(styled);
  expect(valid.diagnostics).toEqual([]);
  const font = fontField(valid.screen);
  expect(font).toMatchObject({ value: undefined, written: false, fromStyle: { style: 'big', value: FONT } });

  // --- Its own font written beside the style: still supplied, so its Reset leaves it valid ---
  const both = diagnosticsFor(PLAT_LABEL.replace('<u8g2gl_label name="plat_label"', '<u8g2gl_label name="plat_label" style="big"'));
  expect(both.diagnostics).toEqual([]);
  expect(fontField(both.screen)).toMatchObject({ written: true, fromStyle: { style: 'big', value: FONT } });

  // --- A style that sets no font, or none at all: missing, as validate says ---
  for (const platLabel of [styled.replace('style="big"', 'style="boxed"'), styled.replace(' style="big"', ''), styled.replace('style="big"', 'style="bigg"')]) {
    const missing = diagnosticsFor(platLabel);
    expect(missing.diagnostics.some((d) => d.message === "Missing required attribute 'font' on <u8g2gl_label>."), platLabel).toBe(true);
    expect(fontField(missing.screen).fromStyle, platLabel).toBeUndefined();
  }

  // --- Only a required prop is marked: an optional one a style sets is left as it was ---
  const { cst } = parseCst(valid.screen, SCREEN);
  const element = namedCstElements(cst).get('plat_label');
  if (element === undefined) throw new Error('no plat_label');
  const supplies = new Map([['plat_label', styleSupplies(element, styleScope(MODEL.globals, MODEL.screens[0]))]]);
  const align = layoutOf('u8g2gl_label').sections.flatMap((s) => s.rows.flat()).find((spec) => spec.key === 'align');
  if (align === undefined) throw new Error('no align field');
  expect(fieldState(align, elementFacts(cst, ['plat_label'], [], new Map()), { wellFormed: true, box: undefined, supplies }).fromStyle).toBeUndefined();

  // --- A change in what the style supplies is a change the field renders ---
  expect(sameFieldState(font, { ...font, fromStyle: { style: 'big', value: 'u8g2_font_helvR08_tr' } })).toBe(false);
  expect(sameFieldState(font, { ...font })).toBe(true);
});

test('an unwritten prop carries the value its style gives, mixed when the selected elements’ styles disagree', () => {
  // --- Step 1: Three labels: two styles that centre and right-align, and one style that says nothing of it ---
  const { cst } = parseCst('<screen name="s">\n  <u8g2gl_label name="a" style="mid" />\n  <u8g2gl_label name="b" style="end" />\n  <u8g2gl_label name="c" />\n  <u8g2gl_label name="d" style="mid" align="left" />\n</screen>\n', 'screens/screen_s.xml');
  const align = layoutOf('u8g2gl_label').sections.flatMap((s) => s.rows.flat()).find((spec) => spec.key === 'align');
  if (align === undefined) throw new Error('no align field');
  const supplies = new Map([
    ['a', new Map([['align', { style: 'mid', value: 'center' }]])],
    ['b', new Map([['align', { style: 'end', value: 'right' }]])],
    ['c', new Map()],
    ['d', new Map([['align', { style: 'mid', value: 'center' }]])],
  ]);
  const inherited = (...names: string[]) => fieldState(align, elementFacts(cst, names, [], new Map()), { wellFormed: true, box: undefined, supplies }).inherited;

  // --- Step 2: The style's value, or mixed; a written value is the element's own ---
  expect(inherited('a')).toEqual({ style: 'mid', value: 'center' });
  expect(inherited('c')).toBeUndefined();
  expect(inherited('d')).toBeUndefined();
  expect(inherited('a', 'b')).toBe('mixed');
  expect(inherited('a', 'c')).toBe('mixed');

  // --- Step 3: A change in it is a change the field renders ---
  const state = fieldState(align, elementFacts(cst, ['a'], [], new Map()), { wellFormed: true, box: undefined, supplies });
  expect(sameFieldState(state, { ...state })).toBe(true);
  expect(sameFieldState(state, { ...state, inherited: { style: 'mid', value: 'right' } })).toBe(false);
  expect(sameFieldState(state, { ...state, inherited: undefined })).toBe(false);
});

test('styles layer in order: the style attribute, then each <style> child, the later one winning', () => {
  const { cst } = parseCst(
    '<screen name="s">\n  <u8g2gl_label name="a" style="big" text="x">\n    <style name="small" />\n  </u8g2gl_label>\n</screen>\n',
    'screens/screen_s.xml',
  );
  const element = namedCstElements(cst).get('a');
  if (element === undefined) throw new Error('no a');
  const scope = new Map([
    ['big', { name: 'big', font: FONT, border: true }],
    ['small', { name: 'small', font: 'u8g2_font_4x6_tr' }],
  ]);
  const supplies = styleSupplies(element, scope);
  expect(supplies.get('font')).toEqual({ style: 'small', value: 'u8g2_font_4x6_tr' });
  expect(supplies.get('border')).toEqual({ style: 'big', value: 'true' });
  // A name the scope does not declare supplies nothing.
  expect(styleSupplies(element, new Map()).size).toBe(0);
});
