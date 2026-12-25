/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/buffer-fixture.test.ts
 * Purpose: Instance buffers' generated half (schema 0.7 `<buffer>`, design_spec
 *          §9.7), on test/buffer_data's test widget, which no framework
 *          element shares: per instance one static array, the product of its
 *          own props, attached after its setters; §18 states each array with
 *          its derivation; the editor registry carries each buffer's factors
 *          for the host to size it by. The fixture the C++ suite
 *          (test_buffer_fixture.cpp) and the buffer Wasm test compile must
 *          regenerate byte for byte.
 * Description: Reads the fixture through `loadProject()`, generates both
 *              targets exactly as refresh-goldens.mjs does, builds its §18
 *              report, and compares. The figures here are the ones
 *              test_buffer_fixture.cpp holds the arrays' sizeof to.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { BUFFER_STORAGE_ITEM, buildGenerateReport, MEASURED_KIND } from '../../src/core/generator/report/index.js';
import { findTargetDisplay } from '../../src/core/resolver/index.js';
import { formatBudgetReport } from '../../src/node/format-budget.js';
import { loadProject } from '../../src/node/load-project.js';

/** Must match refresh-goldens.mjs. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const FIXTURE = resolve(__dirname, '../../../test/buffer_data');

/** Both targets' files and the §18 report, as refresh-goldens.mjs and the CLI make them. */
async function regenerate() {
  const loaded = loadProject(FIXTURE);
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  const result = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets, bdfLicenceFiles: loaded.bdfLicenceFiles });
  if (result.realised === undefined || result.resolved === undefined || result.capacities === undefined) {
    throw new Error(`buffer_data did not generate: ${JSON.stringify(result.diagnostics)}`);
  }
  const editor = emitEditorFiles({
    project: loaded.model.project,
    globals: loaded.model.globals,
    screens: loaded.model.screens,
    realised: result.realised,
    resolved: result.resolved,
    manifests: loaded.model.manifests,
    capacities: result.capacities,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
    bdfLicenceFiles: loaded.bdfLicenceFiles,
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    target: result.target ?? '',
  }).files;
  const target = loaded.model.project.targets[0]!;
  const display = findTargetDisplay(target, loaded.model.catalogue);
  const report = buildGenerateReport({
    globals: loaded.model.globals,
    manifests: loaded.model.manifests,
    realised: result.realised,
    resolved: result.resolved,
    capacities: result.capacities,
    target,
    ...(display !== undefined ? { display } : {}),
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
  });
  return { firmware: result.files, editor, diagnostics: result.diagnostics, report };
}

const generated = regenerate();

describe("§18 states each instance's buffer, with its derivation", () => {
  it('one measured line per instance and buffer, named screen.element.buffer', async () => {
    const { report } = await generated;
    const lines = report.budget.ram.filter((line) => line.item === BUFFER_STORAGE_ITEM);
    expect(lines.map((line) => [line.names?.[0], line.figure.kind === MEASURED_KIND ? line.figure.bytes : -1])).toEqual([
      ['board.wide.cells', 36],
      ['board.wide.scratch', 8],
      ['board.plain.cells', 8],
      ['board.plain.scratch', 8],
    ]);
    const wide = lines[0]!.figure;
    expect(wide.kind === MEASURED_KIND && wide.derivation).toContain('cols 12 × lines 3 = 36 bytes');
  });

  it('prints each in the text report, with its derivation', async () => {
    const { report } = await generated;
    const text = formatBudgetReport(report);
    expect(text).toContain('board.wide.cells');
    expect(text).toContain('cols 4 × lines 2 = 8 bytes');
  });
});

describe('the editor registry carries each buffer for the host to size', () => {
  it("lists each buffer's factors, a prop with its default and a literal as its value", async () => {
    const { editor } = await generated;
    const text = editor.find((file) => file.path === 'ui_editor_registry.cpp')!.content;
    expect(text).toContain('static const u8g2gl_editor_count ui_editor_tw_buffer_probe_cells_factors[] = {{"cols", 4}, {"lines", 2}};');
    expect(text).toContain('static const u8g2gl_editor_count ui_editor_tw_buffer_probe_scratch_factors[] = {{nullptr, 8}};');
    expect(text).toContain('    {"cells", ui_editor_tw_buffer_probe_cells_factors, 2},');
    expect(text).toMatch(/0, 0,\n\s+nullptr, nullptr, 0,\n\s+ui_editor_tw_buffer_probe_buffers, 2\},/);
  });

  it('leaves a class with no buffer ending at its counts, as before', async () => {
    const { editor } = await generated;
    const text = editor.find((file) => file.path === 'ui_editor_registry.cpp')!.content;
    expect(text).toMatch(/sizeof\(u8g2gl_clock\), alignof\(u8g2gl_clock\), \d+, \d+, 0, 0\},/);
  });
});

describe('the buffer fixture is exactly what the generator writes (§13.9)', () => {
  it('regenerates both targets with no diagnostic and an empty diff', async () => {
    const { firmware, editor, diagnostics } = await generated;
    expect(diagnostics).toEqual([]);
    for (const [files, sub] of [
      [firmware, 'generated'],
      [editor, 'generated_editor'],
    ] as const) {
      expect(readdirSync(join(FIXTURE, sub)).sort()).toEqual(files.map((file) => file.path).sort());
      for (const file of files) {
        expect(readFileSync(join(FIXTURE, sub, file.path), 'utf-8'), `${sub}/${file.path}`).toBe(file.content);
      }
    }
  });
});
