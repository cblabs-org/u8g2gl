/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/new-widget.test.ts
 * Purpose: New widget… (ui_spec §7.2) on text: the manifest it writes
 *          parses and validates in a project, the palette can place it at
 *          once on its first frame, the cap, and a name it could not use is
 *          refused before anything is written. Each kind writes what it
 *          should, byte for byte the files the generator, C++ and editor-build
 *          suites compile as written; Layout + C++ is the default; and a file
 *          it would write that exists is refused, named.
 * Description: The project is the live pipeline's model of a small project,
 *              with the new manifest's text added to it. The stubs are
 *              compared with the CLI's `new-widget-project` fixture, so a
 *              change to them reaches those suites' fixture with it.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { planInsert } from '../../src/editing/insert-element';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { DEFAULT_NEW_WIDGET_KIND, planNewWidget } from '../../src/ui/new-widget';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Widgets as New widget… writes them, which the generator, C++ and editor-build suites compile. */
const STUBS = join(HERE, '..', '..', '..', 'cli', 'test', 'generator', 'fixtures', 'new-widget-project');

const SCREEN = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const TEXTS = new Map([
  ['u8g2gl.xml', '<u8g2gl schema="1.0" name="n" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n'],
  ['globals.xml', '<globals>\n</globals>\n'],
  [SCREEN, '<screen name="home">\n  <view>\n  </view>\n</screen>\n'],
  ['widgets/wd_old/wd_old.xml', '<widget name="wd_old">\n  <api />\n  <view />\n</widget>\n'],
]);

// model
// The project's model now.
function model(texts: ReadonlyMap<string, string> = TEXTS) {
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN }).model;
}

test('a new widget is an empty <api> and <view> that validates, and the palette can place it at once', () => {
  const plan = planNewWidget(' wd_new ', model().manifests, [...TEXTS.keys()], 'layout');
  expect(plan).toMatchObject({ ok: true, name: 'wd_new', path: 'widgets/wd_new/wd_new.xml' });
  if (!plan.ok) return;
  expect(plan.files.map((f) => f.path)).toEqual([plan.path]);
  const text = plan.files[0]!.text;
  expect(text).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<widget name="wd_new">\n    <api>\n    </api>\n    <view>\n    </view>\n</widget>\n');
  const texts = new Map([...TEXTS, [plan.path, text]]);
  const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
  expect(base.errors, JSON.stringify(base.diagnostics)).toBe(0);
  const insert = planInsert({ tag: 'wd_new', file: SCREEN, x: 4, y: 4, texts, base, assets: NO_ASSETS });
  expect(insert, insert.kind === 'refused' ? insert.reason : '').toMatchObject({ kind: 'insert' });
  // Opened, it is in widget context on the free frame at the cap.
  const opened = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: plan.path });
  expect(opened.widget?.tag).toBe('wd_new');
  expect(opened.display).toEqual({ width: 128, height: 64 });
});

test('a name §13.4 forbids, one an element has, or a taken directory is refused', () => {
  const manifests = model().manifests;
  const files = [...TEXTS.keys(), 'widgets/wd_taken/notes.txt'];
  const refused = (name: string): string => {
    const plan = planNewWidget(name, manifests, files);
    return plan.ok ? '' : plan.reason;
  };
  expect(refused('')).toBe('A widget needs a name.');
  expect(refused('Bad')).toContain('[a-z][a-z0-9_]*');
  expect(refused('ui_bar')).toContain("reserved prefix 'ui_'");
  expect(refused('class')).toContain('C++ reserved keyword');
  expect(refused('wd_old')).toContain('already an element');
  expect(refused('u8g2gl_label')).toContain("reserved prefix 'u8g2gl_'");
  expect(refused('wd_taken')).toBe('widgets/wd_taken/ already exists.');
  // A file it would write is named, whichever it is.
  const withStub = [...TEXTS.keys(), 'widgets/wd_half/wd_half.cpp'];
  const half = planNewWidget('wd_half', manifests, withStub, 'hybrid');
  expect(half.ok ? '' : half.reason).toBe('widgets/wd_half/wd_half.cpp already exists: New widget… never writes over a file.');
  // A layout widget writes no .cpp, so the folder is what refuses it.
  const layout = planNewWidget('wd_half', manifests, withStub, 'layout');
  expect(layout.ok ? '' : layout.reason).toBe('widgets/wd_half/ already exists.');
  expect(refused('wd_ok')).toBe('');
});

