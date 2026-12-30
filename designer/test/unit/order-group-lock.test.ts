/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/order-group-lock.test.ts
 * Purpose: Order, group, ungroup, drags in the element tree and the lock
 *          (ui_spec §8), as the text each leaves: the elements moved with
 *          their comments, nothing else changed, one undo each, the picture
 *          the same, and nothing done to a locked element.
 * Description: The commands run over an in-memory project and the live
 *              pipeline. The pictures are the framework's editor Wasm's, so
 *              the last tests need `build-wasm/`.
 */

import { expect, test } from '@playwright/test';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { wrapEditorModule, type EditorModule, type ModuleFactory } from '@u8g2gl/core/canvas/editor-module.js';
import { applyScreen } from '@u8g2gl/core/canvas/screen-scene.js';
import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { DesignLockedModel } from '../../src/canvas/design-locked';
import { effectiveMarks } from '../../src/canvas/element-marks';
import { ancestorsOf, elementTree } from '../../src/documents/element-tree';
import { CanvasCommands } from '../../src/editing/canvas-commands';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { editKeyOf } from '../../src/editing/edit-keys';
import { minimalEdit } from '../../src/editing/element-blocks';
import { planInsert } from '../../src/editing/insert-element';
import { orderText, type OrderCommand } from '../../src/editing/order';
import { runTextPipeline, type TextPipelineResult } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { ClickCycler, marqueeHits, type HitTarget } from '../../src/selection/hit-test';
import { SelectionModel } from '../../src/selection/selection-model';
import { FakeModel } from './support/fake-model';

const HOME = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const PROJECT = '<u8g2gl schema="1.0" name="order" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n';
const GLOBALS = '<globals>\n  <consts>\n    <int name="left" value="4" />\n  </consts>\n  <subjects>\n    <int name="level" value="3" />\n  </subjects>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n';
const screen = (body: string): string => `<screen name="home">\n  <view>\n${body}\n  </view>\n</screen>\n`;
const box = (name: string, x: number, y: number, extra = '', indent = '    '): string => `${indent}<u8g2gl_box name="${name}" x="${x}" y="${y}" width="10" height="10"${extra} />`;

/** The live pipeline over one screen. */
function run(texts: ReadonlyMap<string, string>): TextPipelineResult {
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: HOME });
}

/** The commands over a project whose one screen is `text`. */
function setup(text: string) {
  const model = new FakeModel(text);
  const texts = (): Map<string, string> => new Map([['u8g2gl.xml', PROJECT], ['globals.xml', GLOBALS], [HOME, model.text]]);
  const selection = new SelectionModel(() => model.text);
  const locks = new DesignLockedModel();
  locks.load('order', null);
  const shown = { allow: undefined as Promise<boolean> | undefined };
  const asked: (readonly string[])[] = [];
  const commands = new CanvasCommands({
    file: () => HOME,
    textOf: () => model.text,
    previewing: () => false,
    selection,
    editor: new CanvasEditor(() => model, { now: () => 0, setTimer: () => () => undefined }),
    texts,
    lastRun: () => ({ result: run(texts()), assets: NO_ASSETS }),
    hidden: () => new Set(),
    locked: () => effectiveMarks(elementTree(model.text) ?? [], locks.namesIn(HOME)),
    setLocked: (file, names, on) => locks.mark(file, names, on),
    hasStep: () => model.canUndo(),
    clipboard: { read: () => Promise.reject(new Error()), write: () => Promise.reject(new Error()) },
    canvasEditing: () => true,
    guardDelete: (_file, names) => {
      asked.push(names);
      return shown.allow;
    },
    log: () => undefined,
  });
  const select = (...names: string[]): void => selection.select(HOME, names, 'canvas');
  return { model, texts, selection, commands, locks, select, asked, shown };
}

// --- Order ---

const [A, B, C] = [box('a', 0, 0), box('b', 5, 5), box('c', 10, 10)];

