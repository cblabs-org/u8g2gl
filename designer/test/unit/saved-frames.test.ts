/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/saved-frames.test.ts
 * Purpose: Saved frames and the gallery on text, without a browser (ui_spec
 *          §7.2, §11): the checks of `samples/widget-previews.json`, each a
 *          Problem located in the JSON; the writes, which keep a stable shape
 *          so a change to one frame is a small diff; the frame picker's
 *          order (usages, saved frames, the free frame); a saved frame drawn
 *          at its own size, never grown, its overflow reported at the child's
 *          line; and the gallery's tiles.
 * Description: A 128×64 project whose `wd_meter` is used twice on one screen
 *              and whose `wd_spare` is used nowhere. The file is never a
 *              sample set, so the set rules never see it.
 */

import { expect, test } from '@playwright/test';
import { galleryTiles } from '../../src/pipeline/gallery';
import { frameChoiceOf, runTextPipeline, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { classifyProjectFile, ProjectModelCache } from '../../src/project/project-model';
import { WidgetFrames, type FrameChoice } from '../../src/project/widget-frames';
import { isSampleSetPath, validSetName } from '@u8g2gl/core/samples/sample-set.js';
import { SavedFrames } from '../../src/samples/saved-frames';
import {
  checkWidgetPreviews,
  previewShapeOf,
  readWidgetPreviewsDocument,
  serialiseWidgetPreviews,
  WIDGET_PREVIEW_CODES,
  WIDGET_PREVIEWS_PATH,
  type PreviewShape,
} from '../../src/samples/widget-previews';

const METER = 'widgets/wd_meter/wd_meter.xml';
const SPARE = 'widgets/wd_spare/wd_spare.xml';
const SCREEN = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

const TEXTS: ReadonlyMap<string, string> = new Map([
  [
    'u8g2gl.xml',
    '<u8g2gl schema="1.0" name="frames" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n',
  ],
  [
    'globals.xml',
    '<globals>\n  <subjects>\n    <string name="title" value="Hi" max_len="8" />\n  </subjects>\n  <consts>\n    <int name="gap" value="3" />\n  </consts>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n',
  ],
  [
    METER,
    [
      '<widget name="wd_meter">',
      '  <api>',
      '    <prop name="caption" type="string" default="Lvl" />',
      '    <prop name="inset" type="int" default="2" />',
      '    <prop name="lit" type="bool" default="true" />',
      '    <prop name="feed" type="subject" default="title" />',
      '    <prop name="side" type="enum" values="left,right" default="left" />',
      '  </api>',
      '  <view>',
      '    <u8g2gl_label name="caption" right="$inset" y="0" width="20" height="10" font="u8g2_font_6x10_mr" text="$caption" />',
      '    <u8g2gl_box name="bar" x="0" y="11" width="40" height="1" filled="true" />',
      '  </view>',
      '</widget>',
      '',
    ].join('\n'),
  ],
  ['widgets/wd_spare/wd_spare.xml', '<widget name="wd_spare">\n  <api />\n  <view>\n    <u8g2gl_box name="dot" x="0" y="0" width="2" height="2" filled="true" />\n  </view>\n</widget>\n'],
  [
    SCREEN,
    '<screen name="home">\n  <view>\n    <wd_meter name="wide" x="0" y="0" width="100" height="12" caption="W" />\n    <wd_meter name="narrow" x="0" y="20" width="60" height="16" inset="5" />\n  </view>\n</screen>\n',
  ],
]);

/** A file with two good frames of wd_meter. */
const GOOD = `{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_meter": [
      { "name": "tiny", "width": 48, "height": 12, "props": { "caption": "T", "inset": 0 } },
      { "name": "tall", "width": 64, "height": 40, "props": {} }
    ]
  }
}
`;

// texts
// The project's texts with the saved-frames file, when given.
function texts(previews?: string): Map<string, string> {
  const all = new Map(TEXTS);
  if (previews !== undefined) all.set(WIDGET_PREVIEWS_PATH, previews);
  return all;
}

// run
// The live pipeline on a file, with a frame choice and the saved-frames file.
function run(activeFile: string, choice?: FrameChoice, previews?: string): TextPipelineResult {
  return runTextPipeline({ texts: texts(previews), cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile, frameOf: () => choice });
}

// shape
// What the file is checked against, from the project.
function shape(): PreviewShape {
  return previewShapeOf(run(SCREEN).model);
}

test('the saved-frames file sits beside the sample sets but is never one, and no set can take its name', () => {
  expect(classifyProjectFile(WIDGET_PREVIEWS_PATH)).toBe('previews');
  expect(isSampleSetPath(WIDGET_PREVIEWS_PATH)).toBe(false);
  expect(isSampleSetPath('samples/typical.json')).toBe(true);
  expect(validSetName('widget-previews')).toBe(false);
  // Its problems are reported, but it is never parsed into the model.
  const result = run(SCREEN, undefined, GOOD);
  expect(result.model.screens.map((s) => s.name)).toEqual(['home']);
  expect(result.sampleProblems).toEqual([]);
});

test('a missing file is no problem and no frames; an unreadable one is one error, and no frames', () => {
  expect(run(METER).sampleProblems).toEqual([]);
  expect(run(METER).widget?.saved).toEqual([]);

  const broken = run(METER, undefined, '{ "u8g2gl_widget_previews": 1, "widgets": ');
  expect(broken.sampleProblems).toHaveLength(1);
  expect(broken.sampleProblems[0]).toMatchObject({ code: WIDGET_PREVIEW_CODES.JSON, severity: 'error', file: WIDGET_PREVIEWS_PATH, line: 1 });
  expect(broken.widget?.saved).toEqual([]);
  // The designer carries on: the widget is still drawn, on its first usage.
  expect(broken.widget?.usage).toBe('home/wide');

  const old = checkWidgetPreviews('{ "u8g2gl_widget_previews": 7 }', shape());
  expect(old.problems.map((p) => p.code)).toEqual([WIDGET_PREVIEW_CODES.VERSION]);
});

test('each check reports a Problem located in the JSON, and leaves out only what is at fault', () => {
  const text = `{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_nope": [ { "name": "a", "width": 10, "height": 10 } ],
    "wd_meter": [
      { "name": "ok", "width": 50, "height": 12, "props": { "nope": 1, "inset": "wide", "lit": "yes", "side": "up", "feed": "missing", "caption": 4 } },
      { "name": "big", "width": 300, "height": 12 },
      { "name": "zero", "width": 10, "height": 0 },
      { "name": "frac", "width": 10.5, "height": 4 },
      { "name": "ok", "width": 20, "height": 20 },
      { "name": " pad", "width": 20, "height": 20 },
      { "name": "const", "width": 20, "height": 20, "props": { "inset": "#gap", "lit": false, "side": "right", "feed": "title" } }
    ]
  }
}
`;
  const check = checkWidgetPreviews(text, shape());
  const at = (code: string): { line: number; message: string }[] => check.problems.filter((p) => p.code === code).map((p) => ({ line: p.line, message: p.message }));
  expect(at(WIDGET_PREVIEW_CODES.UNKNOWN_WIDGET)).toEqual([{ line: 4, message: 'widgets.wd_nope: the project declares no widget of that name' }]);
  expect(at(WIDGET_PREVIEW_CODES.UNKNOWN_PROP)).toEqual([{ line: 6, message: 'widgets.wd_meter[0].props.nope: the widget declares no prop of that name' }]);
  expect(at(WIDGET_PREVIEW_CODES.VALUE).map((p) => p.message)).toEqual([
    "widgets.wd_meter[0].props.inset: must be an integer: inset is an int prop; the frame takes the prop's default",
    "widgets.wd_meter[0].props.lit: must be true or false: lit is a bool prop; the frame takes the prop's default",
    "widgets.wd_meter[0].props.side: must be one of left, right; the frame takes the prop's default",
    "widgets.wd_meter[0].props.feed: globals.xml declares no subject 'missing'; the frame takes the prop's default",
    "widgets.wd_meter[0].props.caption: must be a string: caption is a string prop; the frame takes the prop's default",
  ]);
  expect(at(WIDGET_PREVIEW_CODES.SIZE).map((p) => [p.line, p.message.split(':')[0]])).toEqual([
    [7, 'widgets.wd_meter[1].width'],
    [8, 'widgets.wd_meter[2].height'],
    [9, 'widgets.wd_meter[3].width'],
  ]);
  expect(at(WIDGET_PREVIEW_CODES.SIZE)[0]?.message).toContain('from 1 to 128');
  expect(at(WIDGET_PREVIEW_CODES.NAME).map((p) => [p.line, p.message])).toEqual([
    [10, "widgets.wd_meter[4].name: another frame of this widget is already named 'ok'; this one is left out"],
    [11, 'widgets.wd_meter[5].name: must be 1 to 64 characters, with no space at either end'],
  ]);
  expect(check.problems.every((p) => p.severity === 'warning' && p.file === WIDGET_PREVIEWS_PATH && p.column > 0)).toBe(true);
  // What applies: the first 'ok' with none of its bad props, and 'const'.
  expect(check.frames.get('wd_nope')).toBeUndefined();
  expect(check.frames.get('wd_meter')?.map(({ loc: _loc, ...frame }) => frame)).toEqual([
    { name: 'ok', width: 50, height: 12, values: {}, rows: {} },
    { name: 'const', width: 20, height: 20, values: { inset: '#gap', lit: 'false', side: 'right', feed: 'title' }, rows: {} },
  ]);
});

test('the frame picker lists the usages, then the saved frames in the file order, then the free frame', () => {
  const result = run(METER, undefined, GOOD);
  const widget = result.widget;
  expect(widget?.usages.map((u) => `${u.screen}/${u.chain.join('/')}`)).toEqual(['home/wide', 'home/narrow']);
  expect(widget?.saved.map((f) => f.name)).toEqual(['tiny', 'tall']);
  // With no choice it opens on the first usage, as before saved frames.
  expect(widget?.usage).toBe('home/wide');
  expect(widget?.savedFrame).toBeUndefined();
});

test('a saved frame draws at its own size with its values over the defaults, and a choice survives a rename only by name', () => {
  const tiny = run(METER, { kind: 'saved', name: 'tiny' }, GOOD).widget;
  expect(tiny?.savedFrame).toBe('tiny');
  expect(tiny?.usage).toBeUndefined();
  expect(tiny?.frame).toEqual({ width: 48, height: 12 });
  expect(Object.fromEntries(tiny?.values ?? [])).toEqual({ caption: 'T', inset: '0', lit: 'true', feed: 'title', side: 'left' });
  // Edits not yet written show at once, over the saved values.
  const edited = run(METER, { kind: 'saved', name: 'tiny', edits: { caption: 'E' } }, GOOD).widget;
  expect(edited?.values.get('caption')).toBe('E');
  expect(edited?.edits).toEqual({ caption: 'E' });
  expect(frameChoiceOf(edited!)).toEqual({ kind: 'saved', name: 'tiny', edits: { caption: 'E' } });
  // A name the file no longer has falls back to the first usage.
  expect(run(METER, { kind: 'saved', name: 'gone' }, GOOD).widget?.usage).toBe('home/wide');
});

test('a child past a saved frame’s edge is reported at its line in the manifest, naming the frame', () => {
  const narrow = `{ "u8g2gl_widget_previews": 1, "widgets": { "wd_meter": [ { "name": "slim", "width": 30, "height": 12 } ] } }`;
  const result = run(METER, { kind: 'saved', name: 'slim' }, narrow);
  const overflow = result.diagnostics.filter((d) => d.code === 'U8G2GL_OUT_OF_BOUNDS');
  expect(overflow).toHaveLength(1);
  expect(overflow[0]).toMatchObject({ file: METER, line: 11, severity: 'error' });
  expect(overflow[0]?.message).toContain("in the saved frame 'slim' of <wd_meter>, 30×12)");
  expect(overflow[0]?.message).not.toContain("'preview'");
  // The same child in the free frame at that size is not reported: the free frame grows to fit.
  const free = run(METER, { kind: 'free', width: 30, height: 12, values: {} }, narrow);
  expect(free.diagnostics.filter((d) => d.code === 'U8G2GL_OUT_OF_BOUNDS')).toEqual([]);
});

test('the gallery has a tile per usage, then per saved frame, each drawn through the frame’s own preview', () => {
  const result = run(METER, { kind: 'free', width: 80, height: 20, values: {} }, GOOD);
  const tiles = galleryTiles(result, NO_ASSETS);
  expect(tiles.map((t) => [t.kind, t.label, `${t.frame.width}×${t.frame.height}`])).toEqual([
    ['usage', 'home › wide', '100×12'],
    ['usage', 'home › narrow', '60×16'],
    ['saved', 'tiny', '48×12'],
    ['saved', 'tall', '64×40'],
  ]);
  expect(tiles.map((t) => t.choice)).toEqual([
    { kind: 'usage', key: 'home/wide' },
    { kind: 'usage', key: 'home/narrow' },
    { kind: 'saved', name: 'tiny' },
    { kind: 'saved', name: 'tall' },
  ]);
  // Each tile's scene is the single view's scene for that frame.
  for (const tile of tiles) {
    const single = run(METER, tile.choice, GOOD);
    expect(tile.scene).toBe(single.scene);
  }
  expect(galleryTiles(run(SCREEN, undefined, GOOD), NO_ASSETS)).toEqual([]);
});

test('the free frame is kept while a saved frame or usage is shown, and edits stay with the saved choice', () => {
  const stored = new Map<string, string>();
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) };
  const frames = new WidgetFrames(storage);
  frames.load('frames');
  frames.choose('wd_meter', { kind: 'free', width: 70, height: 30, values: { caption: 'F' } });
  frames.choose('wd_meter', { kind: 'saved', name: 'tiny', edits: { caption: 'E' } });
  expect(frames.freeOf('wd_meter')).toEqual({ kind: 'free', width: 70, height: 30, values: { caption: 'F' } });
  const reloaded = new WidgetFrames(storage);
  reloaded.load('frames');
  expect(reloaded.choiceOf('wd_meter')).toEqual({ kind: 'saved', name: 'tiny', edits: { caption: 'E' } });
  expect(reloaded.freeOf('wd_meter')).toEqual({ kind: 'free', width: 70, height: 30, values: { caption: 'F' } });
  // The pipeline's free frame is the kept one while the saved frame is shown.
  const result = runTextPipeline({
    texts: texts(GOOD),
    cache: new ProjectModelCache(),
    assets: NO_ASSETS,
    activeFile: METER,
    frameOf: (tag) => reloaded.choiceOf(tag),
    freeOf: (tag) => reloaded.freeOf(tag),
  });
  expect(result.widget?.free).toEqual({ width: 70, height: 30, values: { caption: 'F' } });
  reloaded.forget('wd_meter');
  expect(reloaded.choiceOf('wd_meter')).toBeUndefined();
});

