/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/footprint-attribute.test.mjs
 * Purpose: Proves scripts/footprint-attribute.mjs reads a linker map the way
 *          ld writes it and puts each byte on the line it belongs to. Its
 *          output is evidence the owner decides on (M-1 WO2), so a misread
 *          map or a byte on the wrong line would mislead quietly; every rule
 *          that decides a line has a case here.
 * Description: Pure-function cases over planted map text and planted input
 *              sections: no toolchain and no build; the one file read is the
 *              label's manifest, for its second class. Covers the three
 *              shapes of a map entry (one line, wrapped, *fill*), the lines
 *              that carry no bytes, symbol extraction from section names,
 *              merged sections, a manifest's classes, classification by file
 *              and by symbol, the subject split, a whole build summing to
 *              its sections, and sorted JSON.
 *              Usage: node --test scripts/footprint-attribute.test.mjs
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  attributeBuild,
  classifyInput,
  flashLine,
  isMergeable,
  manifestClasses,
  parseMap,
  ramLine,
  sectionSymbol,
  splitSubject,
  stableStringify,
  subjectLayouts,
} from './footprint-attribute.mjs';

// An object built from this tree, as the map names it.
const obj = (path) => `.pio/build/env/src/${path}.o`;
const ELEMENTS = new Set(['u8g2gl_label', 'u8g2gl_clock']);

// --- A planted map: every entry shape ld writes, in two wanted sections ---
const MAP = [
  'Memory Configuration',
  ' .text.discarded 0x00000000 0x40 ' + obj('src/core/u8g2gl_obj.cpp'),
  'Linker script and memory map',
  '.text           0x10000000      0x100',
  ' *(.text*)',
  ' .text._ZN12u8g2gl_label4tickEm',
  '                0x10000000       0x40 ' + obj('src/widgets/label/u8g2gl_label.cpp'),
  '                0x10000000                u8g2gl_label::tick(unsigned long)',
  '                                 0x48 (size before relaxing)',
  ' .text.u8g2_DrawBox 0x10000040 0x20 ' + obj('extern/u8g2/csrc/u8g2_box.c'),
  ' *fill*         0x10000060        0x4 ',
  ' .text          0x10000064       0x9c /opt/toolchain/lib/libc.a(libc_a-printf.o)',
  '                0x10000100                        __text_end = .',
  '.rodata',
  '                0x10000100       0x30',
  ' .rodata.str1.1 0x10000100       0x50 ' + obj('src/core/u8g2gl_core.cpp'),
  ' .rodata._ZTV12u8g2gl_label 0x10000110 0x20 ' + obj('test/footprint/generated/smoke/ui.cpp'),
  '.debug_info     0x00000000     0x9999',
  ' .debug_info    0x00000000     0x9999 ' + obj('src/core/u8g2gl_obj.cpp'),
].join('\n');
const WANTED = new Set(['.text', '.rodata']);

describe('parseMap', () => {
  const parsed = parseMap(MAP, WANTED);

  test('reads output sizes on one line and wrapped onto the next', () => {
    assert.deepEqual(parsed.outputs, { '.text': 0x100, '.rodata': 0x30 });
  });

  test('reads one-line, wrapped and *fill* inputs, and nothing else', () => {
    assert.deepEqual(parsed.inputs.map((i) => [i.out, i.name, i.size]), [
      ['.text', '.text._ZN12u8g2gl_label4tickEm', 0x40],
      ['.text', '.text.u8g2_DrawBox', 0x20],
      ['.text', '*fill*', 4],
      ['.text', '.text', 0x9c],
      ['.rodata', '.rodata.str1.1', 0x50],
      ['.rodata', '.rodata._ZTV12u8g2gl_label', 0x20],
    ]);
  });

  test('takes the size after relaxing, not before', () => {
    assert.equal(parsed.inputs[0].size, 0x40);
  });

  test('ignores everything before the memory map and unwanted sections', () => {
    assert.ok(!parsed.inputs.some((i) => i.name.includes('discarded') || i.name.includes('debug')));
  });
});

