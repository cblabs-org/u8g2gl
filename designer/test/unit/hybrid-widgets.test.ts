/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/hybrid-widgets.test.ts
 * Purpose: What the designer adds for layout + C++ widgets, short of a browser:
 *          the Explorer's member marks; the Layout only toggle's scene, the
 *          sample rows it leaves out, and its remembered setting; the names
 *          a delete takes; and the member guard, which searches a widget's
 *          own C++ for a member as a whole word, lists each use, and lets a
 *          rename or delete through only when none is found or the author
 *          confirms, never touching the C++.
 * Description: The generator's hybrid fixture is parsed as the designer parses
 *              a project, for its registry; the guard reads its sources through
 *              a stand-in for the served file system.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { parseCst } from '@u8g2gl/core/cst/index.js';
import { LAYOUT_ONLY_KEY, layoutOnlyCollectionData, layoutOnlyScene, readLayoutOnly, screenHasViews, writeLayoutOnly } from '../../src/canvas/layout-only';
import { isWidgetSource, MemberGuard, memberUses } from '../../src/editing/member-guard';
import { deletedNames } from '../../src/editing/structure-edits';
import { ProjectModelCache } from '../../src/project/project-model';
import { memberDeclarations } from '../../src/ui/widget-kind';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT = join(HERE, '..', '..', '..', 'cli', 'test', 'generator', 'fixtures', 'hybrid-project');
const METER = 'widgets/wd_meter/wd_meter.xml';
const PAIR = 'widgets/wd_pair/wd_pair.xml';

/** Every project file's text (generated goldens left out), by project path. */
function projectFiles(): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('expected')) walk(path);
      } else files.set(relative(PROJECT, path).split('\\').join('/'), readFileSync(path, 'utf8'));
    }
  };
  walk(PROJECT);
  return files;
}

/** The fixture's registry, as the live pipeline builds it. */
function registry(files: Map<string, string>) {
  const texts = new Map([...files].filter(([path]) => path.endsWith('.xml')));
  return new ProjectModelCache().build(texts).manifests;
}

/** A guard over `files`, counting each read. */
function guardOver(files: Map<string, string>): { guard: MemberGuard; reads: string[] } {
  const manifests = registry(files);
  const reads: string[] = [];
  const guard = new MemberGuard({
    manifests: () => manifests,
    files: () => [...files.keys()],
    read: async (path) => {
      reads.push(path);
      return files.get(path);
    },
  });
  return { guard, reads };
}

test('a layout + C++ widget marks each member with its declaration; a drawing element has none', () => {
  const manifests = registry(projectFiles());
  expect([...memberDeclarations(manifests.get('wd_meter')?.declared, manifests)]).toEqual([
    ['caption', 'u8g2gl_label* caption'],
    ['panel', 'u8g2gl_obj* panel'],
    ['value', 'u8g2gl_label* value'],
  ]);
  expect([...memberDeclarations(manifests.get('wd_pair')?.declared, manifests)]).toEqual([
    ['title', 'u8g2gl_label* title'],
    ['inner', 'wd_meter* inner'],
  ]);
  expect(memberDeclarations(manifests.get('u8g2gl_label')?.declared, manifests).size).toBe(0);
});

test('Layout only builds each layout + C++ widget as the class it extends, without its members, ready hook or own setter props', () => {
  const hidden = { name: 'hidden', value: 'false' };
  const limit = { name: 'limit', value: '50' };
  const scene = {
    screens: [
      {
        name: 'home',
        view_ready: [1],
        elements: [
          { class: 'u8g2gl_label' },
          { class: 'wd_meter', properties: [hidden, limit], view: { base: 'u8g2gl_obj', members: [2], props: ['limit'] } },
          { class: 'u8g2gl_label' },
        ],
      },
    ],
  };
  const text = JSON.stringify(scene);
  expect(screenHasViews(scene, 'home')).toBe(true);
  expect(screenHasViews(scene, 'other')).toBe(false);
  // The base has no set_limit(): the class's prop is dropped, the inherited one kept.
  expect(JSON.parse(layoutOnlyScene(text))).toEqual({
    screens: [{ name: 'home', elements: [{ class: 'u8g2gl_label' }, { class: 'u8g2gl_obj', properties: [hidden] }, { class: 'u8g2gl_label' }] }],
  });
  // A scene with no such widget is returned as it came.
  const plain = JSON.stringify({ screens: [{ name: 'home', elements: [{ class: 'u8g2gl_label' }] }] });
  expect(layoutOnlyScene(plain)).toBe(plain);

  // A binding the class declares (a prop= binding's method is in its generated
  // base) is dropped too; one the base has is kept.
  const level = { name: 'bind_level', subject: 'reading', subject_type: 'int' };
  const width = { name: 'bind_width', subject: 'w', subject_type: 'int' };
  const bound = {
    screens: [
      {
        name: 'home',
        view_ready: [0],
        elements: [
          { class: 'wd_meter', bindings: [level, width], view: { base: 'u8g2gl_obj', members: [], props: ['level'], bindings: ['bind_level'] } },
        ],
      },
    ],
  };
  expect(JSON.parse(layoutOnlyScene(JSON.stringify(bound)))).toEqual({
    screens: [{ name: 'home', elements: [{ class: 'u8g2gl_obj', bindings: [width] }] }],
  });
});

