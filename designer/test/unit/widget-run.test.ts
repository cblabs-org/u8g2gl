/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/widget-run.test.ts
 * Purpose: Run in the widget context (ui_spec §7.2), without a page, a Wasm
 *          or a server: a run sends the frame shown (or every gallery tile)
 *          as the synthetic screens the server builds, compares each frame's
 *          pixels with the firmware's cropped to the frame, and reports a
 *          verdict per frame; Run is refused, saying why, for a frame the
 *          firmware cannot draw. And an element past the free frame's edge
 *          even at the frame cap is a Problem at its line, once, clearing
 *          when it is fixed.
 * Description: The controller is driven through a fake target over a real
 *              pipeline run, a fake editor module that draws pixel 0,0 of any
 *              frame, and a fake `fetch` whose firmware display is 128×64,
 *              lit at 0,0 and outside every frame at 100,40.
 */

import { expect, test } from '@playwright/test';
import { ServedHost } from '../../src/host/served-host';
import { runTextPipeline, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import type { FrameChoice } from '../../src/project/widget-frames';
import { WIDGET_PREVIEWS_PATH } from '../../src/samples/widget-previews';
import { Observable } from '../../src/state/observable';
import { TestRunController, type TestRunTarget } from '../../src/test-run/test-run-controller';
import { cropFrame, placeFrame, runAvailability, TEST_RUN_TIMES, type CaseVerdict, type RunInputs } from '../../src/test-run/verdict';
import type { CompletedRun } from '../../src/pipeline/edit-loop';
import type { EditorModule } from '@u8g2gl/core/canvas/editor-module.js';
import type { WasmStatus } from '../../src/wasm/editor-wasm-controller';

const METER = 'widgets/wd_meter/wd_meter.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

const TEXTS: ReadonlyMap<string, string> = new Map([
  [
    'u8g2gl.xml',
    '<u8g2gl schema="0.7" name="run" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n    <target name="tall"><display setup="U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n',
  ],
  ['globals.xml', '<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n'],
  [
    METER,
    [
      '<widget name="wd_meter">',
      '  <api>',
      '    <prop name="inset" type="int" default="2" />',
      '  </api>',
      '  <view>',
      '    <u8g2gl_box name="dot" x="$inset" y="0" width="4" height="4" filled="true" />',
      '    <u8g2gl_box name="bar" x="0" y="6" width="40" height="2" filled="true" />',
      '  </view>',
      '</widget>',
      '',
    ].join('\n'),
  ],
  ['screens/screen_home.xml', '<screen name="home">\n  <view>\n    <wd_meter name="m" x="0" y="0" width="60" height="10" />\n  </view>\n</screen>\n'],
]);

// run
// The live pipeline on the manifest, with a frame choice and further files.
function run(choice: FrameChoice | undefined, extra: Readonly<Record<string, string>> = {}): TextPipelineResult {
  const texts = new Map(TEXTS);
  for (const [path, text] of Object.entries(extra)) texts.set(path, text);
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: METER, frameOf: () => choice });
}

/** A U8G2 buffer of a display with some pixels lit. */
function buffer(width: number, height: number, ...pixels: Array<[number, number]>): Uint8Array {
  const stride = (width + 7) & ~7;
  const bytes = new Uint8Array(stride * Math.ceil(height / 8));
  for (const [x, y] of pixels) bytes[(y >> 3) * stride + x]! |= 1 << (y & 7);
  return bytes;
}

