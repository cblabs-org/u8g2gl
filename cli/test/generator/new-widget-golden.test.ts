/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/new-widget-golden.test.ts
 * Purpose: Widgets exactly as the designer's New widget… writes them — one
 *          layout, one layout + C++ and one C++, the C++ stubs unedited —
 *          generate cleanly for the firmware and the editor, so a new widget
 *          builds as written. The designer's unit suite holds the fixture's
 *          widget files to what New widget… writes today; the C++ suite
 *          compiles and runs these goldens with the stubs
 *          (test/test_new_widget_stubs.cpp); the editor build compiles them
 *          with Emscripten (editor-wasm-build.test.ts).
 * Description: The `new-widget-project` fixture is generated as the goldens
 *              were (refresh-goldens.mjs, the fixed golden version) and
 *              compared byte for byte with its `expected/` and
 *              `expected_editor/`, as the hybrid fixture's are.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** Must match refresh-goldens.mjs. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/new-widget-project');

const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
const generated = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets, bdfLicenceFiles: loaded.bdfLicenceFiles });

// expectGolden
// Every file, and no other, byte for byte as its golden in `dir`.
function expectGolden(files: readonly { path: string; content: string }[], dir: string): void {
  expect(files.map((f) => f.path).sort()).toEqual(readdirSync(dir).sort());
  for (const f of files) expect(f.content, f.path).toBe(readFileSync(join(dir, f.path), 'utf8'));
}

describe('a widget as New widget… writes it, of each kind', () => {
  it('generates for the firmware without a diagnostic, byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    expectGolden(generated.files, join(fixtureDir, 'expected'));
  });

  it('generates for the editor byte for byte as its golden', () => {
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
    }).files;
    expectGolden(editor, join(fixtureDir, 'expected_editor'));
  });

  it('constructs the layout + C++ and the C++ widget as their own classes, and the layout one as a container', () => {
    const unit = generated.files.find((f) => f.path === 'ui_screen_home.cpp')!.content;
    expect(unit).toContain('static wd_new_hybrid ui_obj_hybrid_1;');
    expect(unit).toContain('static wd_new_cpp ui_obj_cpp_1;');
    expect(unit).toContain('ui_obj_hybrid_1.u8g2gl_attach_view();');
    expect(unit).toContain('static_cast<u8g2gl_obj&>(ui_obj_hybrid_1).on_view_ready();');
    expect(unit).not.toContain('wd_new_layout ');
  });
});
