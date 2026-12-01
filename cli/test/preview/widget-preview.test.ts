/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/preview/widget-preview.test.ts
 * Purpose: The widget preview model (ui_spec §7.2)
 *          without a Wasm: where the project uses a widget, that a previewed
 *          element maps back to where it is written in the manifest, that a
 *          free frame of another size moves the anchored children by exactly
 *          the difference, the frame cap, and which diagnostics a preview
 *          reports. Pixel parity with the screens is
 *          test/node/design/test-run/widget-preview-parity.test.ts.
 * Description: Runs against test/preview/fixtures/widget-preview: a meter
 *              used twice in a screen and once inside a header, the header,
 *              and a widget no screen uses. The diagnostic cases copy it to a
 *              temporary directory and break one manifest.
 */

import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { checkProject, GENERATE_REFUSAL_POLICY, type ProjectModel } from '../../src/core/generator/index.js';
import {
  clampFrame,
  contentExtent,
  FALLBACK_FRAME_CAP,
  previewFrameCap,
  previewWidget,
  widgetUsages,
  type WidgetPreview,
} from '../../src/core/preview/index.js';
import { createScreenPipeline, findOrientedDisplay } from '../../src/core/resolver/index.js';
import { loadProject } from '../../src/node/load-project.js';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

const FIXTURE = resolve(__dirname, 'fixtures', 'widget-preview');

afterAll(removeTempDirs);

// load
// The fixture's model, its first target, its compiled assets and its pipeline
// against that target's display.
async function load(dir = FIXTURE) {
  const loaded = loadProject(dir);
  const model = loaded.model;
  const target = model.project.targets[0];
  const display = findOrientedDisplay(target, model.catalogue);
  const pipeline = createScreenPipeline({ globals: model.globals, screens: model.screens, manifests: model.manifests, ...(display ? { display } : {}) });
  const assets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
  return { model, target, pipeline, assets };
}

// geometryOf
// One drawn element's absolute x, y, width and height, by its name in the manifest.
function geometryOf(preview: WidgetPreview, name: string) {
  const element = preview.elements.find((e) => e.own && e.name === name);
  const g = element?.placement?.absolute.geometry;
  return { x: g?.x?.value, y: g?.y?.value, width: g?.width?.value, height: g?.height?.value };
}

describe('widgetUsages()', () => {
  it('lists every instance in document order, nested ones included, with size and arguments', async () => {
    const { model, pipeline } = await load();
    const usages = widgetUsages(pipeline, model.manifests, 'wd_meter');
    expect(usages.map((u) => ({ screen: u.screen, chain: u.chain, identifier: u.identifier, width: u.width, height: u.height }))).toEqual([
      { screen: 'main', chain: ['header', 'gauge'], identifier: 'header_gauge', width: 48, height: 12 },
      { screen: 'main', chain: ['left'], identifier: 'left', width: 60, height: 12 },
      { screen: 'main', chain: ['right'], identifier: 'right', width: 64, height: 16 },
    ]);
    // The supplied argument, else the default.
    expect([...usages[1]!.values]).toEqual([
      ['caption', 'L'],
      ['inset', '2'],
    ]);
    expect([...usages[2]!.values]).toEqual([
      ['caption', 'Right'],
      ['inset', '4'],
    ]);
    expect(usages[0]!.loc?.file).toBe('widgets/wd_header/wd_header.xml');
    expect(usages[1]!.screenFile).toBe('screens/screen_main.xml');
  });

  it('is empty for a widget no screen uses', async () => {
    const { model, pipeline } = await load();
    expect(widgetUsages(pipeline, model.manifests, 'wd_unused')).toEqual([]);
    expect(widgetUsages(pipeline, model.manifests, 'wd_header').map((u) => u.chain)).toEqual([['header']]);
  });
});

