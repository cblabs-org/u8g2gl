/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/label-classes.test.ts
 * Purpose: Which class a `<u8g2gl_label>` compiles to (design_spec §6.3): the
 *          plain one unless it scrolls or may, so a design with no scrolling
 *          label links no scrolling code, and one answer everywhere the class
 *          is named. Also that the declaration behind it is the framework's
 *          alone: a project manifest's `<variant>` is an unknown element.
 * Description: `test/label_classes/`, which the C++ suite compiles for both
 *              targets, is regenerated and compared byte for byte. The rest is
 *              small projects in memory: each mode, a mode not known when
 *              generating, and widgets extending the label.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { buildGenerateReport } from '../../src/core/generator/report/index.js';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import { parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { loadProject } from '../../src/node/load-project.js';

/** Must match refresh-goldens.mjs. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const FIXTURE = resolve(__dirname, '../../../test/label_classes');
const loaded = loadProject(FIXTURE);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
const framework = parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests;

/** A widget extending the label, with a `<view>` or a C++ class alone. */
function extending(name: string, base: string, view: string): string {
  return `<widget name="${name}" extends="${base}"><api />${view}</widget>`;
}

/** The fixture's project with one screen of these elements, and these widgets, generated. */
function build(elements: string, widgets: readonly string[] = [], errors: readonly string[] = []): ReturnType<typeof generate> {
  const project = widgets.map((xml, index) => {
    const parsed = parseWidgetManifestFile(xml, `widgets/w${index}/w${index}.xml`);
    expect(parsed.diagnostics).toEqual([]);
    return parsed.value!;
  });
  const screen = parseScreenFile(`<screen name="s"><view>${elements}</view></screen>`, 'screens/screen_s.xml');
  expect(screen.diagnostics).toEqual([]);
  const result = generate({
    ...loaded.model,
    screens: [screen.value!],
    manifests: buildManifestRegistry({ framework, project }),
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    compiledAssets,
  });
  // An attribute only the scrolling class has is a warning on the plain one.
  expect(result.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code}: ${d.message}`)).toEqual(errors);
  return result;
}

/** An element of the label's kind, with these attributes besides. */
function label(name: string, attributes: string, tag = 'u8g2gl_label'): string {
  return `<${tag} name="${name}" x="0" y="0" width="60" height="10" font="u8g2_font_6x10_tr" text="t" ${attributes} />`;
}

/** A generated file's text. */
function file(result: ReturnType<typeof generate>, path: string): string {
  const found = result.files.find((candidate) => candidate.path === path);
  expect(found, path).toBeDefined();
  return found!.content;
}

describe('the class a label compiles to', () => {
  it.each([
    ['', 'u8g2gl_label'],
    ['long_mode="clip"', 'u8g2gl_label'],
    ['long_mode="dots"', 'u8g2gl_label'],
    ['long_mode="scroll"', 'u8g2gl_scroll_label'],
    ['long_mode="scroll_circular"', 'u8g2gl_scroll_label'],
    ['long_mode="wrap"', 'u8g2gl_wrap_label'],
    ['long_mode="wrap" rotation="0" scale="1"', 'u8g2gl_wrap_label'],
    ['rotation="0" scale="1"', 'u8g2gl_label'],
    ['rotation="90"', 'u8g2gl_turned_label'],
    ['long_mode="dots" scale="2"', 'u8g2gl_turned_label'],
    ['long_mode="scroll" rotation="0"', 'u8g2gl_scroll_label'],
    ['long_mode="scroll" rotation="270" scale="2"', 'u8g2gl_turned_scroll_label'],
  ])('%s: one class in the object, its handle, ui.hpp, the include and the budget', (attributes, cls) => {
    const result = build(label('one', attributes));
    const unit = file(result, 'ui_screen_s.cpp');
    expect(unit).toContain(`static ${cls} ui_obj_one;`);
    expect(unit).toContain(`${cls}& ui_s_one = ui_obj_one;`);
    expect(unit).toContain(`#include "widgets/label/${cls}.h"`);
    expect(file(result, 'ui.hpp')).toContain(`extern ${cls}& ui_s_one;`);
    if (cls === 'u8g2gl_label') {
      // Naming the scrolling class anywhere is what would link it.
      for (const { path, content } of result.files) expect(content, path).not.toMatch(/u8g2gl_(scroll|turned|wrap)/);
    }
  });

  it('names both classes in the budget report when a build has both', () => {
    const report = JSON.stringify(
      buildGenerateReport({
        globals: loaded.model.globals,
        manifests: loaded.model.manifests,
        ...generatedModel(),
        target: loaded.model.project.targets[0]!,
        generatorVersion: GOLDEN_GENERATOR_VERSION,
      }),
    );
    expect(report).toContain('u8g2gl_label');
    expect(report).toContain('u8g2gl_scroll_label');
  });

  it('is the scrolling one when a widget prop supplies the mode, whatever the instances pass', () => {
    const card =
      '<widget name="card"><api><prop name="mode" type="enum" values="clip,dots,scroll,scroll_circular" default="clip" /></api>' +
      `<view>${label('line', 'long_mode="$mode"')}</view></widget>`;
    const result = build('<card name="c" x="0" y="0" width="60" height="10" mode="dots" />', [card]);
    expect(file(result, 'ui_screen_s.cpp')).toContain('static u8g2gl_scroll_label ui_obj_c_line;');
  });

  it('wraps with its own settings and no scrolling or turning ones', () => {
    const unit = file(build(label('one', 'long_mode="wrap" line_spacing="-1" max_lines="3" scroll_px_per_sec="9"')), 'ui_screen_s.cpp');
    expect(unit).toContain('ui_obj_one.set_long_mode(U8G2GL_LONG_WRAP);');
    expect(unit).toContain('ui_obj_one.set_line_spacing(-1);');
    expect(unit).toContain('ui_obj_one.set_max_lines(3);');
    expect(unit).not.toContain('set_scroll_px_per_sec');
    expect(file(build(label('one', 'long_mode="scroll" max_lines="3"')), 'ui_screen_s.cpp')).not.toContain('set_max_lines');
  });

  it('is refused where no class does all that is asked', () => {
    const news = extending('news', 'u8g2gl_label', '<view><u8g2gl_hline name="rule" x="0" y="9" width="60" /></view>');
    const card =
      '<widget name="card"><api><prop name="mode" type="enum" values="clip,wrap" default="clip" /></api>' +
      `<view>${label('line', 'long_mode="$mode"')}</view></widget>`;
    const use = (mode: string): string => `<card name="c" x="0" y="0" width="60" height="10" mode="${mode}" />`;
    const code = DIAGNOSTIC_CODES.OVERCONSTRAINED;
    build(label('one', 'long_mode="wrap" scale="2"'), [], [
      `${code}: <u8g2gl_label> 'one' has long_mode="wrap", which cannot be used with scale. Remove one.`,
    ]);
    build(label('a', 'long_mode="wrap"', 'news') + label('b', 'long_mode="scroll"', 'news'), [news], [
      `${code}: <news> 'a' has long_mode="wrap", which cannot be used with long_mode="scroll" or "scroll_circular" on any <news>, as they share one class. Remove one.`,
    ]);
    build(use('wrap'), [card], [
      `${code}: <u8g2gl_label> 'line' is given long_mode="wrap" by a widget's property, and its class is chosen from what the element itself says. Write long_mode="wrap" on the element.`,
    ]);
    expect(file(build(use('clip'), [card]), 'ui_screen_s.cpp')).toContain('static u8g2gl_scroll_label ui_obj_c_line;');
    const all = build(label('a', 'long_mode="wrap"', 'news') + label('b', 'long_mode="dots"', 'news'), [news]);
    expect(file(all, 'wd_news_view.hpp'.replace('wd_', ''))).toContain('u8g2gl_wrap_label');
  });

  it('asks only for what a widget prop may supply, not for every class', () => {
    const card = (attributes: string): string =>
      '<widget name="card"><api><prop name="turn" type="enum" values="0,90" default="0" /></api>' +
      `<view>${label('line', attributes)}</view></widget>`;
    const use = '<card name="c" x="0" y="0" width="60" height="10" />';
    expect(file(build(use, [card('rotation="$turn"')]), 'ui_screen_s.cpp')).toContain('static u8g2gl_turned_label ui_obj_c_line;');
    expect(file(build(use, [card('rotation="$turn" long_mode="scroll"')]), 'ui_screen_s.cpp')).toContain(
      'static u8g2gl_turned_scroll_label ui_obj_c_line;',
    );
  });

  it('emits rotation and scale only where the class has the setters, and no scroll setting on a turned one', () => {
    const unit = (attributes: string): string => file(build(label('one', attributes)), 'ui_screen_s.cpp');
    expect(unit('rotation="0" scale="1"')).not.toMatch(/set_rotation|set_scale/);
    expect(unit('rotation="180"')).toContain('ui_obj_one.set_rotation(180);');
    const turned = unit('scale="2" scroll_px_per_sec="40"');
    expect(turned).toContain('ui_obj_one.set_scale(2);');
    expect(turned).not.toContain('set_scroll_px_per_sec');
  });

  it('emits a scroll-only property only where the class has the setter', () => {
    const speed = 'scroll_px_per_sec="40" initial_delay_ms="1" static_dwell_ms="2"';
    expect(file(build(label('one', `long_mode="dots" ${speed}`)), 'ui_screen_s.cpp')).not.toMatch(/set_scroll_px|_delay_ms\(|_dwell_ms\(/);
    expect(file(build(label('one', `long_mode="scroll" ${speed}`)), 'ui_screen_s.cpp')).toContain('ui_obj_one.set_scroll_px_per_sec(40);');
  });
});

