/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/test/rate-limit.test.ts
 * Purpose: The shared limit: a burst, then the steady rate, and no more than
 *          that over a long flood, which is what the cost ceiling rests on.
 */

import { expect, it } from 'vitest';
import { RateLimiter } from '../src/rate-limit.js';

it('allows the burst, then the steady rate', () => {
  let now = 0;
  const limiter = new RateLimiter(2, 5, () => now);
  const taken = (attempts: number): number => Array.from({ length: attempts }, () => limiter.take()).filter(Boolean).length;
  expect(taken(50)).toBe(5);
  now += 1000;
  expect(taken(50)).toBe(2);
  now += 3_600_000;
  expect(taken(50)).toBe(5); // never saves up more than the burst
});

it('holds an hour of flood to the rate', () => {
  let now = 0;
  const limiter = new RateLimiter(2, 20, () => now);
  let taken = 0;
  for (; now < 3_600_000; now += 10) if (limiter.take()) taken += 1;
  expect(taken).toBeLessThanOrEqual(2 * 3600 + 20);
  expect(taken).toBeGreaterThan(2 * 3600 - 20);
});
