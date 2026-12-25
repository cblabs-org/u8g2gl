/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/handler.ts
 * Purpose: Answers one HTTP request: checks it, writes one row, and says
 *          nothing about the caller to anyone. It never reads the caller's
 *          address or user agent, and never logs any part of a request
 *          (hosting_design.md 9.1).
 * Description: It works on Node's own request and response directly inside the
 *              standalone HTTP server (see server.ts), so it can stop at a
 *              size limit and no parser can log a bad body. The order is the
 *              cheapest check first: method, content type, declared size, the
 *              body itself, the event, then the rate limit.
 *
 *              A refusal is held for `refusalHoldMs`. With one request at a
 *              time per instance (infra/workload/events.tf), that bounds how
 *              many requests can be billed, and so the monthly cost.
 *
 *              A valid event is answered 204 whether or not BigQuery took it:
 *              the visitor never knows, and the owner sees the log line.
 *
 * Exports:
 * - Deps:                What the handler is given
 * - Limits, LIMITS:      Sizes and times, and the deployed values
 * - createHandler():     The request handler
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RateLimiter } from './rate-limit.js';
import type { EventStore } from './store.js';
import { validateEvent } from './validate.js';

export interface Limits {
  /** The largest body read. A full event is under 1000 bytes. */
  readonly bodyBytes: number;
  /** How long a body may take to arrive. */
  readonly bodyMs: number;
  /** How long BigQuery may take. */
  readonly storeMs: number;
  /** How long a refusal is held before it is sent. */
  readonly refusalHoldMs: number;
}

/** The deployed limits. The cost ceiling in infra/workload/README.md rests on refusalHoldMs. */
export const LIMITS: Limits = { bodyBytes: 2048, bodyMs: 3000, storeMs: 8000, refusalHoldMs: 500 };

export interface Deps {
  readonly store: EventStore;
  readonly limiter: Pick<RateLimiter, 'take'>;
  readonly limits: Limits;
  readonly now: () => Date;
  /** Logs a fixed message and a short code. Nothing from a request may be passed. */
  readonly logError: (message: string, code: string) => void;
}

/** Resolves after `ms`. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

/** Settles with `work`, or rejects after `ms`. */
async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('timed out'), { code: 'TIMEOUT' })), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The body, or undefined once it passes `max` bytes or breaks off. */
function readBody(request: IncomingMessage, max: number): Promise<Buffer | undefined> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > max) {
        request.pause();
        resolve(undefined);
      } else {
        chunks.push(chunk);
      }
    });
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', () => resolve(undefined));
    request.on('close', () => resolve(undefined));
  });
}

/** Parsed JSON, or undefined. The parser's error quotes the text, so it goes nowhere. */
function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    return undefined;
  }
}

/** A failure's code for the log. Never its message, which may quote the row. */
function codeOf(error: unknown): string {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === 'number' || typeof code === 'string' ? String(code) : 'unknown';
}

/** The request handler. It never rejects. */
export function createHandler(deps: Deps): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const { store, limiter, limits, now, logError } = deps;

  // answer
  // An empty response. No CORS header, so no other site's page may send events.
  function answer(response: ServerResponse, status: number, headers: Record<string, string> = {}): void {
    response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Length': '0', ...headers }).end();
  }

  // statusFor
  // Does the work, and returns the status to answer with.
  async function statusFor(request: IncomingMessage): Promise<number> {
    // --- Step 1: The request itself, before its body is read ---
    if (request.method !== 'POST') return 405;
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers['content-type'] ?? '')) return 415;
    if (request.headers['content-encoding'] !== undefined) return 415;
    if (Number(request.headers['content-length'] ?? 0) > limits.bodyBytes) return 413;

    // --- Step 2: The body, up to the limit ---
    const body = await within(readBody(request, limits.bodyBytes), limits.bodyMs).catch(() => undefined);
    if (body === undefined) return 413;

    // --- Step 3: The event, then the limit that everyone shares ---
    const row = validateEvent(parseJson(body), now());
    if (row === undefined) return 400;
    if (!limiter.take()) return 429;

    // --- Step 4: The row. A failure loses the event, and only the log knows ---
    try {
      await within(store.add(row), limits.storeMs);
    } catch (error) {
      logError('An event was not written to BigQuery', codeOf(error));
    }
    return 204;
  }

  return async (request, response) => {
    // A caller that goes away mid-answer must not become an uncaught error.
    response.on('error', () => undefined);
    let status: number;
    try {
      status = await statusFor(request);
    } catch {
      logError('The events handler failed', 'internal');
      status = 500;
    }
    if (status === 204) {
      answer(response, status);
      return;
    }
    await delay(limits.refusalHoldMs);
    // Closing the connection drops whatever is left of a body that was not read.
    answer(response, status, status === 405 ? { Allow: 'POST', Connection: 'close' } : { Connection: 'close' });
  };
}
