/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/test/allow-list.test.ts
 * Purpose: The list and what it decides: how it is written, that a mistake in
 *          it refuses everyone, and that only a verified, listed address passes.
 */

import { expect, it } from 'vitest';
import { readList, whyRefused } from '../src/allow-list.js';

const LIST = readList(' Ann@Example.com\r\nbob@example.com, carol+u8g2@mail.example.com\n\n');

it('reads addresses by line or comma, trimmed and in lower case', () => {
  expect(LIST).toEqual({ addresses: new Set(['ann@example.com', 'bob@example.com', 'carol+u8g2@mail.example.com']) });
});

it.each<[string, string | undefined, unknown]>([
  ['no setting', undefined, { fault: 'missing' }],
  ['nothing in it', '', { fault: 'empty' }],
  ['only space and separators', ' \n , \n', { fault: 'empty' }],
  ['a name for an address', 'ann@example.com\nbob', { fault: 'malformed', entry: 2 }],
  ['a wildcard', '*@example.com, *', { fault: 'malformed', entry: 2 }],
  ['a whole domain', '@example.com', { fault: 'malformed', entry: 1 }],
  ['spaces between addresses', 'ann@example.com bob@example.com', { fault: 'malformed', entry: 1 }],
  ['JSON', '["ann@example.com"]', { fault: 'malformed', entry: 1 }],
  ['another alphabet’s letters', '\u212Aate@example.com', { fault: 'malformed', entry: 1 }],
])('refuses everyone for a bad list: %s', (_name, text, expected) => {
  const list = readList(text);
  expect(list).toEqual(expected);
  expect(whyRefused(list, 'ann@example.com', true)).toBe('bad-list');
});

it.each<[string, unknown, unknown, string | undefined]>([
  ['listed', 'ann@example.com', true, undefined],
  ['listed, in other capitals and with space', ' ANN@example.COM ', true, undefined],
  ['not listed', 'eve@example.com', true, 'not-listed'],
  ['the start of a listed one', 'ann@example.co', true, 'not-listed'],
  ['listed but for a letter that lower-cases to it', 'bo\u212A@example.com', true, 'not-listed'],
  ['listed, not verified', 'ann@example.com', false, 'unverified-address'],
  ['listed, verified unsaid', 'ann@example.com', undefined, 'unverified-address'],
  ['listed, verified as text', 'ann@example.com', 'true', 'unverified-address'],
  ['missing', undefined, true, 'no-address'],
  ['null', null, true, 'no-address'],
  ['empty', '', true, 'no-address'],
  ['a list of addresses', ['ann@example.com'], true, 'no-address'],
])('an address %s', (_name, email, verified, reason) => {
  expect(whyRefused(LIST, email, verified)).toBe(reason);
});
