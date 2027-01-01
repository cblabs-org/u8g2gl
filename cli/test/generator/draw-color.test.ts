/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/draw-color.test.ts
 * Purpose: What `draw_color` on a drawing element generates, and which schema
 *          version it needs (§15.4).
 * Description: One screen at a time, generated through the arc fixture's
 *              project. The pixels are `test/test_draw_color_pixels.cpp`'s;
 *              this checks that each shape is given the guard that draws them
 *              right, and that one naming no colour is generated as before.
 */

import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { loadProject } from '../../src/node/load-project.js';

const HEADER = '#include "draw/u8g2gl_draw_color.h"';

// generated
// The arc fixture with one screen of these elements, for a schema version.
async function generated(elements: string, schema = '1.1') {
  const loaded = loadProject(resolve(__dirname, 'fixtures/arc-project'));
  const screen = parseScreenFile(`<screen name="arcs"><view>${elements}</view></screen>`, 'screens/screen_arcs.xml').value!;
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  const input = {
    ...loaded.model,
    project: { ...loaded.model.project, schema },
    screens: [screen],
    generatorVersion: '0.0.0-golden',
    compiledAssets,
  };
  const result = generate(input);
  const unit = result.files.find((file) => file.path === 'ui_screen_arcs.cpp')?.content ?? '';
  return { input, result, unit };
}

