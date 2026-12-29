/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/schema/schema-version.test.ts
 * Purpose: Holds schemaStanding() to the promise of 1.x (a project keeps
 *          validating with every later 1.x), and schemaMigration() to what it
 *          is for: a project on a version this CLI once accepted is told what
 *          to change, and the current version and an unknown one are not.
 * Description: The standing is asked with made-up current versions, since no
 *              later minor exists yet. Then each superseded version, and that
 *              a longer-superseded one is told everything a later one is.
 */

import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, schemaMigration, schemaStanding } from '../../src/core/schema/schema-version.js';

describe('schemaStanding', () => {
  it.each([
    // declared, current major, current minor, standing
    ['1.0', 1, 0, 'accepted'],
    ['1.0', 1, 1, 'accepted'],
    ['1.2', 1, 10, 'accepted'],
    ['1.10', 1, 2, 'newer'],
    ['1.1', 1, 0, 'newer'],
    ['2.0', 1, 9, 'newer'],
    ['0.7', 1, 0, 'superseded'],
    ['0.3', 1, 4, 'superseded'],
    ['0.8', 1, 0, 'unknown'],
    ['0.99', 1, 0, 'unknown'],
    ['1.0', 2, 0, 'unknown'],
    ['', 1, 0, 'unknown'],
    ['1', 1, 0, 'unknown'],
    ['1.0.0', 1, 0, 'unknown'],
    ['later', 1, 0, 'unknown'],
    // Under major 0 a lower minor is not the same vocabulary.
    ['0.7', 0, 7, 'accepted'],
    ['0.6', 0, 7, 'superseded'],
  ] as const)("a project on '%s', where the current schema is %i.%i, is %s", (declared, major, minor, standing) => {
    expect(schemaStanding(declared, { major, minor })).toBe(standing);
  });

  it('accepts the version init writes', () => {
    expect(schemaStanding(CURRENT_SCHEMA_VERSION)).toBe('accepted');
  });
});

describe('schemaMigration', () => {
  it.each(['0.3', '0.4', '0.5', '0.6', '0.7'])('lists what a %s project must change', (version) => {
    expect(schemaMigration(version)?.length).toBeGreaterThan(0);
  });

  it.each([
    ['0.3', '0.4'],
    ['0.6', '0.7'],
  ])('tells a %s project everything a %s one is told, and more', (longer, later) => {
    const older = schemaMigration(longer) ?? [];
    const newer = schemaMigration(later) ?? [];
    expect(older).toEqual(expect.arrayContaining([...newer]));
    expect(older.length).toBeGreaterThan(newer.length);
  });

  it.each([CURRENT_SCHEMA_VERSION, '0.9', '1.1', ''])("has nothing for '%s'", (version) => {
    expect(schemaMigration(version)).toBeUndefined();
  });
});