describe('sectionSymbol', () => {
  test('strips the function- and data-section prefixes', () => {
    assert.equal(sectionSymbol('.text._ZN12u8g2gl_label4tickEm'), '_ZN12u8g2gl_label4tickEm');
    assert.equal(sectionSymbol('.literal._Z10ui_handlerR4U8G2'), '_Z10ui_handlerR4U8G2');
    assert.equal(sectionSymbol('.bss._ZL15ui_binding_pool'), '_ZL15ui_binding_pool');
    assert.equal(sectionSymbol('.sdata.ui_style_title'), 'ui_style_title');
    assert.equal(sectionSymbol('.text.unlikely.foo'), 'foo');
  });

  test('names a per-function string pool by its function', () => {
    assert.equal(sectionSymbol('.rodata._Z19ui_screen_main_initv.str1.1'), '_Z19ui_screen_main_initv');
  });

  test('returns null where the name carries no symbol', () => {
    assert.equal(sectionSymbol('.text'), null);
    assert.equal(sectionSymbol('.rodata.str1.4'), null);
    assert.equal(sectionSymbol('.iram1.5'), null);
  });
});

describe('isMergeable', () => {
  test('string and constant pools are merged; ordinary sections are not', () => {
    assert.ok(isMergeable('.rodata.str1.1'));
    assert.ok(isMergeable('.rodata._Z19ui_screen_main_initv.str1.4'));
    assert.ok(isMergeable('.srodata.cst8'));
    assert.ok(!isMergeable('.rodata._ZTV12u8g2gl_label'));
    assert.ok(!isMergeable('.text.strlen'));
  });
});

describe('manifestClasses', () => {
  const VARIANT = '<variant class="u8g2gl_scroll_label" when="long_mode" values="scroll" props="speed" />';

  test('an element with one class is that class', () => {
    assert.deepEqual(manifestClasses('u8g2gl_clock', '<widget name="u8g2gl_clock"><api /></widget>'), ['u8g2gl_clock']);
  });

  test('a <variant> adds its class, over any lines and in either quotes, but not from a comment', () => {
    assert.deepEqual(manifestClasses('u8g2gl_label', `<api>${VARIANT}</api>`), ['u8g2gl_label', 'u8g2gl_scroll_label']);
    assert.deepEqual(manifestClasses('a', "<variant when='m'\n         class='b' />"), ['a', 'b']);
    assert.deepEqual(manifestClasses('u8g2gl_label', `<!-- ${VARIANT} -->`), ['u8g2gl_label']);
  });

  test("the scrolling label's code is on an element class line, not runtime core", () => {
    const manifest = readFileSync(new URL('../src/widgets/label/u8g2gl_label.xml', import.meta.url), 'utf8');
    const elements = new Set(manifestClasses('u8g2gl_label', manifest));
    const input = { name: '.text.x', file: obj('src/widgets/label/u8g2gl_scroll_label.cpp') };
    const { category, cls } = classifyInput(input, 'u8g2gl_scroll_label::tick(unsigned long)', elements);
    assert.equal(flashLine(category, cls, false), 'element class: u8g2gl_scroll_label');
  });
});

