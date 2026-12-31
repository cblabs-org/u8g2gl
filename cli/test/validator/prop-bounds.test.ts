/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/prop-bounds.test.ts
 * Purpose: Two pieces of `<prop>` vocabulary added for `<u8g2gl_log>`,
 *          each generic ([D-17]): `min` / `max` bound an int prop, and
 *          `fixed_width="true"` asks for a fixed-width font. The parser keeps
 *          them as written; the schema pass holds each declaration to its
 *          type; an instance outside its bounds is `U8G2GL_OUT_OF_BOUNDS`.
 * Description: Parser cases build manifests from XML strings. Validator cases
 *              add one project widget to the `valid` fixture, as
 *              buffer-declaration.test.ts does, and place one instance of it on
 *              the home screen where a case needs an instance.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_FONTS } from '../../src/core/catalogue/font-list.js';
import { fontWidths } from '../../src/core/catalogue/font-widths.js';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import {
  parseGlobalsFile,
  parseProjectFile,
  parseScreenFile,
  parseWidgetManifestFile,
} from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import { propBoundsOf, propBoundsText, type WidgetManifest } from '../../src/core/schema/widget-manifest.js';
import { validate, type ValidateInput } from '../../src/core/validator/index.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';

const validDir = resolve(__dirname, 'fixtures', 'valid');
const read = (relative: string): string => readFileSync(resolve(validDir, relative), 'utf-8');

const FILE = 'widgets/wd_grid/wd_grid.xml';
const SCREEN = 'screens/screen_home.xml';

/** A classed project widget whose `<api>` is `body`. */
function grid(body: string): string {
  return `<widget name="wd_grid" extends="u8g2gl_obj">\n  <api>\n${body}\n  </api>\n</widget>\n`;
}

/** Parses a manifest that must parse cleanly. */
function manifestOf(xml: string): WidgetManifest {
  const result = parseWidgetManifestFile(xml, FILE);
  expect(result.diagnostics).toEqual([]);
  return result.value!;
}

/** The `valid` fixture with `wd_grid` declared, and `instance` added to the home screen. */
function projectWith(xml: string, instance = ''): ValidateInput {
  const screenText = read(SCREEN).replace('</view>', `${instance}\n    </view>`);
  return {
    project: parseProjectFile(read('u8g2gl.xml'), 'u8g2gl.xml').value!,
    globals: parseGlobalsFile(read('globals.xml'), 'globals.xml').value!,
    screens: [parseScreenFile(screenText, SCREEN).value!],
    manifests: buildManifestRegistry({
      framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests,
      project: [
        manifestOf(read('widgets/status_bar/status_bar.xml')),
        manifestOf(read('widgets/wd_badge/wd_badge.xml')),
        manifestOf(xml),
      ],
    }),
    catalogue: CATALOGUE,
  };
}

/** The diagnostics a run reports in `file`. */
function diagnosticsIn(input: ValidateInput, file: string): Diagnostic[] {
  return validate(input).diagnostics.filter((d) => d.file === file);
}

describe('parsing min, max and fixed_width on <prop>', () => {
  it('keeps the bounds as written, and fixed_width as a boolean', () => {
    const [columns, font] = manifestOf(
      grid('    <prop name="columns" type="int" default="8" min="1" max="255" />\n' +
        '    <prop name="font" type="font" fixed_width="true" />'),
    ).api.props;
    expect(columns).toMatchObject({ min: '1', max: '255' });
    expect(font).toMatchObject({ fixedWidth: true });
  });

  it('leaves a prop that writes neither without them', () => {
    const [prop] = manifestOf(grid('    <prop name="columns" type="int" />')).api.props;
    expect(prop).not.toHaveProperty('min');
    expect(prop).not.toHaveProperty('max');
    expect(prop).not.toHaveProperty('fixedWidth');
  });

  it('reads the bounds as numbers and as prose', () => {
    expect(propBoundsOf({ type: 'int', min: '1', max: '255' })).toEqual({ min: 1, max: 255 });
    expect(propBoundsOf({ type: 'int', min: 'x' })).toEqual({});
    expect(propBoundsText({ type: 'int', min: '1', max: '255' })).toBe('1 to 255');
    expect(propBoundsText({ type: 'int', min: '1' })).toBe('at least 1');
    expect(propBoundsText({ type: 'int', max: '9' })).toBe('at most 9');
  });
});

