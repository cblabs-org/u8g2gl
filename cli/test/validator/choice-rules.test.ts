/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/choice-rules.test.ts
 * Purpose: An element that chooses one of several things (its manifest's
 *          <choice>) has things to choose from, a starting value among them,
 *          and a subject when it needs one; and its options are read back as
 *          they were written.
 * Description: Through the whole validator, over the shared project shell.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { joinOptions, OPTION_MAX_BYTES, splitOptions } from '../../src/core/schema/choice-options.js';
import { problemsOf } from '../helpers/small-project.js';

const FONT = 'u8g2_font_6x10_tr';
const globals =
  '<subjects><int name="level" value="0" /><bool name="on" /><enum name="fan" values="Auto,Low,High" /></subjects>' +
  `<fonts><builtin name="${FONT}" /></fonts>`;
const check = (view: string, widgets: readonly string[] = []): readonly string[] => problemsOf({ globals, view, widgets, schema: '1.1' });
const element = (tag: string, rest: string): string => `<${tag} name="c" x="0" y="0" width="100" height="24" font="${FONT}" ${rest} />`;
const radio = (rest: string): string => element('u8g2gl_radio', `text="R" ${rest}`);
const selector = (rest: string): string => element('u8g2gl_selector', rest);
const list = (rest: string): string => element('u8g2gl_list', rest);

describe('the text that holds the options', () => {
  it.each([
    ['', []],
    ['Off', ['Off']],
    ['Off|Low|High', ['Off', 'Low', 'High']],
    ['|a|', ['', 'a', '']],
    ['3\\|4|b', ['3|4', 'b']],
    ['a\\\\|b', ['a\\', 'b']],
    ['a\\nb', ['a\\nb']],
    ['end\\', ['end\\']],
    ['°C|µ', ['°C', 'µ']],
  ])('splits %j', (text, options) => {
    expect(splitOptions(text)).toEqual(options);
  });

  it('writes options it reads back', () => {
    for (const options of [['a|b', 'c\\'], ['\\|', '|'], ['', ''], ['one'], []]) {
      expect(splitOptions(joinOptions(options))).toEqual(options);
    }
  });

  it('allows as many bytes as the runtime draws', () => {
    const header = readFileSync(resolve(__dirname, '../../../src/core/u8g2gl_options.h'), 'utf-8');
    expect(Number(/U8G2GL_OPTION_TEXT_SIZE = (\d+)|U8G2GL_OPTION_TEXT_SIZE (\d+)/.exec(header)?.[1])).toBe(OPTION_MAX_BYTES + 1);
  });
});

describe('a radio button', () => {
  it('accepts a number or an enum value’s name, bound', () => {
    expect(check(radio('value="7" bind_value="level"'))).toEqual([]);
    expect(check(radio('value="High" bind_value="fan"'))).toEqual([]);
    expect(check(radio('value="2" bind_value="fan"'))).toEqual([]);
  });

  it('is warned of when nothing is bound, as it can never be on', () => {
    expect(check(radio('value="1"'))).toEqual([expect.stringMatching(/^CHOICE_UNBOUND: .*can never be the chosen one/)]);
  });

  it('refuses a name or a number its enum subject does not have', () => {
    expect(check(radio('value="Off" bind_value="fan"'))).toEqual([expect.stringMatching(/^INVALID_ENUM_VALUE: .*Auto, Low, High/)]);
    expect(check(radio('value="3" bind_value="fan"'))).toEqual([expect.stringMatching(/^OUT_OF_BOUNDS: .*has 3 values, 0 to 2/)]);
  });

  it('refuses a name when the subject is not an enum', () => {
    expect(check(radio('value="Low" bind_value="level"'))).toEqual([expect.stringMatching(/^TYPE_MISMATCH: /)]);
  });
});

