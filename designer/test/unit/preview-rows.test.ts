/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/preview-rows.test.ts
 * Purpose: Collection rows in a widget's preview (ui_spec §7.2), on text,
 *          without a browser: which elements of a frame take rows and by what
 *          key; a usage takes the active sample set's rows for its instance
 *          and the static children written in it, so it previews as its
 *          screen does; a saved frame's rows are checked as a set's are,
 *          against the fields and the capacity its prop values give; the free
 *          frame's rows are view state; and every frame's rows reach the
 *          canvas as `applyCollectionData` takes them, clean rows only.
 * Description: The departures fixture, whose `wd_service_list` (repeated
 *              string cells, `<column>` children) and `wd_train_formation`
 *              (typed fields, `max_carriages`) are collections, plus
 *              `wd_board`, a composite holding one of each.
 */

import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { frameCollectionData, runTextPipeline, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { classifyProjectFile, ProjectModelCache } from '../../src/project/project-model';
import type { FrameChoice } from '../../src/project/widget-frames';
import { SAMPLE_CODES } from '@u8g2gl/core/samples/sample-set.js';
import { SavedFrames } from '../../src/samples/saved-frames';
import { readWidgetPreviewsDocument, WIDGET_PREVIEW_CODES, WIDGET_PREVIEWS_PATH } from '../../src/samples/widget-previews';

const FIXTURE = resolve(dirname(fileURLToPath(import.meta.url)), '../../../cli/test/fixtures/departures-project');
const SCREEN = 'screens/screen_departures.xml';
const LIST = 'widgets/wd_service_list/wd_service_list.xml';
const BOARD = 'widgets/wd_board/wd_board.xml';
const SET = 'samples/typical.json';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

const BOARD_MANIFEST = `<widget name="wd_board">
  <api>
    <prop name="cars" type="int" default="2" />
  </api>
  <view>
    <wd_train_formation name="train" x="0" y="0" width="128" height="16" font="u8g2_font_6x10_mr" max_carriages="$cars" />
    <wd_service_list name="list" x="0" y="16" width="128" height="12" font="u8g2_font_6x10_mr" max_rows="2" />
  </view>
</widget>
`;

/** A clean carriage. */
const CAR = { number: 1, class_type: 'first', wheelchair: true, bike: false, loading_pct: 40 };

// texts
// The fixture's documents, the composite, and any further files.
function texts(extra: Readonly<Record<string, string>> = {}): Map<string, string> {
  const all = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else {
        const project = relative(FIXTURE, path).split('\\').join('/');
        if (classifyProjectFile(project) !== undefined) all.set(project, readFileSync(path, 'utf8'));
      }
    }
  };
  walk(FIXTURE);
  all.set(BOARD, BOARD_MANIFEST);
  for (const [path, text] of Object.entries(extra)) all.set(path, text);
  return all;
}

// run
// The live pipeline on a file, with a frame choice, an active set and further files.
function run(activeFile: string, choice?: FrameChoice, extra: Readonly<Record<string, string>> = {}, sampleSet?: string): TextPipelineResult {
  return runTextPipeline({ texts: texts(extra), cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile, frameOf: () => choice, sampleSet });
}

test('a frame’s collections are the widget’s own <data>, keyed ".", and each collection in its <view>, keyed by name', () => {
  const list = run(LIST, { kind: 'free', width: 100, height: 20, values: {} }).widget;
  expect(list?.collections.map((c) => [c.key, c.tag, c.identifier])).toEqual([['.', 'wd_service_list', 'preview']]);
  expect(list?.collections[0]?.blocks.map((b) => [b.name, b.capacity])).toEqual([['rows', 16]]);

  const board = run(BOARD).widget;
  expect(board?.collections.map((c) => [c.key, c.tag])).toEqual([
    ['train', 'wd_train_formation'],
    ['list', 'wd_service_list'],
  ]);
  // A capacity bound to a prop takes the frame's value for it.
  expect(board?.collections[0]?.blocks[0]?.capacity).toBe(2);
  const more = run(BOARD, { kind: 'free', width: 128, height: 32, values: { cars: '5' } }).widget;
  expect(more?.collections[0]?.blocks[0]?.capacity).toBe(5);
});

test('a usage takes the active sample set’s rows for its instance and its static children, so it previews as its screen does', () => {
  const set = JSON.stringify({ u8g2gl_samples: 1, values: {}, rows: { [SCREEN]: { services: [{ cells: ['19:55', 'Reading'] }, { cells: ['20:01', 'Oxford'] }] } } });
  const result = run(LIST, { kind: 'usage', key: 'departures/services' }, { [SET]: set }, SET);
  expect(result.widget?.usage).toBe('departures/services');
  expect(result.widget?.rows).toEqual({ '.': [{ cells: ['19:55', 'Reading'] }, { cells: ['20:01', 'Oxford'] }] });
  expect(result.widget?.staticChildren.map((c) => c.attributes.width)).toEqual(['32', '102', '16', '40']);
  expect(JSON.parse(result.collectionData ?? 'null')).toEqual({ preview: { rows: [{ cells: ['19:55', 'Reading'] }, { cells: ['20:01', 'Oxford'] }] } });
  // The scene carries the usage's columns, as the screen's instance does.
  expect(result.scene).toContain('"static_children":[{"element":"column","args":[{"name":"width","value":32}');
  // With no set active, a usage has no rows, as its screen has none.
  expect(run(LIST, { kind: 'usage', key: 'departures/services' }, { [SET]: set }).collectionData).toBeUndefined();
});

