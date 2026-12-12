/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/hybrid-static-golden.test.ts
 * Purpose: Static children on a layout + C++ widget (design_spec §6.5): an
 *          `<element>` belongs to any manifest with a C++ class of its own,
 *          and a layout + C++ widget's class has one. Each of its instances
 *          gets exactly what a C++-only widget's instance gets: one access
 *          call per static child, with its arguments, in the firmware init
 *          and in the scene, and the editor registry's add-by-name entry.
 *          This pins the `hybrid-static-project` fixture's generated code,
 *          which the C++ suite compiles and runs (test/test_hybrid_static.cpp)
 *          and the designer edits (designer/e2e/hybrid-static.spec.ts).
 * Description: The fixture is generated as the goldens were (refresh-goldens.mjs,
 *              the fixed golden version) and compared byte for byte with
 *              `fixtures/hybrid-static-project/expected/` and its editor
 *              target with `expected_editor/`. Then the init order: the view
 *              attached, the class's setters, its static children, on_view_ready()
 *              last, so the class has its columns from on_view_ready() on.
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

const fixtureDir = resolve(__dirname, 'fixtures/hybrid-static-project');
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

describe('static children on a layout + C++ widget: the hybrid-static-project fixture (design_spec §6.5)', () => {
  it('validates and generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(loaded.model.loadDiagnostics ?? []).toEqual([]);
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((f) => f.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const f of generated.files) {
      expect(f.content, f.path).toBe(readFileSync(join(expectedDir, f.path), 'utf8'));
    }
  });

  it('emits the editor target byte for byte as its golden, with an add-by-name entry for the <element>', () => {
    expect(editor.files.map((f) => f.path).sort()).toEqual(readdirSync(editorDir).sort());
    for (const f of editor.files) {
      expect(f.content, f.path).toBe(readFileSync(join(editorDir, f.path), 'utf8'));
    }
    const registry = editor.files.find((f) => f.path === 'ui_editor_registry.cpp')!.content;
    expect(registry).toContain('// <column> → add_column()');
    expect(registry).toContain('static_cast<wd_columns*>(obj)->add_column(a0, a1);');
  });

  it('describes each instance’s columns in the scene, in document order, with their arguments', () => {
    const scene = JSON.parse(editor.files.find((f) => f.path === 'ui_scene.json')!.content) as {
      screens: { elements: { name: string; static_children?: { element: string; args: unknown }[] }[] }[];
    };
    const elements = scene.screens[0]!.elements;
    const columns = (name: string) => elements.find((e) => e.name === name)?.static_children?.map((c) => c.element);
    expect(columns('table')).toEqual(['column', 'column', 'column']);
    expect(columns('pair')).toEqual(['column', 'column']);
    // A label inside the view has none of its own.
    expect(columns('table_cell0')).toBeUndefined();
  });

  it('calls add_column() once per child, in document order, with its arguments', () => {
    const init = file('ui_screen_home.cpp');
    expect(init).toContain(
      [
        '    ui_obj_table.add_column(30, U8G2GL_ALIGN_LEFT);  // <column>',
        '    ui_obj_table.add_column(50, U8G2GL_ALIGN_CENTER);  // <column>',
        '    ui_obj_table.add_column(36, U8G2GL_ALIGN_RIGHT);  // <column>',
      ].join('\n'),
    );
    expect(init).toContain(
      ['    ui_obj_pair.add_column(40, U8G2GL_ALIGN_RIGHT);  // <column>', '    ui_obj_pair.add_column(40, U8G2GL_ALIGN_LEFT);  // <column>'].join(
        '\n',
      ),
    );
  });

  it('attaches the view, calls the setters, calls add_column(), then calls on_view_ready()', () => {
    const view = lineOf('ui_obj_table.u8g2gl_attach_view(');
    const setter = lineOf('ui_obj_table.set_gap(2);');
    const column = lineOf('ui_obj_table.add_column(30,');
    const label = lineOf('ui_obj_table_cell0.set_coords(');
    const ready = lineOf('static_cast<u8g2gl_obj&>(ui_obj_table).on_view_ready();');
    expect(view).toBeLessThan(setter);
    expect(setter).toBeLessThan(column);
    // The view's labels are configured after the class's calls, so a layout
    // the class applies waits for on_view_ready().
    expect(column).toBeLessThan(label);
    expect(label).toBeLessThan(ready);
    // The instance that writes no setter still has its columns before its hook.
    expect(lineOf('ui_obj_pair.add_column(40,')).toBeLessThan(lineOf('static_cast<u8g2gl_obj&>(ui_obj_pair).on_view_ready();'));
  });

  it('leaves the generated base without the columns: they are the instance’s, made by the init', () => {
    expect(file('wd_columns_view.hpp')).not.toMatch(/add_column|<column>/);
  });
});
