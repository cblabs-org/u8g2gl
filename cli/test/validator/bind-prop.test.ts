/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/bind-prop.test.ts
 * Purpose: Pins the rules for `prop=` on a manifest's `<bind>` (§13.1): the
 *          generator writes a layout + C++ widget's bind method and observer
 *          into its generated base, so the manifest must be a hybrid, the prop
 *          its own with a setter, and the subject type the one the prop takes.
 *          Each refusal is reported at the attribute at fault.
 * Description: Parses real XML, so each diagnostic carries a real location, and
 *              runs the whole validator against the bundled framework
 *              manifests. Every manifest here puts its `<bind>` on line 5.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { validate } from '../../src/core/validator/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import type { WidgetManifest } from '../../src/core/schema/widget-manifest.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

const FONT = 'u8g2_font_6x10_mr';

const PROJECT_XML = `<u8g2gl schema="0.7" name="bind_prop" version="1.0.0">
    <targets><target name="primary"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target></targets>
</u8g2gl>
`;

const GLOBALS_XML =
  `<globals>\n    <subjects><int name="n" value="0" /><bool name="b" value="true" /><string name="s" max_len="8" /></subjects>\n` +
  `    <fonts><builtin name="${FONT}" /></fonts>\n</globals>\n`;

const VIEW = `    <view>\n        <u8g2gl_label name="value" x="0" y="0" width="20" height="10" font="${FONT}" text="0" />\n    </view>\n`;

/**
 * A manifest at widgets/wd_h/wd_h.xml: `<widget>` on line 1, `<api>` on 2,
 * two props on 3 and 4, `bind` on 5.
 */
function manifest(bind: string, options: { readonly extendsTag?: string; readonly view?: boolean } = {}): WidgetManifest {
  const extendsAttr = options.extendsTag === undefined ? '' : ` extends="${options.extendsTag}"`;
  const parsed = parseWidgetManifestFile(
    `<widget name="wd_h"${extendsAttr}>\n    <api>\n` +
      '        <prop name="level" type="int" default="0" setter="set_level" />\n' +
      '        <prop name="mode" type="enum" values="a,b" default="a" setter="set_mode" />\n' +
      `        ${bind}\n    </api>\n${options.view === false ? '' : VIEW}</widget>`,
    'widgets/wd_h/wd_h.xml',
  );
  expect(parsed.diagnostics).toEqual([]);
  return parsed.value!;
}

/** Every error `validate` gives for a screen holding one `wd_h` and the manifest given. */
function errors(wd: WidgetManifest, attrs = ''): readonly Diagnostic[] {
  return validate({
    project: parseProjectFile(PROJECT_XML, 'u8g2gl.xml').value!,
    globals: parseGlobalsFile(GLOBALS_XML, 'globals.xml').value!,
    screens: [
      parseScreenFile(
        `<screen name="home">\n    <view>\n        <wd_h name="w" x="0" y="0" width="20" height="10"${attrs} />\n    </view>\n</screen>\n`,
        'screens/screen_home.xml',
      ).value!,
    ],
    manifests: frameworkRegistry([wd]),
    catalogue: CATALOGUE,
  }).diagnostics.filter((d) => d.severity === 'error');
}

/** Where a diagnostic is: file, line, column and the text it underlines. */
const at = (d: Diagnostic | undefined): readonly unknown[] => [d?.file, d?.line, d?.column, d?.offendingText];

