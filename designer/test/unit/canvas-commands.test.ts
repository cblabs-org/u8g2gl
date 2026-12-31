/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/canvas-commands.test.ts
 * Purpose: The canvas's commands on text alone: which key asks for which, an
 *          undo that closes an open nudge group first and selects what it
 *          brings back, a redo, and that nothing edits during the input
 *          preview.
 * Description: The real `CanvasEditor` and `SelectionModel` over a
 *              `FakeModel`, as `canvas-editor.test.ts` sets them up.
 */

import { expect, test } from '@playwright/test';
import { parseCst } from '@u8g2gl/core/cst/index.js';
import { broughtBack, CanvasCommands } from '../../src/editing/canvas-commands';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { editKeyOf, type EditKeyEvent } from '../../src/editing/edit-keys';
import { moveEdits, planMove } from '../../src/editing/placement-rules';
import { deleteEdits } from '../../src/editing/structure-edits';
import { namedElements } from '../../src/documents/element-at';
import { SelectionModel } from '../../src/selection/selection-model';
import { FakeModel } from './support/fake-model';

const FILE = 'screens/screen_home.xml';

const SCREEN = [
  '<screen name="home">',
  '  <view>',
  '    <u8g2gl_container name="group" x="0" y="0" width="40" height="20">',
  '      <u8g2gl_box name="a" x="10" y="2" width="8" height="8" />',
  '    </u8g2gl_container>',
  '    <u8g2gl_box name="b" x="40" y="20" width="8" height="8" />',
  '  </view>',
  '</screen>',
  '',
].join('\n');

/** The commands over one fake document, with the preview off until a test turns it on. */
function setup(): { model: FakeModel; editor: CanvasEditor; selection: SelectionModel; commands: CanvasCommands; preview: { on: boolean } } {
  const model = new FakeModel(SCREEN);
  const editor = new CanvasEditor((file) => (file === FILE ? model : undefined), { now: () => 0, setTimer: () => () => undefined });
  const selection = new SelectionModel((file) => (file === FILE ? model.text : undefined));
  const preview = { on: false };
  const commands = new CanvasCommands({
    file: () => FILE,
    textOf: (file) => (file === FILE ? model.text : undefined),
    previewing: () => preview.on,
    selection,
    editor,
    // Undo and redo read none of these; paste.test.ts covers what does.
    texts: () => new Map([[FILE, model.text]]),
    lastRun: () => undefined,
    hidden: () => new Set(),
    locked: () => new Set(),
    setLocked: () => undefined,
    hasStep: (file, direction) => file === FILE && (direction === 'undo' ? model.canUndo() : model.canRedo()),
    clipboard: { read: () => Promise.reject(new Error()), write: () => Promise.reject(new Error()) },
    canvasEditing: () => true,
    guardDelete: () => undefined,
    log: () => undefined,
  });
  return { model, editor, selection, commands, preview };
}

/** Deletes `names` as the canvas does. */
function remove(editor: CanvasEditor, selection: SelectionModel, ...names: string[]): void {
  editor.apply(FILE, (text) => deleteEdits(parseCst(text, FILE).cst, names));
  selection.clear();
}

/** A key press with no modifier but those given. */
function press(key: string, held: Partial<EditKeyEvent> = {}): EditKeyEvent {
  return { key, code: `Key${key.toUpperCase()}`, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...held };
}

test('⌘A and ⌘D, or Ctrl, are select all and duplicate; Shift makes each another key', () => {
  for (const held of [{ metaKey: true }, { ctrlKey: true }]) {
    expect(editKeyOf(press('a', held))).toBe('selectAll');
    expect(editKeyOf(press('d', held))).toBe('duplicate');
    expect(editKeyOf(press('a', { ...held, shiftKey: true }))).toBeUndefined();
    expect(editKeyOf(press('d', { ...held, shiftKey: true }))).toBeUndefined();
  }
  expect(editKeyOf(press('a'))).toBeUndefined();
});

test('undoing a delete brings the elements back and selects them, a container without its children', () => {
  const { model, editor, selection, commands } = setup();
  remove(editor, selection, 'group', 'b');
  expect(namedElements(model.text)).toEqual([]);
  commands.undo();
  expect(model.text).toBe(SCREEN);
  expect(selection.current.get()).toMatchObject({ file: FILE, names: ['group', 'b'] });
  commands.redo();
  expect(namedElements(model.text)).toEqual([]);
});

test('an undo takes a whole nudge group back, though it is still open, and leaves the selection', () => {
  const { model, editor, selection, commands } = setup();
  selection.select(FILE, ['b'], 'canvas');
  for (let i = 0; i < 3; i++) {
    editor.nudge(FILE, 'b', (text) => {
      const { cst } = parseCst(text, FILE);
      return moveEdits(cst, [planMove(cst, 'b', undefined)!], 1, 0);
    });
  }
  expect(model.text).toContain('name="b" x="43"');
  commands.undo();
  expect(model.text).toBe(SCREEN);
  expect(selection.current.get().names).toEqual(['b']);
  commands.redo();
  expect(model.text).toContain('name="b" x="43"');
});

test('nothing to undo or redo changes nothing, and nothing edits during the input preview', () => {
  const { model, editor, selection, commands, preview } = setup();
  commands.undo();
  commands.redo();
  expect(model.text).toBe(SCREEN);
  remove(editor, selection, 'b');
  const without = model.text;
  preview.on = true;
  commands.undo();
  expect(model.text).toBe(without);
  preview.on = false;
  commands.undo();
  expect(model.text).toBe(SCREEN);
});

test('undoing a rename brings nothing back, so it selects nothing', () => {
  const renamed = SCREEN.replace('name="b"', 'name="c"');
  expect(broughtBack(namedElements(renamed)!, namedElements(SCREEN)!)).toEqual([]);
});

test('the command keys: ⌘ or Ctrl, by the letter typed, by its place on a layout with none, never with Alt', () => {
  for (const held of [{ metaKey: true }, { ctrlKey: true }]) {
    expect(editKeyOf(press('z', held))).toBe('undo');
    expect(editKeyOf(press('Z', { ...held, shiftKey: true }))).toBe('redo');
    expect(editKeyOf(press('z', { ...held, altKey: true }))).toBeUndefined();
  }
  expect(editKeyOf(press('y', { ctrlKey: true }))).toBe('redo');
  expect(editKeyOf(press('y', { metaKey: true }))).toBeUndefined();
  expect(editKeyOf(press('z'))).toBeUndefined();
  // A German layout has Z where a US one has Y; a Russian one types я there.
  expect(editKeyOf(press('z', { ctrlKey: true, code: 'KeyY' }))).toBe('undo');
  expect(editKeyOf(press('я', { ctrlKey: true, code: 'KeyZ' }))).toBe('undo');
});