describe.each([['u8g2gl_selector', selector], ['u8g2gl_list', list]] as const)('the options of a %s', (_, make) => {
  it('accepts written ones, and an enum subject’s names in their place', () => {
    expect(check(make('options="A|B" value="1" bind_value="level"'))).toEqual([]);
    expect(check(make('bind_value="fan"'))).toEqual([]);
    expect(check(make('options="Automatic|Slow|Fast" bind_value="fan"'))).toEqual([]);
  });

  it('warns when there are none', () => {
    expect(check(make(''))).toEqual([expect.stringMatching(/^CHOICE_OPTIONS: .*nothing to choose from/)]);
    expect(check(make('bind_value="level"'))).toHaveLength(1);
  });

  it('counts them against the enum’s values', () => {
    expect(check(make('options="A|B|C|D" bind_value="fan"'))).toEqual([expect.stringContaining('The last ones stand for nothing.')]);
    expect(check(make('options="A|B" bind_value="fan"'))).toEqual([expect.stringContaining('The last ones cannot be chosen.')]);
  });

  it('refuses one the runtime would cut, by its bytes', () => {
    expect(check(make(`options="A|${'x'.repeat(OPTION_MAX_BYTES)}"`)).join()).not.toContain('CHOICE_OPTIONS');
    expect(check(make(`options="A|${'x'.repeat(OPTION_MAX_BYTES - 1)}°"`))).toEqual([
      expect.stringMatching(/^CHOICE_OPTIONS: .*longer than 63 bytes/),
    ]);
  });

  it('refuses a starting value past the last', () => {
    expect(check(make('options="A|B" value="2"'))).toEqual([expect.stringMatching(/^OUT_OF_BOUNDS: .*is 2, but it has 2 options, counted from 0/)]);
  });
});

describe('a list the sketch fills', () => {
  it('accepts rows alone', () => {
    expect(check(list('rows="8" max_len="16"'))).toEqual([]);
  });

  it('refuses rows and options together', () => {
    expect(check(list('rows="8" options="A|B"'))).toEqual([expect.stringMatching(/^CHOICE_OPTIONS: .*has both options and rows/)]);
  });

  it('refuses a starting value past its rows', () => {
    expect(check(list('rows="8" value="8"'))).toEqual([expect.stringMatching(/^OUT_OF_BOUNDS: .*it has 8 rows/)]);
  });

  it('refuses rows on a widget extending it, which takes written options', () => {
    const widget = '<widget name="wd_menu" extends="u8g2gl_list"><api /></widget>';
    const menu = (rest: string): readonly string[] => check(element('wd_menu', rest), [widget]);
    expect(menu('options="A|B"')).toEqual([]);
    expect(menu('rows="8"')).toEqual([expect.stringMatching(/^CHOICE_OPTIONS: .*rows are not inherited/)]);
  });
});

describe('the widest option of a selector has room', () => {
  const sized = (tag: string, width: number, rest: string): readonly string[] =>
    check(`<${tag} name="c" x="0" y="0" width="${width}" height="24" font="${FONT}" ${rest} />`);

  it('warns when it cannot fit beside its arrows', () => {
    // Nine characters of 6 pixels, and 8 for the arrows.
    expect(sized('u8g2gl_selector', 62, 'options="Off|Automatic|Low"')).toEqual([]);
    expect(sized('u8g2gl_selector', 61, 'options="Off|Automatic|Low"')).toEqual([
      `OPTION_TOO_WIDE: <u8g2gl_selector> 'c' is 61 pixels wide, but 'Automatic' and the arrows beside it need at least 62 in ${FONT}. Make it wider, shorten the option, or use a narrower font.`,
    ]);
  });

  it('measures an enum subject’s names, and counts characters, not bytes', () => {
    expect(sized('u8g2gl_selector', 31, 'bind_value="fan"')).toEqual([expect.stringMatching(/^OPTION_TOO_WIDE: .*'Auto'.* at least 32 /)]);
    expect(sized('u8g2gl_selector', 26, 'options="20°|22°"')).toEqual([]);
  });

  it('says nothing of one option alone, a width a subject sets, or a list', () => {
    expect(sized('u8g2gl_selector', 20, 'options="Automatic"')).toEqual([]);
    expect(sized('u8g2gl_selector', 20, 'options="Automatic|Low" bind_width="level"')).toEqual([]);
    expect(sized('u8g2gl_list', 20, 'options="Automatic|Low"')).toEqual([]);
  });

  it('takes the font from a style, and holds a widget that extends the selector to it', () => {
    const styled = `<u8g2gl_selector name="c" x="0" y="0" width="61" height="12" style="small" options="Automatic|Low" />`;
    const project = { globals: globals + `<styles><style name="small" font="${FONT}" /></styles>`, view: styled, widgets: [], schema: '1.1' };
    expect(problemsOf(project)).toEqual([expect.stringMatching(/^OPTION_TOO_WIDE: /)]);
    const widget = '<widget name="mode" extends="u8g2gl_selector"><api></api></widget>';
    const view = `<mode name="c" x="0" y="0" width="61" height="12" font="${FONT}" options="Automatic|Low" />`;
    expect(check(view, [widget])).toEqual([expect.stringMatching(/^OPTION_TOO_WIDE: /)]);
  });
});