describe('classifyInput', () => {
  const at = (name, path, symbol) => classifyInput({ name, file: path === null ? '' : obj(path) }, symbol, ELEMENTS);
  const fromToolchain = (name) => classifyInput({ name, file: '/opt/lib/libc.a(x.o)' }, null, ELEMENTS);

  test('padding, toolchain, U8G2 and builtin fonts', () => {
    assert.equal(at('*fill*', null, null).category, 'padding');
    assert.equal(fromToolchain('.text').category, 'toolchain');
    assert.equal(at('.text.u8g2_DrawBox', 'extern/u8g2/csrc/u8g2_box.c', 'u8g2_DrawBox').category, 'u8g2');
    assert.equal(at('.rodata.u8g2_font_6x10_tr', 'extern/u8g2/csrc/u8g2_fonts.c', 'u8g2_font_6x10_tr').category, 'fonts_builtin');
    assert.equal(at('.text.setup', 'test/footprint/src/smoke/main.cpp', 'setup').category, 'application');
  });

  test('a class member or vtable goes to its class, wherever it was emitted', () => {
    assert.deepEqual(at('.text.x', 'test/footprint/generated/smoke/ui.cpp', 'u8g2gl_label::tick(unsigned long)'),
      { category: 'element_class', cls: 'u8g2gl_label' });
    assert.deepEqual(at('.rodata.x', 'src/widgets/label/u8g2gl_label.cpp', 'vtable for u8g2gl_label'),
      { category: 'element_class', cls: 'u8g2gl_label' });
    assert.equal(at('.text.x', 'src/core/u8g2gl_obj.cpp', 'u8g2gl_obj::render(U8G2&)').category, 'runtime_core');
    assert.deepEqual(at('.rodata.x', 'test/footprint/generated/hybrid/ui_screen_main.cpp', 'vtable for wd_zone_list_view'),
      { category: 'custom_class', cls: 'wd_zone_list' });
  });

  test('a free function is runtime core, even in an element class file', () => {
    assert.equal(at('.text.x', 'src/widgets/clock/u8g2gl_clock.cpp', 'u8g2gl_partial_refresh(U8G2&, int, int, int, int)').category, 'runtime_core');
  });

  test('u8g2gl_draw.cpp has its own line', () => {
    assert.equal(at('.text.x', 'src/draw/u8g2gl_draw.cpp', 'u8g2gl_draw_box(U8G2&)').category, 'draw_functions');
  });

  test('runtime data is runtime state', () => {
    assert.equal(at('.bss.s_active', 'src/core/u8g2gl_core.cpp', 's_active').category, 'runtime_state');
  });

  test('generated data by name, generated functions as generated code', () => {
    const gen = (name, symbol) => at(name, 'test/footprint/generated/settings/ui_screen_main.cpp', symbol).category;
    assert.equal(gen('.bss._ZL15ui_binding_pool', 'ui_binding_pool'), 'binding_pool');
    assert.equal(gen('.data._ZL14ui_obj_label_1', 'ui_obj_label_1'), 'element_objects');
    assert.equal(gen('.bss.ui_subject_units', 'ui_subject_units'), 'subject');
    assert.equal(gen('.rodata.ui_style_title', 'ui_style_title'), 'styles');
    assert.equal(gen('.rodata.ui_looks', 'ui_looks'), 'styles');
    assert.equal(gen('.bss._ZL25ui_rows_zone_list_1_zones', 'ui_rows_zone_list_1_zones'), 'collection_storage');
    assert.equal(gen('.data.ui_screen_main', 'ui_screen_main'), 'screens');
    assert.equal(gen('.text._Z19ui_screen_main_initv', 'ui_screen_main_init()'), 'generated_code');
    assert.equal(gen('.rodata._ZL19ui_screen_main_objs', 'ui_screen_main_objs'), 'generated_code');
  });

  test('fonts and images units', () => {
    assert.equal(at('.rodata.ui_font_x', 'test/footprint/generated/smoke/ui_fonts.cpp', 'ui_font_u8g2_font_6x10_tr').category, 'generated_code');
    assert.equal(at('.rodata.bdf_font', 'test/footprint/generated/smoke/ui_fonts.cpp', 'ui_bdf_font_small').category, 'fonts_compiled');
    assert.equal(at('.rodata.logo', 'test/footprint/generated/smoke/ui_images.cpp', 'ui_image_logo').category, 'image_data');
  });
});

describe('lines', () => {
  test('a RAM category in an initialised-data section is a RAM initial value in flash', () => {
    assert.equal(flashLine('element_objects', undefined, true), 'RAM initial values (.data)');
    assert.equal(flashLine('runtime_core', undefined, true), 'runtime core');
    assert.equal(flashLine('element_class', 'u8g2gl_label', false), 'element class: u8g2gl_label');
  });

  test('RAM lines', () => {
    assert.equal(ramLine('element_objects'), 'element objects');
    assert.equal(ramLine('runtime_state'), 'other: runtime state');
    assert.equal(ramLine('toolchain'), 'unattributed: toolchain and framework');
  });
});

describe('subjects', () => {
  const header = [
    'extern u8g2gl_subject_string_n<U8G2GL_MAX_STRING_LEN, 1> ui_subject_station_name;',
    'extern u8g2gl_subject_string_n<64, 2> ui_subject_message;',
    'extern u8g2gl_subject_int_n<3> ui_subject_units;',
  ].join('\n');

  test('reads template arguments, resolving a capacity macro', () => {
    assert.deepEqual(subjectLayouts(header, { U8G2GL_MAX_STRING_LEN: 24 }), {
      ui_subject_station_name: { kind: 'string', maxLen: 24, observers: 1 },
      ui_subject_message: { kind: 'string', maxLen: 64, observers: 2 },
      ui_subject_units: { kind: 'int', maxLen: null, observers: 3 },
    });
  });

  test('refuses an argument it cannot resolve', () => {
    assert.throws(() => subjectLayouts(header, {}), /unresolved/);
  });

  test('splits into slots (two pointers each), storage (MaxLen + 1) and state', () => {
    assert.deepEqual(splitSubject(56, { kind: 'string', maxLen: 32, observers: 1 }, 4), { slots: 8, storage: 33, state: 15 });
    assert.deepEqual(splitSubject(40, { kind: 'int', maxLen: null, observers: 3 }, 4), { slots: 24, storage: 0, state: 16 });
  });
});

