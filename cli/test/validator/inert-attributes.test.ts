/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/inert-attributes.test.ts
 * Purpose: An attribute that does nothing on its element is a warning, two of
 *          which only one can be drawn are an error, and the manifests' lists of
 *          what they do not use agree with what the runtime's drawing reads.
 *
 * Exports: none (test file)
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';
import { checkSmall } from '../helpers/small-project.js';

const FONT = '<fonts><builtin name="u8g2_font_6x10_tr" /></fonts>';
const AT = 'name="a" x="0" y="0" width="40" height="12"';
const TEXT = `${AT} font="u8g2_font_6x10_tr"`;

/** What is said of a view, each as "severity CODE offending". */
function said(view: string, widgets: readonly string[] = [], globals = FONT): string[] {
  return checkSmall({ schema: '1.1', view, widgets, globals }).map((d) => `${d.severity} ${d.code.replace('U8G2GL_', '')} ${d.offendingText ?? ''}`);
}

describe('an attribute with no effect on its element', () => {
  it.each([
    ['padding on a label', `<u8g2gl_label ${TEXT} padding="2" />`, 'padding'],
    ['padding on a switch', `<u8g2gl_switch ${AT} padding="2" />`, 'padding'],
    ['border on a switch', `<u8g2gl_switch ${AT} border="1" />`, 'border'],
    ['align on a plain object', `<u8g2gl_obj ${AT} align="right" />`, 'align'],
    ['font on a plain object', `<u8g2gl_obj ${TEXT} />`, 'font'],
    ['invert on a log', `<u8g2gl_log ${TEXT.replace('6x10_tr', '5x7_mf')} invert="true" />`, 'invert'],
    ['a style override', `<u8g2gl_label ${TEXT} style_padding="2" />`, 'style_padding'],
    ['a scroll speed on a label that clips', `<u8g2gl_label ${TEXT} scroll_px_per_sec="40" />`, 'scroll_px_per_sec'],
    ['line spacing on a label that scrolls', `<u8g2gl_label ${TEXT} long_mode="scroll" line_spacing="2" />`, 'line_spacing'],
    ['a scroll speed on a turned label that clips', `<u8g2gl_label ${TEXT} rotation="90" scroll_px_per_sec="40" />`, 'scroll_px_per_sec'],
    ['a scroll delay under dots', `<u8g2gl_label ${TEXT} long_mode="dots" initial_delay_ms="9" />`, 'initial_delay_ms'],
  ])('%s is a warning', (_, view, attribute) => {
    const fonts = '<fonts><builtin name="u8g2_font_6x10_tr" /><builtin name="u8g2_font_5x7_mf" /></fonts>';
    expect(said(view, [], fonts)).toEqual([`warning INERT_ATTRIBUTE ${attribute}`]);
  });

  it('says why, and to remove it', () => {
    expect(checkSmall({ globals: FONT, view: `<u8g2gl_label ${TEXT} scroll_px_per_sec="40" />` })[0]?.message).toBe(
      "scroll_px_per_sec has no effect on <u8g2gl_label> 'a': it is used only when long_mode is scroll or scroll_circular. " +
        'Remove it: a later version may use it.',
    );
  });

  it.each([
    ['padding on a button', `<u8g2gl_button ${TEXT} align="left" padding="2" />`],
    ['a border on a label', `<u8g2gl_label ${TEXT} border="1" radius="2" />`],
    ['a scroll speed on a scrolling label', `<u8g2gl_label ${TEXT} long_mode="scroll" scroll_px_per_sec="40" />`],
    ['a level rotation at the font\'s own size', `<u8g2gl_label ${TEXT} rotation="0" scale="1" />`],
    ['a style that sets a property its element does not use', `<u8g2gl_label ${TEXT} style="roomy" />`],
  ])('%s is not', (_, view) => {
    expect(said(view, [], `${FONT}<styles><style name="roomy" padding="2" /></styles>`)).toEqual([]);
  });

  it('is not judged where a widget prop chooses the class', () => {
    const widget =
      '<widget name="wd_tape"><api label="Tape"><prop name="mode" type="string" default="scroll" /></api><view>' +
      `<u8g2gl_label ${TEXT} long_mode="$mode" scroll_px_per_sec="40" /></view></widget>`;
    expect(said('<wd_tape name="t" x="0" y="0" width="40" height="12" />', [widget])).toEqual([]);
  });

  it('is not inherited by a widget of a class of its own, which can list its own', () => {
    const widget = (api: string): string => `<widget name="wd_card" extends="u8g2gl_label"><api label="Card"${api} /></widget>`;
    const view = `<wd_card ${TEXT} padding="2" />`;
    expect(said(view, [widget('')])).toEqual([]);
    expect(said(view, [widget(' unused="padding"')])).toEqual(['warning INERT_ATTRIBUTE padding']);
    expect(said('', [widget(' unused="paddin"')])).toEqual(['error UNKNOWN_ATTRIBUTE paddin']);
  });
});

