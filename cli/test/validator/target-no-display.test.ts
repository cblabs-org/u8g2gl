/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/target-no-display.test.ts
 * Purpose: Holds the rule that a `<target>` may have no display yet (§5.1):
 *          the parser keeps the project, `validate` warns with
 *          U8G2GL_TARGET_NO_DISPLAY and checks no geometry, and `generate`
 *          refuses the target it builds with the same code at the same place.
 *          And that a target *with* a display is reported exactly as before.
 * Description: Projects parsed from text, checked through `checkProject` and
 *              built through `generate`, as the CLI and designer reach them.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile } from '../../src/core/parser/index.js';
import { checkProject, generate, type ProjectModel } from '../../src/core/generator/index.js';
import { findOrientedDisplay, findTargetDisplay } from '../../src/core/resolver/index.js';
import { previewFrameCap } from '../../src/core/preview/widget-preview.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const MESSAGE = "Target 'main' has no display yet: choose one in the designer's display picker, or write <display setup=\"U8G2_…\" /> inside the <target>.";

// projectXml
// A u8g2gl.xml whose targets are the given lines.
function projectXml(targets: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<u8g2gl schema="1.0" name="p" version="0.1.0">
    <targets>
${targets}
    </targets>
</u8g2gl>
`;
}

// model
// The project model the loader would build: one screen holding `label`.
function model(xml: string, label = '<u8g2gl_label name="title" x="0" y="0" width="64" height="12" font="u8g2_font_6x10_tr" text="Hi" />'): ProjectModel {
  const project = parseProjectFile(xml, 'u8g2gl.xml');
  const screen = parseScreenFile(`<screen name="main">\n    <view>\n        ${label}\n    </view>\n</screen>\n`, 'screens/screen_main.xml');
  return {
    project: project.value!,
    globals: parseGlobalsFile('<globals><fonts><builtin name="u8g2_font_6x10_tr" /></fonts></globals>\n', 'globals.xml').value!,
    screens: [screen.value!],
    manifests: frameworkRegistry(),
    catalogue: CATALOGUE,
    loadDiagnostics: [...project.diagnostics, ...screen.diagnostics],
    hasProjectManifest: true,
  };
}

// summary
// Each diagnostic as code, severity and position, for exact comparison.
function summary(diagnostics: readonly Diagnostic[]): readonly { code: string; severity: string; line: number; column: number }[] {
  return diagnostics.map(({ code, severity, line, column }) => ({ code, severity, line, column }));
}

describe('a <target> with no display yet (§5.1)', () => {
  it('parses: the project is kept, its setup empty, and the parser reports nothing', () => {
    for (const target of ['        <target name="main" />', '        <target name="main">\n            <display rotation="R1" />\n        </target>']) {
      const parsed = parseProjectFile(projectXml(target), 'u8g2gl.xml');
      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.value?.targets.map((t) => ({ name: t.name, setup: t.setup }))).toEqual([{ name: 'main', setup: '' }]);
    }
  });

  it('validates with exactly one warning, U8G2GL_TARGET_NO_DISPLAY at the target, and no geometry check', () => {
    const wide = '<u8g2gl_label name="title" x="0" y="0" width="4000" height="12" font="u8g2_font_6x10_tr" text="Hi" />';
    const checked = checkProject(model(projectXml('        <target name="main" />'), wide), 'warning');
    expect(checked.errors).toBe(0);
    expect(checked.warnings).toBe(1);
    expect(checked.diagnostics).toEqual([
      {
        code: DIAGNOSTIC_CODES.TARGET_NO_DISPLAY,
        severity: 'warning',
        file: 'u8g2gl.xml',
        line: 4,
        column: 9,
        message: MESSAGE,
        offendingText: '<target',
      },
    ]);
    expect(checked.checkedTarget).toEqual({ name: 'main', setup: '' });
  });

  it('generate refuses it: the same code at the same place, now an error, and nothing written', () => {
    const result = generate({ ...model(projectXml('        <target name="main" />')), generatorVersion: '1.0.0' });
    expect(result.files).toEqual([]);
    expect(result.errors).toBe(1);
    expect(result.target).toBe('main');
    expect(summary(result.diagnostics)).toEqual([{ code: DIAGNOSTIC_CODES.TARGET_NO_DISPLAY, severity: 'error', line: 4, column: 9 }]);
    expect(result.diagnostics[0]?.message).toBe(`'generate' needs a display. ${MESSAGE}`);
  });

  it('generate refuses only the target it builds; another with no display stays a warning', () => {
    const xml = projectXml(`        <target name="real"><display setup="${SETUP}" /></target>\n        <target name="main" />`);
    const first = generate({ ...model(xml), generatorVersion: '1.0.0' });
    expect(first.errors).toBe(0);
    expect(first.files.length).toBeGreaterThan(0);
    expect(summary(first.diagnostics)).toEqual([{ code: DIAGNOSTIC_CODES.TARGET_NO_DISPLAY, severity: 'warning', line: 5, column: 9 }]);

    const second = generate({ ...model(xml), target: 'main', generatorVersion: '1.0.0' });
    expect(second.files).toEqual([]);
    expect(summary(second.diagnostics)).toEqual([{ code: DIAGNOSTIC_CODES.TARGET_NO_DISPLAY, severity: 'error', line: 5, column: 9 }]);
  });

  it('every reader of a target display finds none rather than throwing', () => {
    const project = parseProjectFile(projectXml('        <target name="main" />'), 'u8g2gl.xml').value!;
    const target = project.targets[0];
    expect(findTargetDisplay(target, CATALOGUE)).toBeUndefined();
    expect(findOrientedDisplay(target, CATALOGUE)).toBeUndefined();
    expect(previewFrameCap({ project, catalogue: CATALOGUE })).toEqual(previewFrameCap({ project: { ...project, targets: [] }, catalogue: CATALOGUE }));
  });
});

describe('a <target> whose display is written on itself, which is refused', () => {
  const xml = projectXml(`        <target name="main" setup="${SETUP}" rotation="R1" />`);
  const only = [{ code: DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, severity: 'error', line: 4, column: 29 }];

  it('is one error, never also a target with no display, and is checked at the size it means', () => {
    const checked = checkProject(model(xml), 'warning');
    expect(summary(checked.diagnostics)).toEqual(only);
    expect(checked.checkedTarget).toMatchObject({ name: 'main', setup: SETUP, display: { width: 64, height: 128 } });
  });

  it('generate says the same one thing and writes nothing', () => {
    const result = generate({ ...model(xml), generatorVersion: '1.0.0' });
    expect(result.files).toEqual([]);
    expect(summary(result.diagnostics)).toEqual(only);
  });

  it('with a rotation only, the target really has no display, so both are said', () => {
    const checked = checkProject(model(projectXml('        <target name="main" rotation="R1" />')), 'warning');
    expect(checked.diagnostics.map((d) => d.code).sort()).toEqual([DIAGNOSTIC_CODES.TARGET_NO_DISPLAY, DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE].sort());
  });
});

describe('a <target> with a display behaves exactly as before', () => {
  it('validates clean, geometry checked against it', () => {
    const checked = checkProject(model(projectXml(`        <target name="main"><display setup="${SETUP}" /></target>`)), 'warning');
    expect(checked.diagnostics).toEqual([]);
    expect(checked.checkedTarget).toEqual({ name: 'main', setup: SETUP, display: { width: 128, height: 64 } });
  });

  it('a label running off it is still reported (geometry is checked), as no-display never is', () => {
    const wide = '<u8g2gl_label name="title" x="0" y="0" width="4000" height="12" font="u8g2_font_6x10_tr" text="Hi" />';
    const checked = checkProject(model(projectXml(`        <target name="main"><display setup="${SETUP}" /></target>`), wide), 'warning');
    expect(checked.diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OFF_PANEL]);
  });

  it('an unknown setup is still U8G2GL_UNKNOWN_DISPLAY, not a missing display', () => {
    const checked = checkProject(model(projectXml('        <target name="main"><display setup="U8G2_NOPE_F_HW_I2C" /></target>')), 'warning');
    expect(checked.diagnostics.map((d) => d.code)).toContain(DIAGNOSTIC_CODES.UNKNOWN_DISPLAY);
    expect(checked.diagnostics.map((d) => d.code)).not.toContain(DIAGNOSTIC_CODES.TARGET_NO_DISPLAY);
  });

  it('generates', () => {
    const result = generate({ ...model(projectXml(`        <target name="main"><display setup="${SETUP}" /></target>`)), generatorVersion: '1.0.0' });
    expect(result.errors).toBe(0);
    expect(result.warnings).toBe(0);
    expect(result.files.length).toBeGreaterThan(0);
  });
});
