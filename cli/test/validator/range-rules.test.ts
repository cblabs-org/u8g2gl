/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/range-rules.test.ts
 * Purpose: An element with a range (its manifest's <range>) has one that means
 *          something, and the number it writes has a format the runtime
 *          understands and room for its widest value.
 * Description: Through the whole validator, over the shared project shell.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatNumber, numberFormatProblem } from '../../src/core/schema/number-format.js';
import { problemsOf } from '../helpers/small-project.js';

const RUNTIME_TEST = resolve(__dirname, '../../../test/test_range_controls.cpp');
const FONT = 'u8g2_font_6x10_tr';
const globals = `<fonts><builtin name="${FONT}" /></fonts>`;
const check = (view: string, widgets: readonly string[] = []): readonly string[] => problemsOf({ globals, view, widgets, schema: '1.1' });
const slider = (rest: string): string => `<u8g2gl_slider name="s" x="0" y="0" width="60" height="8" ${rest} />`;
const stepper = (rest: string, width = 128): string =>
  `<u8g2gl_spinbox name="n" x="0" y="0" width="${width}" height="12" font="${FONT}" ${rest} />`;

describe('a range has a lowest value below its highest', () => {
  it('accepts one, negative numbers and an expression included', () => {
    expect(check(slider(''))).toEqual([]);
    expect(check(slider('min_value="-40" max_value="-10" value="-20"'))).toEqual([]);
    expect(check(slider('min_value="2 * 5" max_value="11"'))).toEqual([]);
  });

  it('refuses any other, at the end that was written, counting the default of one that was not', () => {
    expect(check(slider('min_value="10" max_value="10"'))).toEqual([
      "OUT_OF_BOUNDS: <u8g2gl_slider> 's' has min_value 10 and max_value 10, so there is nothing between them. Make max_value the higher of the two.",
    ]);
    expect(check(slider('min_value="100"'))).toEqual([expect.stringContaining('has min_value 100 and max_value 100')]);
    expect(check(slider('max_value="-1"'))).toEqual([expect.stringContaining('has min_value 0 and max_value -1')]);
  });

  it('refuses a step below 1', () => {
    expect(check(slider('step="0"'))).toEqual([expect.stringMatching(/^OUT_OF_BOUNDS: 'step' .* is 0/)]);
  });
});

describe('elements that show a value in a range', () => {
  const gauge = (rest: string): string => `<u8g2gl_gauge name="g" x="0" y="0" width="32" height="32" ${rest} />`;
  const bar = (rest: string): string => `<u8g2gl_progress_bar name="b" x="0" y="0" width="60" height="8" ${rest} />`;

  it('a gauge and a bar take one, and a value inside it', () => {
    expect(check(gauge('min_value="-20" max_value="50" value="-5"'))).toEqual([]);
    expect(check(bar('min_value="-20" max_value="50" value="-5"'))).toEqual([]);
    expect(check(bar('max_value="5000" value="4000"'))).toEqual([]);
  });

  it('a bar with none is still a percentage', () => {
    expect(check(bar('value="100"'))).toEqual([]);
    expect(check(bar('value="101"'))).toEqual(["OUT_OF_BOUNDS: 'value' on <u8g2gl_progress_bar> 'b' is 101, outside its range, 0 to 100."]);
    expect(check(bar('value="-1"'))).toEqual([expect.stringContaining('is -1, outside its range, 0 to 100.')]);
  });

  it('a bar’s ends need schema 1.1, and a gauge does', () => {
    const old = (view: string): readonly string[] => problemsOf({ globals, view, schema: '1.0' });
    expect(old(bar('value="50"'))).toEqual([]);
    expect(old(bar('max_value="10"'))).toEqual([expect.stringContaining('NEWER_SCHEMA_REQUIRED')]);
    expect(old(gauge(''))).toEqual([expect.stringContaining('NEWER_SCHEMA_REQUIRED')]);
  });

  it('holds a gauge’s angles to a turn, and lets its sizes follow the dial', () => {
    expect(check(gauge('start_angle="0" end_angle="360" arc_width="0" gauge_style="arc"'))).toEqual([]);
    expect(check(gauge('end_angle="-90"'))).toEqual([expect.stringContaining('Use 270, the same direction.')]);
    expect(check(gauge('gauge_style="ring"'))).toHaveLength(1);
  });
});

