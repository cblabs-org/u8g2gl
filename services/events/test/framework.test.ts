/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/test/framework.test.ts
 * Purpose: The built service, started as the platform starts it, by the real
 *          Functions Framework: our handler answers every request, and nothing
 *          of any request appears in the output, which is what Cloud Logging
 *          would keep. Without the front door the framework logs a body it
 *          cannot parse, which the last test shows on a plain function, so
 *          this test cannot pass by the framework having changed unnoticed.
 *          No valid event is sent, so BigQuery is never called.
 *          Needs `npm run build` first; port 5470.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, expect, it } from 'vitest';

const SERVICE = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5470;
const SECRET = 'SECRET-203.0.113.9';

let child: ChildProcess | undefined;
let output = '';
let plainDir: string | undefined;

beforeAll(() => { expect(existsSync(join(SERVICE, 'dist', 'index.js')), 'run npm run build first').toBe(true); });
afterEach(async () => {
  const running = child;
  if (running !== undefined && running.exitCode === null) {
    await new Promise((resolve) => { running.once('exit', resolve); running.kill(); });
  }
  if (plainDir !== undefined) rmSync(plainDir, { recursive: true, force: true });
});

/** Starts the framework on a module and waits for it to answer. */
async function startFramework(source: string): Promise<void> {
  output = '';
  // Vitest sets NODE_ENV=test, under which Express logs no errors; the platform does not.
  const env = { ...process.env };
  delete env['NODE_ENV'];
  child = spawn(process.execPath, [join(SERVICE, 'node_modules', '@google-cloud', 'functions-framework', 'build', 'src', 'main.js'), '--target=events', `--source=${source}`], {
    env: { ...env, PORT: String(PORT), EVENTS_DATASET: 'test', EVENTS_TABLE: 'test', LOG_EXECUTION_ID: 'true' },
  });
  child.stdout?.on('data', (data: Buffer) => { output += data.toString(); });
  child.stderr?.on('data', (data: Buffer) => { output += data.toString(); });
  await expect.poll(() => output, { timeout: 15_000 }).toContain('Serving function');
}

/** Sends a body that carries SECRET everywhere a request can carry it. */
function send(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`http://127.0.0.1:${PORT}/${SECRET}?q=${SECRET}`, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json', 'User-Agent': SECRET, 'X-Forwarded-For': SECRET, ...headers },
  });
}

it('answers through the front door, and no part of a request reaches the output', async () => {
  await startFramework(SERVICE);
  expect((await send(`${SECRET} is not json`)).status).toBe(400);
  expect((await send(JSON.stringify({ event: SECRET }))).status).toBe(400);
  expect((await send('{}', { 'Content-Type': `application/json; charset=${SECRET}` })).status).toBe(415);
  expect((await send('{}', { 'Content-Type': 'application/cloudevents+json' })).status).toBe(415);
  expect((await send(JSON.stringify({ pad: SECRET.repeat(1000) }))).status).toBe(413);
  expect(output).not.toContain('SECRET');
  expect(output).not.toMatch(/Error|\bat /);
}, 30_000);

it('the framework alone would log the body, which is why the front door exists', async () => {
  plainDir = mkdtempSync(join(SERVICE, 'dist', 'plain-'));
  writeFileSync(join(plainDir, 'package.json'), '{"main":"index.js","type":"commonjs"}');
  writeFileSync(join(plainDir, 'index.js'), "require('@google-cloud/functions-framework').http('events', (q, s) => { s.status(204).end(); });\n");
  await startFramework(plainDir);
  expect((await send(`${SECRET} is not json`)).status).toBe(400);
  await expect.poll(() => output).toContain(SECRET);
}, 30_000);
