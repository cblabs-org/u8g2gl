/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/looks.test.ts
 * Purpose: Holds how an element's look is worked out (looks.ts, §10): which
 *          source wins, what is shared, when a named style's own constant is
 *          used, and what a ring entry points at.
 * Description: Small documents are generated in memory and read back as the
 *              looks in `ui_styles.cpp` and the calls in the screen's unit.
 *              That the look draws what it says is the C++ suite's.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { generate, type GenerateResult } from '../../src/core/generator/index.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';
import { xbmCompiledAssets } from '../helpers/compiled-assets.js';

const FONT = 'u8g2_font_6x10_mr';
const AT = 'x="0" y="0" width="40" height="10"';

/** Generates one screen's elements with these styles, and any widgets and focus ring. */
function project(styles: string, view: string, widgets: readonly string[] = [], ring = ''): GenerateResult {
  const parsed = parseScreenFile(`<screen name="home"><view>${view}${ring}</view></screen>`, 'screens/screen_home.xml');
  expect(parsed.diagnostics).toEqual([]);
  const result = generate({
    project: parseProjectFile(
      '<u8g2gl schema="0.7" name="t" version="1.0.0"><targets><target name="primary"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target></targets></u8g2gl>',
      'u8g2gl.xml',
    ).value!,
    globals: parseGlobalsFile(`<globals><styles>${styles}</styles><fonts><builtin name="${FONT}" /></fonts></globals>`, 'globals.xml').value!,
    screens: [parsed.value!],
    manifests: frameworkRegistry(widgets.map((xml, index) => parseWidgetManifestFile(xml, `widgets/w${index}/w${index}.xml`).value!)),
    catalogue: CATALOGUE,
    loadDiagnostics: [],
    hasProjectManifest: true,
    generatorVersion: '0.0.0-test',
    compiledAssets: xbmCompiledAssets({}),
  });
  expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return result;
}

/** One generated file's text. */
function text(result: GenerateResult, path: string): string {
  const found = result.files.find((file) => file.path === path);
  expect(found, path).toBeDefined();
  return found!.content;
}

/** The `ui_looks[]` entries: who the comment names, and the calls that build each. */
function table(result: GenerateResult): readonly (readonly [string, readonly string[]])[] {
  const styles = text(result, 'ui_styles.cpp');
  const at = styles.indexOf('ui_looks[] = {');
  if (at < 0) return [];
  return [...styles.slice(at).matchAll(/ {4}\/\/ \[\d+\] (.*)\n {4}u8g2gl_style\(\)((?:\n {8}\..*)*)/g)].map((match) => [
    match[1]!,
    match[2]!.split('\n').slice(1).map((line) => line.trim().replace(/,$/, '')),
  ]);
}

/** The look each object is given in init, by name. */
function looks(result: GenerateResult): Readonly<Record<string, string>> {
  return Object.fromEntries(
    [...text(result, 'ui_screen_home.cpp').matchAll(/ui_obj_(\w+)\.set_look\((.*)\);/g)].map((match) => [match[1]!, match[2]!]),
  );
}

describe('an element’s look (§10)', () => {
  it('takes a later named style over an earlier one, an override over both, and its own attribute over all', () => {
    const result = project(
      '<style name="a" align="left" padding="1" border="true" /><style name="b" align="right" padding="2" />',
      `<u8g2gl_obj name="l" ${AT} style="a" style_padding="3" padding="4"><style name="b" /></u8g2gl_obj>
       <u8g2gl_obj name="m" ${AT} style="a" style_padding="3"><style name="b" /></u8g2gl_obj>
       <u8g2gl_obj name="n" ${AT} style="b"><style name="a" /></u8g2gl_obj>`,
    );
    expect(table(result)).toEqual([
      ['home.l', ['.with_padding(4)', '.with_border(true)', '.with_align(U8G2GL_ALIGN_RIGHT)']],
      ['home.m', ['.with_padding(3)', '.with_border(true)', '.with_align(U8G2GL_ALIGN_RIGHT)']],
    ]);
    // `n`: a sets again every property b sets, so it looks exactly like a.
    expect(looks(result)).toEqual({ l: 'ui_looks[0]', m: 'ui_looks[1]', n: 'ui_style_a' });
  });

  it('uses a named style where nothing is added, and one entry for equal looks however they are written', () => {
    const result = project(
      '<style name="tight" padding="1" />',
      `<u8g2gl_obj name="plain" ${AT} style="tight" />
       <u8g2gl_obj name="same" ${AT} padding="1" />
       <u8g2gl_obj name="one" ${AT} style="tight" align="right" />
       <u8g2gl_obj name="two" ${AT} align="right" padding="1" />
       <u8g2gl_obj name="three" ${AT} style_align="right" style="tight" />
       <u8g2gl_obj name="none" ${AT} />`,
    );
    expect(table(result)).toEqual([
      ['home.one, home.two, home.three', ['.with_padding(1)', '.with_align(U8G2GL_ALIGN_RIGHT)']],
    ]);
    // `none` has no look at all, so it has the defaults and no call.
    expect(looks(result)).toEqual({
      plain: 'ui_style_tight',
      same: 'ui_style_tight',
      one: 'ui_looks[0]',
      two: 'ui_looks[0]',
      three: 'ui_looks[0]',
    });
  });

  it('builds no table for a project whose elements need none', () => {
    const result = project('<style name="tight" padding="1" />', `<u8g2gl_obj name="l" ${AT} style="tight" />`);
    expect(text(result, 'ui_styles.cpp')).not.toContain('ui_looks[] =');
  });

  it('leaves a property a widget class sets itself to that class', () => {
    const widget = `<widget name="wd_gauge" extends="u8g2gl_obj" class="wd_gauge">
      <api><prop name="font" type="font" setter="set_digit_font" /></api></widget>`;
    const result = project('', `<wd_gauge name="g" ${AT} font="${FONT}" align="right" />`, [widget]);
    expect(text(result, 'ui_screen_home.cpp')).toContain(`    ui_obj_g.set_digit_font(ui_font_${FONT});`);
    expect(table(result)).toEqual([['home.g', ['.with_align(U8G2GL_ALIGN_RIGHT)']]]);
  });
});

describe('what a ring entry points at (§12.2)', () => {
  const ring = (result: GenerateResult): readonly string[] =>
    [...text(result, 'ui_screen_home.cpp').matchAll(/^ {4}\{(&.*|nullptr), \d+\}, {2}\/\/ ui_obj_/gm)].map((match) => match[1]!);

  it('the focus style itself, unless the element says otherwise about one of its properties', () => {
    const button = (name: string, rest: string): string =>
      `<u8g2gl_button name="${name}" ${AT} font="${FONT}" text="${name}" ${rest} />`;
    const result = project(
      '<style name="hot" border="true" padding="3" />',
      button('a', 'focus_style="hot"') +
        button('b', 'focus_style="hot" padding="1"') +
        button('c', 'focus_style="hot" padding="3"') +
        button('d', ''),
      [],
      `<focus_ring wrap="true">${['a', 'b', 'c', 'd'].map((name) => `<focus name="${name}" />`).join('')}</focus_ring>`,
    );
    // b's own padding="1" still beats the focus style's 3; c agrees with it.
    expect(ring(result)).toEqual(['&ui_style_hot', '&ui_looks[2]', '&ui_style_hot', 'nullptr']);
    expect(table(result)[2]).toEqual(['home.b when focused: hot without padding', ['.with_border(true)']]);
  });
});
