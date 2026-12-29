/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/image-size.test.ts
 * Purpose: An image's box is its image's size: `<u8g2gl_xbm>` hands its own
 *          width and height to U8G2 as the bitmap's, so any other draws it
 *          garbled or reads past its end. And `imageSizes()`, which tells the
 *          validator each image's size.
 * Description: Small projects through every parser and pass; an `<xbm>`'s size
 *              is given as the loader reads it.
 */

import { describe, expect, it } from 'vitest';
import { imageSizes } from '../../src/core/images/index.js';
import { parseGlobalsFile } from '../../src/core/parser/index.js';
import { problemsOf } from '../helpers/small-project.js';

const globals =
  '<images><xbm name="dot" src="dot.xbm" /><convert name="logo" src="logo.png" width="16" height="8" /></images>' +
  '<subjects><int name="n" /></subjects>';
const imageSizesKnown = new Map([
  ['dot', { width: 8, height: 8 }],
  ['logo', { width: 16, height: 8 }],
]);
const check = (view: string, widgets: readonly string[] = []): readonly string[] =>
  problemsOf({ globals, view, widgets, input: { imageSizes: imageSizesKnown } });

describe('an image element is its image’s size', () => {
  it('accepts it, written or settled by anchors', () => {
    expect(check('<u8g2gl_xbm name="a" x="0" y="0" width="8" height="8" src="dot" />')).toEqual([]);
    expect(check('<u8g2gl_xbm name="a" x="0" right="112" y="0" height="8" src="logo" />')).toEqual([]);
  });

  it('refuses any other, once, naming both sizes', () => {
    expect(check('<u8g2gl_xbm name="a" x="0" y="0" width="32" height="32" src="dot" />')).toEqual([
      `IMAGE_SIZE_MISMATCH: <u8g2gl_xbm> 'a' has width 32 and height 32, but image 'dot' is 8x8. An image is drawn at its own size: give the element width="8" and height="8".`,
    ]);
    expect(check('<u8g2gl_xbm name="a" x="0" y="0" width="16" height="9" src="logo" />')).toEqual([
      expect.stringContaining(`has height 9, but image 'logo' is 16x8`),
    ]);
  });

  it('refuses a bound width or height', () => {
    expect(check('<u8g2gl_xbm name="a" x="0" y="0" bind_width="n" height="8" src="dot" />')).toEqual([
      expect.stringMatching(/^IMAGE_SIZE_MISMATCH: 'bind_width' .* its width cannot be bound/),
    ]);
  });

  it('says nothing while the image’s size is not known', () => {
    expect(problemsOf({ globals, view: '<u8g2gl_xbm name="a" x="0" y="0" width="32" height="32" src="dot" />' })).toEqual([]);
  });

  it('judges an instance’s own image inside a widget', () => {
    const widget =
      '<widget name="icon_box"><api><prop name="icon" type="image" required="true" /></api>' +
      '<view><u8g2gl_xbm name="i" x="0" y="0" width="8" height="8" src="$icon" /></view></widget>';
    const use = (icon: string): readonly string[] => check(`<icon_box name="b" x="0" y="0" width="16" height="8" icon="${icon}" />`, [widget]);
    expect(use('dot')).toEqual([]);
    expect(use('logo')).toEqual([expect.stringContaining(`image 'logo' is 16x8`)]);
  });

  it('leaves an image a widget places for itself alone, and takes exact_size only on an image', () => {
    const widget = (type: string, mark: string): string =>
      `<widget name="badge" extends="u8g2gl_obj"><api><prop name="icon" type="${type}" ${mark} /></api></widget>`;
    const view = '<badge name="b" x="0" y="0" width="40" height="20" icon="dot" />';
    expect(check(view, [widget('image', '')])).toEqual([]);
    expect(check(view, [widget('image', 'exact_size="true"')])).toEqual([expect.stringContaining('IMAGE_SIZE_MISMATCH')]);
    expect(check('', [widget('string', 'exact_size="true"')])).toEqual([expect.stringMatching(/^TYPE_MISMATCH: exact_size=/)]);
  });
});

describe('imageSizes', () => {
  const declared = parseGlobalsFile(`<globals>${globals}</globals>`, 'globals.xml').value!;

  it('takes a <convert>’s from its declaration and an <xbm>’s from its file', () => {
    const file = '#define d_width 8\n#define d_height 2\nstatic char d[] = { 0x01, 0x02 };';
    expect([...imageSizes(declared, new Map([['dot.xbm', new TextEncoder().encode(file)]]))]).toEqual([
      ['dot', { width: 8, height: 2 }],
      ['logo', { width: 16, height: 8 }],
    ]);
  });

  it('leaves out a file that is missing or no XBM', () => {
    expect([...imageSizes(declared, new Map()).keys()]).toEqual(['logo']);
    expect([...imageSizes(declared, new Map([['dot.xbm', new Uint8Array([1, 2])]])).keys()]).toEqual(['logo']);
  });
});
