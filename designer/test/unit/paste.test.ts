/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/paste.test.ts
 * Purpose: What a copy and a paste write, on text alone: a container and its
 *          children survive cut and paste to another screen; names are kept
 *          when free and fresh when not; a paste goes to its container, one
 *          step from its original, and leaves a computed axis where it is;
 *          each missing thing is named; and what cannot be pasted is refused
 *          with the text as it was. Also select all, duplicate, and the Edit
 *          menu's way to the clipboard.
 * Description: In-memory projects through the live pipeline, and the real
 *              commands, editor and selection over a `FakeModel` per screen.
 */

import { expect, test } from '@playwright/test';
import { parseCst } from '@u8g2gl/core/cst/index.js';
import { CanvasCommands, EDITING_OFF_REASON } from '../../src/editing/canvas-commands';
import { CanvasEditor } from '../../src/editing/canvas-editor';
import { pasteMessage, planPaste, type PastePlan } from '../../src/editing/paste';
import { duplicateEdits } from '../../src/editing/structure-edits';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { arrangeMenu, canvasMenu, editMenu } from '../../src/ui/edit-menu-items';
import type { MenuItem } from '../../src/ui/menu-item';
import { SelectionModel } from '../../src/selection/selection-model';
import { applyEdits } from '@u8g2gl/core/cst/index.js';
import { FakeModel } from './support/fake-model';

const HOME = 'screens/screen_home.xml';
const MENU = 'screens/screen_menu.xml';
const GAUGE = 'widgets/wd_gauge/wd_gauge.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const PROJECT = '<u8g2gl schema="1.0" name="paste" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n';
const GLOBALS = '<globals>\n  <consts>\n    <int name="left" value="4" />\n  </consts>\n  <subjects>\n    <int name="level" value="3" />\n  </subjects>\n  <fonts>\n    <builtin name="u8g2_font_6x10_mr" />\n  </fonts>\n</globals>\n';
const GROUP = [
  '    <u8g2gl_obj name="group" x="0" y="0" width="60" height="30">',
  '      <!-- the needle -->',
  '      <u8g2gl_box name="needle" x="2" y="2" width="8" height="8" />',
  '    </u8g2gl_obj>',
].join('\n');
const BOX = '    <u8g2gl_box name="b" x="40" y="20" width="8" height="8" />';
const screen = (name: string, elements: string): string => `<screen name="${name}">\n  <view>\n${elements}${elements === '' ? '' : '\n'}  </view>\n</screen>\n`;

/** The commands over a two-screen project and a widget, the canvas showing `shown.file`. */
function setup(home = `${GROUP}\n${BOX}`, menu = '') {
  const models = new Map([
    ['u8g2gl.xml', new FakeModel(PROJECT)],
    ['globals.xml', new FakeModel(GLOBALS)],
    [HOME, new FakeModel(screen('home', home))],
    [MENU, new FakeModel(screen('menu', menu))],
    [GAUGE, new FakeModel('<widget name="wd_gauge" extends="u8g2gl_obj">\n  <view>\n    <u8g2gl_box name="dial" x="0" y="0" width="8" height="8" />\n  </view>\n</widget>\n')],
  ]);
  const textOf = (file: string): string | undefined => models.get(file)?.text;
  const texts = (): Map<string, string> => new Map([...models].map(([file, model]) => [file, model.text]));
  const shown = { file: HOME, preview: false, editing: true, allow: undefined as Promise<boolean> | undefined, hidden: new Set<string>(), clipboard: '', refuse: false };
  const asked: (readonly string[])[] = [];
  const selection = new SelectionModel(textOf);
  const commands = new CanvasCommands({
    file: () => shown.file,
    textOf,
    previewing: () => shown.preview,
    selection,
    editor: new CanvasEditor((file) => models.get(file), { now: () => 0, setTimer: () => () => undefined }),
    texts,
    lastRun: () => ({ result: runTextPipeline({ texts: texts(), cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: shown.file }), assets: NO_ASSETS }),
    hidden: () => shown.hidden,
    locked: () => new Set(),
    setLocked: () => undefined,
    hasStep: (file, direction) => models.get(file)?.[direction === 'undo' ? 'canUndo' : 'canRedo']() === true,
    clipboard: {
      read: () => (shown.refuse ? Promise.reject(new Error()) : Promise.resolve(shown.clipboard)),
      write: (text) => {
        if (shown.refuse) return Promise.reject(new Error());
        shown.clipboard = text;
        return Promise.resolve();
      },
    },
    canvasEditing: () => shown.editing,
    guardDelete: (_file, names) => {
      asked.push(names);
      return shown.allow;
    },
    log: () => undefined,
  });
  return { models, textOf, texts, shown, selection, commands, asked };
}

