/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/required-frames.test.ts
 * Purpose: A widget's frame that leaves out a prop the widget requires and
 *          gives no default for (ui_spec §7.2, §11.6), on text, without a
 *          browser: a saved frame without one is a Problem at the frame,
 *          naming the prop; such a frame (saved or free) is not drawn, its
 *          gallery tile says why, and Run is unavailable, saying why; Save
 *          frame… seeds the prop from the first usage; and a build problem
 *          located in a frame's synthetic screen file is put at the frame.
 * Description: `wd_caption` requires a `font` with no default, as the
 *              departures board's `wd_train_formation` does. It is unused,
 *              unless a test adds a screen that uses it.
 */

import { expect, test } from '@playwright/test';
import { ServedHost } from '../../src/host/served-host';
import { galleryTiles } from '../../src/pipeline/gallery';
import { runTextPipeline, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import type { FrameChoice } from '../../src/project/widget-frames';
import { seedRequired } from '../../src/samples/saved-frames';
import { checkWidgetPreviews, previewShapeOf, WIDGET_PREVIEW_CODES, WIDGET_PREVIEWS_PATH } from '../../src/samples/widget-previews';
import { Observable } from '../../src/state/observable';
import { atFrames, TestRunController, type TestRunTarget } from '../../src/test-run/test-run-controller';
import type { CompletedRun } from '../../src/pipeline/edit-loop';
import type { EditorModule } from '@u8g2gl/core/canvas/editor-module.js';
import type { WasmStatus } from '../../src/wasm/editor-wasm-controller';

const CAPTION = 'widgets/wd_caption/wd_caption.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

const TEXTS: ReadonlyMap<string, string> = new Map([
  [
    'u8g2gl.xml',
    '<u8g2gl schema="0.7" name="required" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n',
  ],
  ['globals.xml', '<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n'],
  [
    CAPTION,
    '<widget name="wd_caption">\n  <api>\n    <prop name="font" type="font" required="true" />\n  </api>\n  <view>\n    <u8g2gl_label name="text" x="0" y="0" width="40" height="10" font="$font" text="Hi" />\n  </view>\n</widget>\n',
  ],
  ['screens/screen_home.xml', '<screen name="home">\n  <view />\n</screen>\n'],
]);

/** Two saved frames: one without the font, one with it. */
const FRAMES = `{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_caption": [
      { "name": "bare", "width": 40, "height": 10, "props": {} },
      { "name": "set", "width": 40, "height": 10, "props": { "font": "u8g2_font_6x10_mr" } }
    ]
  }
}
`;

// run
// The live pipeline on the manifest, with a frame choice and further files.
function run(choice: FrameChoice | undefined, extra: Readonly<Record<string, string>> = {}): TextPipelineResult {
  const texts = new Map(TEXTS);
  for (const [path, text] of Object.entries(extra)) texts.set(path, text);
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: CAPTION, frameOf: () => choice });
}

// availability
// Run's availability for a run, with the gallery shown or not.
function availability(result: TextPipelineResult, gallery = false): ReturnType<TestRunController['availability']['get']> {
  const target = {
    host: new ServedHost({ origin: 'http://127.0.0.1:1', token: 't'.repeat(64) }),
    wasmStatus: new Observable<WasmStatus>({ kind: 'current', hash: 'h' }),
    module: new Observable<EditorModule | undefined>(undefined),
    lastRun: new Observable<CompletedRun | undefined>({ result, assets: NO_ASSETS } as unknown as CompletedRun),
    wellFormed: new Observable<boolean>(true),
    canvas: new Observable<{ placeholders: readonly unknown[]; stale: boolean }>({ placeholders: [], stale: false }),
    settled: () => Promise.resolve(),
    restoreCanvas: () => undefined,
    dirtyDocuments: () => [],
    sampleSets: () => [],
    activeSampleSet: () => undefined,
    gallery: new Observable<boolean>(gallery),
    onEdit: () => () => undefined,
    log: () => undefined,
  } satisfies TestRunTarget;
  const controller = new TestRunController(target);
  controller.start();
  return controller.availability.get();
}

test('a saved frame that leaves out a required prop with no default is a Problem at the frame, naming the prop, and stays listed', () => {
  const check = checkWidgetPreviews(FRAMES, previewShapeOf(run(undefined).model));
  expect(check.problems.map((p) => [p.code, p.severity, p.line, p.message])).toEqual([
    [
      WIDGET_PREVIEW_CODES.REQUIRED,
      'error',
      5,
      "widgets.wd_caption[0]: the frame 'bare' leaves out the required prop font, which has no default: give it a value, and until then it is neither drawn nor run",
    ],
  ]);
  // Still listed, so it can be chosen and given a value; where it is written is kept for Run's problems.
  expect(check.frames.get('wd_caption')?.map((f) => [f.name, f.loc.line])).toEqual([
    ['bare', 5],
    ['set', 6],
  ]);
});

