/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/bound-container-golden.test.ts
 * Purpose: Pins the `bound-container-project` fixture's generated code: a
 *          container whose position is bound, holding children (§7.2, §21
 *          Q-16), which the C++ suite compiles and runs against real U8G2
 *          (test/test_bound_container_fixture.cpp) and the designer canvas runs
 *          from the editor target. The runtime carries the children when the
 *          binding moves the container; what the generator must do is build a
 *          bound axis at 0, place the children against that 0, spell drawn
 *          elements from the container's current corner, and register the
 *          binding after the children are placed.
 * Description: The fixture is generated as the goldens were (refresh-goldens.mjs,
 *              the fixed golden version) and compared byte for byte with
 *              `expected/` and `expected_editor/`; then each of those four
 *              things is checked by name.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { checkProject, generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/bound-container-project');
const expectedDir = join(fixtureDir, 'expected');
const editorDir = join(fixtureDir, 'expected_editor');

const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
const generated = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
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

// file
// A generated firmware file's text, by its path in the output directory.
function file(path: string): string {
  const found = generated.files.find((f) => f.path === path);
  expect(found, path).toBeDefined();
  return found!.content;
}

/** An object in the scene, as the host reads it. */
interface SceneObject {
  readonly name: string;
  readonly realisation: string;
  readonly rect?: readonly number[] | null;
  readonly container?: number;
}

describe('a container whose position is bound, holding children: the bound-container-project fixture (§7.2, Q-16)', () => {
  it('validates as the designer does, with no diagnostic at all', () => {
    // The authoring journey (`validate`, the designer) reports what generate refuses
    // and warns where it would not; the fixture must be clean under both.
    expect(checkProject(loaded.model, 'warning').diagnostics).toEqual([]);
  });

  it('validates and generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(loaded.model.loadDiagnostics ?? []).toEqual([]);
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((f) => f.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const f of generated.files) {
      expect(f.content, f.path).toBe(readFileSync(join(expectedDir, f.path), 'utf8'));
    }
  });

  it('emits the editor target byte for byte as its golden', () => {
    expect(editor.files.map((f) => f.path).sort()).toEqual(readdirSync(editorDir).sort());
    for (const f of editor.files) {
      expect(f.content, f.path).toBe(readFileSync(join(editorDir, f.path), 'utf8'));
    }
  });

  it('builds each bound axis at 0 and places the children against it', () => {
    const unit = file('ui_screen_home.cpp');
    expect(unit).toContain('    ui_obj_panel.set_coords(0, 8, 60, 40);  // x: set by its binding below');
    expect(unit).toContain('    ui_obj_title.set_coords(2, 10, 30, 10);');
    expect(unit).toContain('    ui_obj_inner.set_coords(4, 26, 20, 16);');
    expect(unit).toContain('    ui_obj_badge.set_coords(80, 0, 30, 14);  // y: set by its binding below');
    expect(unit).toContain('    ui_obj_badge_caption.set_coords(82, 2, 12, 10);');
  });

  it("spells every drawn element from its container's current corner, anchored and centred ones included", () => {
    const unit = file('ui_screen_home.cpp');
    for (const call of [
      'u8g2gl_draw_hline(display, u8g2gl_coord_bound(ui_obj_panel.get_x(), 2), u8g2gl_coord_bound(ui_obj_panel.get_y(), 14), 40);',
      'u8g2gl_draw_box(display, u8g2gl_coord_bound(ui_obj_inner.get_x(), 2), u8g2gl_coord_bound(ui_obj_inner.get_y(), 2), 4, 4, true, 0);',
      'u8g2gl_draw_box(display, u8g2gl_coord_bound(ui_obj_panel.get_x(), 55), u8g2gl_coord_bound(ui_obj_panel.get_y(), 35), 3, 3, true, 0);',
      'u8g2gl_draw_box(display, u8g2gl_coord_bound(ui_obj_panel.get_x(), 27), u8g2gl_coord_bound(ui_obj_panel.get_y(), 34), 6, 2, true, 0);',
      'u8g2gl_draw_box(display, u8g2gl_coord_bound(ui_obj_badge.get_x(), 20), u8g2gl_coord_bound(ui_obj_badge.get_y(), 4), 4, 4, true, 0);',
    ]) {
      expect(unit).toContain(call);
    }
  });

  it('registers each binding after every child is placed, inside the screen’s tree', () => {
    const unit = file('ui_screen_home.cpp');
    const scope = unit.indexOf('    const u8g2gl_event_scope tree_scope(ui_screen_home_objs, ui_screen_home_parents, 5);');
    const lastChild = unit.indexOf('    ui_obj_badge_caption.set_coords(');
    for (const binding of ['    ui_obj_panel.bind_x(&ui_subject_panel_x, 0);', '    ui_obj_badge.bind_y(&ui_subject_badge_y, 0);']) {
      expect(unit.indexOf(binding), binding).toBeGreaterThan(lastChild);
    }
    expect(scope).toBeGreaterThan(0);
    expect(lastChild).toBeGreaterThan(scope);
  });

  it('gives the editor the same rectangles, a bound axis as 0', () => {
    const scene = JSON.parse(editor.files.find((f) => f.path === 'ui_scene.json')!.content) as {
      screens: { name: string; elements: SceneObject[] }[];
    };
    const elements = scene.screens.find((screen) => screen.name === 'home')!.elements;
    const rect = (name: string): readonly number[] | null | undefined => elements.find((e) => e.name === name)?.rect;
    expect(rect('panel')).toEqual([0, 8, 60, 40]);
    expect(rect('title')).toEqual([2, 10, 30, 10]);
    expect(rect('badge')).toEqual([80, 0, 30, 14]);
    expect(rect('badge_caption')).toEqual([82, 2, 12, 10]);
  });
});
