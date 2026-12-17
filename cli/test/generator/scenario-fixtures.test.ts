/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/scenario-fixtures.test.ts
 * Purpose: Holds each scenario test's committed generated output to the
 *          generator that produces it today (S-1). A scenario's finished
 *          project is committed as `test/scenarios/<name>/project/`, and its
 *          generated firmware and editor output beside it, which ctest
 *          compiles and runs the editor-parity check over. That proof is only
 *          about today's generator while the committed output is exactly what
 *          it writes; this is the test that fails when it is not.
 * Description: For every `test/scenarios/<name>/` with a `project/`, generates
 *              both targets through the core API with the goldens' fixed
 *              version (`0.0.0-golden`, design_spec §13.9), exactly as
 *              `refresh-goldens.mjs` does, and asserts no diagnostic, the same
 *              file set and every byte. Refresh deliberately with
 *              `node test/generator/refresh-goldens.mjs --scenario <name>`
 *              (or the designer's `U8G2GL_SCENARIO_UPDATE=1`), then rebuild
 *              and run ctest.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** Must match refresh-goldens.mjs and compile-fixture.test.ts. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

/** Where the scenarios' fixtures are committed. */
const SCENARIOS = resolve(__dirname, '../../../test/scenarios');

/** Every scenario with a committed project, by name. */
const NAMES = existsSync(SCENARIOS)
  ? readdirSync(SCENARIOS)
      .sort()
      .filter((name) => existsSync(join(SCENARIOS, name, 'project', 'u8g2gl.xml')))
  : [];

/** One generated file. */
interface GeneratedFile {
  readonly path: string;
  readonly content: string;
}

// regenerate
// A scenario's firmware and editor output, as refresh-goldens.mjs writes them.
//   name — the scenario
async function regenerate(name: string): Promise<{ diagnostics: readonly unknown[]; firmware: readonly GeneratedFile[]; editor: readonly GeneratedFile[] }> {
  const loaded = loadProject(join(SCENARIOS, name, 'project'));
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  const result = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets, bdfLicenceFiles: loaded.bdfLicenceFiles });
  if (result.realised === undefined || result.resolved === undefined || result.capacities === undefined) {
    return { diagnostics: result.diagnostics, firmware: [], editor: [] };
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
  return { diagnostics: result.diagnostics, firmware: result.files, editor };
}

// expectCommitted
// The committed directory holds exactly these files, byte for byte.
//   dir   — the committed directory
//   files — what the generator writes
function expectCommitted(dir: string, files: readonly GeneratedFile[]): void {
  expect(readdirSync(dir).sort()).toEqual(files.map((file) => file.path).sort());
  for (const file of files) {
    expect(readFileSync(join(dir, file.path), 'utf-8'), file.path).toBe(file.content);
  }
}

describe('each scenario’s committed generated output is exactly what the generator writes (S-1, §13.9)', () => {
  it('has at least one scenario to hold', () => {
    expect(NAMES).toContain('smoke');
  });

  for (const name of NAMES) {
    it(`${name}: generates without a diagnostic`, async () => {
      expect((await regenerate(name)).diagnostics).toEqual([]);
    });

    it(`${name}: generated/ is the firmware output, file set and bytes`, async () => {
      expectCommitted(join(SCENARIOS, name, 'generated'), (await regenerate(name)).firmware);
    });

    it(`${name}: generated_editor/ is the editor output, file set and bytes`, async () => {
      expectCommitted(join(SCENARIOS, name, 'generated_editor'), (await regenerate(name)).editor);
    });

    it(`${name}: is deterministic`, async () => {
      expect(await regenerate(name)).toEqual(await regenerate(name));
    });
  }
});