// call
// The lines of render() from the guard to the call, without their indent.
function drawn(unit: string): string[] {
  const lines = unit.split('\n').map((line) => line.trim());
  return lines.filter((line) => /u8g2gl_(draw_\w+\(display|color_scope|invert_scope)/.test(line));
}

const BOX = 'name="s" x="1" y="2" width="20" height="10"';

describe('draw_color on a drawing element', () => {
  it('left out, generates neither a guard nor its header', async () => {
    const { unit } = await generated(`<u8g2gl_box ${BOX} />`);
    expect(unit).not.toContain(HEADER);
    expect(drawn(unit)).toHaveLength(1);
  });

  it.each([
    ['0', 'U8G2GL_COLOR_0'],
    ['1', 'U8G2GL_COLOR_1'],
    ['xor', 'U8G2GL_COLOR_XOR'],
  ])('%s sets the colour for the call alone, in a block of its own', async (color, enumerator) => {
    const { result, unit } = await generated(`<u8g2gl_box ${BOX} draw_color="${color}" />`);
    expect(result.diagnostics).toEqual([]);
    expect(unit).toContain(HEADER);
    expect(unit).toMatch(
      new RegExp(`\\{\\n\\s*const u8g2gl_color_scope color\\(display, ${enumerator}\\);\\n\\s*u8g2gl_draw_box\\([^\\n]*\\n\\s*\\}`),
    );
  });

  it.each([
    ['circle', '<u8g2gl_circle name="s" x="30" y="30" radius="9" draw_color="xor" />', true],
    ['ellipse', '<u8g2gl_ellipse name="s" x="30" y="30" rx="9" ry="5" draw_color="xor" />', true],
    ['arc', '<u8g2gl_arc name="s" x="30" y="30" radius="9" draw_color="xor" />', true],
    ['square box', `<u8g2gl_box ${BOX} draw_color="xor" />`, false],
    ['rounded box', `<u8g2gl_box ${BOX} radius="3" draw_color="xor" />`, true],
    ['filled triangle', '<u8g2gl_triangle name="s" x0="1" y0="1" x1="9" y1="1" x2="5" y2="9" draw_color="xor" />', false],
    ['triangle outline', '<u8g2gl_triangle name="s" x0="1" y0="1" x1="9" y1="1" x2="5" y2="9" filled="false" draw_color="xor" />', true],
    ['filled polygon', '<u8g2gl_polygon name="s" x="0" y="0" points="1,1 9,1 5,9" draw_color="xor" />', true],
    ['polygon outline', '<u8g2gl_polygon name="s" x="0" y="0" points="1,1 9,1 5,9" filled="false" draw_color="xor" />', true],
    ['line', '<u8g2gl_line name="s" x1="1" y1="1" x2="9" y2="5" draw_color="xor" />', false],
    ['hline', '<u8g2gl_hline name="s" x="1" y="1" width="9" draw_color="xor" />', false],
    ['vline', '<u8g2gl_vline name="s" x="1" y="1" height="9" draw_color="xor" />', false],
    ['pixel', '<u8g2gl_pixel name="s" x="1" y="1" draw_color="xor" />', false],
  ])('inverts a %s with the guard its drawing needs', async (_name, element, once) => {
    const { result, unit } = await generated(element);
    expect(result.diagnostics).toEqual([]);
    expect(drawn(unit)[0]).toContain(once ? 'for (u8g2gl_invert_scope invert(display); invert.next();) {' : 'u8g2gl_color_scope');
  });

  it('gives a curve in a plain colour the plain guard', async () => {
    const { unit } = await generated('<u8g2gl_circle name="s" x="30" y="30" radius="9" draw_color="0" />');
    expect(unit).not.toContain('u8g2gl_invert_scope');
  });

  it('is in the scene the editor draws', async () => {
    const { input, result } = await generated(`<u8g2gl_box ${BOX} draw_color="xor" />`);
    const scene = emitEditorFiles({
      ...input,
      realised: result.realised!,
      resolved: result.resolved!,
      capacities: result.capacities!,
      images: input.compiledAssets.images,
      compiledFonts: input.compiledAssets.fonts,
      bdfLicenceFiles: new Map(),
      target: result.target ?? '',
    }).files.find((file) => file.path.endsWith('.json'))?.content ?? '';
    expect(scene.replace(/\s+/g, '')).toContain('{"name":"draw_color","value":"xor"}');
  });

  it('refuses a colour that is not one', async () => {
    const { result } = await generated(`<u8g2gl_box ${BOX} draw_color="2" />`);
    expect(result.diagnostics.map((d) => [d.code, d.severity])).toEqual([[DIAGNOSTIC_CODES.INVALID_ENUM_VALUE, 'error']]);
  });
});

describe('a word a later schema added', () => {
  it('is an error in a project that declares an earlier one, naming the line to change', async () => {
    const { result } = await generated(`<u8g2gl_box ${BOX} draw_color="0" />`, '1.0');
    expect(result.diagnostics.map((d) => [d.code, d.severity, d.offendingText])).toEqual([
      [DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED, 'error', 'draw_color'],
    ]);
    expect(result.diagnostics[0]?.message).toContain('Write schema="1.1" on the <u8g2gl> line of u8g2gl.xml');
    expect(result.files).toEqual([]);
  });

  it('is one error for a whole element, at its tag', async () => {
    const { result } = await generated('<u8g2gl_checkbox name="c" x="0" y="0" width="60" height="10" font="u8g2_font_6x10_tr" />', '1.0');
    const newer = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED);
    expect(newer.map((d) => [d.severity, d.offendingText])).toEqual([['error', 'u8g2gl_checkbox']]);
    expect(newer[0]?.message).toContain('<u8g2gl_checkbox> was added in schema 1.1, and this project declares 1.0.');
  });

  it('is an error for one value of a prop that earlier schemas have', async () => {
    const label = (mode: string): string => `<u8g2gl_label name="t" x="0" y="0" width="60" height="10" font="u8g2_font_6x10_tr" long_mode="${mode}" />`;
    const newer = async (mode: string): Promise<string[]> =>
      (await generated(label(mode), '1.0')).result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED).map((d) => d.message);
    expect(await newer('dots')).toEqual([]);
    expect(await newer('wrap')).toEqual([expect.stringContaining('long_mode="wrap" on <u8g2gl_label> was added in schema 1.1')]);
  });

  it('left out, leaves such a project as it was', async () => {
    const { result } = await generated(`<u8g2gl_box ${BOX} />`, '1.0');
    expect(result.diagnostics).toEqual([]);
  });
});