/** Plans pasting `xml` on the home screen as it is in {@link setup}. */
function plan(xml: string, file = HOME): PastePlan {
  const texts = setup().texts();
  const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: file });
  return planPaste({ xml, file, offset: 0, texts, base, assets: NO_ASSETS });
}

test('a container with children is unchanged by cut and paste to another screen, and one undo takes it back', () => {
  const { textOf, shown, selection, commands, asked, models } = setup();
  selection.select(HOME, ['group', 'needle'], 'canvas');
  const xml = commands.cut();
  expect(textOf(HOME)).toBe(screen('home', BOX));
  expect(asked).toEqual([['group', 'needle']]);
  shown.file = MENU;
  expect(commands.paste(xml!)).toBe(true);
  expect(textOf(MENU)).toBe(screen('menu', GROUP));
  expect(selection.current.get()).toMatchObject({ file: MENU, names: ['group'] });
  expect(commands.note.get()).toBeUndefined();
  models.get(MENU)!.undo();
  expect(textOf(MENU)).toBe(screen('menu', ''));
});

test('on its own screen each paste is a step from the last and goes into its own container; after a cut it is where it was', () => {
  const { textOf, selection, commands, models } = setup();
  selection.select(HOME, ['needle'], 'canvas');
  const xml = commands.copy()!;
  commands.paste(xml);
  commands.paste(xml);
  const inGroup = textOf(HOME)!.slice(0, textOf(HOME)!.indexOf('</u8g2gl_obj>'));
  expect(inGroup).toContain('<u8g2gl_box name="box_1" x="10" y="10"');
  expect(inGroup).toContain('<u8g2gl_box name="box_2" x="18" y="18"');
  // Taking one back frees its place.
  models.get(HOME)!.undo();
  commands.paste(xml);
  expect(textOf(HOME)).toContain('<u8g2gl_box name="box_2" x="18" y="18"');
  models.get(HOME)!.undo();
  models.get(HOME)!.undo();

  const before = textOf(HOME);
  selection.select(HOME, ['b'], 'canvas');
  const cut = commands.cut()!;
  commands.paste(cut);
  expect(textOf(HOME)).toBe(before);
  commands.paste(cut);
  expect(textOf(HOME)).toContain('<u8g2gl_box name="box_1" x="48" y="28"');
});

test('an offset leaves a computed or centred axis alone, and moves a far anchor the other way', () => {
  const { textOf, selection, commands } = setup(
    '    <u8g2gl_box name="b" x="#left" y="20" width="8" height="8" />\n    <u8g2gl_box name="c" hcenter="true" bottom="30" width="8" height="8" />',
  );
  selection.select(HOME, ['b', 'c'], 'canvas');
  commands.paste(commands.copy()!);
  expect(textOf(HOME)).toContain('<u8g2gl_box name="box_1" x="#left" y="28"');
  expect(textOf(HOME)).toContain('<u8g2gl_box name="box_2" hcenter="true" bottom="22"');
});

