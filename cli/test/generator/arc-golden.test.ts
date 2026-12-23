/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/arc-golden.test.ts
 * Purpose: `<u8g2gl_arc>`, from the XML to the generated C++: one
 *          u8g2gl_draw_arc() call per arc in manifest order, the defaults
 *          spelled where nothing is written, a bound end angle read from its
 *          subject at draw time, and an editor registry entry that draws it by
 *          name. The corner quarter in the fixture validates only because an
 *          arc is measured by the pixels its sweep draws (§7.2).
 * Description: The `arc-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared byte
 *              for byte with `expected/` and `expected_editor/`. The validator
 *              case edits the fixture's screen text in memory.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/arc-project');
const SCREEN = 'screens/screen_arcs.xml';
const screenText = readFileSync(join(fixtureDir, SCREEN), 'utf8');

// generateWith
// The fixture generated, with its screen's text replaced when one is given.
async function generateWith(text?: string): Promise<ReturnType<typeof generate>> {
  const loaded = loadProject(fixtureDir);
  const model = text === undefined ? loaded.model : { ...loaded.model, screens: [parseScreenFile(text, SCREEN).value!] };
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  return generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

const generated = await generateWith();

describe('<u8g2gl_arc> and the generated code', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    const expectedDir = join(fixtureDir, 'expected');
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((file) => file.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const file of generated.files) {
      expect(file.content, file.path).toBe(readFileSync(join(expectedDir, file.path), 'utf8'));
    }
  });

  it('emits one draw call per arc, defaults spelled and the bound end angle read at draw time', () => {
    const unit = generated.files.find((file) => file.path === 'ui_screen_arcs.cpp')?.content ?? '';
    expect(unit.split('\n').filter((line) => line.includes('u8g2gl_draw_arc(')).map((line) => line.trim())).toEqual([
      'u8g2gl_draw_arc(display, 96, 32, 12, 0, 360, 1);  // ring: no object (§13.5)',
      'u8g2gl_draw_arc(display, 56, 32, 20, 135, 45, 3);  // dial: no object (§13.5)',
      'u8g2gl_draw_arc(display, 56, 32, 14, 135, u8g2gl_coord_bound(0, ui_subject_level_angle.get()), 2);  // gauge: no object (§13.5)',
      'u8g2gl_draw_arc(display, 0, 0, 16, 0, 90, 1);  // corner: no object (§13.5)',
    ]);
  });

  it('the editor target draws an arc by name, every file byte for byte as its golden', async () => {
    const loaded = loadProject(fixtureDir);
    const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
    const editor = emitEditorFiles({
      project: loaded.model.project,
      globals: loaded.model.globals,
      screens: loaded.model.screens,
      realised: generated.realised!,
      resolved: generated.resolved!,
      manifests: loaded.model.manifests,
      capacities: generated.capacities!,
      images: compiledAssets.images,
      compiledFonts: compiledAssets.fonts,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
      generatorVersion: GOLDEN_GENERATOR_VERSION,
      target: generated.target ?? '',
    });
    const editorDir = join(fixtureDir, 'expected_editor');
    expect(editor.files.map((file) => file.path).sort()).toEqual(readdirSync(editorDir).sort());
    for (const file of editor.files) {
      expect(file.content, file.path).toBe(readFileSync(join(editorDir, file.path), 'utf8'));
    }
    const registry = editor.files.find((file) => file.path === 'ui_editor_registry.cpp')?.content ?? '';
    expect(registry).toContain('u8g2gl_draw_arc(display, a0, a1, a2, a3, a4, a5);');
  });

  it('the corner quarter moved 1 px further out is refused', async () => {
    const moved = screenText.replace('name="corner" x="0"', 'name="corner" x="-1"');
    expect(moved).not.toBe(screenText);
    const result = await generateWith(moved);
    expect(result.diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.OUT_OF_BOUNDS]);
    expect(result.files).toEqual([]);
  });
});