test('Layout only drops a rebuilt widget’s static children and leaves every other element’s', () => {
  const column = { element: 'column', args: [{ name: 'width', value: 40 }] };
  const scene = {
    screens: [
      {
        name: 'home',
        view_ready: [0],
        elements: [
          { name: 'pair', class: 'wd_columns', static_children: [column], view: { base: 'u8g2gl_obj', members: [], props: [] } },
          { name: 'grid', class: 'u8g2gl_table', static_children: [column] },
        ],
      },
    ],
  };
  // The layout + C++ widget's base takes no <column>; the C++-only table keeps its own.
  expect(JSON.parse(layoutOnlyScene(JSON.stringify(scene)))).toEqual({
    screens: [{ name: 'home', elements: [{ name: 'pair', class: 'u8g2gl_obj' }, { name: 'grid', class: 'u8g2gl_table', static_children: [column] }] }],
  });
});

test('Layout only leaves out only the drawn screen’s rebuilt widgets’ rows', () => {
  const scene = JSON.stringify({
    screens: [
      {
        name: 'home',
        view_ready: [0],
        elements: [
          { name: 'news', class: 'wd_headlines', view: { base: 'u8g2gl_obj', members: [], props: [] } },
          { name: 'services', class: 'u8g2gl_table' },
        ],
      },
      { name: 'other', view_ready: [0], elements: [{ name: 'services', class: 'wd_board', view: { base: 'u8g2gl_obj', members: [], props: [] } }] },
    ],
  });
  const news = { headlines: [{ text: 'Short' }] };
  const services = { rows: [{ cells: ['10:02'] }] };
  const rows = JSON.stringify({ news, services });
  // The C++-only table's rows are kept; `services` is rebuilt only on another screen.
  expect(JSON.parse(layoutOnlyCollectionData(scene, 'home', rows)!)).toEqual({ services });
  // Rows only for rebuilt widgets leave nothing to apply; none for them come back as they were.
  expect(layoutOnlyCollectionData(scene, 'home', JSON.stringify({ news }))).toBeUndefined();
  const kept = JSON.stringify({ services });
  expect(layoutOnlyCollectionData(scene, 'home', kept)).toBe(kept);
  expect(layoutOnlyCollectionData(scene, 'home', undefined)).toBeUndefined();
  // On the other screen `services` is the rebuilt one.
  expect(JSON.parse(layoutOnlyCollectionData(scene, 'other', rows)!)).toEqual({ news });
});

test('Layout only is remembered per browser, and off when storage fails', () => {
  const stored = new Map<string, string>();
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) };
  expect(readLayoutOnly(storage)).toBe(false);
  writeLayoutOnly(true, storage);
  expect(stored.get(LAYOUT_ONLY_KEY)).toBe('on');
  expect(readLayoutOnly(storage)).toBe(true);
  const failing = {
    getItem: (): string | null => {
      throw new Error('denied');
    },
    setItem: (): void => {
      throw new Error('denied');
    },
  };
  expect(readLayoutOnly(failing)).toBe(false);
  expect(() => writeLayoutOnly(true, failing)).not.toThrow();
});