describe('prop= on <bind> (§13.1)', () => {
  it('accepts an int and a bool prop binding on a layout + C++ widget, and an instance binding them', () => {
    const wd = parseWidgetManifestFile(
      `<widget name="wd_h" extends="u8g2gl_obj">\n    <api>\n` +
        '        <prop name="level" type="int" default="0" setter="set_level" />\n' +
        '        <prop name="on" type="bool" default="true" setter="set_on" />\n' +
        '        <prop name="caption" type="string" setter="set_caption" />\n' +
        '        <bind name="bind_level" type="int" prop="level" />\n' +
        '        <bind name="bind_on" type="bool" prop="on" />\n' +
        '        <bind name="bind_caption" type="string" prop="caption" />\n' +
        `    </api>\n${VIEW}</widget>`,
      'widgets/wd_h/wd_h.xml',
    ).value!;
    expect(wd.api.bindings.map((b) => [b.name, b.setter, b.prop])).toEqual([
      ['bind_level', 'bind_level', 'level'],
      ['bind_on', 'bind_on', 'on'],
      ['bind_caption', 'bind_caption', 'caption'],
    ]);
    expect(errors(wd, ' bind_level="n" bind_on="b" bind_caption="s"')).toEqual([]);
  });

  it('refuses prop= and setter= on one <bind>, at setter=', () => {
    const found = errors(
      manifest('<bind name="bind_level" type="int" prop="level" setter="bind_level" />', { extendsTag: 'u8g2gl_obj' }),
    );
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OVERCONSTRAINED]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 57, 'setter']);
  });

  it('refuses prop= naming no prop, at prop=, suggesting the closest', () => {
    const found = errors(manifest('<bind name="bind_level" type="int" prop="levle" />', { extendsTag: 'u8g2gl_obj' }));
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.UNKNOWN_PROP]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 50, 'levle']);
    expect(found[0]?.suggestions).toEqual(['level']);
  });

  it('refuses prop= naming a prop with no setter, at prop=', () => {
    const wd = parseWidgetManifestFile(
      `<widget name="wd_h" extends="u8g2gl_obj">\n    <api>\n` +
        '        <prop name="level" type="int" default="0" />\n' +
        '        <prop name="other" type="int" default="0" setter="set_other" />\n' +
        '        <bind name="bind_level" type="int" prop="level" />\n' +
        `    </api>\n${VIEW}</widget>`,
      'widgets/wd_h/wd_h.xml',
    ).value!;
    const found = errors(wd);
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.MISSING_REQUIRED]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 50, 'level']);
    expect(found[0]?.message).toContain('setter="set_level"');
  });

  it('refuses a subject type the prop does not take, at type=', () => {
    const found = errors(manifest('<bind name="bind_level" type="bool" prop="level" />', { extendsTag: 'u8g2gl_obj' }));
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.TYPE_MISMATCH]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 39, 'bool']);
    expect(found[0]?.suggestions).toEqual(['int']);
  });

  it('refuses a prop of a type no subject carries, at prop=', () => {
    const found = errors(manifest('<bind name="bind_mode" type="int" prop="mode" />', { extendsTag: 'u8g2gl_obj' }));
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.TYPE_MISMATCH]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 49, 'mode']);
  });

  it('refuses a binding name its base class already binds, at name=', () => {
    const found = errors(manifest('<bind name="bind_x" type="int" prop="level" />', { extendsTag: 'u8g2gl_obj' }));
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.DUPLICATE_NAME]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 21, 'bind_x']);
  });

  it('refuses prop= on a class with no <view>, saying to write setter=', () => {
    const found = errors(manifest('<bind name="bind_level" type="int" prop="level" />', { extendsTag: 'u8g2gl_obj', view: false }));
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.INAPPLICABLE_BIND_PROP]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 50, 'level']);
    expect(found[0]?.message).toContain('setter=');
  });

  it('refuses prop= on a layout-only widget, saying it has no class', () => {
    const wd = parseWidgetManifestFile(
      `<widget name="wd_h">\n    <api>\n` +
        '        <prop name="level" type="int" default="0" />\n' +
        '        <prop name="other" type="int" default="0" />\n' +
        '        <bind name="bind_level" type="int" prop="level" />\n' +
        `    </api>\n${VIEW}</widget>`,
      'widgets/wd_h/wd_h.xml',
    ).value!;
    const found = errors(wd).filter((d) => d.file === 'widgets/wd_h/wd_h.xml');
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.INAPPLICABLE_BIND_PROP]);
    expect(at(found[0])).toEqual(['widgets/wd_h/wd_h.xml', 5, 50, 'level']);
    expect(found[0]?.message).toContain('no class');
  });
});