/** The documents a write goes through: the text on disk, the buffer, and what was written. */
class FakeDocuments {
  disk: string | undefined;
  buffer: string | undefined;
  saves = 0;
  creates = 0;
  conflict = false;
  constructor(text?: string) {
    this.disk = text;
    this.buffer = text;
  }
  textOf(path: string): string | undefined {
    return path === WIDGET_PREVIEWS_PATH ? this.buffer : undefined;
  }
  async create(_path: string, text: string): Promise<'saved'> {
    this.creates += 1;
    this.disk = text;
    this.buffer = text;
    return 'saved';
  }
  replaceText(_path: string, text: string): boolean {
    this.buffer = text;
    return true;
  }
  async save(): Promise<'saved' | 'conflict'> {
    if (this.conflict) return 'conflict';
    this.saves += 1;
    this.disk = this.buffer;
    return 'saved';
  }
}

const TYPES = new Map([
  ['caption', 'string'],
  ['inset', 'int'],
  ['lit', 'bool'],
] as const);

test('saving a frame creates the file, and rename, update and delete each write a small, stable diff', async () => {
  const documents = new FakeDocuments();
  const writes = new SavedFrames(documents, async () => undefined);

  // --- Save: the file is created, values written as their types' JSON ---
  expect(await writes.save('wd_meter', 'first', { width: 40, height: 12, values: { lit: 'false', inset: '3', caption: 'A' }, types: TYPES })).toBeUndefined();
  expect(documents.creates).toBe(1);
  expect(documents.disk).toBe(
    `{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_meter": [
      {
        "name": "first",
        "width": 40,
        "height": 12,
        "props": {
          "caption": "A",
          "inset": 3,
          "lit": false
        }
      }
    ]
  }
}
`,
  );
  expect(checkWidgetPreviews(documents.disk ?? '', shape()).problems).toEqual([]);

  // --- A second frame, then refusals that write nothing ---
  expect(await writes.save('wd_meter', 'second', { width: 20, height: 20, values: {}, types: TYPES })).toBeUndefined();
  expect(await writes.save('wd_meter', 'first', { width: 1, height: 1, values: {}, types: TYPES })).toBe("wd_meter already has a frame 'first'");
  expect(await writes.save('wd_meter', ' ', { width: 1, height: 1, values: {}, types: TYPES })).toContain('cannot name a frame');
  expect(await writes.rename('wd_meter', 'first', 'second')).toBe("wd_meter already has a frame 'second'");
  expect(await writes.remove('wd_meter', 'none')).toBe("wd_meter has no frame 'none'");
  expect(documents.saves).toBe(1);

  // --- Rename: one line changes; the order stays ---
  const before = documents.disk ?? '';
  expect(await writes.rename('wd_meter', 'first', 'renamed')).toBeUndefined();
  expect(changedLines(before, documents.disk ?? '')).toEqual([['        "name": "first",', '        "name": "renamed",']]);

  // --- Update: only the frame's own lines change ---
  const beforeUpdate = documents.disk ?? '';
  expect(await writes.update('wd_meter', 'second', { width: 21, height: 20, values: {}, types: TYPES })).toBeUndefined();
  expect(changedLines(beforeUpdate, documents.disk ?? '')).toEqual([['        "width": 20,', '        "width": 21,']]);

  // --- Delete: the frame goes, and the last frame of a widget takes the widget with it ---
  expect(await writes.remove('wd_meter', 'renamed')).toBeUndefined();
  expect(readWidgetPreviewsDocument(documents.disk ?? '')?.widgets.wd_meter).toEqual([{ name: 'second', width: 21, height: 20, props: {} }]);
  expect(await writes.remove('wd_meter', 'second')).toBeUndefined();
  expect(readWidgetPreviewsDocument(documents.disk ?? '')?.widgets).toEqual({});
});

