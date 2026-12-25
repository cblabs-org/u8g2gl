/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/hybrid-golden.test.ts
 * Purpose: Layout + C++ widgets (design_spec §6.5) from the XML to the
 *          generated C++: each one's generated base class `<name>_view.hpp`,
 *          with a typed member for every named element of its `<view>`,
 *          nested ones included and drawing elements left out; the init that
 *          hands each instance its own elements before configuring anything
 *          and calls on_view_ready() last, a nested widget first; and the
 *          budget report saying why each member is an object. The C++ suite
 *          compiles and runs the same goldens (test/test_hybrid_widgets.cpp).
 * Description: The `hybrid-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared byte
 *              for byte with `fixtures/hybrid-project/expected/`, and its
 *              editor target with `expected_editor/`. The edge
 *              cases edit a manifest's text in memory.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { buildGenerateReport } from '../../src/core/generator/report/index.js';
import { parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { findTargetDisplay } from '../../src/core/resolver/index.js';
import { loadProject } from '../../src/node/load-project.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/hybrid-project');
const expectedDir = join(fixtureDir, 'expected');
const METER = 'widgets/wd_meter/wd_meter.xml';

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

// lines
// The trimmed lines of a generated file that contain a fragment, in order.
function lines(path: string, fragment: string): string[] {
  return file(path)
    .split('\n')
    .filter((line) => line.includes(fragment))
    .map((line) => line.trim());
}

describe('layout + C++ widgets: the generated base class and init (design_spec §6.5)', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((f) => f.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const f of generated.files) {
      expect(f.content, f.path).toBe(readFileSync(join(expectedDir, f.path), 'utf8'));
    }
  });

  it('gives the base class a member for every named element with a class, nested ones included, and none for a drawing element', () => {
    expect(lines('wd_meter_view.hpp', '= nullptr;')).toEqual([
      'u8g2gl_label* caption = nullptr;  // <u8g2gl_label name="caption">, line 22',
      'u8g2gl_obj* panel = nullptr;  // <u8g2gl_obj name="panel">, line 24',
      'u8g2gl_label* value = nullptr;  // <u8g2gl_label name="value">, line 25',
    ]);
    expect(file('wd_meter_view.hpp')).not.toContain('rule');
    expect(file('wd_meter_view.hpp')).toContain('class wd_meter_view : public u8g2gl_obj {');
  });

  it('writes each prop= binding into the base: a bind method and an observer calling the prop setter (§13.1)', () => {
    const base = file('wd_meter_view.hpp');
    expect(base).toContain('class wd_meter;');
    expect(lines('wd_meter_view.hpp', 'bool bind_')).toEqual([
      'bool bind_level(u8g2gl_subject_int_base* subject) {',
      'bool bind_online(u8g2gl_subject_bool_base* subject) {',
    ]);
    expect(lines('wd_meter_view.hpp', 'self->set_')).toEqual(['self->set_level(subject->get());', 'self->set_online(subject->get());']);
    expect(base).toContain('template <typename Self = wd_meter>');
    // The class declares neither: its header has no bind method of its own.
    expect(readFileSync(join(fixtureDir, 'widgets/wd_meter/wd_meter.hpp'), 'utf8')).not.toMatch(/bool bind_|add_value_binding/);
    // A hybrid with no prop= binding gets neither the forward declaration nor a template.
    expect(file('wd_pair_view.hpp')).not.toContain('template');
    // Init binds the instance that writes them, last, as any binding.
    expect(lines('ui_screen_home.cpp', '.bind_')).toEqual([
      'ui_obj_right.bind_level(&ui_subject_reading);',
      'ui_obj_right.bind_online(&ui_subject_link_up);',
    ]);
  });

  it('generates the editor target byte for byte as its golden, which the editor host builds', () => {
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
    const dir = join(fixtureDir, 'expected_editor');
    expect(editor.map((f) => f.path).sort()).toEqual(readdirSync(dir).sort());
    for (const f of editor) expect(f.content, f.path).toBe(readFileSync(join(dir, f.path), 'utf8'));
  });

  it("types a nested widget's member as its own class, and includes its header", () => {
    expect(lines('wd_pair_view.hpp', '= nullptr;')).toEqual([
      'u8g2gl_label* title = nullptr;  // <u8g2gl_label name="title">, line 9',
      'wd_meter* inner = nullptr;  // <wd_meter name="inner">, line 11',
    ]);
    // A project class by its path from the output directory (A-1 WO3).
    expect(lines('wd_pair_view.hpp', '#include')).toEqual([
      '#include "../widgets/wd_meter/wd_meter.hpp"',
      '#include "core/u8g2gl_obj.h"',
      '#include "widgets/label/u8g2gl_label.h"',
    ]);
  });

  it("constructs each instance as the widget's own class, and hands each its own elements before configuring anything", () => {
    const unit = 'ui_screen_home.cpp';
    expect(lines(unit, 'static wd_')).toEqual([
      'static wd_meter ui_obj_left;  // 0  layout + C++ widget',
      'static wd_meter ui_obj_right;  // 4  layout + C++ widget',
      'static wd_pair ui_obj_pair;  // 8  layout + C++ widget',
      'static wd_meter ui_obj_pair_inner;  // 10  layout + C++ widget  child of ui_obj_pair',
    ]);
    expect(lines(unit, 'u8g2gl_attach_view(')).toEqual([
      'ui_obj_left.u8g2gl_attach_view(&ui_obj_left_caption, &ui_obj_left_panel, &ui_obj_left_value);',
      'ui_obj_right.u8g2gl_attach_view(&ui_obj_right_caption, &ui_obj_right_panel, &ui_obj_right_value);',
      'ui_obj_pair.u8g2gl_attach_view(&ui_obj_pair_title, &ui_obj_pair_inner);',
      'ui_obj_pair_inner.u8g2gl_attach_view(&ui_obj_pair_inner_caption, &ui_obj_pair_inner_panel, &ui_obj_pair_inner_value);',
    ]);
    const text = file(unit);
    expect(text.indexOf('u8g2gl_attach_view(')).toBeLessThan(text.indexOf('.set_coords('));
  });

  it('calls on_view_ready() after everything else in init, a nested widget before its container', () => {
    const unit = 'ui_screen_home.cpp';
    expect(lines(unit, 'on_view_ready()')).toEqual([
      'static_cast<u8g2gl_obj&>(ui_obj_left).on_view_ready();',
      'static_cast<u8g2gl_obj&>(ui_obj_right).on_view_ready();',
      'static_cast<u8g2gl_obj&>(ui_obj_pair_inner).on_view_ready();',
      'static_cast<u8g2gl_obj&>(ui_obj_pair).on_view_ready();',
    ]);
    const init = file(unit).split('void ui_screen_home_init() {')[1]!.split('\n}\n')[0]!;
    expect(init.lastIndexOf('.set_text(')).toBeLessThan(init.indexOf('on_view_ready()'));
  });

  it("calls a written setter prop on the class after the attach and before on_view_ready(); a default is not restated", () => {
    const unit = 'ui_screen_home.cpp';
    // The right meter's, written on the screen, and the pair's meter's, written in wd_pair's <view>.
    expect(lines(unit, '.set_limit(')).toEqual(['ui_obj_right.set_limit(50);', 'ui_obj_pair_inner.set_limit(75);']);
    const init = file(unit).split('void ui_screen_home_init() {')[1]!.split('\n}\n')[0]!;
    expect(init.lastIndexOf('u8g2gl_attach_view(')).toBeLessThan(init.indexOf('.set_limit('));
    expect(init.lastIndexOf('.set_limit(')).toBeLessThan(init.indexOf('on_view_ready()'));
  });

  it('says in the budget report that each member is an object because its widget points at it', () => {
    const target = loaded.model.project.targets[0]!;
    const display = findTargetDisplay(target, loaded.model.catalogue);
    const report = buildGenerateReport({
      globals: loaded.model.globals,
      manifests: loaded.model.manifests,
      realised: generated.realised ?? [],
      resolved: generated.resolved ?? [],
      capacities: generated.capacities!,
      target,
      ...(display !== undefined ? { display } : {}),
      generatorVersion: GOLDEN_GENERATOR_VERSION,
      images: compiledAssets.images,
      compiledFonts: compiledAssets.fonts,
    });
    const elements = report.realisation.screens.flatMap((s) => s.elements);
    const pointed = elements.filter((e) => e.reasons.includes('typed_child_pointer')).map((e) => e.name);
    // Every member of every instance: three in each of three meters, two in the pair.
    expect(pointed).toHaveLength(11);
    expect(pointed).toContain('left_value');
    expect(pointed).toContain('pair_inner_value');
    expect(elements.filter((e) => e.tag === 'u8g2gl_hline').every((e) => e.realisation === 'draw_calls')).toBe(true);
  });
});

describe('layout + C++ widgets: the edges', () => {
  it("refuses a widget whose base class name another element already takes, naming the widget's file", async () => {
    // A layout widget named wd_meter_view: the base class would be two classes.
    const clash = parseWidgetManifestFile(
      '<widget name="wd_meter_view">\n    <api />\n    <view>\n        <u8g2gl_hline name="r" x="0" y="0" width="4" />\n    </view>\n</widget>\n',
      'widgets/wd_meter_view/wd_meter_view.xml',
    ).value!;
    const manifests = frameworkRegistry([...loaded.model.manifests.declaredComposites, clash]);
    const result = generate({ ...loaded.model, manifests, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
    const found = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.GENERATED_NAME_COLLISION);
    expect(found.map((d) => [d.severity, d.file, d.offendingText])).toEqual([['error', METER, 'wd_meter']]);
    expect(found[0]?.message).toContain("'wd_meter_view'");
  });
});
