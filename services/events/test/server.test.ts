/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/test/server.test.ts
 * Purpose: Starts the built standalone HTTP server as Cloud Run runs it and
 *          verifies every malformed or disallowed request returns the expected
 *          4xx status while emitting no request data, errors, or stack traces
 *          to stdout or stderr. Needs `npm run build` first; port 5470.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, expect, it } from 'vitest';

const SERVICE = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5470;
const SECRET = 'SECRET-203.0.113.9';

let child: ChildProcess | undefined;
let output = '';

beforeAll(() => {
  expect(existsSync(join(SERVICE, 'dist', 'index.js')), 'run npm run build first').toBe(true);
});

afterEach(async () => {
  const running = child;
  if (running !== undefined && running.exitCode === null) {
    await new Promise((resolve) => {
      running.once('exit', resolve);
      running.kill('SIGTERM');
    });
  }
});

async function startServer(): Promise<void> {
  output = '';
  const env = { ...process.env };
  delete env['NODE_ENV'];
  child = spawn(process.execPath, [join(SERVICE, 'dist', 'index.js')], {
    env: { ...env, PORT: String(PORT), EVENTS_DATASET: 'test', EVENTS_TABLE: 'test' },
  });
  child.stdout?.on('data', (data: Buffer) => { output += data.toString(); });
  child.stderr?.on('data', (data: Buffer) => { output += data.toString(); });
  await expect.poll(() => output, { timeout: 15_000 }).toContain('events server listening');
}

function send(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`http://127.0.0.1:${PORT}/${SECRET}?q=${SECRET}`, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json', 'User-Agent': SECRET, 'X-Forwarded-For': SECRET, ...headers },
  });
}

it('answers invalid requests without logging any request content or stack traces', async () => {
  await startServer();
  expect((await send(`${SECRET} is not json`)).status).toBe(400);
  expect((await send(JSON.stringify({ event: SECRET }))).status).toBe(400);
  expect((await send('{}', { 'Content-Type': `application/json; charset=${SECRET}` })).status).toBe(415);
  expect((await send('{}', { 'Content-Type': 'application/cloudevents+json' })).status).toBe(415);
  expect((await send(JSON.stringify({ pad: SECRET.repeat(1000) }))).status).toBe(413);
  expect((await fetch(`http://127.0.0.1:${PORT}/${SECRET}`, { method: 'GET' })).status).toBe(405);
  expect(output).not.toContain('SECRET');
  expect(output).not.toMatch(/Error|\bat /);
}, 30_000);
