/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/prop-references-outside-views.test.ts
 * Purpose: Pins §8.3's rule that `$name` is valid only inside a widget's
 *          `<view>`, for the values that validated silently before D-1 WO2a:
 *          a string or colour attribute, a binding's format string, a
 *          composite instance's argument and a static child in a screen; and
 *          a string constant, a string subject and a style's text or boolean
 *          property in a declaration. Each is `U8G2GL_UNSUBSTITUTED_PROP`,
 *          once, and the same values inside a `<view>` stay valid.
 * Description: Documents are built from strings and run through the whole
 *              validator, so "once" covers every pass, not just Pass 2.
 */

import { describe, expect, it } from 'vitest';
import {
  parseGlobalsFile,
  parseProjectFile,
  parseScreenFile,
  parseWidgetManifestFile,
  staticChildNamesOf,
} from '../../src/core/parser/index.js';
import { validate, type ValidateInput } from '../../src/core/validator/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import type { WidgetManifest } from '../../src/core/schema/widget-manifest.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

const PROJECT_XML = `<u8g2gl schema="0.7" name="sigils" version="1.0.0">
    <targets>
        <target name="primary" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />
    </targets>
</u8g2gl>
`;

const FONT = 'font="u8g2_font_6x10_mr"';

/** Globals with one int subject and the font, plus `extra` declarations. */
function globalsXml(extra = ''): string {
  return `<globals>
    <subjects><int name="level" value="0" /></subjects>
    ${extra}
    <fonts><builtin name="u8g2_font_6x10_mr" /></fonts>
</globals>
`;
}

/** The project: globals XML, one screen holding `body`, and extra manifests. */
function project(globals: string, body: string, extra: readonly WidgetManifest[] = []): ValidateInput {
  const screen = `<screen name="main">\n    <view>\n${body}\n    </view>\n</screen>\n`;
  return {
    project: parseProjectFile(PROJECT_XML, 'u8g2gl.xml').value!,
    globals: parseGlobalsFile(globals, 'globals.xml').value!,
    screens: [parseScreenFile(screen, 'screens/screen_main.xml', { staticChildren: staticChildNamesOf(extra) }).value!],
    manifests: frameworkRegistry(extra),
    catalogue: CATALOGUE,
  };
}

/** Every diagnostic, as `severity code offendingText file`. */
function summary(input: ValidateInput): string[] {
  return validate(input).diagnostics.map((d: Diagnostic) => `${d.severity} ${d.code} ${d.offendingText ?? ''} ${d.file}`);
}

const TAG = parseWidgetManifestFile(
  `<widget name="wd_tag"><api><prop name="caption" type="string" default="x" /></api>` +
    `<view><u8g2gl_label name="t" x="0" y="0" width="40" height="10" ${FONT} text="$caption" /></view></widget>`,
  'widgets/wd_tag/wd_tag.xml',
).value!;

const METER = parseWidgetManifestFile(
  `<widget name="wd_meter" extends="u8g2gl_obj"><api>` +
    `<element name="tick" access="add_tick"><arg name="at" type="int" /><arg name="label" type="string" max_len="4" /></element>` +
    `</api></widget>`,
  'widgets/wd_meter/wd_meter.xml',
).value!;

describe('a $name outside any <view> (§8.3, D-1 WO2a)', () => {
  it('is an error in a string attribute in a screen, saying where $ is allowed', () => {
    const diagnostics = validate(
      project(globalsXml(), `        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" ${FONT} text="$title" />`),
    ).diagnostics;
    expect(diagnostics.map((d) => `${d.severity} ${d.code} ${d.offendingText}`)).toEqual([
      'error U8G2GL_UNSUBSTITUTED_PROP $title',
    ]);
    expect(diagnostics[0]?.message).toContain("'text' on <u8g2gl_label>");
    expect(diagnostics[0]?.message).toContain("only inside the <view> of a composite that declares it in its <api>");
    expect(diagnostics[0]?.column).toBeGreaterThan(60); // at the attribute
  });

  it('is an error in a format string, beside a valid binding', () => {
    const body = `        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" ${FONT} bind_text="level" bind_text_fmt="%d $unit" />`;
    expect(summary(project(globalsXml(), body))).toEqual(['error U8G2GL_UNSUBSTITUTED_PROP $unit screens/screen_main.xml']);
  });

  it("is an error in a composite instance's argument, and once", () => {
    const body = '        <wd_tag name="g" x="0" y="0" width="40" height="10" caption="$cap" />';
    expect(summary(project(globalsXml(), body, [TAG]))).toEqual(['error U8G2GL_UNSUBSTITUTED_PROP $cap screens/screen_main.xml']);
  });

  it("is an error in a static child's string argument", () => {
    const body = '        <wd_meter name="m" x="0" y="0" width="40" height="20"><tick at="0" label="$lbl" /></wd_meter>';
    expect(summary(project(globalsXml(), body, [METER]))).toEqual(['error U8G2GL_UNSUBSTITUTED_PROP $lbl screens/screen_main.xml']);
  });

  it("is said once of a static child's int argument, which its own check already refuses", () => {
    const body = '        <wd_meter name="m" x="0" y="0" width="40" height="20"><tick at="$a" label="x" /></wd_meter>';
    expect(summary(project(globalsXml(), body, [METER])).filter((line) => line.includes('$a'))).toHaveLength(1);
  });

  it('is an error in a string constant, a string subject and a style property', () => {
    const globals = globalsXml(
      '<consts><string name="title" value="$t" /></consts>' +
        '<styles><style name="s" invert="$inv" align="$al" /></styles>',
    ).replace('<int name="level" value="0" />', '<int name="level" value="0" /><string name="msg" value="$m" max_len="8" />');
    expect(summary(project(globals, '')).sort()).toEqual(
      [
        'error U8G2GL_UNSUBSTITUTED_PROP $t globals.xml',
        'error U8G2GL_UNSUBSTITUTED_PROP $m globals.xml',
        'error U8G2GL_UNSUBSTITUTED_PROP $inv globals.xml',
        'error U8G2GL_UNSUBSTITUTED_PROP $al globals.xml',
      ].sort(),
    );
  });

  it('says nothing of a $ that is not a reference, or of the same values inside a <view>', () => {
    const body = [
      `        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" ${FONT} text="Price $5" />`,
      '        <wd_tag name="g" x="0" y="12" width="40" height="10" caption="fine" />',
    ].join('\n');
    expect(summary(project(globalsXml(), body, [TAG]))).toEqual([]);
  });
});
