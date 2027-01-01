/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: cli/test/schema/points.test.ts
 * Purpose: How a shape's corner list is read, refused and written back, and
 *          what a project with one in it reports: each mistake once, at the
 *          attribute, in words that say how to put it right.
 */

import { describe, expect, it } from 'vitest';
import { cornersOf, MAX_CORNERS, pointsProblem, rewritePoints, writePoints } from '../../src/core/schema/points.js';

const many = (count: number): string => Array.from({ length: count }, (_, i) => `${i},${i % 7}`).join(' ');

describe('a corner list', () => {
  it.each(['0,0 20,5 8,30', '0 0 20 5 8 30', ' 0,0\n  20 , 5\t8,30 ', '0,0,20,5,8,30'])('reads %j', (text) => {
    expect(pointsProblem(text)).toBeUndefined();
    expect(cornersOf(text)).toEqual([{ x: 0, y: 0 }, { x: 20, y: 5 }, { x: 8, y: 30 }]);
  });

  it('takes signs, and writes no minus zero', () => {
    expect(writePoints(cornersOf('-3,+4 -0,2 5,5') ?? [])).toBe('-3,4 0,2 5,5');
  });

  it.each([
    ['0,0 20,5', 'has 2 corners, and a shape needs at least 3'],
    ['4,4', 'has 1 corner, and'],
    ['', 'has 0 corners, and'],
    ['0,0 20,5 8', 'has 5 numbers, so its last corner has an x and no y'],
    ['0,0 20,5.5 8,30', 'has 5.5, which is not a whole pixel'],
    ['0,0 #w,5 8,30', "has '#w', which is not a number"],
    ['0,0 ,,20,5 8,30', 'has a comma with no number beside it'],
    ['0,0 40000,5 8,30', 'has 40000, outside what a coordinate holds (-32768 to 32767)'],
    [many(MAX_CORNERS + 1), 'has 65 corners, and a shape can have at most 64'],
  ])('refuses %j', (text, problem) => {
    expect(pointsProblem(text)).toContain(problem);
    expect(cornersOf(text)).toBeUndefined();
  });

  it('takes the most corners there can be', () => {
    expect(cornersOf(many(MAX_CORNERS))).toHaveLength(64);
  });

  it('keeps the spacing while the count stays, and joins lines', () => {
    const corners = [{ x: 1, y: -2 }, { x: 3, y: 4 }, { x: 5, y: 6 }];
    expect(rewritePoints('0 0   20, 5 8,30', corners)).toBe('1 -2   3, 4 5,6');
    expect(rewritePoints('0,0\n    20,5\r\n    8,30', corners)).toBe('1,-2 3,4 5,6');
    expect(rewritePoints('0 0 20 5 8 30 9 9', corners)).toBe('1,-2 3,4 5,6');
  });
});
