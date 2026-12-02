/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/widget-stage.test.ts
 * Purpose: Run for a widget on its own (ui_spec §7.2), where no compiler is
 *          needed: the job's `widget` param, and the copy of the project the
 *          firmware target is built from, whose screens are the frames'
 *          synthetic screens. Each must be exactly the screen the canvas
 *          previews (`previewScreen()`), written as a screen file the CLI
 *          reads, validates and generates; the project is never written.
 * Description: The departures fixture, staged as a test run stages it, with
 *              frames of `wd_service_list` (with a usage's `<column>`s) and of
 *              `wd_train_formation`.
 */

import { execFile } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { previewScreen, previewScreenXml } from '../../../../src/core/preview/index.js';
import { stageProject } from '../../../../src/node/design/test-run/stage-project.js';
import { parseTestRunParams } from '../../../../src/node/design/test-run/test-run-job.js';
import { parseTestRunWidget, stageWidgetProject, widgetFrameScreen } from '../../../../src/node/design/test-run/widget-stage.js';
import { loadProject } from '../../../../src/node/load-project.js';
import { DEPARTURES_PROJECT } from '../build/departures-project.js';
import { makeTempDir, removeTempDirs } from '../temp-project.js';

afterAll(removeTempDirs);

/** The built CLI. */
const CLI = resolve(__dirname, '../../../../dist/node/cli.js');

/** Two frames of the service list, the second with a usage's columns. */
const WIDGET = {
  tag: 'wd_service_list',
  frames: [
    { width: 120, height: 13, values: { font: 'u8g2_font_6x10_mr', max_rows: '3' }, staticChildren: [] },
    {
      width: 190,
      height: 13,
      values: { font: 'u8g2_font_6x10_mr', max_rows: '10' },
      staticChildren: [
        { tag: 'column', attributes: { width: '32', align: 'left' } },
        { tag: 'column', attributes: { width: '158', align: 'right' } },
      ],
    },
  ],
};

describe('the widget param', () => {
  it('takes a widget and its frames, and refuses what cannot be one', () => {
    expect(parseTestRunWidget(undefined)).toBeUndefined();
    expect(parseTestRunWidget(WIDGET)).toEqual(WIDGET);
    expect(parseTestRunWidget({ tag: 'bad-tag', frames: WIDGET.frames })).toMatch(/the tag a widget name/);
    expect(parseTestRunWidget({ tag: 'w', frames: [] })).toMatch(/1 to 32 frames/);
    expect(parseTestRunWidget({ tag: 'w', frames: [{ width: 0, height: 4, values: {} }] })).toMatch(/whole width and height/);
    expect(parseTestRunWidget({ tag: 'w', frames: [{ width: 4, height: 4, values: { 'x"y': '1' } }] })).toMatch(/prop names to strings/);
    expect(parseTestRunWidget({ tag: 'w', frames: [{ width: 4, height: 4, values: {}, staticChildren: [{ tag: '<x>', attributes: {} }] }] })).toMatch(/staticChildren/);
    const params = parseTestRunParams({ screen: 'widget_preview', documents: [], widget: WIDGET });
    expect(typeof params === 'object' && params.widget).toEqual(WIDGET);
    // A widget's elements join no focus ring, so it takes no scripted input.
    expect(parseTestRunParams({ screen: 'widget_preview', documents: [], widget: WIDGET, events: ['encoder_cw'] })).toMatch(/without events/);
  });
});

describe("the widget's copy of the project", () => {
  it("holds the project's files with one synthetic screen per frame in place of its screens, and never writes the project", () => {
    const project = join(makeTempDir('widget-stage'), 'project');
    cpSync(DEPARTURES_PROJECT, project, { recursive: true });
    const before = readFileSync(join(project, 'screens', 'screen_departures.xml'), 'utf8');
    const cache = makeTempDir('widget-stage-cache');
    const staged = stageProject(project, cache, []);
    const copy = stageWidgetProject(staged.root, cache, project, parseTestRunWidget(WIDGET) as never);

    // --- The screens are the frames', named in frame order ---
    expect(copy.screens).toEqual([widgetFrameScreen(0), widgetFrameScreen(1)]);
    expect(readdirSync(join(copy.root, 'screens')).sort()).toEqual(['screen_widget_frame_1.xml', 'screen_widget_frame_2.xml']);
    expect(existsSync(join(copy.root, 'widgets', 'wd_service_list', 'wd_service_list.cpp'))).toBe(true);
    expect(readFileSync(join(project, 'screens', 'screen_departures.xml'), 'utf8')).toBe(before);

    // --- Each is exactly the screen the canvas previews, as the CLI reads it ---
    const second = readFileSync(join(copy.root, 'screens', 'screen_widget_frame_2.xml'), 'utf8');
    expect(second).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<screen name="widget_frame_2">',
        '    <view>',
        '        <wd_service_list name="preview" font="u8g2_font_6x10_mr" max_rows="10" x="0" y="0" width="190" height="13">',
        '            <column width="32" align="left" />',
        '            <column width="158" align="right" />',
        '        </wd_service_list>',
        '    </view>',
        '</screen>',
        '',
      ].join('\n'),
    );
    const model = loadProject(copy.root).model;
    expect(model.screens.map((screen) => screen.name)).toEqual(['widget_frame_1', 'widget_frame_2']);
    const read = model.screens[1]?.view.children[0] as unknown as { attributes: Record<string, string>; children: Array<{ kind?: string; attributes: Record<string, string> }> };
    const preview = previewScreen('wd_service_list', { width: 190, height: 13 }, new Map(Object.entries(WIDGET.frames[1]!.values)), 'widget_frame_2').view.children[0] as {
      attributes: Record<string, string>;
    };
    expect(read.attributes).toEqual(preview.attributes);
    expect(read.children.filter((child) => child.kind === 'static').map((child) => child.attributes)).toEqual(WIDGET.frames[1]!.staticChildren.map((child) => child.attributes));

    // --- Synchronised: a second run with one frame removes the other's screen ---
    const again = stageWidgetProject(staged.root, cache, project, { tag: 'wd_service_list', frames: [WIDGET.frames[0]!] });
    expect(again.root).toBe(copy.root);
    expect(readdirSync(join(copy.root, 'screens'))).toEqual(['screen_widget_frame_1.xml']);
  });

  it('is a project the built CLI validates clean, with nothing about its frames', async () => {
    const project = join(makeTempDir('widget-stage-validate'), 'project');
    cpSync(DEPARTURES_PROJECT, project, { recursive: true });
    const cache = makeTempDir('widget-stage-validate-cache');
    const copy = stageWidgetProject(stageProject(project, cache, []).root, cache, project, {
      tag: 'wd_train_formation',
      frames: [{ width: 128, height: 32, values: { font: 'u8g2_font_6x10_mr', max_carriages: '4' }, staticChildren: [] }],
    });
    const result = await new Promise<{ code: number; out: string }>((done) =>
      execFile(process.execPath, [CLI, 'validate', copy.root], { env: { ...process.env, NO_COLOR: '1' } }, (error, stdout, stderr) =>
        done({ code: error !== null && typeof error.code === 'number' ? error.code : 0, out: `${stdout}${stderr}` }),
      ),
    );
    expect(result.code, result.out).toBe(0);
  }, 60_000);

  it('escapes a value as XML, so any text a prop holds reaches the firmware as written', () => {
    const xml = previewScreenXml(previewScreen('wd_label', { width: 10, height: 10 }, new Map([['text', `a<b & "c" 'd'>`]]), 'widget_frame_1'));
    expect(xml).toContain('text="a&lt;b &amp; &quot;c&quot; &apos;d&apos;&gt;"');
  });
});
