/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/container-move-golden.test.ts
 * Purpose: Pins the `container-move-project` fixture's generated code: a
 *          layout + C++ widget whose class moves a container of its <view>,
 *          which the C++ suite compiles and runs with the class
 *          (test/test_container_move_fixture.cpp), the editor host builds
 *          (test/test_container_move_editor.cpp) and the designer canvas runs.
 *          The runtime carries the container's objects; what the generator
 *          must do is spell its drawn elements from the container's current
 *          corner and scope init to the screen's tree (§7.2).
 * Description: The fixture is generated as the goldens were (refresh-goldens.mjs,
 *              the fixed golden version) and compared byte for byte with
 *              `expected/` and `expected_editor/`; then the three things the
 *              move depends on are checked by name.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/container-move-project');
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

/** The scene's draw-call element, as the host reads it. */
interface SceneDrawCall {
  readonly name: string;
  readonly container?: number;
  readonly arguments: readonly { readonly name: string; readonly axis?: string; readonly origin?: number }[];
}

describe('a class moving a container of its view: the container-move-project fixture (§7.2)', () => {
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

  it("spells the tray's drawn elements from the tray's current corner, bound or not", () => {
    const unit = file('ui_screen_home.cpp');
    expect(unit).toContain(
      'u8g2gl_draw_hline(display, u8g2gl_coord_bound(ui_obj_slider_tray.get_x(), 2), u8g2gl_coord_bound(ui_obj_slider_tray.get_y(), 15), 20);',
    );
    expect(unit).toContain(
      'u8g2gl_draw_box(display, u8g2gl_coord_bound(ui_obj_slider_tray.get_x(), ui_subject_dot_x.get()), ' +
        'u8g2gl_coord_bound(ui_obj_slider_tray.get_y(), 13), 3, 3, true, 0);',
    );
  });

  it("gives the bound object child its tray's designed corner, which the runtime then moves", () => {
    expect(file('ui_screen_home.cpp')).toContain('    ui_obj_slider_pip.bind_x(&ui_subject_dot_x, 10);');
  });

  it("opens the screen's tree for the whole of init, before the view is ready", () => {
    const unit = file('ui_screen_home.cpp');
    const scope = unit.indexOf('    const u8g2gl_event_scope tree_scope(ui_screen_home_objs, ui_screen_home_parents, 4);');
    const ready = unit.indexOf('static_cast<u8g2gl_obj&>(ui_obj_slider).on_view_ready();');
    expect(scope).toBeGreaterThan(0);
    expect(ready).toBeGreaterThan(scope);
  });

  it("opens the home screen's tree in each facade call, whichever screen is shown", () => {
    const unit = file('ui_screen_home.cpp');
    const scope = '    const u8g2gl_event_scope tree_scope(ui_screen_home_objs, ui_screen_home_parents, 4);';
    for (const method of ['void ui_home_slider_shifts_t::begin() const {', 'bool ui_home_slider_shifts_t::add_row(int32_t dx) const {', 'void ui_home_slider_shifts_t::commit() const {']) {
      expect(unit, method).toContain(`${method}\n${scope}\n`);
    }
    expect(unit.indexOf('static const uint8_t ui_screen_home_parents[]')).toBeLessThan(unit.indexOf('const ui_home_slider_shifts_t ui_home_slider_shifts{};'));
  });

  it('marks the drawn elements in the scene relative to the tray, object 1', () => {
    const scene = JSON.parse(editor.files.find((f) => f.path === 'ui_scene.json')!.content) as {
      screens: { name: string; elements: SceneDrawCall[] }[];
    };
    const elements = scene.screens.find((screen) => screen.name === 'home')!.elements;
    for (const name of ['slider_mark', 'slider_dot']) {
      const call = elements.find((e) => e.name === name)!;
      expect(call.container, name).toBe(1);
      expect(call.arguments.filter((a) => a.axis !== undefined).map((a) => a.name), name).toEqual(['x', 'y']);
      expect(call.arguments.some((a) => a.origin !== undefined), name).toBe(false);
    }
  });
});
