/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/schema/schema-version.test.ts
 * Purpose: Pins the accepted-before sets the validator derives from the
 *          accepted schema versions, so deriving them changes nothing a
 *          project sees, and a later schema bump that accepts another version
 *          is placed correctly without anyone remembering to list it.
 * Description: The four "since" versions the validator uses, each against the
 *              set it was written as before it was derived, plus the numeric
 *              ordering that a string comparison would get wrong.
 */

import { describe, expect, it } from 'vitest';
import { ACCEPTED_SCHEMA_VERSIONS, CURRENT_SCHEMA_VERSION, acceptedSchemasBefore } from '../../src/core/schema/schema-version.js';

describe('acceptedSchemasBefore', () => {
  it.each([
    ['0.5', ['0.4']],
    ['0.6', ['0.4', '0.5']],
    ['0.7', ['0.4', '0.5', '0.6']],
  ])('before %s is %j, as the validator listed it by hand', (since, expected) => {
    expect([...acceptedSchemasBefore(since)]).toEqual(expected);
  });

  it('compares minors as numbers, so nothing accepted is before 0.4 and everything is before 0.10', () => {
    expect([...acceptedSchemasBefore('0.4')]).toEqual([]);
    expect([...acceptedSchemasBefore('0.10')]).toEqual([...ACCEPTED_SCHEMA_VERSIONS]);
  });

  it('never counts the current version as older than itself', () => {
    expect(acceptedSchemasBefore(CURRENT_SCHEMA_VERSION).has(CURRENT_SCHEMA_VERSION)).toBe(false);
  });

  it('refuses a since that is not a schema version', () => {
    expect(() => acceptedSchemasBefore('0.07')).toThrow(/not a schema version/);
  });
});
