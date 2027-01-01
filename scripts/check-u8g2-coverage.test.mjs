/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-u8g2-coverage.test.mjs
 * Purpose: Proves check-u8g2-coverage.mjs would notice: a routine U8g2 gains,
 *          one it loses, and an element that is not there.
 * Description: Runs the check's two functions over small made-up headers.
 *              Usage: node --test scripts/check-u8g2-coverage.test.mjs
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COVERAGE, drawingNames, problemsWith } from './check-u8g2-coverage.mjs';

const LISTED = Object.keys(COVERAGE);
const ELEMENTS = [...new Set(Object.values(COVERAGE).flatMap(({ by = '' }) => [...by.matchAll(/<(\w+)/g)].map(([, tag]) => tag)))];

test('reads the routines of both headers under one name', () => {
  const c = 'void u8g2_DrawBox(u8g2_t *u8g2, u8g2_uint_t x);\n#define u8g2_SetDrawColorX 1\nvoid u8g2_SetPowerSave(u8g2_t *u8g2);\n';
  const cpp = '    void drawBox(u8g2_uint_t x) { u8g2_DrawBox(&u8g2, x); }\n    void sendBuffer(void) { }\n';
  assert.deepEqual(drawingNames(c), ['drawBox']);
  assert.deepEqual(drawingNames(cpp), ['drawBox']);
});

test('passes when the list and U8g2 agree', () => {
  assert.deepEqual(problemsWith(LISTED, ELEMENTS), []);
});

test('names a routine U8g2 has gained', () => {
  const found = problemsWith([...LISTED, ...drawingNames('void u8g2_DrawSpiral(u8g2_t *u8g2);')], ELEMENTS);
  assert.equal(found.length, 1);
  assert.match(found[0], /drawSpiral\(\)/);
});

test('names a routine U8g2 has lost', () => {
  assert.match(problemsWith(LISTED.filter((name) => name !== 'drawBox'), ELEMENTS)[0], /drawBox\(\), which U8g2 does not/);
});

test('names an element that has no manifest', () => {
  assert.match(problemsWith(LISTED, ELEMENTS.filter((tag) => tag !== 'u8g2gl_arc'))[0], /<u8g2gl_arc>, which has no manifest/);
});