test('a file that does not parse is never written, and a save the disk refuses says so', async () => {
  const broken = new FakeDocuments('{ "u8g2gl_widget_previews": 1, ');
  expect(await new SavedFrames(broken, async () => undefined).save('wd_meter', 'a', { width: 1, height: 1, values: {}, types: TYPES })).toContain('is not valid JSON');
  expect(broken.buffer).toBe('{ "u8g2gl_widget_previews": 1, ');

  const moved = new FakeDocuments(GOOD);
  moved.conflict = true;
  expect(await new SavedFrames(moved, async () => undefined).rename('wd_meter', 'tiny', 'small')).toContain('changed on disk since it was read');
});

test('the writer keeps the stable order: tags sorted, frame members fixed, props by name, unknown members kept', () => {
  const document = readWidgetPreviewsDocument(
    '{ "note": "kept", "widgets": { "wd_spare": [ { "props": { "b": 1, "a": 2 }, "height": 2, "extra": true, "width": 3, "name": "s" } ], "wd_meter": [] }, "u8g2gl_widget_previews": 1 }',
  );
  expect(document).toBeDefined();
  const text = serialiseWidgetPreviews(document!);
  expect(Object.keys(JSON.parse(text) as object)).toEqual(['u8g2gl_widget_previews', 'widgets', 'note']);
  const parsed = JSON.parse(text) as { widgets: Record<string, Record<string, unknown>[]> };
  expect(Object.keys(parsed.widgets)).toEqual(['wd_meter', 'wd_spare']);
  expect(Object.keys(parsed.widgets.wd_spare?.[0] ?? {})).toEqual(['name', 'width', 'height', 'props', 'extra']);
  expect(Object.keys((parsed.widgets.wd_spare?.[0]?.props as object) ?? {})).toEqual(['a', 'b']);
  expect(serialiseWidgetPreviews(readWidgetPreviewsDocument(text)!)).toBe(text);
});

// changedLines
// The lines two texts of equal line count differ in, as [before, after] pairs.
function changedLines(before: string, after: string): [string, string][] {
  const a = before.split('\n');
  const b = after.split('\n');
  expect(b.length).toBe(a.length);
  return a.flatMap((line, i): [string, string][] => (line === b[i] ? [] : [[line, b[i] ?? '']]));
}

test('the unused widget has no usage, so it opens on the free frame, and its saved frames still list', () => {
  const previews = `{ "u8g2gl_widget_previews": 1, "widgets": { "wd_spare": [ { "name": "dot", "width": 8, "height": 8 } ] } }`;
  const result = run(SPARE, undefined, previews);
  expect(result.widget?.usages).toEqual([]);
  expect(result.widget?.usage).toBeUndefined();
  expect(result.widget?.savedFrame).toBeUndefined();
  expect(result.widget?.saved.map((f) => f.name)).toEqual(['dot']);
});
