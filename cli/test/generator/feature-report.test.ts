/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/feature-report.test.ts
 * Purpose: Holds the budget report's optional features to linked firmware, and
 *          each cause to what the author wrote. The report says what a design
 *          links by reading what was emitted, so it is only as true as its
 *          belief about what each call links; test/feature_link/ is the proof.
 * Description: `test/feature_link/expected_features.txt` lists what each program
 *              of the link guard holds. ctest compares it with the programs'
 *              symbols; this compares it with the report for the same designs,
 *              and with `CLASS_FEATURES` for each framework class, so neither
 *              can change alone. The guard's own designs are held to the bytes
 *              the generator writes. The rest builds small documents and checks
 *              every kind of cause, its name, its reason and its place, then
 *              the text the CLI prints.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { buildGenerateReport, CLASS_FEATURES, VARIANT_FEATURES, type GenerateReport } from '../../src/core/generator/report/index.js';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import { parseGlobalsFile, parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { formatBudgetReport } from '../../src/node/format-budget.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/core/schema/schema-version.js';
import { loadProject, type LoadedProject } from '../../src/node/load-project.js';

/** Must match refresh-goldens.mjs. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const TESTS = resolve(__dirname, '../../../test');
const DESIGNS = join(TESTS, 'feature_link/projects');
const LIST = readFileSync(join(TESTS, 'feature_link/expected_features.txt'), 'utf-8').split('\n');
const framework = parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests;

/** The list's programs of one kind, each with the features it holds. */
function listed(kind: string): readonly { readonly name: string; readonly features: readonly string[] }[] {
  return LIST.flatMap((line) => {
    const match = /^([a-z]+)\/([a-z0-9_]+):(.*)$/.exec(line);
    return match?.[1] === kind
      ? [{ name: match[2]!, features: match[3]!.split(' ').filter((id) => id !== '') }]
      : [];
  });
}

/** The features the list describes, by id. */
const LISTED_FEATURES = LIST.flatMap((line) => /^feature ([a-z_]+) /.exec(line)?.[1] ?? []);

/** Generates a loaded project and reports on it, as the CLI does. */
async function reportOn(model: LoadedProject['model'], assets: LoadedProject['assets']) {
  const compiledAssets = await compileProjectAssets({ globals: model.globals, assets });
  const result = generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
  expect(result.diagnostics).toEqual([]);
  const report = buildGenerateReport({
    globals: model.globals,
    manifests: model.manifests,
    realised: result.realised!,
    resolved: result.resolved!,
    capacities: result.capacities!,
    target: model.project.targets[0]!,
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
  });
  return { result, report };
}

/** The ids of the features a report says are linked. */
function linkedIn(report: GenerateReport): readonly string[] {
  return report.budget.optionalFeatures.features.filter((feature) => feature.linked).map((feature) => feature.id);
}

const base = loadProject(join(DESIGNS, 'minimal'));

/** A one-screen document's report: its elements, and any globals and widgets besides. */
async function reportOf(view: string, globals = '', widgets: readonly string[] = []): Promise<GenerateReport> {
  const parsedGlobals = parseGlobalsFile(
    `<globals>${globals}<fonts><builtin name="u8g2_font_6x10_tr" /></fonts></globals>`,
    'globals.xml',
  );
  expect(parsedGlobals.diagnostics).toEqual([]);
  const screen = parseScreenFile(`<screen name="s"><view>${view}</view></screen>`, 'screens/screen_s.xml');
  expect(screen.diagnostics).toEqual([]);
  const project = widgets.map((xml, index) => {
    const parsed = parseWidgetManifestFile(xml, `widgets/w${index}/w${index}.xml`);
    expect(parsed.diagnostics).toEqual([]);
    return parsed.value!;
  });
  const { report } = await reportOn(
    {
      ...base.model,
      project: { ...base.model.project, schema: CURRENT_SCHEMA_VERSION },
      globals: parsedGlobals.value!,
      screens: [screen.value!],
      manifests: buildManifestRegistry({ framework, project }),
    },
    base.assets,
  );
  return report;
}

/** A report's causes as `<feature> <kind> <name>: <reason>`, in the order given. */
function causesIn(report: GenerateReport): readonly string[] {
  return report.budget.optionalFeatures.features.flatMap((feature) =>
    feature.causes.map((cause) => `${feature.id} ${cause.kind} ${cause.name}: ${cause.reason}`),
  );
}

const AT = 'x="0" y="0" width="60" height="12"';
const FONT = 'font="u8g2_font_6x10_tr"';

describe('the report and the linked programs hold the same features (test/feature_link/)', () => {
  it.each(listed('design'))('design $name', async ({ name, features }) => {
    const loaded = loadProject(join(DESIGNS, name));
    const { result, report } = await reportOn(loaded.model, loaded.assets);
    expect(linkedIn(report)).toEqual(features);

    // ctest links the committed output, so it must be what the generator writes.
    const committed = join(DESIGNS, name, 'generated');
    expect(readdirSync(committed).sort()).toEqual(result.files.map((file) => file.path).sort());
    for (const file of result.files) {
      expect(readFileSync(join(committed, file.path), 'utf-8'), file.path).toBe(file.content);
    }
  });

  it.each(listed('scenario'))('scenario $name', async ({ name, features }) => {
    const loaded = loadProject(join(TESTS, 'scenarios', name, 'project'));
    const { report } = await reportOn(loaded.model, loaded.assets);
    expect(linkedIn(report)).toEqual(features);
  });

  it('lists every design and every scenario there is', () => {
    expect(listed('design').map(({ name }) => name).sort()).toEqual(readdirSync(DESIGNS).sort());
    const scenarios = readdirSync(join(TESTS, 'scenarios'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && readdirSync(join(TESTS, 'scenarios', entry.name)).includes('project'))
      .map((entry) => entry.name);
    expect(listed('scenario').map(({ name }) => name).sort()).toEqual(scenarios.sort());
  });

  it('links one program per framework class, and CLASS_FEATURES agrees with each', () => {
    const classes = new Map<string, readonly string[]>();
    for (const { name, api } of framework) {
      if (api.props.some((prop) => prop.draw !== undefined)) continue; // compiled to a draw call, so no class
      classes.set(name, CLASS_FEATURES[name] ?? []);
      for (const { className } of api.variants ?? []) {
        expect(VARIANT_FEATURES[className], className).toBeDefined();
        classes.set(className, [...(VARIANT_FEATURES[className] ?? []), ...(CLASS_FEATURES[name] ?? [])]);
      }
    }
    expect(Object.fromEntries(listed('class').map(({ name, features }) => [name, features]))).toEqual(
      Object.fromEntries(classes),
    );
  });

  it('names the same features in the list, the report and the reference page', async () => {
    const { features, reference } = (await reportOf('')).budget.optionalFeatures;
    expect(LISTED_FEATURES).toEqual(features.map((feature) => feature.id));
    const page = readFileSync(resolve(TESTS, '..', reference), 'utf-8').toLowerCase();
    for (const { id, name } of features) {
      expect(page, id).toContain(`\`${id}\``);
      expect(page, name).toContain(`## ${name}`);
    }
  });
});

describe('each cause names what the author wrote', () => {
  it('has none for a design that uses no optional feature', async () => {
    const { features } = (await reportOf(`<u8g2gl_box name="edge" ${AT} radius="0" />`)).budget.optionalFeatures;
    expect(features).toHaveLength(12);
    for (const feature of features) expect(feature).toMatchObject({ linked: false, causes: [] });
  });

  it('a radius: a style, an attribute, an override, a box and a switch', async () => {
    const report = await reportOf(
      `<u8g2gl_box name="card" ${AT} radius="3" />
       <u8g2gl_label name="round" ${AT} ${FONT} text="t" radius="0" />
       <u8g2gl_label name="over" ${AT} ${FONT} text="t" style="soft" style_radius="4" />
       <u8g2gl_label name="named" ${AT} ${FONT} text="t" style="soft" />
       <u8g2gl_switch name="lamp" ${AT} />`,
      '<styles><style name="square" padding="1" /><style name="soft" radius="2" /></styles>',
    );
    expect(causesIn(report)).toEqual([
      'rounded_shapes style soft: radius="2"',
      'rounded_shapes element s.card: radius="3"',
      'rounded_shapes element s.over: style_radius="4"',
      'rounded_shapes element s.lamp: a u8g2gl_switch is drawn with rounded corners',
    ]);
  });

  it('a shadow, and a curve that is inverted, but not a straight shape that is', async () => {
    const report = await reportOf(
      `<u8g2gl_button name="ok" ${AT} ${FONT} text="ok" shadow="2" />
       <u8g2gl_button name="flat" ${AT} ${FONT} text="no" shadow="0" />
       <u8g2gl_circle name="dot" x="20" y="20" radius="9" draw_color="xor" />
       <u8g2gl_circle name="hole" x="20" y="20" radius="4" draw_color="0" />
       <u8g2gl_box name="bar" ${AT} draw_color="xor" />`,
    );
    expect(causesIn(report)).toEqual(['button_shadows element s.ok: shadow="2"', 'inverted_curves element s.dot: draw_color="xor"']);
  });

  it('rows for the sketch to fill, but not written options', async () => {
    const report = await reportOf(
      `<u8g2gl_list name="nets" ${AT} ${FONT} rows="4" />
       <u8g2gl_list name="menu" ${AT} ${FONT} options="Clock|Setup" />`,
    );
    expect(causesIn(report)).toEqual(['filled_lists element s.nets: rows="4"']);
  });

  it('not a style no element uses, which the linker leaves out', async () => {
    expect(causesIn(await reportOf('', '<styles><style name="soft" radius="2" /></styles>'))).toEqual([]);
  });

  it('a focus style less what its element says itself', async () => {
    const report = await reportOf(
      `<u8g2gl_button name="ok" ${AT} ${FONT} text="ok" padding="1" focus_style="hot"><event_cb callback="on_ok" trigger="press" /></u8g2gl_button>
       <focus_ring wrap="true"><focus name="ok" /></focus_ring>`,
      '<styles><style name="hot" radius="2" padding="3" /></styles>',
    );
    expect(causesIn(report).filter((cause) => cause.startsWith('rounded'))).toEqual([
      'rounded_shapes element s.ok: focus_style="hot" has radius="2"',
    ]);
  });

  it('not a radius of 0, which draws a square', async () => {
    expect(causesIn(await reportOf(`<u8g2gl_label name="round" ${AT} ${FONT} text="t" radius="0" />`))).toEqual([]);
  });

  it('a custom widget deriving from the switch, but not a composite, whose container is a plain object', async () => {
    const report = await reportOf(
      `<wd_toggle name="mine" ${AT} /><panel name="group" ${AT} />`,
      '',
      [
        '<widget name="wd_toggle" extends="u8g2gl_switch"><api /></widget>',
        `<widget name="panel"><api /><view><u8g2gl_switch name="inner" ${AT} /></view></widget>`,
      ],
    );
    expect(causesIn(report)).toEqual([
      'rounded_shapes element s.mine: a u8g2gl_switch is drawn with rounded corners',
      'rounded_shapes element s.group_inner: a u8g2gl_switch is drawn with rounded corners',
    ]);
    // The inner switch is the widget's to change, so its file is the one named.
    const [, inner] = report.budget.optionalFeatures.features.find((f) => f.id === 'rounded_shapes')!.causes;
    expect(inner).toMatchObject({ file: 'widgets/w1/w1.xml', line: 1 });
  });

  it('a scrolling label, a widget whose instances choose, and a layout + C++ widget based on a label', async () => {
    const report = await reportOf(
      `<u8g2gl_label name="still" ${AT} ${FONT} text="t" long_mode="dots" />
       <u8g2gl_label name="tape" ${AT} ${FONT} text="t" long_mode="scroll" />
       <card name="card" ${AT} mode="clip" />
       <wd_news name="quiet" ${AT} ${FONT} text="t" long_mode="clip" />
       <wd_news name="loud" ${AT} ${FONT} text="t" long_mode="scroll_circular" />`,
      '',
      [
        `<widget name="card"><api><prop name="mode" type="enum" values="clip,dots,scroll,scroll_circular" default="clip" /></api>
           <view><u8g2gl_label name="line" ${AT} ${FONT} text="t" long_mode="$mode" /></view></widget>`,
        '<widget name="wd_news" extends="u8g2gl_label"><api /><view><u8g2gl_hline name="rule" x="0" y="9" width="60" /></view></widget>',
      ],
    );
    expect(causesIn(report)).toEqual([
      'scrolling_labels element s.tape: long_mode="scroll"',
      // Its class is chosen before any instance's value is known.
      'scrolling_labels element s.card_line: long_mode="$mode"',
      'scrolling_labels element s.loud: long_mode="scroll_circular"',
    ]);
  });

  it('text on several lines', async () => {
    const report = await reportOf(`<u8g2gl_label name="note" ${AT} ${FONT} text="t" long_mode="wrap" />`);
    expect(causesIn(report)).toEqual(['wrapped_text element s.note: long_mode="wrap"']);
  });

  it('text turned or enlarged, each attribute that asks for it, and scrolling beside it', async () => {
    const report = await reportOf(
      `<u8g2gl_label name="level" ${AT} ${FONT} text="t" rotation="0" scale="1" />
       <u8g2gl_label name="side" ${AT} ${FONT} text="t" rotation="270" />
       <u8g2gl_label name="both" ${AT} ${FONT} text="t" rotation="90" scale="2" long_mode="scroll" />
       <u8g2gl_glyph name="big" ${AT} ${FONT} glyph="65" scale="2" />`,
    );
    expect(causesIn(report)).toEqual([
      'scrolling_labels element s.both: long_mode="scroll"',
      'turned_text element s.side: rotation="270"',
      'turned_text element s.both: rotation="90"',
      'turned_text element s.both: scale="2"',
      'turned_text element s.big: scale="2"',
    ]);
  });

  it('a number bound with a format, but not one without, nor bound text', async () => {
    const report = await reportOf(
      `<u8g2gl_label name="plain" ${AT} ${FONT} bind_text="level" />
       <u8g2gl_label name="words" ${AT} ${FONT} bind_text="status" />
       <u8g2gl_button name="unit" ${AT} ${FONT} bind_text="level" bind_text_fmt="%d C" />`,
      '<subjects><int name="level" /><string name="status" /></subjects>',
    );
    expect(causesIn(report)).toEqual(['printf_formats binding s.unit: bind_text_fmt="%d C"']);
  });

  it('each stop of a focus ring, in document order, and no button outside it', async () => {
    const button = (name: string): string =>
      `<u8g2gl_button name="${name}" ${AT} ${FONT} text="t"><screen_back_event trigger="press" /></u8g2gl_button>`;
    const ring = await reportOf(
      `${button('a')}<u8g2gl_button name="b" ${AT} ${FONT} text="t" />${button('c')}<focus_ring><focus name="c" /><focus name="a" /></focus_ring>`,
    );
    expect(causesIn(ring)).toEqual([
      "input element s.a: in the screen's focus ring",
      "input element s.c: in the screen's focus ring",
    ]);
  });
});

describe('the text the CLI prints', () => {
  /** The optional features' part of the report. */
  const section = (report: GenerateReport): string => /\n {2}OPTIONAL FEATURES[^]*?\n(?=\n)/.exec(formatBudgetReport(report))![0];

  it('says so for a design that links none, and names what the report cannot see', async () => {
    const text = section(await reportOf(''));
    for (const name of ['scrolling labels', 'rounded shapes', 'focus and input', 'timers', 'printf number formats', 'series']) {
      expect(text).toMatch(new RegExp(`^ {4}${name} +not linked$`, 'm'));
    }
    expect(text).toContain('This covers the design only.');
    expect(text).toContain('docs/reference/optional-features.md');
    // What a feature costs depends on the board, so no figure is given here.
    expect(text).not.toMatch(/\d+ ?(bytes|B|KB)\b/);
    expect(text).not.toMatch(/ $/m);
  });

  it('cuts a long list short with a count, and --json does not', async () => {
    const report = await reportOf(
      ['a', 'b', 'c', 'd', 'e'].map((name) => `<u8g2gl_box name="${name}" ${AT} radius="3" />`).join(''),
    );
    const text = section(report);
    expect(text).toContain('      s.a: radius="3"\n      s.b: radius="3"\n      s.c: radius="3"\n      and 2 more (--json lists them all)\n');
    expect(text).not.toContain('s.d');
    expect(causesIn(report)).toHaveLength(5);
  });
});