test('a free name is kept even when an earlier element needs a fresh one, and an unnamed element gets one', () => {
  const planned = plan('<u8g2gl_box name="b" x="0" y="0" width="1" height="1"/>\n<u8g2gl_box name="box_1" x="0" y="0" width="1" height="1"/>\n<u8g2gl_box x="0" y="0" width="1" height="1"/>');
  expect(planned).toMatchObject({ kind: 'paste', names: ['box_2', 'box_1', 'box_3'], problems: [] });
});

test('each missing thing is pasted and named', () => {
  const planned = plan(
    [
      '<?xml version="1.0"?>',
      '<!-- from another project -->',
      '<u8g2gl_label name="l1" x="#gap" y="0" width="20" height="10" font="small_9" bind_text="speed"><style name="alert" /></u8g2gl_label>',
      '<u8g2gl_xbm name="i1" x="0" y="0" width="8" height="8" src="logo" />',
      '<wd_dial name="d1" x="0" y="0" width="10" height="10"><needle /></wd_dial>',
    ].join('\n'),
  );
  expect(planned.kind).toBe('paste');
  if (planned.kind !== 'paste') return;
  expect(planned.names).toEqual(['l1', 'i1', 'd1']);
  expect([...planned.problems].sort()).toEqual([
    'no constant "gap"',
    'no font "small_9"',
    'no image "logo"',
    'no style "alert"',
    'no subject "speed"',
    'no widget <wd_dial> (add it to the project, or remove the element)',
  ]);
  const after = applyEdits(planned.text, planned.edits);
  expect(after).toContain('    <!-- from another project -->\n    <u8g2gl_label name="l1"');
  // What an unknown widget holds is not known, so nothing in it is touched.
  expect(after).toContain('<needle />');
  expect(after).toContain('<style name="alert" />');
});

test('a problem message lists six and counts the rest', () => {
  expect(pasteMessage(['no font "small_9"'])).toBe('Pasted with 1 problem: no font "small_9"');
  expect(pasteMessage(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])).toBe('Pasted with 8 problems: a, b, c, d, e, f, and 2 more in Problems');
});

test('an impossible paste says why and leaves the text byte for byte', () => {
  const { textOf, shown, commands, models } = setup();
  const before = textOf(HOME);
  const refusals: [string, RegExp][] = [
    ['', /holds no text/],
    ['just some words', /does not hold XML elements/],
    ['<u8g2gl_box name="x"', /not/],
    ['<u8g2gl_box name="x">', /not well-formed/],
    ['</pasted><u8g2gl_box name="x" />', /not/],
    ['<u8g2gl_box name="x" /> and words', /text outside/],
    [screen('other', BOX), /<screen> is not an element/],
    [GLOBALS, /<globals> is not an element/],
    ['<view />', /<view> is not an element/],
    ['<style name="alert" />', /<style> is not an element/],
    ['<bind_flag_if_eq subject="level" ref_value="1" flag="hidden" />', /is not an element/],
  ];
  for (const [xml, reason] of refusals) {
    expect(commands.paste(xml)).toBe(true);
    expect(commands.note.get(), xml).toMatch(/^Not pasted: /);
    expect(commands.note.get(), xml).toMatch(reason);
  }
  expect(textOf(HOME)).toBe(before);

  shown.file = GAUGE;
  const manifest = textOf(GAUGE);
  commands.paste('<wd_gauge name="g" x="0" y="0" width="8" height="8" />');
  expect(commands.note.get()).toBe('Not pasted: it would put <wd_gauge> inside itself');
  expect(textOf(GAUGE)).toBe(manifest);

  shown.file = HOME;
  models.get(HOME)!.text = '<screen name="home">\n</screen>\n';
  commands.paste(BOX);
  expect(commands.note.get()).toContain('has no <view>');
  expect(textOf(HOME)).toBe('<screen name="home">\n</screen>\n');
});

