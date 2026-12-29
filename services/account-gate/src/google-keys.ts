/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/google-keys.ts
 * Purpose: Google's public keys for the tokens Identity Platform signs. They
 *          change every few days, so they are fetched, and kept for as long as
 *          Google says.
 * Description: A token naming a key not held makes it look once more, but no
 *              oftener than once a minute, or anyone could make the service
 *              call Google as often as they liked. Without keys nothing can be
 *              checked, so a failed fetch rejects.
 *
 * Exports:
 * - KEYS_URL:   Where Google publishes them
 * - KeySource:  What the token check needs: a key by its ID
 * - GoogleKeys: The published keys
 */

import { X509Certificate, type KeyObject } from 'node:crypto';

/** Certificates by key ID, as Google's own Admin SDK reads them for these tokens. */
export const KEYS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

/** Identity Platform waits seven seconds in all. */
const FETCH_MS = 3000;

/** The least time between two looks for a key that is not held. */
const LOOK_AGAIN_MS = 60_000;

export interface KeySource {
  /** The key, or undefined when Google has none of that ID. Rejects when that cannot be found out. */
  find(id: string): Promise<KeyObject | undefined>;
}

/** Milliseconds a response may be kept; 0 when it does not say. */
function keepFor(response: Response): number {
  const seconds = /(?:^|[\s,])max-age=(\d+)/i.exec(response.headers.get('cache-control') ?? '')?.[1];
  return Number(seconds ?? 0) * 1000;
}

/** The keys Google publishes, fetched when needed. */
export class GoogleKeys implements KeySource {
  private readonly get: typeof fetch;
  private readonly now: () => number;
  private keys: ReadonlyMap<string, KeyObject> = new Map();
  private staleAt = 0;
  private fetchedAt = -Infinity;
  /** The fetch under way, which everyone waits for. */
  private fetching: Promise<void> | undefined;

  /**
   * @param get Fetches; a test gives its own
   * @param now A clock in milliseconds
   */
  constructor(get: typeof fetch = fetch, now: () => number = Date.now) {
    this.get = get;
    this.now = now;
  }

  async find(id: string): Promise<KeyObject | undefined> {
    if (this.now() >= this.staleAt) await this.refresh();
    const key = this.keys.get(id);
    if (key !== undefined || this.now() - this.fetchedAt < LOOK_AGAIN_MS) return key;
    await this.refresh();
    return this.keys.get(id);
  }

  // refresh
  // Fetches the keys, once however many ask.
  private refresh(): Promise<void> {
    this.fetching ??= this.load().finally(() => { this.fetching = undefined; });
    return this.fetching;
  }

  // load
  // Replaces every key, so one that Google withdrew is gone.
  private async load(): Promise<void> {
    const response = await this.get(KEYS_URL, { signal: AbortSignal.timeout(FETCH_MS) });
    if (!response.ok) throw new Error(`Google's keys: HTTP ${response.status}`);
    const certificates = (await response.json()) as Record<string, string>;
    this.keys = new Map(Object.entries(certificates).map(([id, pem]) => [id, new X509Certificate(pem).publicKey]));
    this.fetchedAt = this.now();
    this.staleAt = this.fetchedAt + keepFor(response);
  }
}