/** A controller over a run, a module drawing 0,0, and a server whose firmware draws 0,0 and 100,40 (and `extra`). */
function harness(result: TextPipelineResult, options: { gallery?: boolean; extra?: Array<[number, number]> } = {}) {
  let display = { width: 1, height: 1 };
  const module = {
    applyScene: (json: string) => {
      display = (JSON.parse(json) as { display: { width: number; height: number } }).display;
      return true;
    },
    selectScreen: () => true,
    applySampleData: () => true,
    applyCollectionData: () => true,
    renderFrame: () => buffer(display.width, display.height, [0, 0]),
    displaySize: () => display,
    lastError: () => '',
    inputPreview: false,
  } as unknown as EditorModule;
  const posted: Array<Record<string, unknown>> = [];
  const logs: string[] = [];
  const restored: number[] = [];
  const target: TestRunTarget = {
    host: new ServedHost({ origin: 'http://127.0.0.1:1', token: 't'.repeat(64) }),
    wasmStatus: new Observable<WasmStatus>({ kind: 'current', hash: 'h' }),
    module: new Observable<EditorModule | undefined>(module),
    lastRun: new Observable<CompletedRun | undefined>({ result, assets: NO_ASSETS } as unknown as CompletedRun),
    wellFormed: new Observable<boolean>(true),
    canvas: new Observable<{ placeholders: readonly unknown[]; stale: boolean }>({ placeholders: [], stale: false }),
    settled: () => Promise.resolve(),
    restoreCanvas: () => restored.push(1),
    dirtyDocuments: () => [],
    sampleSets: () => [],
    activeSampleSet: () => undefined,
    gallery: new Observable<boolean>(options.gallery ?? false),
    onEdit: () => () => undefined,
    log: (line) => logs.push(line),
  };
  const firmware = Buffer.from(buffer(128, 64, [0, 0], [100, 40], ...(options.extra ?? []))).toString('base64');
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posted.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ id: '1', status: 'queued' }));
    }
    const frames = ((posted[0]?.widget as { frames: unknown[] } | undefined)?.frames ?? []).map((_, i) => `widget_frame_${i + 1}`);
    const runs = frames.flatMap((screen) =>
      [null, 'frame'].map((set) => ({ screen, set, frames: TEST_RUN_TIMES.map((time) => ({ time, sha256: '', bytes: firmware })) })),
    );
    return new Response(JSON.stringify({ id: '1', status: 'succeeded', result: { display: { width: 128, height: 64 }, frames: [], runs, widget: { screens: frames } } }));
  }) as typeof fetch;
  const controller = new TestRunController(target);
  controller.start();
  const finished = async (): Promise<void> => {
    const deadline = Date.now() + 10_000;
    while (controller.busy || controller.view.get().kind === 'running') {
      if (Date.now() > deadline) throw new Error('the run did not finish');
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  return { controller, posted, logs, restored, finished };
}

test('a crop keeps exactly the frame’s pixels, whatever the buffer’s width, and a placed frame lands at the top left', () => {
  const wide = buffer(128, 64, [0, 0], [4, 9], [5, 9], [100, 40]);
  const cropped = cropFrame(wide, 128, 5, 10);
  expect(cropped).toEqual(cropFrame(buffer(5, 10, [0, 0], [4, 9]), 5, 5, 10));
  // A free frame 5 wide is drawn in rows a whole tile wide.
  expect(cropFrame(buffer(5, 10, [0, 0], [4, 9]), 5, 5, 10)).toEqual(new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 2]));
  const placed = placeFrame(cropped, 5, 10, 16, 16);
  expect(placed.length).toBe(32);
  expect(cropFrame(placed, 16, 5, 10)).toEqual(cropped);
});

test('Run in widget context sends the frame shown as a synthetic screen, and compares only the frame’s pixels: parity', async () => {
  const result = run({ kind: 'free', width: 20, height: 10, values: { inset: '3' } });
  expect(result.scene).toBeDefined();
  const h = harness(result);
  expect(h.controller.availability.get()).toEqual({ state: 'ready' });
  h.controller.run();
  await h.finished();
  const body = h.posted[0] as { widget: unknown; sets: Array<{ name: string }>; screen: string };
  expect(body.widget).toEqual({ tag: 'wd_meter', frames: [{ width: 20, height: 10, values: { inset: '3' }, staticChildren: [] }] });
  expect(body.sets.map((set) => set.name)).toEqual(['frame']);
  // The firmware's pixel at 100,40 is outside the frame, so it is never compared.
  const view = h.controller.view.get();
  expect(view.kind).toBe('parity');
  expect((view as { cases: readonly CaseVerdict[] }).cases).toEqual([{ screen: 'widget_frame_1', set: null, frame: 'free frame · 20×10', kind: 'parity', pixels: 0, time: 0 }]);
  expect(h.restored.length).toBe(1);
  expect(h.logs).toContain('test run: parity on free frame · 20×10');
});

test('a pixel the firmware draws differently inside the frame is a mismatch, at the frame’s own coordinates, overlaid on the frame shown', async () => {
  const h = harness(run({ kind: 'free', width: 20, height: 10, values: {} }), { extra: [[3, 2]] });
  h.controller.run();
  await h.finished();
  expect(h.controller.view.get()).toMatchObject({ kind: 'mismatch', pixels: 1, time: 0 });
  expect(h.controller.mismatch.get()?.pixels).toEqual([{ x: 3, y: 2 }]);
  // The report sets the live frame beside the firmware's whole display.
  expect(h.controller.mismatch.get()?.live.length).toBe(128 * 8);
});