test('each order command moves the element’s own text and nothing else, one row at a time', () => {
  const text = screen([A, B, C].join('\n'));
  const order = (names: string[], command: OrderCommand): string => orderText(text, names, command);
  expect(order(['a'], 'forward')).toBe(screen([B, A, C].join('\n')));
  expect(order(['a'], 'front')).toBe(screen([B, C, A].join('\n')));
  expect(order(['c'], 'backward')).toBe(screen([A, C, B].join('\n')));
  expect(order(['c'], 'back')).toBe(screen([C, A, B].join('\n')));
  // Together, in their own order; at the end already, they stay.
  expect(order(['a', 'b'], 'forward')).toBe(screen([C, A, B].join('\n')));
  expect(order(['a', 'c'], 'forward')).toBe(screen([B, A, C].join('\n')));
  expect(order(['b', 'c'], 'forward')).toBe(text);
  expect(order(['b', 'a'], 'front')).toBe(screen([C, A, B].join('\n')));
});

test('a comment on or directly above an element moves with it; one apart from it, and blank lines, stay', () => {
  const text = screen(['    <!-- The whole screen -->', '', '    <!-- first', '         of all -->', '    <!-- really -->', `${A} <!-- red -->`, '', B, C].join('\n'));
  const moved = screen(['    <!-- The whole screen -->', '', '', B, '    <!-- first', '         of all -->', '    <!-- really -->', `${A} <!-- red -->`, C].join('\n'));
  expect(orderText(text, ['a'], 'forward')).toBe(moved);
  expect(orderText(text.replace(/\n/g, '\r\n'), ['a'], 'forward')).toBe(moved.replace(/\n/g, '\r\n'));
});

test('elements that share a line swap in place, and each container keeps its own order', () => {
  const inline = '<screen name="home"><view><u8g2gl_box name="a"/> <u8g2gl_box name="b"/><!-- x --><u8g2gl_box name="c"/></view></screen>';
  expect(orderText(inline, ['a'], 'front')).toBe('<screen name="home"><view><u8g2gl_box name="b"/> <u8g2gl_box name="c"/><!-- x --><u8g2gl_box name="a"/></view></screen>');
  const nested = screen(['    <u8g2gl_obj name="g" x="0" y="0" width="40" height="40">', box('in', 0, 0, '', '      '), box('out', 0, 0, '', '      '), '    </u8g2gl_obj>', A, B].join('\n'));
  const both = orderText(nested, ['in', 'a'], 'forward');
  expect(both.indexOf('"out"')).toBeLessThan(both.indexOf('"in"'));
  expect(both.indexOf('"b"')).toBeLessThan(both.indexOf('"a"'));
  expect(orderText(both, ['in', 'a'], 'backward')).toBe(nested);
});

test('the focus ring keeps its place and its order', () => {
  const ring = '    <focus_ring>\n      <focus name="b" />\n      <focus name="a" />\n    </focus_ring>';
  expect(orderText(screen([ring, A, B].join('\n')), ['a'], 'front')).toBe(screen([ring, B, A].join('\n')));
  expect(orderText(screen([A, B, ring].join('\n')), ['a'], 'front')).toBe(screen([B, A, ring].join('\n')));
});

test('a command is one undo stop and keeps the selection', () => {
  const text = screen([A, B, C].join('\n'));
  const { model, commands, select, selection } = setup(text);
  select('a');
  expect([commands.can('forward'), commands.can('backward')]).toEqual([true, false]);
  commands.run('front');
  expect(model.text).toBe(screen([B, C, A].join('\n')));
  expect(selection.current.get().names).toEqual(['a']);
  expect([commands.can('front'), commands.can('back')]).toEqual([false, true]);
  commands.undo();
  expect(model.text).toBe(text);
});