test('a saved frame’s rows are checked as a sample set’s, against its fields and the capacity its values give, and only clean rows are drawn', () => {
  const file = JSON.stringify(
    {
      u8g2gl_widget_previews: 1,
      widgets: {
        wd_board: [
          {
            name: 'busy',
            width: 128,
            height: 32,
            props: { cars: 2 },
            rows: {
              train: [CAR, { ...CAR, number: 2, loading_pct: 140 }, CAR],
              list: [{ cells: ['a', 'b'] }, { cells: ['c'], extra: 1 }],
              nowhere: [],
            },
          },
        ],
      },
    },
    null,
    2,
  );
  const result = run(BOARD, { kind: 'saved', name: 'busy' }, { [WIDGET_PREVIEWS_PATH]: file });
  const problems = result.sampleProblems.map((p) => [p.code, p.message]);
  expect(problems).toEqual([
    [SAMPLE_CODES.VALUE, 'widgets.wd_board[0].rows.train[1].loading_pct: 140 is above the field\'s max of 100'],
    [SAMPLE_CODES.CAPACITY, "widgets.wd_board[0].rows.train[2]: 3 rows, over train's capacity of 2; the rows beyond it are left out"],
    [SAMPLE_CODES.UNKNOWN_FIELD, 'widgets.wd_board[0].rows.list[1].extra: <wd_service_list> rows has no field of that name'],
    [WIDGET_PREVIEW_CODES.ROWS_COLLECTION, "widgets.wd_board[0].rows.nowhere: the frame has no collection 'nowhere'; it has 'train', 'list'"],
  ]);
  expect(result.sampleProblems.every((p) => p.file === WIDGET_PREVIEWS_PATH && p.severity === 'warning')).toBe(true);
  // The saved frame holds the clean rows; the canvas gets them by identifier.
  expect(result.widget?.saved[0]?.rows).toEqual({ train: [CAR], list: [{ cells: ['a', 'b'] }] });
  const data = JSON.parse(result.collectionData ?? 'null') as Record<string, unknown>;
  expect(Object.keys(data)).toEqual(['preview_train', 'preview_list']);
  expect(data.preview_train).toEqual({ carriages: [CAR] });
  expect(data.preview_list).toEqual({ rows: [{ cells: ['a', 'b'] }] });
});

test('rows edited on a saved frame or held by the free frame are drawn, only those that check clean', () => {
  const file = JSON.stringify({ u8g2gl_widget_previews: 1, widgets: { wd_board: [{ name: 'quiet', width: 128, height: 32, rows: { list: [{ cells: ['x'] }] } }] } });
  const edited = run(BOARD, { kind: 'saved', name: 'quiet', rowEdits: { train: [CAR, { number: 'one' }] } }, { [WIDGET_PREVIEWS_PATH]: file }).widget;
  expect(edited?.rows).toEqual({ list: [{ cells: ['x'] }], train: [CAR, { number: 'one' }] });
  expect(edited?.rowEdits).toEqual({ train: [CAR, { number: 'one' }] });
  expect(JSON.parse(frameCollectionData(edited!) ?? 'null')).toEqual({ preview_train: { carriages: [CAR] }, preview_list: { rows: [{ cells: ['x'] }] } });

  const free = run(BOARD, { kind: 'free', width: 128, height: 32, values: {}, rows: { list: [{ cells: ['y'] }] } });
  expect(free.widget?.free.rows).toEqual({ list: [{ cells: ['y'] }] });
  expect(JSON.parse(free.collectionData ?? 'null')).toEqual({ preview_list: { rows: [{ cells: ['y'] }] } });
  // No rows anywhere: nothing is applied, as before rows existed.
  expect(run(BOARD, { kind: 'free', width: 128, height: 32, values: {} }).collectionData).toBeUndefined();
});

test('the gallery’s saved frames carry their rows, and Update writes a saved frame’s row edits into the file', async () => {
  let disk = JSON.stringify({ u8g2gl_widget_previews: 1, widgets: { wd_board: [{ name: 'quiet', width: 128, height: 32, rows: { list: [{ cells: ['x'] }] } }] } });
  const documents = {
    textOf: () => disk,
    create: async () => 'saved' as const,
    replaceText: (_path: string, text: string) => {
      disk = text;
      return true;
    },
    save: async () => 'saved' as const,
  };
  const writes = new SavedFrames(documents, async () => undefined);
  expect(await writes.update('wd_board', 'quiet', { width: 128, height: 32, values: {}, rowEdits: { train: [CAR], list: [] }, types: new Map() })).toBeUndefined();
  expect(readWidgetPreviewsDocument(disk)?.widgets.wd_board).toEqual([{ name: 'quiet', width: 128, height: 32, props: {}, rows: { train: [CAR] } }]);
  // A frame saved from the free frame keeps its rows; one with none writes no `rows`.
  expect(await writes.save('wd_board', 'full', { width: 64, height: 32, values: {}, rows: { list: [{ cells: ['z'] }], train: [] }, types: new Map() })).toBeUndefined();
  expect((readWidgetPreviewsDocument(disk)?.widgets.wd_board as unknown[] | undefined)?.[1]).toEqual({ name: 'full', width: 64, height: 32, props: {}, rows: { list: [{ cells: ['z'] }] } });
});
