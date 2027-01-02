/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: cli/test/generator/polygon.test.ts
 * Purpose: What <u8g2gl_polygon> becomes: a constant beside one call, its
 *          position an expression or a binding like any shape's; the same
 *          corners in the scene the editor draws; a mistake in its corners or
 *          a corner off the display reported once; and no object for it.
 */

import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { loadProject } from '../../src/node/load-project.js';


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

const LIST = '0,0 20,10 0,20 6,10';
const CONSTANT = 'static constexpr u8g2gl_point points[] = {{0, 0}, {20, 10}, {0, 20}, {6, 10}};';

describe('<u8g2gl_polygon>', () => {
  it('is its corners as a constant, and one call', async () => {
    const { result, unit } = await generated(`<u8g2gl_polygon name="s" x="30" y="12" points="${LIST}" />`);
    expect(result.diagnostics).toEqual([]);
    expect(unit).toMatch(new RegExp(`\\{\\n\\s*${CONSTANT.replace(/[[\]{}()]/g, '\\$&')}\\n\\s*u8g2gl_draw_polygon\\(display, 30, 12, points, true\\);[^\\n]*\\n\\s*\\}`));
    expect(unit).toContain('This screen has no objects');
  });

  it('keeps two polygons apart', async () => {
    const { result, unit } = await generated(`<u8g2gl_polygon name="a" x="0" y="0" points="${LIST}" />\n<u8g2gl_polygon name="b" x="0" y="0" points="1,1 9,1 5,9" filled="false" />`);
    expect(result.diagnostics).toEqual([]);
    expect(unit.match(/static constexpr u8g2gl_point points\[\]/g)).toHaveLength(2);
    expect(unit).toContain('u8g2gl_draw_polygon(display, 0, 0, points, false);');
  });

  it('gives the editor the same corners', async () => {
    const { input, result } = await generated(`<u8g2gl_polygon name="s" x="30" y="12" points="${LIST}" />`);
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
    expect(scene.replace(/\s+/g, '')).toContain('{"name":"points","value":[0,0,20,10,0,20,6,10]}');
  });

  it('reports a mistake in its corners once', async () => {
    const { result } = await generated('<u8g2gl_polygon name="s" x="0" y="0" points="0,0 20,10 0" />');
    expect(result.diagnostics.map((d) => [d.code, d.severity])).toEqual([[DIAGNOSTIC_CODES.TYPE_MISMATCH, 'error']]);
    expect(result.diagnostics[0]?.message).toContain('has 5 numbers');
  });

  it('names the corner that is off the display', async () => {
    const { result } = await generated('<u8g2gl_polygon name="s" x="100" y="10" points="0,0 60,5 8,30" />');
    expect(result.diagnostics.map((d) => [d.code, d.severity])).toEqual([[DIAGNOSTIC_CODES.OFF_PANEL, 'warning']]);
    expect(result.diagnostics[0]?.message).toContain('has a corner at x=160 (x + 60 in points)');
  });
});