test('the bracket keys go by the character typed, AltGr included, and G by the letter', () => {
  const key = (typed: string, held = {}): string | undefined => editKeyOf({ key: typed, code: '', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...held });
  expect([key(']'), key('['), key('}', { shiftKey: true }), key('{', { shiftKey: true })]).toEqual(['forward', 'backward', 'front', 'back']);
  expect(key(']', { ctrlKey: true, altKey: true })).toBe('forward');
  expect([key(']', { ctrlKey: true }), key(']', { metaKey: true }), key('g')]).toEqual([undefined, undefined, undefined]);
  expect([key('g', { metaKey: true }), key('G', { ctrlKey: true, shiftKey: true })]).toEqual(['group', 'ungroup']);
});

test('the one edit between two texts never splits a CRLF', () => {
  for (const [from, to] of [
    ['a\r\nb\r\n', 'a\r\nc\r\nb\r\n'],
    ['a\r\n\r\nb', 'a\r\nb'],
    ['x', 'x'],
    ['', 'new'],
  ] as const) {
    const edits = minimalEdit(from, to);
    expect(applyEdits(from, edits)).toBe(to);
    for (const { start, end } of edits) for (const at of [start, end]) expect(from.slice(at - 1, at + 1)).not.toBe('\r\n');
  }
});

// --- Group and ungroup ---

test('a group is a container the size of what it holds, at the frontmost element’s place, and ungrouping puts the text back', () => {
  const text = screen([box('a', 20, 12), '    <!-- between -->', B, box('c', 40, 30)].join('\n'));
  const { model, commands, select, selection } = setup(text);
  select('c', 'a');
  commands.run('group');
  expect(commands.note.get()).toBeUndefined();
  const grouped = screen(
    ['    <!-- between -->', B, '    <u8g2gl_obj name="group_1" x="20" y="12" width="30" height="28">', box('a', 0, 0, '', '      '), box('c', 20, 18, '', '      '), '    </u8g2gl_obj>'].join('\n'),
  );
  expect(model.text).toBe(grouped);
  expect(selection.current.get().names).toEqual(['group_1']);
  commands.run('ungroup');
  expect(model.text).toBe(screen(['    <!-- between -->', B, box('a', 20, 12), box('c', 40, 30)].join('\n')));
  expect(selection.current.get().names).toEqual(['a', 'c']);
  commands.undo();
  expect(model.text).toBe(grouped);
  commands.undo();
  expect(model.text).toBe(text);
});

test('a group in a group, with its comments and line endings, comes back exactly', () => {
  const text = screen(['    <u8g2gl_obj name="g" x="8" y="8" width="60" height="40">', '      <!-- mine -->', box('a', 2, 3, '', '      '), box('b', 20, 20, '', '      '), '    </u8g2gl_obj>'].join('\n')).replace(/\n/g, '\r\n');
  const { model, commands, select } = setup(text);
  select('a', 'b');
  commands.group();
  expect(model.text).toContain('\r\n      <u8g2gl_obj name="group_1" x="2" y="3" width="28" height="27">\r\n        <!-- mine -->\r\n        <u8g2gl_box name="a" x="0" y="0"');
  expect(model.text.replace(/\r\n/g, '')).not.toContain('\n');
  commands.ungroup();
  expect(model.text).toBe(text);
});