test('with the gallery shown, Run checks every tile and reports each one', async () => {
  const previews = JSON.stringify({ u8g2gl_widget_previews: 1, widgets: { wd_meter: [{ name: 'small', width: 44, height: 8 }, { name: 'wide', width: 100, height: 12, props: { inset: 9 } }] } });
  const result = run(undefined, { [WIDGET_PREVIEWS_PATH]: previews });
  const h = harness(result, { gallery: true });
  h.controller.run();
  await h.finished();
  const frames = (h.posted[0] as { widget: { frames: Array<{ width: number; height: number; values: Record<string, string> }> } }).widget.frames;
  expect(frames.map((f) => [f.width, f.height, f.values.inset])).toEqual([
    [60, 10, '2'],
    [44, 8, '2'],
    [100, 12, '9'],
  ]);
  const view = h.controller.view.get() as { kind: string; cases: readonly CaseVerdict[] };
  expect(view.kind).toBe('parity');
  expect(view.cases.map((c) => c.frame)).toEqual(['home › m · 60×10', 'small · 44×8', 'wide · 100×12']);
  expect(h.logs.some((line) => line.startsWith('test run: parity across 3 frames in '))).toBe(true);
});

test('a mismatch in a gallery tile names the tile, and draws no overlay on the single frame', async () => {
  const previews = JSON.stringify({ u8g2gl_widget_previews: 1, widgets: { wd_meter: [{ name: 'small', width: 44, height: 8 }] } });
  const h = harness(run(undefined, { [WIDGET_PREVIEWS_PATH]: previews }), { gallery: true, extra: [[50, 5]] });
  h.controller.run();
  await h.finished();
  // 50,5 is inside the usage's 60×10 and outside the 44×8 tile.
  const view = h.controller.view.get() as { kind: string; at?: string; cases: readonly CaseVerdict[] };
  expect(view.kind).toBe('mismatch');
  expect(view.at).toBe('home › m · 60×10');
  expect(view.cases.map((c) => c.kind)).toEqual(['mismatch', 'parity']);
  expect(h.controller.mismatch.get()).toBeUndefined();
});

test('Run is refused, saying why, for a frame the firmware cannot draw, before anything else', () => {
  // The first target's display is 128×64; the cap is the largest, 256×64.
  const big = harness(run({ kind: 'free', width: 200, height: 20, values: {} }));
  expect(big.controller.availability.get()).toEqual({
    state: 'unavailable',
    reason: "the frame 200×20 is larger than the first target's display, 128×64, which a test run draws on",
  });
  const empty = harness(run({ kind: 'free', width: 20, height: 10, values: {} }, { 'screens/screen_home.xml': '<screen name="home">\n  <view />\n</screen>\n' }), { gallery: true });
  expect(empty.controller.availability.get()).toEqual({ state: 'unavailable', reason: 'the gallery has no frame to run: save a frame, or use the widget on a screen' });
  const inputs: RunInputs = { cannotBuild: 'no-emscripten', wasm: 'none', placeholders: 0, wellFormed: true, live: true, widgetRefusal: 'why' };
  expect(runAvailability(inputs)).toEqual({ state: 'unavailable', reason: 'why' });
});

test('an element past the free frame’s edge even at the frame cap is a Problem at its line, once, and clears when fixed', () => {
  // The bar reaches 300 in a frame whose cap is 256 wide: no growth can fit it.
  // Unused, so the only overflow reported is the frame's, not a screen's.
  const past = new Map([
    [METER, (TEXTS.get(METER) ?? '').replace('width="40" height="2"', 'width="300" height="2"')],
    ['screens/screen_home.xml', '<screen name="home">\n  <view />\n</screen>\n'],
  ]);
  const atCap = (choice: FrameChoice): TextPipelineResult => run(choice, Object.fromEntries(past));
  for (const choice of [
    { kind: 'free', width: 256, height: 64, values: {} },
    { kind: 'free', width: 80, height: 20, values: {} },
  ] as const) {
    const overflow = atCap(choice).diagnostics.filter((d) => d.code === 'U8G2GL_OUT_OF_BOUNDS');
    expect(overflow, `${choice.width}×${choice.height}`).toHaveLength(1);
    expect(overflow[0]).toMatchObject({ file: METER, line: 7, severity: 'error' });
    expect(overflow[0]?.message).toContain('in the free frame of <wd_meter> at the frame cap, 256×64)');
  }
  // Below the cap, an element past the free frame's edge alone is not reported: the frame grows.
  expect(run({ kind: 'free', width: 30, height: 20, values: {} }).diagnostics.filter((d) => d.code === 'U8G2GL_OUT_OF_BOUNDS')).toEqual([]);
  // Fixed, it clears.
  expect(run({ kind: 'free', width: 256, height: 64, values: {} }).diagnostics.filter((d) => d.code === 'U8G2GL_OUT_OF_BOUNDS')).toEqual([]);
});
