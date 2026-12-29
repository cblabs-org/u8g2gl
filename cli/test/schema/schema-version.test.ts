/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/schema/schema-version.test.ts
 * Purpose: Holds schemaMigration() to what it is for: a project on a version
 *          this CLI once accepted is told what to change, and the current
 *          version and an unknown one are not.
 * Description: Each superseded version, and that a longer-superseded one is
 *              told everything a later one is.
 */

import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, schemaMigration } from '../../src/core/schema/schema-version.js';

describe('schemaMigration', () => {
  it.each(['0.3', '0.4', '0.5', '0.6'])('lists what a %s project must change', (version) => {
    expect(schemaMigration(version)?.length).toBeGreaterThan(0);
  });

  it('tells a 0.3 project everything a 0.4 one is told, and more', () => {
    const older = schemaMigration('0.3') ?? [];
    const newer = schemaMigration('0.4') ?? [];
    expect(older).toEqual(expect.arrayContaining([...newer]));
    expect(older.length).toBeGreaterThan(newer.length);
  });

  it.each([CURRENT_SCHEMA_VERSION, '0.9', '1.0', ''])("has nothing for '%s'", (version) => {
    expect(schemaMigration(version)).toBeUndefined();
  });
});
