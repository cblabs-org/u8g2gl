/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/arc-sweep.test.ts
 * Purpose: Pins how the validator judges an arc: by the pixels its sweep draws
 *          (§7.2, ruling 6), so a quarter arc in a panel corner validates and
 *          the same arc one pixel further out does not; and by the sweep's own
 *          rules (check 3d): a literal angle within 0–360, a bound one left to
 *          the runtime, and a literal `arc_width` from 1 to the radius.
 * Description: Each case is one screen on a 128x64 target, checked by the same
 *              `checkProject` the `validate` command runs.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseScreenFile } from '../../src/core/parser/index.js';
import { checkProject, type ProjectModel } from '../../src/core/generator/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

/** The diagnostics `validate` reports for a screen whose view holds `body`. */
function diagnosticsOf(body: string): readonly Diagnostic[] {
  const globals = parseGlobalsFile(
    '<globals>\n    <subjects><int name="angle" value="0" /></subjects>\n    <styles></styles>\n' +
      '    <fonts><builtin name="u8g2_font_6x10_mr" /></fonts>\n</globals>\n',
    'globals.xml',
  );
  const screen = parseScreenFile(`<screen name="home">\n    <view>\n${body}\n    </view>\n</screen>\n`, 'screens/screen_home.xml');
  const model: ProjectModel = {
    project: {
      schema: '0.7',
      name: 'arcs',
      version: '1.0.0',
      targets: [{ name: 'primary', setup: 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C' }],
    },
    globals: globals.value!,
    screens: [screen.value!],
    manifests: frameworkRegistry(),
    catalogue: CATALOGUE,
    loadDiagnostics: [...globals.diagnostics, ...screen.diagnostics],
    hasProjectManifest: true,
  };
  return checkProject(model, 'warning').diagnostics;
}

/** The codes of the error diagnostics only. */
function errorCodes(body: string): string[] {
  return diagnosticsOf(body)
    .filter((diagnostic) => diagnostic.severity === 'error')
    .map((diagnostic) => diagnostic.code);
}

describe('an arc is bounds-checked by what it draws (§7.2, ruling 6)', () => {
  it('a quarter arc at the top-left corner validates, though its whole circle would not', () => {
    expect(diagnosticsOf('<u8g2gl_arc name="q" x="0" y="0" radius="20" start_angle="0" end_angle="90" />')).toEqual([]);
  });

  it('the same quarter 1 px further out does not', () => {
    const diagnostics = diagnosticsOf('<u8g2gl_arc name="q" x="-1" y="0" radius="20" start_angle="0" end_angle="90" />');
    expect(diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(diagnostics[0]?.message).toContain('has x=-1');
  });

  it('a quarter at the bottom-right corner validates, and 1 px further is off the panel', () => {
    const fits = '<u8g2gl_arc name="q" x="127" y="63" radius="20" start_angle="180" end_angle="270" />';
    expect(diagnosticsOf(fits)).toEqual([]);
    const past = diagnosticsOf('<u8g2gl_arc name="q" x="128" y="63" radius="20" start_angle="180" end_angle="270" />');
    expect(past.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OFF_PANEL]);
  });

  it('an arc that reaches past an edge part of the way names how far it reaches', () => {
    // 45 -> 135 is the bottom quarter about straight down: it reaches y + 20,
    // and only x ± 15 or so, so its message must not claim the whole radius.
    const diagnostics = diagnosticsOf('<u8g2gl_arc name="q" x="10" y="30" radius="20" start_angle="45" end_angle="135" />');
    expect(diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(diagnostics[0]?.message).toMatch(/draws to x=-\d+ \(x - \d+ of radius 20, start_angle 45, end_angle 135\)/);
  });

  it('a bound angle is measured as the whole circle', () => {
    const body = '<u8g2gl_arc name="g" x="0" y="0" radius="20" start_angle="0" end_angle="90" bind_end_angle="angle" />';
    expect(errorCodes(body)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS, DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
  });
});

describe('an arc’s sweep (check 3d)', () => {
  it('accepts 0 and 360 as literal angles', () => {
    expect(errorCodes('<u8g2gl_arc name="a" x="30" y="30" radius="20" start_angle="360" end_angle="0" />')).toEqual([]);
  });

  it('refuses a literal angle below 0 or above 360, naming the same direction', () => {
    const below = diagnosticsOf('<u8g2gl_arc name="a" x="30" y="30" radius="20" start_angle="-90" end_angle="90" />');
    expect(below.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(below[0]?.message).toContain('start_angle=-90, outside 0..360');
    expect(below[0]?.message).toContain('Use 270');
    const above = diagnosticsOf('<u8g2gl_arc name="a" x="30" y="30" radius="20" start_angle="0" end_angle="450" />');
    expect(above.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(above[0]?.message).toContain('end_angle=450');
    expect(above[0]?.message).toContain('Use 90');
  });

  it('refuses an arc_width below 1', () => {
    const diagnostics = diagnosticsOf('<u8g2gl_arc name="a" x="30" y="30" radius="20" arc_width="0" />');
    expect(diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(diagnostics[0]?.message).toContain('arc_width=0');
  });

  it('accepts an arc_width equal to the radius and refuses one past it', () => {
    expect(errorCodes('<u8g2gl_arc name="a" x="30" y="30" radius="20" arc_width="20" />')).toEqual([]);
    const diagnostics = diagnosticsOf('<u8g2gl_arc name="a" x="30" y="30" radius="20" arc_width="21" />');
    expect(diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(diagnostics[0]?.message).toContain('thicker than its radius=20');
  });

  it('a radius follows the circle’s rules: negative is refused', () => {
    expect(errorCodes('<u8g2gl_arc name="a" x="30" y="30" radius="-3" />')).toContain(DIAGNOSTIC_CODES.OUT_OF_BOUNDS);
  });
});