test('a frame without a required prop is not drawn, saying why; given a value, it is', () => {
  const bare = run({ kind: 'saved', name: 'bare' }, { [WIDGET_PREVIEWS_PATH]: FRAMES });
  expect(bare.widget?.missing).toEqual(['font']);
  expect(bare.widget?.frameRefusal).toBe("the saved frame 'bare' leaves out the required prop font, which has no default: give it a value, and until then it is neither drawn nor run");
  expect(bare.scene).toBeUndefined();
  // An edit made in the panel draws it.
  const edited = run({ kind: 'saved', name: 'bare', edits: { font: 'u8g2_font_6x10_mr' } }, { [WIDGET_PREVIEWS_PATH]: FRAMES });
  expect(edited.widget?.frameRefusal).toBeUndefined();
  expect(edited.scene).toBeDefined();
  // The free frame too, which an unused widget opens on.
  const free = run(undefined);
  expect(free.widget?.usage).toBeUndefined();
  expect(free.widget?.frameRefusal).toMatch(/^the free frame leaves out the required prop font/);
  expect(free.scene).toBeUndefined();
  expect(run({ kind: 'free', width: 40, height: 10, values: { font: 'u8g2_font_6x10_mr' } }).scene).toBeDefined();
  // A usage is the project's own instance, which its checks already cover.
  const used = run(undefined, { 'screens/screen_home.xml': '<screen name="home">\n  <view>\n    <wd_caption name="c" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_mr" />\n  </view>\n</screen>\n' });
  expect(used.widget?.usage).toBe('home/c');
  expect(used.widget?.missing).toEqual([]);
});

test('its gallery tile is not drawn and says why; the other tile is drawn', () => {
  const tiles = galleryTiles(run({ kind: 'saved', name: 'set' }, { [WIDGET_PREVIEWS_PATH]: FRAMES }), NO_ASSETS);
  expect(tiles.map((t) => [t.label, t.scene === undefined, t.refusal])).toEqual([
    ['bare', true, "the saved frame 'bare' leaves out the required prop font, which has no default: give it a value, and until then it is neither drawn nor run"],
    ['set', false, undefined],
  ]);
});

test('Run is unavailable for such a frame, and for a gallery holding one, saying why', () => {
  expect(availability(run({ kind: 'saved', name: 'bare' }, { [WIDGET_PREVIEWS_PATH]: FRAMES }))).toEqual({
    state: 'unavailable',
    reason: "the saved frame 'bare' leaves out the required prop font, which has no default: give it a value, and until then it is neither drawn nor run",
  });
  expect(availability(run({ kind: 'saved', name: 'set' }, { [WIDGET_PREVIEWS_PATH]: FRAMES }))).toEqual({ state: 'ready' });
  expect(availability(run({ kind: 'saved', name: 'set' }, { [WIDGET_PREVIEWS_PATH]: FRAMES }), true)).toMatchObject({ state: 'unavailable', reason: expect.stringContaining("the saved frame 'bare'") });
});

test('Save frame… seeds a required prop the free frame leaves out from the first usage, and only that', () => {
  const props = [
    { name: 'font', required: true },
    { name: 'icon_font', required: true },
    { name: 'gap', required: true, default: '2' },
    { name: 'title' },
  ];
  const usages = [{ values: new Map([['font', 'u8g2_font_6x10_mr'], ['icon_font', 'u8g2_font_open_iconic_all_1x_t'], ['title', 'T']]) }, { values: new Map([['font', 'other']]) }];
  expect(seedRequired({ icon_font: 'mine' }, props, usages)).toEqual({ font: 'u8g2_font_6x10_mr', icon_font: 'mine' });
  // With no usage the prop stays out, and the saved frame's check says so.
  expect(seedRequired({}, props, [])).toEqual({});
});

test('a build problem in a frame’s synthetic screen file is put at the frame and named after it; any other is kept', () => {
  const frames = [
    { label: 'home › c · 40×10', at: { file: 'screens/screen_home.xml', line: 3, column: 5 } },
    { label: 'bare · 40×10', at: { file: WIDGET_PREVIEWS_PATH, line: 5, column: 7 } },
  ];
  const problem = { code: 'U8G2GL_TEST_RUN_BUILD', severity: 'error' as const, line: 4, column: 9, message: "Missing required attribute 'font' on <wd_caption>" };
  expect(
    atFrames(
      [
        { ...problem, file: 'screens/screen_widget_frame_2.xml' },
        { ...problem, file: 'widgets/wd_caption/wd_caption.cpp', message: 'expected expression' },
      ],
      frames,
    ),
  ).toEqual([
    { ...problem, file: WIDGET_PREVIEWS_PATH, line: 5, column: 7, message: "frame bare · 40×10: Missing required attribute 'font' on <wd_caption>" },
    { ...problem, file: 'widgets/wd_caption/wd_caption.cpp', message: 'expected expression' },
  ]);
});
