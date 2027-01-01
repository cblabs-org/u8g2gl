/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/series-golden.test.ts
 * Purpose: Series (§8.1), from the XML to the generated C++ and the reports: a
 *          `<series>` in `<subjects>` is a list of readings with a type and a
 *          length, three functions fill it, and only a `<bind type="series">`
 *          takes one. Each mistake in declaring or binding one is an error
 *          saying what to write instead, and a project that has none is
 *          generated as it was before.
 * Description: The `series-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared
 *              byte for byte with `expected/` and `expected_editor/`. The rule
 *              cases edit its files' text in memory. The C++ suite compiles the
 *              goldens and reads the readings from a frame
 *              (test/test_series_fixture.cpp).
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { buildGenerateReport } from '../../src/core/generator/report/index.js';
import { buildManifestRegistry } from '../../src/core/manifest/index.js';
import { parseGlobalsFile, parseProjectFile, parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { checkSampleSet } from '../../src/core/samples/sample-set.js';
import { sampleShapeOf } from '../../src/core/samples/sample-shape.js';
import { formatBudgetReport } from '../../src/node/format-budget.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/series-project');
const SCREEN = 'screens/screen_home.xml';
const TRACE = 'widgets/wd_trace/wd_trace.xml';
const loaded = loadProject(fixtureDir);

/** The fixture's files, with some replaced. */
type Edit = Readonly<Record<string, (text: string) => string>>;

// modelWith
// The fixture's model, with some of its files' text edited.
function modelWith(edit: Edit = {}): typeof loaded.model {
  const text = (path: string): string => (edit[path] ?? ((same: string) => same))(readFileSync(join(fixtureDir, path), 'utf8'));
  let { model } = loaded;
  if (edit['u8g2gl.xml']) model = { ...model, project: parseProjectFile(text('u8g2gl.xml'), 'u8g2gl.xml').value! };
  if (edit['globals.xml']) model = { ...model, globals: parseGlobalsFile(text('globals.xml'), 'globals.xml').value! };
  if (edit[SCREEN]) model = { ...model, screens: [parseScreenFile(text(SCREEN), SCREEN).value!] };
  if (edit[TRACE]) {
    const others = [...model.manifests.declaredWidgets, ...model.manifests.declaredComposites].filter((widget) => widget.name !== 'wd_trace');
    const framework = model.manifests.tags.flatMap((tag) => (tag.startsWith('u8g2gl_') ? [model.manifests.get(tag)!.declared] : []));
    model = { ...model, manifests: buildManifestRegistry({ framework, project: [...others, parseWidgetManifestFile(text(TRACE), TRACE).value!] }) };
  }
  return model;
}

// generateWith
// The fixture generated, with some of its files' text edited.
async function generateWith(edit: Edit = {}): Promise<ReturnType<typeof generate>> {
  const model = modelWith(edit);
  const compiledAssets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
  return generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

// errorsWith
// The errors of an edited fixture, as "file:line message", or a parser's own.
async function errorsWith(edit: Edit): Promise<string[]> {
  const result = await generateWith(edit);
  return result.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.file}:${d.line} ${d.message}`);
}

/** The globals with the `spectrum` series's declaration replaced. */
const spectrum = (declaration: string): Edit => ({
  'globals.xml': (text) => text.replace(/<series name="spectrum"[^>]*\/>/, declaration),
});

const generated = await generateWith();

describe('series: the generated C++', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', async () => {
    expect(generated.diagnostics).toEqual([]);
    const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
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
    }).files;
    for (const [folder, files] of [['expected', generated.files], ['expected_editor', editor]] as const) {
      const directory = join(fixtureDir, folder);
      expect(files.map((file) => file.path).sort()).toEqual(readdirSync(directory).sort());
      for (const file of files) {
        expect(file.content, file.path).toBe(readFileSync(join(directory, file.path), 'utf8'));
      }
    }
  });

  it('a project with no series includes nothing of it', async () => {
    const result = await generateWith({
      'globals.xml': (text) => text.replace(/<series [^>]*\/>/g, ''),
      [SCREEN]: (text) => text.replace(/<wd_\w+ [^>]*\/>/g, ''),
    });
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const hpp = result.files.find((file) => file.path === 'ui.hpp')!.content;
    expect(hpp).not.toContain('series.h');
    expect(hpp).not.toContain('<cstddef>');
  });
});

describe('series: the reports', async () => {
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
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

  it('gives each its own line of RAM, with the sum it comes from', () => {
    const lines = report.budget.ram.filter((line) => line.item === 'series readings');
    expect(lines.map((line) => [line.names?.[0], line.count, line.figure.kind === 'measured' ? line.figure.bytes : undefined])).toEqual([
      ['outside', 32, 64],
      ['spectrum', 8, 8],
      ['spare', 2, 8],
    ]);
    const text = formatBudgetReport(report);
    expect(text).toMatch(/series readings \(32\) outside +64 bytes/);
    expect(text).toContain('series — outside: 32 readings × 2 bytes (int16)');
  });

  it('names each binding to one as what links the feature', () => {
    const feature = report.budget.optionalFeatures.features.find((each) => each.id === 'series')!;
    expect(feature.causes.map((cause) => `${cause.name}: ${cause.reason}`)).toEqual([
      'home.line: bind_readings="outside"',
      'home.bands: bind_readings="spectrum"',
      'home.panel_inner: bind_readings="outside"',
    ]);
  });
});