describe('a widget extending the label', () => {
  const RULE = '<view><u8g2gl_hline name="rule" x="0" y="9" width="60" /></view>';
  const hybrid = extending('wd_h', 'u8g2gl_label', RULE);
  const child = extending('wd_i', 'wd_h', RULE);

  it('with a <view>, gets the base its instances need', () => {
    // The firmware's base: the header with the editor's branch taken out.
    const base = (elements: string, widgets = [hybrid]): string => {
      const header = file(build(elements, widgets), 'wd_h_view.hpp').replace(/#ifdef U8G2GL_EDITOR[\s\S]*?#(else|endif)/g, '');
      return /class wd_h_view : public (\w+)/.exec(header)?.[1] ?? '';
    };
    expect(base(label('a', 'long_mode="dots"', 'wd_h'))).toBe('u8g2gl_label');
    expect(base(label('a', '', 'wd_h') + label('b', 'long_mode="scroll"', 'wd_h'))).toBe('u8g2gl_scroll_label');
    // One scrolls and another is turned: the base does both.
    expect(base(label('a', 'rotation="90"', 'wd_h') + label('b', 'long_mode="scroll"', 'wd_h'))).toBe('u8g2gl_turned_scroll_label');
    expect(base(label('a', 'scale="2"', 'wd_h'))).toBe('u8g2gl_turned_label');
    // Another label scrolling is no reason for this widget to.
    expect(base(label('a', '', 'wd_h') + label('b', 'long_mode="scroll"'))).toBe('u8g2gl_label');
    // One extending it derives from it, so shares its base.
    expect(base(label('a', 'long_mode="scroll"', 'wd_i'), [hybrid, child])).toBe('u8g2gl_scroll_label');
    // Used by no screen, it still has a header, over the plain label.
    expect(base(label('a', 'long_mode="scroll"'))).toBe('u8g2gl_label');
  });

  it('has the base with every setter in the editor build, whatever the firmware needs', () => {
    expect(file(build(label('a', '', 'wd_h'), [hybrid]), 'wd_h_view.hpp')).toContain(
      '#ifdef U8G2GL_EDITOR\n// The designer sets any value while it runs, so its base has every setter.\nclass wd_h_view : public u8g2gl_turned_scroll_label {',
    );
  });

  it('reaches a scrolling label in its <view> through a member of that class, the type init passes', () => {
    const view = `<view>${label('still', '')}${label('moving', 'long_mode="scroll"')}</view>`;
    const result = build('<wd_p name="p" x="0" y="0" width="60" height="10" />', [extending('wd_p', 'u8g2gl_obj', view)]);
    const base = file(result, 'wd_p_view.hpp');
    expect(base).toContain('u8g2gl_label* still = nullptr;');
    expect(base).toContain('u8g2gl_scroll_label* moving = nullptr;');
    expect(file(result, 'ui_screen_s.cpp')).toContain('static u8g2gl_scroll_label ui_obj_p_moving;');
  });

  it('with a class alone, sets every property written: only its C++ knows its base', () => {
    const result = build(label('a', 'long_mode="dots" scroll_px_per_sec="40"', 'wd_c'), [extending('wd_c', 'u8g2gl_label', '')]);
    expect(file(result, 'ui_screen_s.cpp')).toContain('ui_obj_a.set_scroll_px_per_sec(40);');
  });
});

describe('the declaration', () => {
  it('is refused in a project manifest, as any unknown element is', () => {
    const xml =
      '<widget name="wd_x" extends="u8g2gl_obj"><api><variant class="wd_y" when="m" values="a" /></api></widget>';
    const result = parseWidgetManifestFile(xml, 'widgets/wd_x/wd_x.xml');
    expect(result.value).toBeUndefined();
    expect(result.diagnostics.map((d) => [d.code, d.message])).toEqual([
      [DIAGNOSTIC_CODES.MALFORMED_XML, "Unknown element '<variant>' in <api>"],
    ]);
  });
});

// generatedModel
// The fixture generated for its firmware, with the parts later stages read.
function generatedModel() {
  const firmware = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
  if (firmware.realised === undefined || firmware.resolved === undefined || firmware.capacities === undefined) {
    throw new Error(`the fixture did not generate: ${JSON.stringify(firmware.diagnostics)}`);
  }
  return {
    files: firmware.files,
    realised: firmware.realised,
    resolved: firmware.resolved,
    capacities: firmware.capacities,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
    bdfLicenceFiles: loaded.bdfLicenceFiles,
    target: firmware.target ?? '',
  };
}

describe('the label-classes fixture is exactly what the generator writes (§13.9)', () => {
  it('regenerates both targets with an empty diff', () => {
    const model = generatedModel();
    const editor = emitEditorFiles({
      project: loaded.model.project,
      globals: loaded.model.globals,
      screens: loaded.model.screens,
      manifests: loaded.model.manifests,
      generatorVersion: GOLDEN_GENERATOR_VERSION,
      ...model,
    }).files;
    for (const [files, sub] of [
      [model.files, 'generated'],
      [editor, 'generated_editor'],
    ] as const) {
      expect(readdirSync(join(FIXTURE, sub)).sort()).toEqual(files.map((f) => f.path).sort());
      for (const f of files) expect(readFileSync(join(FIXTURE, sub, f.path), 'utf-8'), f.path).toBe(f.content);
    }
  });
});
