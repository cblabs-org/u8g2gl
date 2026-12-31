/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/log-golden.test.ts
 * Purpose: `<u8g2gl_log>` from the XML to the generated C++: its
 *          cells come from the generic `<buffer>`, `columns × rows` bytes per
 *          instance, attached after its setters and stated in §18; its lines
 *          come from `bind_line`; and the validator holds an instance to its
 *          manifest: a font is required, `columns` and `rows` are 1 to 255,
 *          and a proportional built-in font is warned. None of it is
 *          log-specific code ([D-17]): the manifest says all of it.
 * Description: The `log-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared byte
 *              for byte with its `expected/` and `expected_editor/`. The
 *              validator cases edit the fixture's screen and globals text in
 *              memory.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { BUFFER_STORAGE_ITEM, buildGenerateReport, MEASURED_KIND } from '../../src/core/generator/report/index.js';
import { parseGlobalsFile, parseScreenFile } from '../../src/core/parser/index.js';
import { findTargetDisplay } from '../../src/core/resolver/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { validateFontWidths } from '../../src/core/validator/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** Must match refresh-goldens.mjs. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/log-project');
const SCREEN = 'screens/screen_boot.xml';
const screenText = readFileSync(join(fixtureDir, SCREEN), 'utf8');
const globalsText = readFileSync(join(fixtureDir, 'globals.xml'), 'utf8');

// generateWith
// The fixture generated, with its screen's or its globals' text replaced when
// one is given; the editor files and the §18 report beside the firmware.
async function generateWith(screen?: string, globals?: string) {
  const loaded = loadProject(fixtureDir);
  let model = loaded.model;
  if (screen !== undefined) {
    model = { ...model, screens: [parseScreenFile(screen, SCREEN).value!] };
  }
  if (globals !== undefined) {
    model = { ...model, globals: parseGlobalsFile(globals, 'globals.xml').value! };
  }
  const compiledAssets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
  const result = generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
  if (result.realised === undefined || result.resolved === undefined || result.capacities === undefined) {
    return { result, editor: [], report: undefined };
  }
  const editor = emitEditorFiles({
    project: model.project,
    globals: model.globals,
    screens: model.screens,
    realised: result.realised,
    resolved: result.resolved,
    manifests: model.manifests,
    capacities: result.capacities,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
    bdfLicenceFiles: loaded.bdfLicenceFiles,
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    target: result.target ?? '',
  }).files;
  const target = model.project.targets[0]!;
  const display = findTargetDisplay(target, model.catalogue);
  const report = buildGenerateReport({
    globals: model.globals,
    manifests: model.manifests,
    realised: result.realised,
    resolved: result.resolved,
    capacities: result.capacities,
    target,
    ...(display !== undefined ? { display } : {}),
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
  });
  return { result, editor, report };
}

const generated = await generateWith();
const unit = generated.result.files.find((file) => file.path === 'ui_screen_boot.cpp')?.content ?? '';

// screenWith
// The fixture's screen with the console's attributes replaced by `attributes`.
function screenWith(attributes: string): string {
  return screenText.replace(/<u8g2gl_log[^>]*\/>/s, `<u8g2gl_log name="console" x="0" y="0" width="128" height="64" ${attributes} />`);
}

describe('<u8g2gl_log> generates from its manifest alone', () => {
  it('regenerates both targets with no diagnostic, every file byte for byte as its golden', () => {
    expect(generated.result.diagnostics).toEqual([]);
    for (const [files, sub] of [
      [generated.result.files, 'expected'],
      [generated.editor, 'expected_editor'],
    ] as const) {
      expect(files.map((file) => file.path).sort()).toEqual(readdirSync(join(fixtureDir, sub)).sort());
      for (const file of files) {
        expect(file.content, `${sub}/${file.path}`).toBe(readFileSync(join(fixtureDir, sub, file.path), 'utf8'));
      }
    }
  });

  it('gives the console columns × rows bytes, attached after its setters, then binds its lines', () => {
    expect(unit).toContain('alignas(4) static uint8_t ui_buffer_console_cells[200];');
    const lines = unit.split('\n').map((line) => line.trim());
    const at = (text: string): number => lines.findIndex((line) => line.startsWith(text));
    expect(at('ui_obj_console.set_rows(8);')).toBeGreaterThan(at('ui_obj_console.set_columns(25);'));
    expect(at('ui_obj_console.attach_buffer(0, ui_buffer_console_cells')).toBeGreaterThan(at('ui_obj_console.set_rows(8);'));
    expect(at('ui_obj_console.bind_line(&ui_subject_boot_status);')).toBeGreaterThan(at('ui_obj_console.attach_buffer('));
  });

  it('states the buffer in §18 as columns × rows', () => {
    const lines = generated.report!.budget.ram.filter((line) => line.item === BUFFER_STORAGE_ITEM);
    expect(lines.map((line) => line.names?.[0])).toEqual(['boot.console.cells']);
    const figure = lines[0]!.figure;
    expect(figure.kind === MEASURED_KIND && figure.bytes).toBe(200);
    expect(figure.kind === MEASURED_KIND && figure.derivation).toContain('columns 25 × rows 8 = 200 bytes');
  });

  it("sizes an instance that writes neither prop by the manifest's defaults, 21 × 8", async () => {
    const { result } = await generateWith(screenWith('font="u8g2_font_5x7_mf"'));
    expect(result.diagnostics).toEqual([]);
    const text = result.files.find((file) => file.path === 'ui_screen_boot.cpp')!.content;
    expect(text).toContain('alignas(4) static uint8_t ui_buffer_console_cells[168];');
    expect(text).not.toContain('set_columns');
  });
});

describe('the validator holds an instance to the manifest', () => {
  it('requires a font', async () => {
    const { result } = await generateWith(screenWith('columns="25" rows="8"'));
    expect(result.diagnostics).toMatchObject([{ code: DIAGNOSTIC_CODES.MISSING_REQUIRED, severity: 'error' }]);
    expect(result.diagnostics[0]!.message).toContain('font');
  });

  it('refuses columns or rows outside 1 to 255, at the attribute', async () => {
    for (const [attributes, value] of [
      ['columns="0" rows="8"', '0'],
      ['columns="25" rows="256"', '256'],
    ] as const) {
      const { result } = await generateWith(screenWith(`font="u8g2_font_5x7_mf" ${attributes}`));
      expect(result.diagnostics, attributes).toMatchObject([
        { code: DIAGNOSTIC_CODES.OUT_OF_BOUNDS, severity: 'error', offendingText: value },
      ]);
    }
  });

  it('takes a fixed-width font whose name does not say so', async () => {
    const globals = globalsText.replace('<builtin name="u8g2_font_5x7_mf" />', '<builtin name="u8g2_font_5x7_tf" />');
    const { result } = await generateWith(screenWith('font="u8g2_font_5x7_tf"'), globals);
    expect(result.diagnostics).toEqual([]);
  });

  it('warns for a proportional built-in font, and still generates', async () => {
    const globals = globalsText.replace('<builtin name="u8g2_font_5x7_mf" />', '<builtin name="u8g2_font_helvB08_tf" />');
    const { result } = await generateWith(screenWith('font="u8g2_font_helvB08_tf"'), globals);
    expect(result.diagnostics).toMatchObject([
      { code: DIAGNOSTIC_CODES.PROPORTIONAL_FONT, severity: 'warning', offendingText: 'u8g2_font_helvB08_tf' },
    ]);
    expect(result.diagnostics[0]!.message).toContain('3 to 11 pixels wide');
    expect(result.files.length).toBeGreaterThan(0);
  });

  it('warns when a named style supplies the proportional font', async () => {
    const globals = globalsText
      .replace('<builtin name="u8g2_font_5x7_mf" />', '<builtin name="u8g2_font_helvB08_tf" />')
      .replace('</globals>', '    <styles>\n        <style name="console" font="u8g2_font_helvB08_tf" />\n    </styles>\n</globals>');
    const { result } = await generateWith(screenWith('style="console"'), globals);
    expect(result.diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.PROPORTIONAL_FONT]);
  });

  it('never warns for a <bdf> font, which is not measured', () => {
    // The font pass alone: a <bdf> needs a file on disk to compile, and what
    // is judged here is only that its name is never read as a width.
    const { model } = loadProject(fixtureDir);
    const globals = parseGlobalsFile(
      globalsText.replace('<builtin name="u8g2_font_5x7_mf" />', '<bdf name="console_5x7_tf" src="fonts/console.bdf" />'),
      'globals.xml',
    ).value!;
    const screens = [parseScreenFile(screenWith('font="console_5x7_tf"'), SCREEN).value!];
    expect(validateFontWidths({ ...model, globals, screens })).toEqual([]);
    const builtin = parseGlobalsFile(
      globalsText.replace('<builtin name="u8g2_font_5x7_mf" />', '<builtin name="u8g2_font_helvB08_tf" />'),
      'globals.xml',
    ).value!;
    const proportional = [parseScreenFile(screenWith('font="u8g2_font_helvB08_tf"'), SCREEN).value!];
    expect(validateFontWidths({ ...model, globals: builtin, screens: proportional })).toHaveLength(1);
  });
});