describe('attributeBuild', () => {
  const sections = { flash: ['.text', '.rodata', '.data'], ram: ['.data', '.bss'], data: ['.data'] };
  const build = (extra = []) => ({
    outputs: { '.text': 0x70, '.rodata': 0x18, '.data': 0x44, '.bss': 0x38 },
    inputs: [
      { out: '.text', name: '.text._ZN12u8g2gl_label4tickEm', size: 0x40, file: obj('src/widgets/label/u8g2gl_label.cpp') },
      { out: '.text', name: '*fill*', size: 0x10, file: '' },
      { out: '.text', name: '.text', size: 0x20, file: '/opt/lib/libc.a(x.o)' },
      { out: '.rodata', name: '.rodata.str1.1', size: 0x40, file: obj('src/core/u8g2gl_core.cpp') },
      { out: '.rodata', name: '.rodata._ZTV12u8g2gl_label', size: 0x8, file: obj('src/widgets/label/u8g2gl_label.cpp') },
      { out: '.data', name: '.data._ZL14ui_obj_label_1', size: 0x44, file: obj('test/footprint/generated/smoke/ui_screen_main.cpp') },
      { out: '.bss', name: '.bss.ui_subject_greeting', size: 0x38, file: obj('test/footprint/generated/smoke/ui_subjects.cpp') },
      ...extra,
    ],
  });
  const demangle = (s) => ({
    _ZN12u8g2gl_label4tickEm: 'u8g2gl_label::tick(unsigned long)',
    _ZTV12u8g2gl_label: 'vtable for u8g2gl_label',
    _ZL14ui_obj_label_1: 'ui_obj_label_1',
  })[s] ?? s;
  const layouts = { ui_subject_greeting: { kind: 'string', maxLen: 32, observers: 1 } };

  test('every byte of every counted section is on exactly one line of each kind', () => {
    const r = attributeBuild(build(), demangle, sections, ELEMENTS, layouts);
    const sum = (t) => Object.values(t).reduce((a, x) => a + x, 0);
    assert.equal(sum(r.flash), r.totals.flash);
    assert.equal(sum(r.ram), r.totals.ram);
    assert.equal(r.totals.flash, 0x70 + 0x18 + 0x44);
    assert.equal(r.totals.ram, 0x44 + 0x38);
  });

  test('the merged pool is what its section holds beyond the other inputs, not its listed size', () => {
    const r = attributeBuild(build(), demangle, sections, ELEMENTS, layouts);
    assert.equal(r.flash['unattributed: merged strings and constants'], 0x18 - 0x8);
    assert.equal(r.mergeInputs['runtime core'], 0x40);
  });

  test('puts each part on its line', () => {
    const r = attributeBuild(build(), demangle, sections, ELEMENTS, layouts);
    assert.equal(r.flash['element class: u8g2gl_label'], 0x48);
    assert.equal(r.flash['unattributed: alignment and padding'], 0x10);
    assert.equal(r.flash['unattributed: toolchain and framework'], 0x20);
    assert.equal(r.flash['RAM initial values (.data)'], 0x44);
    assert.equal(r.ram['element objects'], 0x44);
    assert.deepEqual([r.ram['subject observer slots'], r.ram['string storage'], r.ram['other: subject state']], [8, 33, 15]);
  });

  test('a section the map overcounts is an error, never a negative line', () => {
    const over = build([{ out: '.bss', name: '.bss.x', size: 4, file: obj('src/core/u8g2gl_core.cpp') }]);
    assert.throws(() => attributeBuild(over, demangle, sections, ELEMENTS, layouts), /more than the section holds/);
  });

  test('a subject with no declaration is an error', () => {
    assert.throws(() => attributeBuild(build(), demangle, sections, ELEMENTS, {}), /no declaration/);
  });
});

describe('stableStringify', () => {
  test('sorts keys at every depth and ends with a newline', () => {
    assert.equal(stableStringify({ b: 1, a: { d: [{ z: 1, y: 2 }], c: 0 } }),
      '{\n  "a": {\n    "c": 0,\n    "d": [\n      {\n        "y": 2,\n        "z": 1\n      }\n    ]\n  },\n  "b": 1\n}\n');
  });
});