describe('previewWidget()', () => {
  it('maps every drawn element back to its line in the manifest', async () => {
    const { model, target, assets } = await load();
    const text = readFileSync(join(FIXTURE, 'widgets', 'wd_meter', 'wd_meter.xml'), 'utf8').split('\n');
    const preview = previewWidget({ model, widget: 'wd_meter', frame: { width: 60, height: 12 }, target, assets });
    expect(preview.scene).toBeDefined();
    expect(preview.manifestFile).toBe('widgets/wd_meter/wd_meter.xml');
    const own = preview.elements.filter((e) => e.own);
    expect(own.map((e) => e.name)).toEqual(['frame', 'caption', 'bar', 'rule']);
    for (const element of own) {
      expect(element.loc?.file).toBe('widgets/wd_meter/wd_meter.xml');
      expect(text[element.loc!.line - 1]).toContain(`name="${element.name}"`);
    }
    // The synthetic instance is the frame, and belongs to no manifest element.
    expect(preview.elements[0]).toMatchObject({ name: '', own: false, identifier: 'preview' });
  });

  it('maps a nested instance’s parts to the instance written in the manifest', async () => {
    const { model, target, assets } = await load();
    const text = readFileSync(join(FIXTURE, 'widgets', 'wd_header', 'wd_header.xml'), 'utf8').split('\n');
    const preview = previewWidget({ model, widget: 'wd_header', frame: { width: 128, height: 12 }, target, assets });
    const parts = preview.elements.filter((e) => e.identifier.startsWith('preview_gauge_'));
    expect(parts.length).toBe(4);
    for (const part of parts) {
      expect(part).toMatchObject({ name: 'gauge', own: false });
      expect(text[part.loc!.line - 1]).toContain('name="gauge"');
    }
    expect(preview.elements.find((e) => e.identifier === 'preview_gauge')).toMatchObject({ name: 'gauge', own: true });
  });

  it('moves anchored children by exactly the frame’s size difference', async () => {
    const { model, target, assets } = await load();
    const values = new Map([['caption', 'L']]);
    const small = previewWidget({ model, widget: 'wd_meter', frame: { width: 60, height: 12 }, values, target, assets });
    const large = previewWidget({ model, widget: 'wd_meter', frame: { width: 100, height: 20 }, values, target, assets });
    // right="$inset": the caption's x tracks the right edge.
    expect(geometryOf(large, 'caption').x! - geometryOf(small, 'caption').x!).toBe(40);
    // width="#parent_width - 26": the bar grows by the difference; its x stays.
    expect(geometryOf(large, 'bar').width! - geometryOf(small, 'bar').width!).toBe(40);
    expect(geometryOf(large, 'bar').x).toBe(geometryOf(small, 'bar').x);
    // bottom="1": the rule's y tracks the bottom edge.
    expect(geometryOf(large, 'rule').y! - geometryOf(small, 'rule').y!).toBe(8);
    expect(geometryOf(large, 'frame')).toEqual({ x: 0, y: 0, width: 100, height: 20 });
    expect(JSON.parse(JSON.stringify(large.scene)).display).toEqual({ width: 100, height: 20 });
  });

  it('draws the prop values given, and the defaults for the rest', async () => {
    const { model, target, assets } = await load();
    const preview = previewWidget({ model, widget: 'wd_meter', frame: { width: 60, height: 12 }, values: new Map([['inset', '6']]), target, assets });
    expect(geometryOf(preview, 'bar').x).toBe(6);
    const scene = JSON.stringify(preview.scene);
    expect(scene).toContain('"Lvl"');
  });

  it('holds the frame to the largest target display and to at least 1×1', async () => {
    const { model, target, assets } = await load();
    expect(previewFrameCap(model)).toEqual({ width: 128, height: 64 });
    expect(previewWidget({ model, widget: 'wd_meter', frame: { width: 1000, height: 1000 }, target, assets }).frame).toEqual({ width: 128, height: 64 });
    expect(clampFrame({ width: 0, height: -3 }, { width: 128, height: 64 })).toEqual({ width: 1, height: 1 });
    expect(clampFrame({ width: Number.NaN, height: 10.4 }, { width: 128, height: 64 })).toEqual({ width: 128, height: 10 });
    expect(previewFrameCap({ ...model, project: { ...model.project, targets: [] } })).toEqual(FALLBACK_FRAME_CAP);
  });

  it('writes nothing to the project model', async () => {
    const { model, target, assets } = await load();
    const screens = model.screens;
    previewWidget({ model, widget: 'wd_meter', frame: { width: 60, height: 12 }, target, assets });
    expect(model.screens).toBe(screens);
    expect(model.screens.map((s) => s.name)).toEqual(['main']);
  });
});

