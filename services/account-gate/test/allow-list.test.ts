/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/test/allow-list.test.ts
 * Purpose: The list and what it decides: how it is written, that a mistake in
 *          it refuses everyone, and that only a listed person passes: by
 *          a verified address, or by GitHub account ID when signing in with GitHub.
 */

import { expect, it } from 'vitest';
import { readList, whyRefused } from '../src/allow-list.js';

const LIST = readList(' Ann@Example.com\r\nbob@example.com, carol+u8g2@mail.example.com\n github:1001 \n\n');

it('reads addresses and GitHub IDs by line or comma, trimmed, the addresses in lower case', () => {
  expect(LIST).toEqual({ addresses: new Set(['ann@example.com', 'bob@example.com', 'carol+u8g2@mail.example.com']), githubIds: new Set(['1001']) });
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
  ['a GitHub handle', 'ann@example.com, github:ann', { fault: 'malformed', entry: 2 }],
  ['a GitHub ID of nothing', 'github:', { fault: 'malformed', entry: 1 }],
  ['a GitHub ID of 0', 'github:0', { fault: 'malformed', entry: 1 }],
  ['a GitHub ID that begins with 0', 'github:01001', { fault: 'malformed', entry: 1 }],
  ['a negative GitHub ID', 'github:-1001', { fault: 'malformed', entry: 1 }],
  ['a GitHub ID with a point', 'github:1001.0', { fault: 'malformed', entry: 1 }],
  ['a GitHub ID in hexadecimal', 'github:0x3e9', { fault: 'malformed', entry: 1 }],
  ['a GitHub ID in other digits', 'github:\u0661', { fault: 'malformed', entry: 1 }],
  ['a GitHub ID after a space', 'github: 1001', { fault: 'malformed', entry: 1 }],
  ['a GitHub address', 'github:ann@example.com', { fault: 'malformed', entry: 1 }],
  ['a bare number', '1001', { fault: 'malformed', entry: 1 }],
  ['another provider’s ID', 'google:1001', { fault: 'malformed', entry: 1 }],
  ['another alphabet’s letters', '\u212Aate@example.com', { fault: 'malformed', entry: 1 }],
])('refuses everyone for a bad list: %s', (_name, text, expected) => {
  const list = readList(text);
  expect(list).toEqual(expected);
  expect(whyRefused(list, { email: 'ann@example.com', emailVerified: true, github: { id: '1001' } })).toBe('bad-list');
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
  expect(whyRefused(LIST, { email, emailVerified: verified })).toBe(reason);
});

it.each<[string, unknown, unknown, string | undefined, string | undefined]>([
  ['a listed ID', 'zoe@example.com', false, '1001', undefined],
  ['a listed ID and no address', undefined, undefined, '1001', undefined],
  ['another ID', 'zoe@example.com', false, '1002', 'not-listed'],
  ['another ID, with an invited person’s address', 'ann@example.com', false, '1002', 'not-listed'],
  ['the start of a listed ID', undefined, false, '100', 'not-listed'],
  ['no ID', 'zoe@example.com', false, undefined, 'no-github-id'],
  ['another ID, linked to an account whose listed address Google verified', 'ann@example.com', true, '1002', undefined],
  ['no ID, on an account whose listed address is verified', 'ann@example.com', true, undefined, undefined],
])('a sign-in with GitHub: %s', (_name, email, emailVerified, id, reason) => {
  expect(whyRefused(LIST, { email, emailVerified, github: { id } })).toBe(reason);
});