describe('a condition on a flag its element sets itself', () => {
  const globals = `${FONT}<subjects><bool name="on" value="false" /></subjects>`;
  const condition = (flag: string): string => `<bind_flag_if_eq subject="on" ref_value="true" flag="${flag}" />`;

  it.each(['hidden', 'disabled'])('is a warning beside %s="true"', (flag) => {
    const found = checkSmall({ globals, view: `<u8g2gl_label ${TEXT} ${flag}="true">${condition(flag)}</u8g2gl_label>` });
    expect(found.map((d) => [d.severity, d.code, d.offendingText])).toEqual([['warning', 'U8G2GL_INERT_ATTRIBUTE', 'bind_flag_if_eq']]);
    expect(found[0]?.message).toBe(
      `<bind_flag_if_eq> has no effect on <u8g2gl_label> 'a': ${flag}="true" always holds. ` +
        `Remove one of them: remove ${flag}="true" to let the condition decide.`,
    );
  });

  it.each([
    ['beside false', `<u8g2gl_label ${TEXT} hidden="false">${condition('hidden')}</u8g2gl_label>`],
    ['on the other flag', `<u8g2gl_label ${TEXT} hidden="true">${condition('disabled')}</u8g2gl_label>`],
    ['beside another condition', `<u8g2gl_label ${TEXT}>${condition('hidden')}${condition('hidden')}</u8g2gl_label>`],
  ])('is not %s', (_, view) => {
    expect(said(view, [], globals)).toEqual([]);
  });
});

describe('two attributes of which one can be drawn', () => {
  it('refuses glyph beside glyphs', () => {
    expect(said(`<u8g2gl_glyph ${TEXT} glyph="65" glyphs="AB" />`)).toEqual(['error OVERCONSTRAINED glyph']);
  });

  it('refuses excludes= naming no prop', () => {
    const widget = '<widget name="wd_dial" extends="u8g2gl_obj"><api label="Dial"><prop name="low" type="int" excludes="hi" /></api></widget>';
    expect(said('', [widget])).toEqual(['error UNKNOWN_ATTRIBUTE hi']);
  });
});

describe('what the manifests say is unused', () => {
  const registry = frameworkRegistry([]);
  const lists = FRAMEWORK_MANIFESTS.flatMap(({ path }) => {
    const tag = path.split('/').pop()?.replace('.xml', '') ?? '';
    const unused = registry.get(tag)?.declared.api.unused ?? [];
    return unused.length === 0 || tag === 'u8g2gl_obj' ? [] : [{ tag, path, unused }];
  });

  it.each(lists)('$tag draws with none of them', ({ path, unused }) => {
    const source = readFileSync(fileURLToPath(new URL(`../../../src/${path.replace('.xml', '.cpp')}`, import.meta.url)), 'utf8');
    expect(source).toContain('style.');
    for (const name of unused) {
      // The box a focused or inverted element fills, and a style's outline, are
      // the framework's own drawing, which reads invert, border and radius.
      expect(source, name).not.toMatch(new RegExp(`style\\.${name}\\b|U8G2GL_STYLE_${name.toUpperCase()}\\b`));
    }
    if (unused.includes('invert')) expect(source).not.toMatch(/begin_inverted_box|draws_inverted/);
    if (unused.includes('border')) expect(source).toContain('draws_own_outline() const {\n    return true;');
  });
});