describe('a starting value is inside the range', () => {
  it('refuses one that is not, at the value', () => {
    expect(check(slider('max_value="10" value="11"'))).toEqual([
      "OUT_OF_BOUNDS: 'value' on <u8g2gl_slider> 's' is 11, outside its range, 0 to 10.",
    ]);
  });

  it('accepts either end, and one left out though its default is outside', () => {
    expect(check(slider('max_value="10" value="10"'))).toEqual([]);
    expect(check(slider('min_value="50" value="50"'))).toEqual([]);
    expect(check(slider('min_value="50"'))).toEqual([]);
  });
});

describe('a number format', () => {
  it.each(['%d', '%i V', '%+d', '%05d', '%+05d%%', '100%% of %3d'])('takes %j', (format) => {
    expect(numberFormatProblem(format)).toBeUndefined();
    expect(check(stepper(`format="${format}"`))).toEqual([]);
  });

  it.each([
    ['Volume', 'has no %d'],
    ['%d%%d %d', 'has 2 numbers (%d, %d)'],
    ['%s', "has '%s', which is not understood"],
    ['%.1f', "has '%.1f'"],
    ['%-4d', "has '%-4d'"],
    ['%ld', "has '%l'"],
    ['%d%', "has '%'"],
  ])('refuses %j', (format, reason) => {
    expect(check(stepper(`format="${format}"`))).toEqual([expect.stringContaining(reason)]);
    expect(check(stepper(`format="${format}"`))[0]).toMatch(/^FORMAT_MISMATCH: 'format' on <u8g2gl_spinbox> 'n' /);
  });

  // The runtime's own cases, from its test, so the two writers cannot part.
  const cases = [...readFileSync(RUNTIME_TEST, 'utf8').matchAll(/\{"(%[^"]*)", (\d), (-?\w+), "([^"]*)"\}/g)].map(
    ([, format = '', decimals = '', value = '', text = '']) => ({
      format,
      decimals: Number(decimals),
      value: Number({ INT32_MIN: -(2 ** 31), INT32_MAX: 2 ** 31 - 1 }[value] ?? value),
      text,
    }),
  );

  it('finds the runtime’s cases', () => expect(cases.length).toBeGreaterThan(10));

  it.each(cases)('$format with $decimals decimals writes $value as $text', ({ format, decimals, value, text }) => {
    expect(numberFormatProblem(format)).toBeUndefined();
    expect(formatNumber(format, decimals, value)).toBe(text);
  });
});

describe('decimals', () => {
  it('are 0 to 9', () => {
    expect(check(stepper('decimals="9"'))).toEqual([]);
    expect(check(stepper('decimals="10"'))[0]).toContain('is 10, outside its bounds, 0 to 9.');
  });
});

describe('the widest number has room', () => {
  it('warns when it cannot fit beside its arrows, whichever end is wider', () => {
    // Six characters of 6 pixels, and 8 for the arrows.
    expect(check(stepper('min_value="-1000" decimals="1"', 44))).toEqual([]);
    expect(check(stepper('min_value="-1000" decimals="1"', 43))).toEqual([
      `NUMBER_TOO_WIDE: <u8g2gl_spinbox> 'n' is 43 pixels wide, but '-100.0' and its two arrows need at least 44 in ${FONT}. Make it wider, or use a narrower font.`,
    ]);
    expect(check(stepper('format="%d km/h"', 40))).toEqual([expect.stringContaining("'100 km/h'")]);
  });

  it('says nothing of an element that writes no number', () => {
    expect(check('<u8g2gl_slider name="s" x="0" y="0" width="9" height="8" max_value="100000" />')).toEqual([]);
  });
});

describe('a widget of the author’s own', () => {
  it('that extends the slider keeps its range, and one that takes a name for itself is not judged by it', () => {
    const view = '<dial name="d" x="0" y="0" width="60" height="8" min_value="100" />';
    const widget = (api: string): string => `<widget name="dial" extends="u8g2gl_slider"><api>${api}</api></widget>`;
    expect(check(view, [widget('')])).toEqual([expect.stringContaining('has min_value 100 and max_value 100')]);
    const own = '<prop name="min_value" type="int" setter="set_least" default="0" />';
    expect(check(view, [widget(own)])).toEqual([]);
  });

  it('may not declare a <range>', () => {
    const widget = '<widget name="dial" extends="u8g2gl_obj"><api><range setter="set_range" min="a" max="b" /></api></widget>';
    expect(check('', [widget]).length).toBeGreaterThan(0);
  });
});
