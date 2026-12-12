/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/hybrid-data-golden.test.ts
 * Purpose: Run-time data on a layout + C++ widget (design_spec §6.5): a
 *          `<data>` belongs to any manifest with a C++ class of its own, and
 *          a layout + C++ widget's class has one. Each of its instances gets
 *          exactly what a C++-only collection's instance gets: row storage
 *          sized from its own capacity, the facade, the attach_rows() call and
 *          the editor's fill entry. This pins the `hybrid-data-project`
 *          fixture's generated code, which the C++ suite compiles and fills
 *          (test/test_hybrid_data.cpp) and the designer canvas fills from a
 *          sample set (designer/e2e/hybrid-data.spec.ts).
 * Description: The fixture is generated as the goldens were (refresh-goldens.mjs,
 *              the fixed golden version) and compared byte for byte with
 *              `fixtures/hybrid-data-project/expected/` and its editor target
 *              with `expected_editor/`. Then the init order: the view attached,
 *              the class's setters, its rows, on_view_ready() last, so the
 *              class can use its rows from on_view_ready() on.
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

const fixtureDir = resolve(__dirname, 'fixtures/hybrid-data-project');
const expectedDir = join(fixtureDir, 'expected');
const editorDir = join(fixtureDir, 'expected_editor');

const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
const generated = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });

// file
// A generated file's text, by its path in the output directory.
function file(path: string): string {
  const found = generated.files.find((f) => f.path === path);
  expect(found, path).toBeDefined();
  return found!.content;
}

// lineOf
// The index of the first line of the home screen's unit containing a fragment.
function lineOf(fragment: string): number {
  const index = file('ui_screen_home.cpp')
    .split('\n')
    .findIndex((line) => line.includes(fragment));
  expect(index, fragment).toBeGreaterThanOrEqual(0);
  return index;
}

describe('run-time data on a layout + C++ widget: the hybrid-data-project fixture (design_spec §6.5)', () => {
  it('validates and generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(loaded.model.loadDiagnostics ?? []).toEqual([]);
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((f) => f.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const f of generated.files) {
      expect(f.content, f.path).toBe(readFileSync(join(expectedDir, f.path), 'utf8'));
    }
  });

  it('emits the editor target byte for byte as its golden, with a fill entry for the <data>', () => {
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
    expect(editor.files.map((f) => f.path).sort()).toEqual(readdirSync(editorDir).sort());
    for (const f of editor.files) {
      expect(f.content, f.path).toBe(readFileSync(join(editorDir, f.path), 'utf8'));
    }
    const registry = editor.files.find((f) => f.path === 'ui_editor_registry.cpp')!.content;
    expect(registry).toContain('// <data name="headlines"> → begin(), add_headline() per row, commit()');
  });

  it('sizes each instance’s storage from its own capacity and gives each a facade', () => {
    const screen = file('ui_screen_home.cpp');
    expect(screen).toContain('alignas(4) static uint8_t ui_rows_news_headlines[72];');
    expect(screen).toContain('alignas(4) static uint8_t ui_rows_alerts_headlines[96];');
    const header = file('ui.hpp');
    expect(header).toContain('extern const ui_home_news_headlines_t ui_home_news_headlines;');
    expect(header).toContain('extern const ui_home_alerts_headlines_t ui_home_alerts_headlines;');
  });

  it('attaches the view, calls the setters, attaches the rows, then calls on_view_ready()', () => {
    const view = lineOf('ui_obj_news.u8g2gl_attach_view(&ui_obj_news_line);');
    const setter = lineOf('ui_obj_news.set_start_index(1);');
    const rows = lineOf('ui_obj_news.attach_rows(0, u8g2gl_rows(ui_rows_news_headlines, 3,');
    const ready = lineOf('static_cast<u8g2gl_obj&>(ui_obj_news).on_view_ready();');
    expect(view).toBeLessThan(setter);
    expect(setter).toBeLessThan(rows);
    expect(rows).toBeLessThan(ready);
    // The instance that writes no setter is still attached its rows before its hook.
    expect(lineOf('ui_obj_alerts.attach_rows(0,')).toBeLessThan(lineOf('static_cast<u8g2gl_obj&>(ui_obj_alerts).on_view_ready();'));
  });

  it('leaves the generated base without rows: the storage is the screen’s, handed over through attach_rows()', () => {
    expect(file('wd_headlines_view.hpp')).not.toMatch(/rows|u8g2gl_rows|attach_rows|add_headline/);
  });
});