for (const [what, elements, names, reason] of [
  ['centred', [box('a', 0, 0).replace('x="0"', 'hcenter="true"'), B], ['a', 'b'], /in 'a', x is centred/],
  ['held from the right', [box('a', 0, 0).replace('x="0"', 'right="4"'), B], ['a', 'b'], /'a' is placed from its container's right edge/],
  ['bound', [`    <u8g2gl_obj name="a" x="0" y="0" width="9" height="9" bind_x="level" />`, B], ['a', 'b'], /in 'a', x is bound to/],
  ['calculated', [box('a', 0, 0).replace('x="0"', 'x="#left"'), B], ['a', 'b'], /in 'a', x is computed from/],
  ['sized by its container', [box('a', 8, 0).replace('width="10"', 'width="#parent_width-8"'), B], ['a', 'b'], /'a' would move or change size/],
  ['in different containers', ['    <u8g2gl_obj name="g" x="0" y="0" width="40" height="40">', box('a', 0, 0, '', '      '), '    </u8g2gl_obj>', B], ['a', 'b'], /not all in the same container/],
] as const) {
  test(`an element ${what} is not grouped, and the canvas says why`, () => {
    const text = screen(elements.join('\n'));
    const { model, commands, select } = setup(text);
    expect(run(new Map([['u8g2gl.xml', PROJECT], ['globals.xml', GLOBALS], [HOME, text]])).errors).toBe(0);
    select(...names);
    commands.group();
    expect(model.text).toBe(text);
    expect(commands.note.get()).toMatch(/^Not grouped: /);
    expect(commands.note.get()).toMatch(reason);
  });
}

for (const [what, attributes, inside, ring, reason] of [
  ['a border', ' border="1"', '', '', /has `border="1"`/],
  ['a condition', '', '      <bind_flag_if_eq subject="level" flag="hidden" ref_value="1" />\n', '', /has a <bind_flag_if_eq>/],
  ['a place in the focus ring', '', '', '\n    <focus_ring>\n      <focus name="g" />\n    </focus_ring>', /is in the focus ring/],
] as const) {
  test(`a container with ${what} is not ungrouped, and the canvas says why`, () => {
    const text = screen(`    <u8g2gl_obj name="g" x="0" y="0" width="40" height="40"${attributes}>\n${inside}${box('a', 0, 0, '', '      ')}\n    </u8g2gl_obj>${ring}`);
    const { model, commands, select } = setup(text);
    select('g');
    commands.ungroup();
    expect(model.text).toBe(text);
    expect(commands.note.get()).toMatch(reason);
  });
}

test('an attribute at its default does nothing, so it does not keep a container', () => {
  const { model, commands, select } = setup(screen(`    <u8g2gl_obj name="g" x="3" y="4" width="40" height="40" border="0">\n${box('a', 1, 1, '', '      ')}\n    </u8g2gl_obj>`));
  select('g');
  commands.ungroup();
  expect(model.text).toBe(screen(box('a', 4, 5)));
});

test('ungrouping waits for the answer where a widget’s C++ uses the container', async () => {
  const text = screen(`    <u8g2gl_obj name="g" x="0" y="0" width="40" height="40">\n${box('a', 0, 0, '', '      ')}\n    </u8g2gl_obj>`);
  for (const answer of [false, true]) {
    const { model, commands, select, asked, shown } = setup(text);
    shown.allow = Promise.resolve(answer);
    select('g');
    commands.ungroup();
    expect(model.text).toBe(text);
    await shown.allow;
    await Promise.resolve();
    expect(asked).toEqual([['g']]);
    expect(model.text === text).toBe(!answer);
  }
});

// --- Drags in the tree ---

const GROUPED = screen(['    <u8g2gl_obj name="g" x="20" y="10" width="40" height="40">', box('in', 2, 2, '', '      '), '    </u8g2gl_obj>', box('a', 30, 20), box('far', 100, 0)].join('\n'));

test('a row dropped beside another reorders, and into or out of a container keeps its place on the display', () => {
  const { model, texts, commands, selection } = setup(GROUPED);
  const rect = (name: string): unknown => run(texts()).bounds.get(name);
  commands.moveRows(HOME, ['far'], { where: 'before', row: 'a' });
  expect(model.text.indexOf('"far"')).toBeLessThan(model.text.indexOf('"a"'));
  commands.undo();
  const before = rect('a');
  commands.moveRows(HOME, ['a'], { where: 'inside', row: 'g' });
  expect(model.text).toContain(`${box('in', 2, 2, '', '      ')}\n${box('a', 10, 10, '', '      ')}\n    </u8g2gl_obj>`);
  expect(rect('a')).toEqual(before);
  expect(selection.current.get().names).toEqual(['a']);
  commands.moveRows(HOME, ['a'], { where: 'after', row: 'g' });
  expect(model.text).toBe(GROUPED);
});

test('a row that does not fit is refused, and one dropped inside itself', () => {
  const { model, commands } = setup(GROUPED);
  commands.moveRows(HOME, ['far'], { where: 'inside', row: 'g' });
  expect(commands.note.get()).toMatch(/^Not moved: 'far' does not fit inside 'g'/);
  commands.moveRows(HOME, ['g'], { where: 'before', row: 'in' });
  expect(commands.note.get()).toMatch(/cannot go inside itself/);
  expect(model.text).toBe(GROUPED);
});

// --- Lock ---

test('no command changes a locked element or what is in one; a mixed selection does the rest and says so', () => {
  const { model, commands, locks, select, selection } = setup(GROUPED);
  select('g');
  commands.lock();
  expect([...locks.namesIn(HOME)]).toEqual(['g']);
  expect([commands.can('lock'), commands.can('unlock')]).toEqual([false, true]);
  for (const name of ['g', 'in']) {
    for (const act of ['forward', 'backward', 'front', 'back', 'group', 'ungroup', 'duplicate', 'remove', 'cut'] as const) {
      select(name);
      commands[act]();
      expect(model.text, `${act} ${name}`).toBe(GROUPED);
      expect(commands.note.get(), `${act} ${name}`).toBe(`Left alone: '${name}' is locked`);
    }
  }
  commands.moveRows(HOME, ['a'], { where: 'inside', row: 'g' });
  expect(commands.note.get()).toBe("Not moved: 'g' is locked");
  expect(model.text).toBe(GROUPED);
  commands.selectAll();
  expect(selection.current.get().names).toEqual(['a', 'far']);
  select('g', 'far');
  commands.remove();
  expect(model.text).toBe(GROUPED.replace(`${box('far', 100, 0)}\n`, ''));
  expect(commands.note.get()).toBe("Left alone: 'g' is locked");
});

test('a container holding a locked element may be reordered but not deleted or ungrouped, and its lock is its own', () => {
  const { model, commands, locks, select } = setup(GROUPED);
  locks.mark(HOME, ['in'], true);
  select('g');
  commands.remove();
  commands.ungroup();
  expect(model.text).toBe(GROUPED);
  expect(commands.note.get()).toBe("Left alone: 'g' holds 'in', which is locked");
  commands.forward();
  expect(model.text).not.toBe(GROUPED);
  // Copying changes nothing, so it takes the locked too.
  expect(commands.copy()).toContain('name="in"');
});

test('locks are remembered per project and dropped with their element', () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  const first = new DesignLockedModel();
  first.load('p', storage);
  first.mark(HOME, ['a', 'far'], true);
  const again = new DesignLockedModel();
  again.load('p', storage);
  expect([...again.namesIn(HOME)]).toEqual(['a', 'far']);
  again.prune(new Map([[HOME, elementTree(GROUPED.replace('"far"', '"near"'))!]]));
  expect([...again.namesIn(HOME)]).toEqual(['a']);
  const other = new DesignLockedModel();
  other.load('q', storage);
  expect(other.namesIn(HOME).size).toBe(0);
});

