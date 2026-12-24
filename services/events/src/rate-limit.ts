/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/rate-limit.ts
 * Purpose: One limit on the rows an instance writes, for everyone together.
 *          Never per caller: that would mean remembering IP addresses
 *          (hosting_design.md 9.1). It gives the BigQuery cost a ceiling and
 *          bounds how far a flood can distort the counts.
 *
 * Exports:
 * - RateLimiter: A token bucket
 */

/** A token bucket: `burst` at once, refilled at `perSecond`. */
export class RateLimiter {
  private readonly perSecond: number;
  private readonly burst: number;
  private readonly now: () => number;
  private tokens: number;
  private last: number;

  /**
   * @param perSecond Tokens added each second
   * @param burst     The most it holds, and holds at first
   * @param now       A clock in milliseconds that never goes back
   */
  constructor(perSecond: number, burst: number, now: () => number = () => performance.now()) {
    this.perSecond = perSecond;
    this.burst = burst;
    this.now = now;
    this.tokens = burst;
    this.last = now();
  }

  /** Takes a token. False when there is none. */
  take(): boolean {
    const now = this.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