describe('previewWidget() diagnostics (ui_spec §7.2)', () => {
  // broken
  // A copy of the fixture with one manifest's text replaced.
  async function broken(widget: string, from: string, to: string): Promise<{ model: ProjectModel } & Awaited<ReturnType<typeof load>>> {
    const dir = join(makeTempDir('widget-preview'), 'project');
    cpSync(FIXTURE, dir, { recursive: true });
    const file = join(dir, 'widgets', widget, `${widget}.xml`);
    const text = readFileSync(file, 'utf8');
    expect(text).toContain(from);
    writeFileSync(file, text.replace(from, to));
    return load(dir);
  }

  it('reports a defect the template fixes once, word for word as the project run does', async () => {
    const { model, target, assets, pipeline } = await broken('wd_meter', 'font="u8g2_font_5x7_mr"', 'font="no_such_font"');
    const preview = previewWidget({ model, widget: 'wd_meter', frame: { width: 60, height: 12 }, target, assets });
    const fonts = preview.diagnostics.filter((d) => d.code === 'U8G2GL_UNKNOWN_FONT');
    expect(fonts).toHaveLength(1);
    expect(fonts[0]!.file).toBe('widgets/wd_meter/wd_meter.xml');
    const project = checkProject(model, GENERATE_REFUSAL_POLICY, target, pipeline);
    const projectFonts = project.diagnostics.filter((d) => d.code === 'U8G2GL_UNKNOWN_FONT');
    expect(projectFonts).toHaveLength(1);
    expect(projectFonts[0]).toEqual(fonts[0]);
  });

  it('gives a widget no screen uses its diagnostics through the preview', async () => {
    const { model, target, assets } = await broken('wd_unused', 'font="u8g2_font_6x10_mr"', 'font="no_such_font"');
    const preview = previewWidget({ model, widget: 'wd_unused', frame: { width: 60, height: 12 }, target, assets });
    expect(preview.diagnostics.map((d) => [d.code, d.file])).toEqual([['U8G2GL_UNKNOWN_FONT', 'widgets/wd_unused/wd_unused.xml']]);
  });

  it('drops a problem that is about the preview’s frame, not the widget', async () => {
    const { model, target, assets } = await load();
    // The caption is 20 wide and anchored 2 from the right: a 10-wide frame
    // puts it off the left edge. That belongs to this frame alone.
    const preview = previewWidget({ model, widget: 'wd_meter', frame: { width: 10, height: 12 }, target, assets });
    expect(preview.errors).toBeGreaterThan(0);
    expect(preview.diagnostics).toEqual([]);
  });
});

describe('contentExtent()', () => {
  it('measures the reach of elements not tied to an edge, and says which axes have tied ones', async () => {
    const { model, target, assets } = await load();
    // wd_meter: the caption is tied right, the frame and bar to #parent_width,
    // the rule to the bottom; only the caption's y and height reach downwards.
    const meter = contentExtent(previewWidget({ model, widget: 'wd_meter', frame: { width: 60, height: 12 }, target, assets }));
    expect(meter).toEqual({ right: 0, bottom: 8, anchored: { horizontal: true, vertical: true } });
    // The header's gauge is tied to the right edge.
    const header = contentExtent(previewWidget({ model, widget: 'wd_header', frame: { width: 128, height: 12 }, target, assets }));
    expect(header.anchored.horizontal).toBe(true);
  });
});