// --- What a click picks ---

const NESTED = elementTree(screen('<u8g2gl_obj name="outer"><u8g2gl_obj name="inner"><u8g2gl_box name="x"/><u8g2gl_box name="y"/></u8g2gl_obj></u8g2gl_obj>\n<u8g2gl_box name="top"/>'))!;
const at = (name: string, x: number, width: number): HitTarget => ({ name, rect: { x, y: 0, width, height: 10 } });
const TARGETS = [at('outer', 0, 40), at('inner', 0, 30), at('x', 0, 10), at('y', 10, 10), at('top', 0, 2)];

test('a click picks the container, then what is inside; in an open container it picks directly', () => {
  expect(ancestorsOf(NESTED, 'x')).toEqual(['outer', 'inner']);
  const cycler = new ClickCycler();
  let selected: string[] = [];
  const click = (x: number): string | undefined => {
    const name = cycler.click(TARGETS, x, 5, NESTED, selected);
    selected = name === undefined ? [] : [name];
    return name;
  };
  expect([click(5), click(5), click(5)]).toEqual(['outer', 'inner', 'x']);
  // A neighbour of what is selected, at once; then outside again, from the outside.
  expect(click(15)).toBe('y');
  expect(click(60)).toBeUndefined();
  expect(click(15)).toBe('outer');
  // The second click need not be at the same pixel.
  expect(click(6)).toBe('inner');
  expect(click(7)).toBe('x');
  // Overlaps still cycle down, wherever they are nested.
  selected = [];
  cycler.reset();
  expect([click(1), click(1), click(1), click(1), click(1)]).toEqual(['top', 'outer', 'inner', 'x', 'top']);
});

