/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/chart-golden.test.ts
 * Purpose: The chart (§6.3), from the XML to the generated C++ and the reports:
 *          each kind and scale is named only where it is used, peak marks are
 *          a class and memory of their own, sized by the series, and what does
 *          nothing or cannot work is reported.
 * Description: The `chart-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared
 *              byte for byte with `expected/` and `expected_editor/`. The rule
 *              cases replace its screen's text in memory.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { buildGenerateReport } from '../../src/core/generator/report/index.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import { formatBudgetReport } from '../../src/node/format-budget.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/chart-project');
const SCREEN = 'screens/screen_home.xml';
const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });

// generateWith
// The fixture generated, or the same project with one chart as its screen.
//   attributes — the chart's, after its name and place
function generateWith(attributes?: string, place = 'x="0" y="0" width="60" height="30"'): ReturnType<typeof generate> {
  const text = `<screen name="home"><view><u8g2gl_chart name="c" ${place} ${attributes} /></view></screen>`;
  const screens = attributes === undefined ? loaded.model.screens : [parseScreenFile(text, SCREEN).value!];
  return generate({ ...loaded.model, screens, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

// found
// What is reported about one chart, as "CODE message".
function found(attributes: string, place?: string): string[] {
  return generateWith(attributes, place).diagnostics.map((d) => `${d.code.replace('U8G2GL_', '')} ${d.message}`);
}

const generated = generateWith();

describe('the chart: the generated C++', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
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
      target: generated.target!,
    });
    for (const [folder, files] of [['expected', generated.files], ['expected_editor', editor.files]] as const) {
      const directory = join(fixtureDir, folder);
      expect(files.map((file) => file.path).sort()).toEqual(readdirSync(directory).sort());
      for (const file of files) {
        expect(file.content, file.path).toBe(readFileSync(join(directory, file.path), 'utf8'));
      }
    }
  });

  it('names a kind, a scale and peak marks only where the XML asks, so nothing else is linked', () => {
    const screen = (attributes: string): string => generateWith(attributes).files.find((file) => file.path === 'ui_screen_home.cpp')!.content;
    const plain = screen('type="line" bind_series="bands"');
    expect(plain).toContain('set_type(u8g2gl_chart_line)');
    expect(plain).not.toMatch(/chart_bar|chart_trace|scale|numbers|peak|ui_buffer/);
    const marked = screen('type="bar" peaks="true" bind_series="bands"');
    expect(marked).toContain('static u8g2gl_peak_chart ui_obj_c;');
    expect(marked).toContain('static uint8_t ui_buffer_c_peaks[8];');
  });

  it('attaches no memory for peak marks with no series, or for marks switched off', () => {
    for (const attributes of ['type="bar" peaks="true"', 'type="bar" peaks="false" bind_series="bands"']) {
      expect(generateWith(attributes).files.map((file) => file.content).join('')).not.toContain('attach_buffer');
    }
  });

  it('reports the memory and what is linked', () => {
    const report = buildGenerateReport({
      globals: loaded.model.globals,
      manifests: loaded.model.manifests,
      realised: generated.realised!,
      resolved: generated.resolved!,
      capacities: generated.capacities!,
      target: loaded.model.project.targets[0]!,
      generatorVersion: GOLDEN_GENERATOR_VERSION,
      images: compiledAssets.images,
      compiledFonts: compiledAssets.fonts,
    });
    expect(formatBudgetReport(report)).toContain('bind_series 8 = 8 bytes');
    const marks = report.budget.optionalFeatures.features.find((feature) => feature.id === 'peak_marks')!;
    expect(marks.causes.map((cause) => `${cause.name}: ${cause.reason}`)).toEqual(['home.levels: peaks="true"']);
  });
});

describe('the chart: what is reported', () => {
  it('a chart with no kind', () => {
    expect(found('bind_series="bands"')).toEqual(["MISSING_REQUIRED Missing required attribute 'type' on <u8g2gl_chart>."]);
  });

  it.each([
    ['type="line" bar_gap="2"', 'bar_gap', 'type is bar'],
    ['type="trace" peaks="true"', 'peaks', 'type is bar'],
    ['type="line" smallest_range="5"', 'smallest_range', 'scale is auto'],
    ['type="line" decimals="1"', 'decimals', 'show_range is true'],
    ['type="bar" peak_fall_px_per_sec="5"', 'peak_fall_px_per_sec', 'peaks is set'],
  ])('%s: an attribute that does nothing', (attributes, name, when) => {
    expect(found(attributes)).toEqual([
      `INERT_ATTRIBUTE ${name} has no effect on <u8g2gl_chart> 'c': it is used only when ${when}. Remove it: a later version may use it.`,
    ]);
  });

  it('nothing for peaks="false" on a line, which says what is so', () => {
    expect(found('type="line" peaks="false"')).toEqual([]);
  });

  it('numbers with no font to write them in', () => {
    expect(found('type="line" show_range="true"')).toEqual([
      'MISSING_REQUIRED show_range="true" on <u8g2gl_chart> needs a font: write font, or use a style that has one.',
    ]);
    expect(found('type="line" show_range="true" font="u8g2_font_4x6_tr"')).toEqual([]);
  });

  it('a scale with nothing between its ends', () => {
    expect(found('type="line" min_value="5" max_value="5"')[0]).toMatch(/^OUT_OF_BOUNDS .*so there is nothing between them/);
  });

  it('more bars than the chart has columns, and nothing for a line', () => {
    const place = 'x="0" y="0" width="50" height="30"';
    expect(found('type="bar" bind_series="heartbeat"', place)).toEqual([
      "SERIES_TOO_LONG <u8g2gl_chart> 'c' is 50 pixels wide, but series 'heartbeat' has 100 readings, and each is a bar of its own. " +
        'Some will cover others. Make it wider, use a shorter series, or draw it as a line.',
    ]);
    expect(found('type="line" bind_series="heartbeat"', place)).toEqual([]);
  });

  it('a series only: an int subject is refused', () => {
    expect(found('type="line" bind_series="nothing"')[0]).toMatch(/^UNKNOWN_SUBJECT/);
  });
});
