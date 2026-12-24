/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/test/handler.test.ts
 * Purpose: The handler over real HTTP on a loopback port, with a fake BigQuery
 *          table: what is written, every refusal, the held refusal, and that
 *          the caller's address and user agent reach neither the table nor
 *          the log.
 */

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { connect } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { createHandler, LIMITS, type Limits } from '../src/handler.js';
import { createStore, type InsertTable } from '../src/store.js';

const EVENT = { event: 'demo_opened', sample: 'smoke', version: '0.47.7', browser: 'chrome', screen: 'medium' };
/** What a caller might reveal about itself, in headers Hosting and Cloud Run really send. */
const REVEALING = { 'X-Forwarded-For': '203.0.113.9', 'User-Agent': 'SecretAgent/1.0', Cookie: 'id=secret-cookie', Referer: 'https://design.u8g2gl.com/?secret=1', Forwarded: 'for=203.0.113.9' };

let server: http.Server | undefined;
afterEach(() => { server?.closeAllConnections(); server?.close(); });

/** The handler on a loopback port, with what it wrote and logged. */
async function start(options: { limits?: Partial<Limits>; tokens?: number; insert?: InsertTable['insert'] } = {}) {
  const inserts: { rows: unknown[]; options: unknown }[] = [];
  const logs: string[] = [];
  let tokens = options.tokens ?? Infinity;
  const table: InsertTable = { insert: options.insert ?? (async (rows, insertOptions) => { inserts.push({ rows, options: insertOptions }); }) };
  const handler = createHandler({
    store: createStore(table),
    limiter: { take: () => { tokens -= 1; return tokens >= 0; } },
    limits: { ...LIMITS, refusalHoldMs: 0, ...options.limits },
    now: () => new Date('2026-12-24T17:42:31Z'),
    logError: (message, code) => { logs.push(`${message} ${code}`); },
  });
  server = http.createServer((request, response) => { void handler(request, response); });
  await new Promise<void>((resolve) => { server?.listen(0, '127.0.0.1', resolve); });
  const port = (server.address() as AddressInfo).port;
  const send = (body: string | undefined, init: RequestInit = {}): Promise<Response> =>
    fetch(`http://127.0.0.1:${port}/api/events`, { method: 'POST', body: body ?? null, ...init, headers: { 'Content-Type': 'application/json', ...REVEALING, ...(init.headers as Record<string, string>) } });
  return { inserts, logs, send, port };
}

it('writes one row holding only the listed columns, and answers 204 with nothing in it', async () => {
  const { inserts, logs, send } = await start();
  const response = await send(JSON.stringify(EVENT));
  expect(response.status).toBe(204);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect([...response.headers.keys()].filter((name) => name.startsWith('access-control') || name === 'set-cookie')).toEqual([]);
  expect(inserts).toEqual([
    {
      rows: [{
        hour: '2026-12-24T17:00:00Z', event: 'demo_opened', version: '0.47.7', browser: 'chrome', screen: 'medium', referrer_host: null,
        utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, sample: 'smoke', result: null, reason: null,
      }],
      options: { createInsertId: false, partialRetries: 0 },
    },
  ]);
  expect(JSON.stringify(inserts)).not.toMatch(/203\.0\.113|SecretAgent|secret/);
  expect(logs).toEqual([]);
});

it.each<[string, number, string | undefined, RequestInit]>([
  ['GET', 405, undefined, { method: 'GET' }],
  ['PUT', 405, JSON.stringify(EVENT), { method: 'PUT' }],
  ['OPTIONS, so no other site passes a preflight', 405, undefined, { method: 'OPTIONS' }],
  ['text/plain, which another site could send unasked', 415, JSON.stringify(EVENT), { headers: { 'Content-Type': 'text/plain' } }],
  ['a form', 415, 'event=demo_opened', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }],
  ['another charset', 415, JSON.stringify(EVENT), { headers: { 'Content-Type': 'application/json; charset=utf-16' } }],
  ['a compressed body', 415, JSON.stringify(EVENT), { headers: { 'Content-Encoding': 'gzip' } }],
  ['a body over the limit', 413, JSON.stringify({ ...EVENT, pad: 'x'.repeat(3000) }), {}],
  ['a body that is not JSON', 400, 'secret not json 203.0.113.9', {}],
  ['no body', 400, '', {}],
  ['an unlisted field', 400, JSON.stringify({ ...EVENT, user: 'secret' }), {}],
])('refuses %s with %i, writing and logging nothing', async (_name, status, body, init) => {
  const { inserts, logs, send } = await start();
  const response = await send(body, init);
  expect(response.status).toBe(status);
  expect(await response.text()).toBe('');
  expect(inserts).toEqual([]);
  expect(logs).toEqual([]);
});

it('refuses a chunked body that grows past the limit, whatever it declared', async () => {
  const { inserts, port } = await start();
  const status = await new Promise<string>((resolve) => {
    const socket = connect(port, '127.0.0.1', () => {
      socket.write('POST / HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n');
      socket.write(`fff\r\n${'x'.repeat(0xfff)}\r\n`);
    });
    socket.on('data', (data) => { resolve(data.toString().split('\r\n')[0] ?? ''); socket.destroy(); });
  });
  expect(status).toContain('413');
  expect(inserts).toEqual([]);
});

it('gives up on a body that never finishes arriving', async () => {
  const { port } = await start({ limits: { bodyMs: 50 } });
  const status = await new Promise<string>((resolve) => {
    const socket = connect(port, '127.0.0.1', () => {
      socket.write('POST / HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{');
    });
    socket.on('data', (data) => { resolve(data.toString().split('\r\n')[0] ?? ''); socket.destroy(); });
  });
  expect(status).toContain('413');
});

it('refuses past the rate limit, and refused events use none of it', async () => {
  const { inserts, send } = await start({ tokens: 2 });
  const statuses: number[] = [];
  for (const body of ['{}', '{}', JSON.stringify(EVENT), JSON.stringify(EVENT), JSON.stringify(EVENT)]) statuses.push((await send(body)).status);
  expect(statuses).toEqual([400, 400, 204, 204, 429]);
  expect(inserts).toHaveLength(2);
});

it('holds a refusal, and never an accepted event', async () => {
  const { send } = await start({ limits: { refusalHoldMs: 300 } });
  let began = performance.now();
  await send('{}');
  expect(performance.now() - began).toBeGreaterThanOrEqual(290);
  began = performance.now();
  await send(JSON.stringify(EVENT));
  expect(performance.now() - began).toBeLessThan(250);
});

it('answers 204 when BigQuery refuses the row, and logs a code but not the row', async () => {
  const insert = async (): Promise<void> => { throw Object.assign(new Error('row {"sample":"smoke"} from 203.0.113.9'), { code: 403 }); };
  const { logs, send } = await start({ insert });
  expect((await send(JSON.stringify(EVENT))).status).toBe(204);
  expect(logs).toEqual(['An event was not written to BigQuery 403']);
});

it('answers 204 when BigQuery does not answer', async () => {
  const { logs, send } = await start({ insert: () => new Promise(() => undefined), limits: { storeMs: 50 } });
  expect((await send(JSON.stringify(EVENT))).status).toBe(204);
  expect(logs).toEqual(['An event was not written to BigQuery TIMEOUT']);
});
