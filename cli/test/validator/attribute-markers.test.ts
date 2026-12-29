/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/attribute-markers.test.ts
 * Purpose: Holds where a problem's marker points: a report that an attribute
 *          should not be there marks its name, one about what it says marks
 *          its value. An unknown attribute on an element used to be marked
 *          under its value, a perfectly good `red`, not the misspelt `colour`.
 * Description: One-screen projects through `checkProject()`, comparing each
 *              report's line and column with where the text really is.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile } from '../../src/core/parser/index.js';
import { checkProject } from '../../src/core/generator/check-project.js';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';

const PROJECT =
  '<u8g2gl schema="1.0" name="p" version="1.0.0"><targets><target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target></targets></u8g2gl>';
const FONT = '<fonts><builtin name="u8g2_font_6x10_tr" /></fonts>';

/** The text each report of `code` points at: 12 characters from its marker. */
function marked(code: string, body: string, options: { readonly globals?: string; readonly styles?: string } = {}): string[] {
  const texts: Record<string, string> = {
    'globals.xml': `<globals>\n${FONT}\n${options.globals ?? ''}\n</globals>\n`,
    'screens/screen_main.xml': `<screen name="main">\n${options.styles ?? ''}\n<view>\n  ${body}\n</view>\n</screen>\n`,
  };
  const globals = parseGlobalsFile(texts['globals.xml']!, 'globals.xml');
  const screen = parseScreenFile(texts['screens/screen_main.xml']!, 'screens/screen_main.xml');
  const { diagnostics } = checkProject(
    {
      project: parseProjectFile(PROJECT, 'u8g2gl.xml').value!,
      globals: globals.value!,
      screens: [screen.value!],
      manifests: buildManifestRegistry({ framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests, project: [] }),
      catalogue: CATALOGUE,
      loadDiagnostics: [...globals.diagnostics, ...screen.diagnostics],
      hasProjectManifest: true,
      projectWithheld: false,
    },
    'warning',
  );
  return diagnostics
    .filter((d) => d.code === code)
    .map((d) => (texts[d.file]!.split('\n')[d.line - 1] ?? '').slice(d.column - 1, d.column + 11));
}

const LABEL = 'name="t" x="0" y="0" width="60" height="12" font="u8g2_font_6x10_tr" text="Hi"';

describe('a report about an attribute that should not be there marks its name', () => {
  it.each([
    ['an unknown attribute', DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, `<u8g2gl_label colour = "red" ${LABEL} />`, 'colour = "re'],
    ['a style_ override that is not a style property', DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, `<u8g2gl_label style_text="x" ${LABEL} />`, 'style_text="'],
    ['a style_ override the element does not set', DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, '<u8g2gl_box style_font="u8g2_font_6x10_tr" name="b" x="0" y="0" width="4" height="4" />', 'style_font="'],
    ['an anchor on an element with no box', DIAGNOSTIC_CODES.INAPPLICABLE_ANCHOR, '<u8g2gl_circle right="0" name="c" x="9" y="9" radius="4" />', 'right="0" na'],
  ])('%s', (_what, code, body, expected) => {
    expect(marked(code, body)).toEqual([expected]);
  });

  it('a style on a drawing element', () => {
    const body = '<u8g2gl_box style="s" name="b" x="0" y="0" width="4" height="4" />';
    expect(marked(DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, body, { globals: '<styles><style name="s" invert="true" /></styles>' })).toEqual([
      'style="s" na',
    ]);
  });

  it('an unknown attribute on a <style>, global or in a screen', () => {
    const styles = '<styles><style name="s" colour="red" /></styles>';
    const body = `<u8g2gl_label ${LABEL} />`;
    expect(marked(DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, body, { globals: styles })).toEqual(['colour="red"']);
    expect(marked(DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, body, { styles })).toEqual(['colour="red"']);
  });
});

describe('a report about what an attribute says marks its value', () => {
  it('an enum value on an element', () => {
    expect(marked(DIAGNOSTIC_CODES.INVALID_ENUM_VALUE, `<u8g2gl_label align="middle" ${LABEL} />`)).toEqual(['middle" name']);
  });

  it('an unknown font in a <style>, global or in a screen', () => {
    const styles = '<styles><style name="s" font="no_such_font" /></styles>';
    const body = `<u8g2gl_label ${LABEL} />`;
    expect(marked(DIAGNOSTIC_CODES.UNKNOWN_FONT, body, { globals: styles })).toEqual(['no_such_font']);
    expect(marked(DIAGNOSTIC_CODES.UNKNOWN_FONT, body, { styles })).toEqual(['no_such_font']);
  });
});