test('a delete takes each selected element and every named descendant', () => {
  const text = projectFiles().get(METER)!;
  expect(deletedNames(parseCst(text, METER).cst, ['panel'])).toEqual(['panel', 'value']);
  expect(deletedNames(parseCst(text, METER).cst, ['caption', 'rule'])).toEqual(['caption', 'rule']);
});

test('a member is found only as a whole word, at its file and line, with the line trimmed', () => {
  const sources = new Map([
    ['w/a.cpp', 'int x;\n    caption->set_x(1);\ncaption_element();\nmy_caption = 0;\n  // the caption\n'],
    ['w/a.hpp', 'u8g2gl_label* value; // value\n'],
  ]);
  expect(memberUses(['caption', 'value'], sources)).toEqual([
    { path: 'w/a.cpp', line: 2, text: 'caption->set_x(1);', member: 'caption' },
    { path: 'w/a.cpp', line: 5, text: '// the caption', member: 'caption' },
    { path: 'w/a.hpp', line: 1, text: 'u8g2gl_label* value; // value', member: 'value' },
  ]);
});

test("a widget's own sources are the C++ files beside its manifest, not deeper or elsewhere", () => {
  expect(isWidgetSource(METER, 'widgets/wd_meter/wd_meter.cpp')).toBe(true);
  expect(isWidgetSource(METER, 'widgets/wd_meter/wd_meter.hpp')).toBe(true);
  expect(isWidgetSource(METER, 'widgets/wd_meter/wd_meter.xml')).toBe(false);
  expect(isWidgetSource(METER, 'widgets/wd_meter/sub/x.cpp')).toBe(false);
  expect(isWidgetSource(METER, 'widgets/wd_pair/wd_pair.cpp')).toBe(false);
});

test('an edit touching no member is let through at once, reading nothing', () => {
  const { guard, reads } = guardOver(projectFiles());
  expect(guard.check('screens/screen_home.xml', ['left'], 'delete')).toBeUndefined();
  // The rule is a drawing element: no member, so nothing to ask.
  expect(guard.check(METER, ['rule'], 'delete')).toBeUndefined();
  expect(reads).toEqual([]);
  expect(guard.question.get()).toBeUndefined();
});

test('a member the C++ uses is listed, each use, and the edit waits for the answer', async () => {
  const files = projectFiles();
  const { guard } = guardOver(files);
  const asked = guard.check(PAIR, ['title'], 'rename');
  expect(asked).toBeDefined();
  await expect.poll(() => guard.question.get()).toBeDefined();
  const question = guard.question.get()!;
  expect(question.action).toBe('rename');
  expect(question.widget).toBe('wd_pair');
  const cpp = files.get('widgets/wd_pair/wd_pair.cpp')!.split('\n');
  const line = cpp.findIndex((text) => text.includes('title->set_hidden(true);')) + 1;
  expect(question.uses).toContainEqual({ path: 'widgets/wd_pair/wd_pair.cpp', line, text: 'title->set_hidden(true);', member: 'title' });
  expect(question.uses.every((use) => use.member === 'title')).toBe(true);
  question.answer(true);
  expect(await asked).toBe(true);
  expect(guard.question.get()).toBeUndefined();
});

test('a cancelled question drops the edit; a second question answers the first no', async () => {
  const { guard } = guardOver(projectFiles());
  const first = guard.check(METER, ['caption'], 'delete')!;
  await expect.poll(() => guard.question.get()).toBeDefined();
  const second = guard.check(METER, ['panel', 'value'], 'delete')!;
  expect(await first).toBe(false);
  await expect.poll(() => guard.question.get()?.uses.some((use) => use.member === 'panel')).toBe(true);
  guard.question.get()!.answer(false);
  expect(await second).toBe(false);
});

test('a member the C++ never names is let through without a question', async () => {
  const files = projectFiles();
  files.set('widgets/wd_pair/wd_pair.cpp', '#include "wd_pair.hpp"\n');
  files.set('widgets/wd_pair/wd_pair.hpp', '#include "../../generated/wd_pair_view.hpp"\nclass wd_pair : public wd_pair_view {};\n');
  const { guard, reads } = guardOver(files);
  expect(await guard.check(PAIR, ['inner'], 'delete')).toBe(true);
  expect(guard.question.get()).toBeUndefined();
  expect(reads.sort()).toEqual(['widgets/wd_pair/wd_pair.cpp', 'widgets/wd_pair/wd_pair.hpp']);
});
