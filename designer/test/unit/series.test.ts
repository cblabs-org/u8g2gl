/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/series.test.ts
 * Purpose: A series (design_spec §8.1) in the designer's pure modules: readings
 *          typed, pasted and made; what the generated sets give one; how a
 *          set's file holds them; declaring one from a binding; and the schema
 *          number that writing one needs.
 * Description: The CLI's `series-project` fixture where a project is needed.
 */

import { expect, test } from '@playwright/test';
import { applyEdits } from '@u8g2gl/core/cst/index.js';
import { checkSampleSet, serialiseSampleSet } from '@u8g2gl/core/samples/sample-set.js';
import type { SampleShape, SampleSubject } from '@u8g2gl/core/samples/sample-shape.js';
import { SERIES_READINGS } from '@u8g2gl/core/schema/globals.js';
import { frameworkRegistry } from '../../../cli/test/helpers/manifest-registry';
import { schemaRaise } from '../../src/editing/schema-raise';
import { checkDeclaration, declarableTypes, SERIES_SEED, seriesCostText, withSubject } from '../../src/panel/declare-subject';
import { conventionalSets, generateSampleSet } from '../../src/samples/generated-sets';
import { parseReadings, readingsText, SERIES_SHAPES, shapeReadings, usualRange } from '../../src/samples/series-readings';

/** One series, as a set sees it. */
const series = (name: string, type: keyof typeof SERIES_READINGS, length: number): SampleSubject => ({
  name,
  type: 'series',
  initial: undefined,
  maxLen: undefined,
  values: undefined,
  fonts: [],
  series: { ...SERIES_READINGS[type], length },
});
const SHAPE: SampleShape = {
  subjects: [series('outside', 'int16', 96), series('sound', 'uint8', 16)],
  collections: [],
  screenFiles: new Set(),
  elements: new Map(),
};

test('readings are read from a list, a spreadsheet column, a CSV line and JSON alike', () => {
  for (const text of ['201, 204, gap, -215', '201\n204\ngap\n-215\n', '201\t204\t-\t-215', '201;204;NaN;-215', '[201, 204, null, -215]', '  201 204 gap -215 ']) {
    expect(parseReadings(text), text).toEqual({ ok: true, readings: [201, 204, null, -215] });
  }
  expect(parseReadings('')).toEqual({ ok: true, readings: [] });
  expect(parseReadings('201, warm')).toEqual({ ok: false, reason: "'warm' is not a number. Write gap for a missing reading." });
  // A number no series holds is kept, for the set's check to say what is wrong with it.
  expect(parseReadings('21.5')).toEqual({ ok: true, readings: [21.5] });
});

test('readings written as text are read back the same', () => {
  const readings = [201, null, -5, 0];
  expect(readingsText(readings)).toBe('201, gap, -5, 0');
  expect(parseReadings(readingsText(readings))).toEqual({ ok: true, readings });
});

test('every shape fills the length with whole numbers that stay within its ends and reach the top', () => {
  for (const { id } of SERIES_SHAPES) {
    const readings = shapeReadings(id, 96, -40, 60, () => 0.99);
    expect(readings, id).toHaveLength(96);
    expect(readings.every((reading) => Number.isInteger(reading) && reading >= -40 && reading <= 60), id).toBe(true);
    expect(Math.max(...readings), id).toBe(60);
    // The ends either way round are the same range.
    expect(shapeReadings(id, 96, 60, -40, () => 0.99), id).toEqual(readings);
  }
  expect(shapeReadings('ramp', 5, 0, 100)).toEqual([0, 25, 50, 75, 100]);
  expect(shapeReadings('spikes', 6, 1, 9)).toEqual([1, 1, 1, 1, 9, 1]);
});

test('a shape is offered between the readings there are, or 0 and 100', () => {
  expect(usualRange([5, null, -3])).toEqual([-3, 5]);
  expect(usualRange([])).toEqual([0, 100]);
  expect(usualRange([7, 7])).toEqual([0, 100]);
});

test('the conventional sets give a wave, no readings, and every reading from end to end; each checks clean', () => {
  const { sets } = conventionalSets(SHAPE, () => undefined);
  const values = (name: string): Record<string, unknown> => sets.get(name)!.values;
  expect(values('typical').outside).toEqual(shapeReadings('wave', 96, 0, 100));
  expect(values('empty')).toEqual({ outside: [], sound: [] });
  expect((values('worst-case').outside as number[]).slice(0, 3)).toEqual([-32767, 32767, -32767]);
  expect(values('worst-case').sound).toHaveLength(16);
  for (const [name, document] of sets) {
    expect(checkSampleSet(`samples/${name}.json`, serialiseSampleSet(document), SHAPE).problems, name).toEqual([]);
  }
  expect(generateSampleSet('one', SHAPE, () => undefined).document.values).toEqual({});
});

test('a set’s file holds a series’s readings on one line, and no other text is touched', () => {
  const document = { u8g2gl_samples: 1, values: { outside: [201, null, -5], empty: [], note: '[\n  1\n]' }, rows: { s: { list: [{ cells: ['1', '2'] }] } } };
  const text = serialiseSampleSet(document);
  expect(text).toContain('    "outside": [201, null, -5],\n');
  expect(text).toMatch(/\n +"1",\n +"2"\n/);
  expect(JSON.parse(text)).toEqual(document);
});

test('a binding that takes a series declares one with its type and length, and says its RAM', () => {
  expect(declarableTypes(['series'])).toEqual(['series']);
  expect(SERIES_SEED).toEqual({ readingType: 'int16', length: '64' });
  expect(seriesCostText('int16', '64')).toBe('128 bytes of RAM: 64 readings of 2 bytes');
  expect(seriesCostText('uint8', '16')).toBe('16 bytes of RAM: 16 readings of 1 byte');
  const declare = (length: string): ReturnType<typeof checkDeclaration> =>
    checkDeclaration({ name: 'outside', type: 'series', maxLen: '', readingType: 'int16', length }, ['series'], new Map());
  for (const length of ['1', '16384', '', 'many']) {
    expect(declare(length), length).toEqual({ ok: false, reason: 'length must be a whole number of readings from 2 to 16383.' });
  }
  const check = declare('96');
  expect(check.ok && withSubject(undefined, check)).toContain('<series name="outside" type="int16" length="96" />');
});

test('writing a series, or a widget’s binding to one, makes the project a 1.2 one; the word elsewhere does not', () => {
  const manifests = frameworkRegistry();
  const project = (schema: string): string => `<u8g2gl schema="${schema}" name="p" version="1.0.0">\n</u8g2gl>\n`;
  const after = (file: string, text: string, added: string): string => {
    const at = text.indexOf('</');
    return applyEdits(project('1.1'), schemaRaise(file, text, [{ start: at, end: at, text: added }], project('1.1'), manifests));
  };
  const declaration = '<series name="a" type="int8" length="8" />';
  expect(after('globals.xml', '<globals><subjects></subjects></globals>', declaration)).toBe(project('1.2'));
  expect(after('widgets/wd_t/wd_t.xml', '<widget name="wd_t"><api></api></widget>', '<bind name="bind_r" type="series" />')).toBe(project('1.2'));
  expect(after('globals.xml', '<globals><subjects></subjects></globals>', '<int name="series" />')).toBe(project('1.1'));
  // A project's own widget may be called what a tag of globals.xml is.
  expect(after('screens/screen_a.xml', '<screen name="a"><view></view></screen>', declaration)).toBe(project('1.1'));
});