test('a marquee takes the container, unless it is open', () => {
  const area = { x: 5, y: 0, width: 10, height: 5 };
  expect(marqueeHits(TARGETS, area, NESTED)).toEqual(['outer']);
  expect(marqueeHits(TARGETS, area, NESTED, new Set(['outer', 'inner']))).toEqual(['outer', 'inner', 'x', 'y']);
});

// --- The picture, for every element in the Palette ---

/** The framework's editor Wasm, as the canvas loads it. */
async function editor(): Promise<{ module: EditorModule; close: () => void }> {
  const wasm = resolve(fileURLToPath(new URL('../../../build-wasm/wasm', import.meta.url)));
  const folder = mkdtempSync(join(tmpdir(), 'u8g2gl-group-'));
  const copy = join(folder, 'editor.mjs');
  copyFileSync(join(wasm, 'u8g2gl_editor.js'), copy);
  const { default: factory } = (await import(pathToFileURL(copy).href)) as { default: ModuleFactory };
  const module = wrapEditorModule(await factory({ wasmBinary: new Uint8Array(readFileSync(join(wasm, 'u8g2gl_editor.wasm'))).buffer, locateFile: (path) => path }));
  return { module, close: () => rmSync(folder, { recursive: true }) };
}

test('grouping and ungrouping leave the picture and the text as they were, for every element in the Palette', async () => {
  const { module, close } = await editor();
  // frame: the drawn screen's pixels
  const frame = (result: TextPipelineResult): string => {
    expect(applyScreen(module, { scene: result.scene!, screen: result.screen!, values: result.sampleValues, rows: result.collectionData }).applied, module.lastError()).toBe(true);
    return Buffer.from(module.renderFrame(0)!).toString('hex');
  };
  const empty = new Map([['u8g2gl.xml', PROJECT], ['globals.xml', GLOBALS], [HOME, screen(box('other', 60, 30))]]);
  const base = run(empty);
  const tried: string[] = [];
  try {
    for (const tag of base.model.manifests.tags) {
      const plan = planInsert({ tag, file: HOME, x: 37, y: 11, texts: empty, base, assets: NO_ASSETS });
      if (plan.kind === 'refused') continue;
      const text = applyEdits(empty.get(HOME)!, plan.edits);
      const { model, texts, commands, select } = setup(text);
      const before = run(texts());
      if (before.errors > 0) continue;
      const pixels = frame(before);
      select('other', plan.name);
      commands.group();
      expect(commands.note.get(), tag).toBeUndefined();
      expect(elementTree(model.text)!.map((node) => node.name)).toEqual(['group_1']);
      expect(frame(run(texts())), `${tag} grouped`).toBe(pixels);
      commands.ungroup();
      expect(model.text, `${tag} ungrouped`).toBe(text);
      expect(parseCst(model.text, HOME).diagnostics).toEqual([]);
      tried.push(tag);
    }
  } finally {
    close();
  }
  expect(tried.length).toBeGreaterThan(15);
});