describe('the schema pass holds each declaration to its type', () => {
  const declared = (prop: string): Diagnostic[] => diagnosticsIn(projectWith(grid(`    ${prop}`)), FILE);

  it('accepts bounds on an int prop, either alone or both, and fixed_width on a font prop', () => {
    expect(declared('<prop name="n" type="int" default="4" min="1" max="255" />')).toEqual([]);
    expect(declared('<prop name="n" type="int" min="-3" />')).toEqual([]);
    expect(declared('<prop name="n" type="int" max="9" />')).toEqual([]);
    expect(declared('<prop name="font" type="font" fixed_width="true" />')).toEqual([]);
  });

  it('refuses bounds on a prop that is not an int', () => {
    const [found, ...rest] = declared('<prop name="title" type="string" min="1" />');
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ code: DIAGNOSTIC_CODES.TYPE_MISMATCH, severity: 'error' });
    expect(found?.message).toContain('type="string"');
  });

  it('refuses a bound that is not an integer literal within int32_t', () => {
    expect(declared('<prop name="n" type="int" min="one" />')).toMatchObject([
      { code: DIAGNOSTIC_CODES.TYPE_MISMATCH, offendingText: 'one' },
    ]);
    expect(declared('<prop name="n" type="int" max="4294967296" />')).toMatchObject([
      { code: DIAGNOSTIC_CODES.TYPE_MISMATCH, offendingText: '4294967296' },
    ]);
  });

  it('refuses a lower bound above the upper', () => {
    expect(declared('<prop name="n" type="int" min="9" max="1" />')).toMatchObject([
      { code: DIAGNOSTIC_CODES.OVERCONSTRAINED },
    ]);
  });

  it('refuses a default outside the bounds', () => {
    const [found, ...rest] = declared('<prop name="n" type="int" default="0" min="1" max="255" />');
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ code: DIAGNOSTIC_CODES.OUT_OF_BOUNDS, offendingText: '0' });
    expect(found?.message).toContain('1 to 255');
  });

  it('refuses fixed_width on a prop that is not a font', () => {
    expect(declared('<prop name="n" type="int" fixed_width="true" />')).toMatchObject([
      { code: DIAGNOSTIC_CODES.TYPE_MISMATCH, offendingText: 'fixed_width' },
    ]);
  });
});

describe('an instance outside its prop bounds', () => {
  const XML = grid('    <prop name="columns" type="int" setter="set_columns" default="8" min="1" max="255" />');
  const at = (value: string): Diagnostic[] =>
    diagnosticsIn(
      projectWith(XML, `        <wd_grid name="g" x="0" y="50" width="20" height="10" columns="${value}" />`),
      SCREEN,
    );

  it('accepts each bound itself, and the default', () => {
    expect(at('1')).toEqual([]);
    expect(at('255')).toEqual([]);
    expect(diagnosticsIn(projectWith(XML, '        <wd_grid name="g" x="0" y="50" width="20" height="10" />'), SCREEN)).toEqual([]);
  });

  it('refuses a value below or above, at the attribute', () => {
    for (const value of ['0', '256']) {
      const [found, ...rest] = at(value);
      expect(rest).toEqual([]);
      expect(found).toMatchObject({ code: DIAGNOSTIC_CODES.OUT_OF_BOUNDS, severity: 'error', offendingText: value });
      expect(found?.message).toContain("'columns'");
      expect(found?.message).toContain('1 to 255');
    }
  });

  it('judges a value an expression resolves to', () => {
    expect(at('#layout_width * 2')).toMatchObject([{ code: DIAGNOSTIC_CODES.OUT_OF_BOUNDS, offendingText: '256' }]);
  });
});

describe('fontWidths: a built-in is measured, whatever its name says', () => {
  const fixed = (name: string): boolean | undefined => {
    const widths = fontWidths(name);
    return widths && widths.narrowest === widths.widest;
  };

  it('finds a fixed-width font by its characters', () => {
    for (const name of ['u8g2_font_5x7_mf', 'u8g2_font_6x12_m_symbols', 'u8g2_font_5x7_tf', 'u8g2_font_6x10_tr']) expect(fixed(name), name).toBe(true);
    expect(fixed('u8g2_font_helvB08_tr')).toBe(false);
    expect(fontWidths('u8g2_font_not_there')).toBeUndefined();
  });

  it('never contradicts a name that says fixed-width, so no project gains a warning', () => {
    const named = BUILTIN_FONTS.filter((font) => /_[m8](?:[a-z]|_[a-z0-9]+)$/.test(font.name));
    expect(named.length).toBeGreaterThan(400);
    expect(named.filter((font) => !font.fixedWidth)).toEqual([]);
  });
});