test('a widget dropped on a screen takes its first usage’s size, else its content’s reach, else the insert size', () => {
  const drop = (texts: ReadonlyMap<string, string>, tag: string, x = 60): string => {
    const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
    const plan = planInsert({ tag, file: SCREEN, x, y: 30, texts, base, assets: NO_ASSETS });
    if (plan.kind !== 'insert') throw new Error(plan.reason);
    return (plan.edits[0]?.text ?? '').trim();
  };
  // Content at 2,2, 16×8: it reaches 18×10, and that is the size it drops at.
  const boxed = new Map([...TEXTS, ['widgets/wd_box/wd_box.xml', '<widget name="wd_box">\n  <api />\n  <view>\n    <u8g2gl_box name="box_1" x="2" y="2" width="16" height="8" />\n  </view>\n</widget>\n']]);
  expect(drop(boxed, 'wd_box')).toContain('x="60" y="30" width="18" height="10"');
  // Content tied to the right edge takes the cap's whole width; its height is still its reach.
  const tied = new Map([...TEXTS, ['widgets/wd_box/wd_box.xml', '<widget name="wd_box">\n  <api />\n  <view>\n    <u8g2gl_box name="box_1" right="0" y="0" width="10" height="6" />\n  </view>\n</widget>\n']]);
  expect(drop(tied, 'wd_box', 0)).toContain('width="128" height="6"');
  // Once a screen uses it, the next drop copies that usage.
  const used = new Map([...boxed, [SCREEN, '<screen name="home">\n  <view>\n    <wd_box name="first" x="0" y="0" width="30" height="12" />\n  </view>\n</screen>\n']]);
  expect(drop(used, 'wd_box')).toContain('width="30" height="12"');
  // An empty widget has nothing to measure: the insert size.
  expect(drop(TEXTS, 'wd_old')).toContain('width="16" height="8"');
});

test('Layout + C++ is the default kind', () => {
  expect(DEFAULT_NEW_WIDGET_KIND).toBe('hybrid');
  const plan = planNewWidget('wd_new', model().manifests, [...TEXTS.keys()]);
  expect(plan.ok && plan.files.map((f) => f.path)).toEqual(['widgets/wd_new/wd_new.hpp', 'widgets/wd_new/wd_new.cpp', 'widgets/wd_new/wd_new.xml']);
});

test('each kind writes, C++ first, exactly the files the generator, C++ and editor-build suites compile as written', () => {
  for (const [name, kind] of [['wd_new_layout', 'layout'], ['wd_new_hybrid', 'hybrid'], ['wd_new_cpp', 'cpp']] as const) {
    const plan = planNewWidget(name, model().manifests, [...TEXTS.keys()], kind);
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.files.at(-1)?.path, name).toBe(plan.path);
    for (const file of plan.files) expect(file.text, file.path).toBe(readFileSync(join(STUBS, file.path), 'utf8'));
  }
});

test("a Layout + C++ class includes its generated base by its path to the project's output directory (A-1 WO3)", () => {
  const header = (outputDir?: string): string => {
    const plan = planNewWidget('wd_gauge', model().manifests, [...TEXTS.keys()], 'hybrid', outputDir);
    if (!plan.ok) throw new Error(plan.reason);
    return plan.files[0]!.text;
  };
  expect(header()).toContain('#include "../../generated/wd_gauge_view.hpp"');
  expect(header('out/gen')).toContain('#include "../../out/gen/wd_gauge_view.hpp"');
});

test("a stub's header names its file and purpose only, and each hook says in one line when it runs", () => {
  const plan = planNewWidget('wd_bar', model().manifests, [...TEXTS.keys()], 'hybrid');
  if (!plan.ok) throw new Error(plan.reason);
  const [hpp, cpp, xml] = plan.files.map((f) => f.text);
  for (const text of [hpp!, cpp!]) {
    expect(text).not.toMatch(/Copyright|SPDX|licen[cs]e|Author/i);
    expect(text).toMatch(/^\/\*\n \* File: widgets\/wd_bar\/wd_bar\.(hpp|cpp)\n \* Purpose: /);
  }
  expect(hpp).toContain('class wd_bar : public wd_bar_view {');
  for (const hook of ['void on_view_ready() override;', 'uint32_t tick(uint32_t now_ms) override;']) {
    const lines = hpp!.split('\n');
    const at = lines.findIndex((line) => line.includes(hook));
    expect(lines[at - 1], hook).toMatch(/^    \/\/ Runs /);
    expect(lines[at - 2], hook).not.toMatch(/^    \/\//);
  }
  expect(hpp).not.toContain('render(');
  expect(xml).toContain('<widget name="wd_bar" extends="u8g2gl_obj">');
  // A C++ widget draws itself: tick() and render(), and no <view>.
  const cppOnly = planNewWidget('wd_dial', model().manifests, [...TEXTS.keys()], 'cpp');
  if (!cppOnly.ok) throw new Error(cppOnly.reason);
  expect(cppOnly.files[0]!.text).toContain('class wd_dial : public u8g2gl_obj {');
  expect(cppOnly.files[0]!.text).toContain('void render(U8G2& display) override;');
  expect(cppOnly.files[0]!.text).not.toContain('on_view_ready');
  expect(cppOnly.files[2]!.text).not.toContain('<view>');
});

test('a new widget of each kind validates in the project as written', () => {
  for (const kind of ['hybrid', 'cpp'] as const) {
    const plan = planNewWidget('wd_new', model().manifests, [...TEXTS.keys()], kind);
    if (!plan.ok) throw new Error(plan.reason);
    const texts = new Map([...TEXTS, [plan.path, plan.files.at(-1)!.text]]);
    const run = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
    expect(run.errors, `${kind}: ${JSON.stringify(run.diagnostics)}`).toBe(0);
    expect(run.model.manifests.get('wd_new')?.origin).toBe('project');
  }
});
