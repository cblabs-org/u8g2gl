/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/test/google-keys.test.ts
 * Purpose: Google's keys: read from certificates, kept as long as Google says,
 *          and fetched no oftener than allowed, whatever tokens name.
 */

import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { GoogleKeys, KEYS_URL } from '../src/google-keys.js';

/** A certificate made for these tests with `openssl req -x509`; its private key was thrown away. */
const CERTIFICATE = readFileSync(new URL('certificate.pem', import.meta.url), 'utf8');

/** Keys from a pretend Google, with a clock the test moves. */
function setUp(answer: () => Response | Promise<Response> = () => Response.json({ 'key-1': CERTIFICATE }, { headers: { 'Cache-Control': 'public, max-age=3600, must-revalidate' } })) {
  const world = { asked: [] as string[], time: 1_000_000, answer };
  const get = (async (url: string) => {
    world.asked.push(url);
    return world.answer();
  }) as typeof fetch;
  return { world, keys: new GoogleKeys(get, () => world.time) };
}

it('finds a key by its ID, asking once for everyone and then not until the keys go stale', async () => {
  const { world, keys } = setUp();
  const found = await Promise.all([keys.find('key-1'), keys.find('key-1')]);
  expect(found.map((key) => key?.asymmetricKeyType)).toEqual(['rsa', 'rsa']);
  world.time += 3_599_000;
  await keys.find('key-1');
  expect(world.asked).toEqual([KEYS_URL]);
  world.time += 1000;
  await keys.find('key-1');
  expect(world.asked).toHaveLength(2);
});

it('looks again for a key it does not have, but not at once', async () => {
  const { world, keys } = setUp();
  for (let i = 0; i < 5; i += 1) expect(await keys.find(`made-up-${i}`)).toBeUndefined();
  expect(world.asked).toHaveLength(1);
  world.time += 60_000;
  world.answer = () => Response.json({ 'key-2': CERTIFICATE });
  expect(await keys.find('key-2')).toBeDefined();
  expect(await keys.find('key-1'), 'a key Google withdrew').toBeUndefined();
});

it.each<[string, () => Response | Promise<Response>]>([
  ['an error', () => new Response('no', { status: 500 })],
  ['no network', () => Promise.reject(new TypeError('fetch failed'))],
  ['a page', () => new Response('<html>')],
  ['no certificates', () => Response.json({ 'key-1': 'x' })],
])('rejects for %s, and works once Google does', async (_name, answer) => {
  const { world, keys } = setUp(answer);
  await expect(keys.find('key-1')).rejects.toThrow();
  world.answer = () => Response.json({ 'key-1': CERTIFICATE });
  expect(await keys.find('key-1')).toBeDefined();
});
