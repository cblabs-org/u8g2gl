/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/number-ranges.test.ts
 * Purpose: A number the runtime could not hold is refused, not wrapped: every
 *          framework prop whose setter takes less than `int32_t` declares the
 *          range that fits, and a string subject's `max_len` has one.
 * Description: The first part reads each setter's parameter type from the
 *              class's own header, so a new narrow setter without bounds fails
 *              here. The rest writes values at and past the ends.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STYLE_PROPERTIES } from '../../src/core/schema/globals.js';
import { propBoundsOf } from '../../src/core/schema/widget-manifest.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';
import { problemsOf } from '../helpers/small-project.js';

const SRC = resolve(__dirname, '../../../src');
const HOLDS: Readonly<Record<string, readonly [number, number]>> = {
  int8_t: [-128, 127],
  uint8_t: [0, 255],
  uint16_t: [0, 65535],
  int16_t: [-32768, 32767],
  uint32_t: [0, 4294967295],
};
const registry = frameworkRegistry();

/** Every header of the runtime, as one text per file. */
const headers = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.h'))
  .map((path) => readFileSync(join(SRC, path), 'utf8'));

describe('every number prop fits its setter', () => {
  const props = registry.tags.flatMap((tag) =>
    (registry.get(tag)?.declared.api.props ?? [])
      .filter((prop) => (prop.type === 'int' || prop.type === 'time') && prop.setter !== undefined && prop.setter !== 'set_coords')
      .map((prop) => ({ tag, prop, where: `${tag} ${prop.name}` })),
  );

  it.each(props)('$where', ({ tag, prop }) => {
    // A class's own header first; the style's, for the ten style properties.
    const signature = new RegExp(`void ${prop.setter}\\((\\w+) \\w+\\)`);
    const from = headers.filter((text) => new RegExp(`File: src/.*/(${tag}|u8g2gl_choice|u8g2gl_peak_chart|u8g2gl_range_control|u8g2gl_row_list|u8g2gl_scroll_label|u8g2gl_wrap_label|u8g2gl_shadow_button|u8g2gl_style)\\.h`).test(text));
    // A dial's setter takes its settings together, each as wide as its member. Its
    // two angles are held to 0–360 with an arc's, which says what to write instead.
    if (prop.setter === 'set_dial') {
      if (prop.name.endsWith('_angle')) return;
      const member = headers.map((text) => new RegExp(`^    (\\w+) ${prop.name};`, 'm').exec(text)?.[1]).find((found) => found !== undefined);
      expect(propBoundsOf(prop)).toEqual({ min: HOLDS[member!]![0], max: HOLDS[member!]![1] });
      return;
    }
    // A range's setter takes its three numbers together, each an int32_t.
    const type = prop.setter === 'set_range' ? 'int32_t' : from.map((text) => signature.exec(text)?.[1]).find((found) => found !== undefined);
    expect(type, 'its setter, in the header').toBeDefined();
    if (type === 'int32_t') return;
    const [least, most] = HOLDS[type!]!;
    const { min, max } = propBoundsOf(prop);
    expect(min).toBeGreaterThanOrEqual(least);
    expect(max).toBeLessThanOrEqual(most);
  });

  it('a <style>’s ranges are the u8g2gl_obj props’', () => {
    for (const property of STYLE_PROPERTIES.filter((candidate) => candidate.kind === 'int')) {
      const prop = registry.get('u8g2gl_obj')!.api.props.find((candidate) => candidate.name === property.attribute)!;
      expect(property.range, property.attribute).toEqual(propBoundsOf(prop));
    }
  });
});

describe('a value past an end is refused where it is written', () => {
  const AT = 'x="0" y="0" width="40" height="12"';
  const FONT = 'font="u8g2_font_6x10_tr"';
  const globals = '<fonts><builtin name="u8g2_font_6x10_tr" /></fonts>';

  it.each([
    [`<u8g2gl_gauge name="a" ${AT} arc_width="@" />`, 0, 255],
    [`<u8g2gl_progress_bar name="a" ${AT} animate_duration_ms="@" />`, 0, 65535],
    [`<u8g2gl_button name="a" ${AT} ${FONT} border="@" />`, 0, 255],
    [`<u8g2gl_progress_bar name="a" ${AT} border="@" />`, 0, 255],
    [`<u8g2gl_obj name="a" ${AT} style_border="@" />`, 0, 255],
    [`<u8g2gl_button name="a" ${AT} ${FONT} padding="@" />`, 0, 32767],
    [`<u8g2gl_button name="a" ${AT} ${FONT} style_padding="@" />`, 0, 32767],
    [`<u8g2gl_glyph name="a" ${AT} ${FONT} glyph="@" />`, 0, 65535],
    [`<u8g2gl_clock name="a" ${AT} ${FONT} time="@" />`, 0, 4294967295],
    [`<u8g2gl_label name="a" ${AT} ${FONT} long_mode="scroll" scroll_px_per_sec="@" />`, 0, 255],
  ])('%s', (view, least, most) => {
    const at = (value: number): readonly string[] => problemsOf({ globals, view: view.replace('@', String(value)), schema: '1.1' });
    expect(at(least)).toEqual([]);
    expect(at(most)).toEqual([]);
    for (const value of [least - 1, most + 1]) {
      expect(at(value)).toEqual([expect.stringContaining(`is ${value}, outside its bounds, ${least} to ${most}.`)]);
    }
  });

  it('a clock’s time may still be a constant or arithmetic', () => {
    const view = `<u8g2gl_clock name="a" ${AT} ${FONT} time="#noon + 60" />`;
    expect(problemsOf({ globals: `<consts><int name="noon" value="43200" /></consts>${globals}`, view })).toEqual([]);
  });

  it('a style’s border, padding and radius', () => {
    expect(problemsOf({ globals: '<styles><style name="s" border="256" padding="-1" radius="256" /></styles>' })).toEqual([
      "OUT_OF_BOUNDS: 'border' on <style> 's' is 256, outside its bounds, 0 to 255.",
      "OUT_OF_BOUNDS: 'padding' on <style> 's' is -1, outside its bounds, 0 to 32767.",
      "OUT_OF_BOUNDS: 'radius' on <style> 's' is 256, outside its bounds, 0 to 255.",
    ]);
  });

  it('a string subject’s max_len, which the runtime counts with its terminator in 16 bits', () => {
    const at = (value: number): readonly string[] =>
      problemsOf({ globals: `<subjects><string name="s" max_len="${value}" /></subjects>` });
    expect(at(1)).toEqual([]);
    expect(at(65534)).toEqual([]);
    expect(at(0)).toEqual([`OUT_OF_BOUNDS: max_len="0" on subject 's' must be from 1 to 65534.`]);
    expect(at(65535)).toEqual([`OUT_OF_BOUNDS: max_len="65535" on subject 's' must be from 1 to 65534.`]);
  });
});