describe('series: the rules on a declaration', () => {
  it('its type is one of four', async () => {
    expect(await errorsWith(spectrum('<series name="spectrum" type="int61" length="8" />'))).toEqual([
      "globals.xml:7 Series 'spectrum' has type=\"int61\", which is not a type a series holds. Use one of: int8, uint8, int16, int32.",
    ]);
  });

  it('its length is 2 to 16383', async () => {
    for (const length of ['1', '16384']) {
      const errors = await errorsWith(spectrum(`<series name="spectrum" type="int8" length="${length}" />`));
      expect(errors, length).toHaveLength(1);
      expect(errors[0]).toMatch(/^globals\.xml:7 .*length.*2.*16383/);
    }
    for (const length of ['2', '16383']) {
      expect(await errorsWith(spectrum(`<series name="spectrum" type="int8" length="${length}" />`)), length).toEqual([]);
    }
  });

  it('it needs both, and has no value to start from', () => {
    const problems = (declaration: string): string[] =>
      parseGlobalsFile(`<globals><subjects>${declaration}</subjects></globals>`, 'globals.xml').diagnostics.map((d) => d.message);
    expect(problems('<series name="a" length="8" />').join()).toMatch(/type/);
    expect(problems('<series name="a" type="int8" />').join()).toMatch(/length/);
    expect(problems('<series name="a" type="int8" length="8" />')).toEqual([]);
  });

  it('its functions may not meet a screen element’s name', async () => {
    // Screen `add` with an element `outside` and the series's adder are both ui_add_outside.
    const errors = await errorsWith({
      [SCREEN]: (text) => text.replace('<screen name="home">', '<screen name="add">').replace('name="line"', 'name="outside"'),
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('ui_add_outside');
  });
});

describe('series: only a binding that takes one is given one', () => {
  it('a binding or a condition that reads one value says to keep the latest reading in an int', async () => {
    const element = (written: string): Edit => ({ [SCREEN]: (text) => text.replace('</view>', `${written}</view>`) });
    const advice =
      "'outside' is a series, a list of readings. To use the latest reading here, declare an <int> for it as well, and set both when a reading arrives.";
    expect(
      await errorsWith(element('<u8g2gl_progress_bar name="bar" x="70" y="40" width="50" height="8" bind_value="outside" />')),
    ).toEqual([`screens/screen_home.xml:7 'bind_value' on <u8g2gl_progress_bar> takes one value, and ${advice}`]);
    expect(
      await errorsWith(
        element(
          '<u8g2gl_progress_bar name="bar" x="70" y="40" width="50" height="8"><bind_flag_if_gt subject="outside" ref_value="3" flag="hidden" /></u8g2gl_progress_bar>',
        ),
      ),
    ).toEqual([`screens/screen_home.xml:7 <bind_flag_if_gt> on <u8g2gl_progress_bar> compares one value, and ${advice}`]);
  });

  it('a binding that takes a series refuses one value', async () => {
    const errors = await errorsWith({ [SCREEN]: (text) => text.replace('bind_readings="spectrum"', 'bind_readings="latest"') });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/latest.*int.*series/);
  });
});

describe('series: a project on an earlier schema', () => {
  it('is told which line to change, for the declaration and for a widget that takes one', async () => {
    const errors = await errorsWith({ 'u8g2gl.xml': (text) => text.replace('schema="1.2"', 'schema="1.1"') });
    const fix = 'was added in schema 1.2, and this project declares 1.1. Write schema="1.2" on the <u8g2gl> line of u8g2gl.xml to use it.';
    expect(errors).toEqual([
      `globals.xml:6 <series> ${fix}`,
      `globals.xml:7 <series> ${fix}`,
      `globals.xml:9 <series> ${fix}`,
      `widgets/wd_trace/wd_trace.xml:6 type="series" on a <bind> ${fix}`,
    ]);
  });
});

describe('series: readings in a sample set', () => {
  const shape = sampleShapeOf(loaded.model);
  const check = (values: string): ReturnType<typeof checkSampleSet> =>
    checkSampleSet('samples/a.json', `{\n"u8g2gl_samples": 1,\n"values": {\n${values}\n} }`, shape);

  it('are whole numbers, oldest first, with null for a missing one', () => {
    const { problems, applied } = check('"outside": [201, 204, null, 215], "spectrum": []');
    expect(problems).toEqual([]);
    expect(applied.values).toEqual({ outside: [201, 204, null, 215], spectrum: [] });
  });

  it.each([
    ['"outside": 201', 'values.outside: must be an array of readings, such as [201, 204, 215]: outside is a series', 12],
    ['"outside": [201, 21.5]', 'values.outside[1]: 21.5 cannot be a reading: this series holds whole numbers from -32767 to 32767', 18],
    ['"outside": [-32768]', 'values.outside[0]: -32768 cannot be a reading: this series holds whole numbers from -32767 to 32767', 13],
    ['"spectrum": [0, null]', 'values.spectrum[1]: null is a missing reading, which this series cannot hold: it holds whole numbers from 0 to 255', 17],
    ['"spare": [1, 2, 3]', 'values.spare[2]: 3 readings, more than the 2 spare holds', 17],
  ])('%s is refused, at the reading at fault', (values, message, column) => {
    const { problems, applied } = check(values);
    expect(problems.map((p) => [p.line, p.column, p.message])).toEqual([[4, column, `${message}; ignored, so the series is drawn empty`]]);
    expect(applied.values).toEqual({});
  });
});