test('nothing is copied, cut or pasted in the input preview; a cut the author declines deletes nothing', async () => {
  const { textOf, shown, selection, commands } = setup();
  const before = textOf(HOME);
  selection.select(HOME, ['b'], 'canvas');
  shown.preview = true;
  expect([commands.copy(), commands.cut(), commands.paste(BOX)]).toEqual([undefined, undefined, false]);
  shown.preview = false;
  shown.editing = false;
  expect(commands.cut()).toBeUndefined();
  expect(commands.note.get()).toBe(EDITING_OFF_REASON);
  expect(commands.paste(BOX)).toBe(true);
  shown.editing = true;
  shown.allow = Promise.resolve(false);
  expect(commands.cut()).toContain('name="b"');
  await shown.allow;
  expect(textOf(HOME)).toBe(before);
  expect(selection.current.get().names).toEqual(['b']);
});

test('text from a Windows clipboard and a Windows file paste as the file is written', () => {
  const { textOf, selection, commands, shown, models } = setup();
  selection.select(HOME, ['group'], 'canvas');
  const xml = commands.copy()!;
  shown.file = MENU;
  models.get(MENU)!.text = screen('menu', BOX.replace('"b"', '"m"')).replace(/\n/g, '\r\n');
  commands.paste(xml.replace(/\n/g, '\r\n'));
  expect(textOf(MENU)!.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
});

test('a duplicate keeps the style its element applies', () => {
  const text = screen('home', '    <u8g2gl_box name="b" x="0" y="0" width="8" height="8">\n      <style name="alert" />\n    </u8g2gl_box>');
  const { cst } = parseCst(text, HOME);
  const after = applyEdits(text, duplicateEdits(cst, ['b'], new Set(['b'])).edits);
  expect(after.match(/<style name="alert" \/>/g)).toHaveLength(2);
});

test('select all takes the top-level elements, without any hidden with the eye', () => {
  const { selection, commands, shown } = setup();
  commands.run('selectAll');
  expect(selection.current.get()).toMatchObject({ file: HOME, names: ['group', 'b'] });
  shown.hidden = new Set(['group']);
  commands.run('selectAll');
  expect(selection.current.get().names).toEqual(['b']);
  shown.file = MENU;
  commands.run('selectAll');
  expect(selection.current.get().names).toEqual([]);
});

test('a duplicate is a step from its original with fresh names, selected, and one undo; a computed axis stays', () => {
  const { textOf, selection, commands, shown } = setup(`${GROUP}\n${BOX}\n    <u8g2gl_box name="c" x="#left" y="4" width="8" height="8" />`);
  const before = textOf(HOME);
  selection.select(HOME, ['group', 'needle', 'c'], 'canvas');
  commands.run('duplicate');
  expect(selection.current.get().names).toEqual(['obj_1', 'box_2']);
  const after = textOf(HOME) ?? '';
  expect(after).toContain('<u8g2gl_obj name="obj_1" x="8" y="8" width="60" height="30">\n      <!-- the needle -->\n      <u8g2gl_box name="box_1" x="2" y="2"');
  expect(after).toContain('<u8g2gl_box name="box_2" x="#left" y="12"');
  // At once again: the copies are what is copied, under names still free.
  commands.run('duplicate');
  expect(selection.current.get().names).toEqual(['obj_2', 'box_4']);
  expect(textOf(HOME)).toContain('<u8g2gl_obj name="obj_2" x="16" y="16"');
  commands.undo();
  expect(textOf(HOME)).toBe(after);
  commands.undo();
  expect(textOf(HOME)).toBe(before);
  selection.select(HOME, ['b'], 'canvas');
  shown.editing = false;
  commands.run('duplicate');
  expect(textOf(HOME)).toBe(before);
  expect(commands.note.get()).toBe(EDITING_OFF_REASON);
});

test('the Edit menu cuts and pastes through the clipboard, and a refused clipboard loses nothing and says so', async () => {
  const { textOf, selection, commands, shown } = setup();
  const before = textOf(HOME);
  selection.select(HOME, ['b'], 'canvas');
  shown.refuse = true;
  await commands.cutByMenu();
  expect(textOf(HOME)).toBe(before);
  expect(commands.note.get()).toMatch(/^Not cut: /);
  await commands.pasteByMenu();
  expect(textOf(HOME)).toBe(before);
  expect(commands.note.get()).toMatch(/^Not pasted: .*⌘V or Ctrl\+V/);
  shown.refuse = false;
  await commands.cutByMenu();
  expect(textOf(HOME)).not.toContain('name="b"');
  await commands.pasteByMenu();
  expect(textOf(HOME)).toBe(before);
  expect(selection.current.get().names).toEqual(['b']);
});

test('Edit and Arrange hold every command between them with its keys, and offer only what applies', () => {
  const { selection, commands, shown } = setup();
  const align = { offer: () => ({ commands: [], around: undefined }), run: () => undefined };
  const menus = (mac: boolean): MenuItem[] => {
    const on = { commands, align, mac, onChosen: () => undefined };
    return [...editMenu(on), ...arrangeMenu(on, undefined)];
  };
  const offered = (): (string | undefined)[] => menus(true).filter((item) => item.disabled !== true && item.items === undefined).map((item) => item.id);
  expect(menus(false).map((item) => [item.label, item.keys])).toEqual([
    ['Undo', 'Ctrl+Z'],
    ['Redo', 'Ctrl+Y'],
    ['Cut', 'Ctrl+X'],
    ['Copy', 'Ctrl+C'],
    ['Paste', 'Ctrl+V'],
    ['Duplicate', 'Ctrl+D'],
    ['Delete', 'Delete'],
    ['Select all', 'Ctrl+A'],
    ['Bring forward', ']'],
    ['Send backward', '['],
    ['Bring to front', 'Shift+]'],
    ['Send to back', 'Shift+['],
    ['Group', 'Ctrl+G'],
    ['Ungroup', 'Ctrl+Shift+G'],
    ['Lock', undefined],
    ['Unlock', undefined],
    ['Unlock all', undefined],
    ['Align', undefined],
    ['Distribute horizontally', undefined],
    ['Distribute vertically', undefined],
  ]);
  expect(offered()).toEqual(['paste', 'selectAll']);
  selection.select(HOME, ['b'], 'canvas');
  expect(offered()).toEqual(['cut', 'copy', 'paste', 'duplicate', 'remove', 'selectAll', 'backward', 'back', 'group', 'lock']);
  commands.remove();
  expect(offered()).toEqual(['undo', 'paste', 'selectAll']);
  shown.preview = true;
  expect(offered()).toEqual([]);
});

test('the right-click menu is for the selection, or on empty canvas for the screen, and names what an element lines up with', () => {
  const { commands } = setup();
  const ran: string[] = [];
  const align = { offer: () => ({ commands: ['left' as const], around: "'group'" }), run: (command: string) => void ran.push(command) };
  const on = { commands, align, mac: true, onChosen: () => void ran.push('canvas') };
  expect(canvasMenu(on, true).map((item) => item.label)).toEqual(['Paste', 'Select all']);
  const menu = canvasMenu(on, false);
  expect(menu.map((item) => item.label)).toEqual(['Cut', 'Copy', 'Paste', 'Duplicate', 'Delete', 'Order', 'Group', 'Ungroup', 'Lock', 'Unlock', 'Align']);
  const [left, centre] = menu.at(-1)!.items!;
  expect(left).toMatchObject({ label: "Align to the left edge of 'group'", disabled: false });
  expect(centre?.disabled).toBe(true);
  left?.onSelect?.();
  expect(ran).toEqual(['canvas', 'left']);
});

test('words a later schema added are no problem in a 1.0 project: its number lands with the paste', () => {
  const planned = plan('<u8g2gl_box name="b" x="0" y="0" width="8" height="8" draw_color="xor" />\n<u8g2gl_checkbox name="c" x="0" y="20" width="60" height="12" font="u8g2_font_6x10_mr" />');
  expect(planned).toMatchObject({ kind: 'paste', problems: [] });
});
