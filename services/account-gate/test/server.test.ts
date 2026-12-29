/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/test/server.test.ts
 * Purpose: The gate over real HTTP: the answers Identity Platform gets, and
 *          that no address, name or token reaches the log. Then the built
 *          service as Cloud Run starts it, which needs `npm run build` first.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { readList } from '../src/allow-list.js';
import type { LogLine } from '../src/handler.js';
import { NOT_INVITED } from '../src/refusal.js';
import { createGateServer } from '../src/server.js';
import { createVerifier } from '../src/token.js';
import { AUDIENCE, byGithub, claims, KEY_ID, NOW, ours, PROJECT, signed, strangers, unsigned } from './tokens.js';

const INDEX = fileURLToPath(new URL('../dist/index.js', import.meta.url));

let server: Server | undefined;
let child: ChildProcess | undefined;
afterEach(async () => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
  const running = child;
  child = undefined;
  if (running !== undefined && running.exitCode === null) {
    await new Promise((resolve) => {
      running.once('exit', resolve);
      running.kill('SIGTERM');
    });
  }
});

/** The gate on a free loopback port, with its log. */
async function start(options: { list?: string; keys?: 'none' } = {}) {
  const logs: LogLine[] = [];
  const world = { time: NOW };
  const find = async (id: string) => {
    if (options.keys === 'none') throw new Error('no network');
    return id === KEY_ID ? ours.publicKey : undefined;
  };
  server = createGateServer({
    verify: createVerifier({ find }, { projectId: PROJECT, audience: AUDIENCE }, () => NOW),
    list: readList('list' in options ? options.list : 'ann@example.com'),
    log: (line) => { logs.push(line); },
    now: () => world.time,
  });
  await new Promise<void>((resolve) => { server?.listen(0, '127.0.0.1', resolve); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const send = async (body: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> => {
    const response = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, ...init });
    return { status: response.status, body: await response.json() };
  };
  return { logs, world, send, ask: (jwt: string) => send(JSON.stringify({ data: { jwt } })) };
}

const person = (email: unknown, verified: unknown = true) => claims({ user_record: { email, email_verified: verified, display_name: 'Eve Secret' } });
const REFUSED = { status: 403, body: { error: { status: 'PERMISSION_DENIED', message: expect.stringMatching(new RegExp(`^${NOT_INVITED} `)) } } };
const NOT_BELIEVED = { status: 401, body: { error: { status: 'UNAUTHENTICATED', message: 'Unauthenticated' } } };

it('lets a listed person make an account and sign in, changing nothing about them and logging nothing', async () => {
  const { logs, ask } = await start();
  for (const event of ['beforeCreate', 'beforeSignIn']) expect(await ask(signed(claims({ event_type: event })))).toEqual({ status: 200, body: {} });
  expect(logs).toEqual([]);
});

it.each<[string, Record<string, unknown>, string]>([
  ['somebody not listed', person('eve@example.com'), 'not-listed'],
  ['a listed address nobody verified', person('ann@example.com', false), 'unverified-address'],
  ['somebody with no address', person(undefined), 'no-address'],
  ['a token with nobody in it', claims({ user_record: undefined }), 'no-address'],
])('refuses %s by the word the designer knows, and logs only a code', async (_name, payload, code) => {
  const { logs, ask } = await start();
  expect(await ask(signed(payload))).toEqual(REFUSED);
  expect(logs).toEqual([{ severity: 'INFO', message: 'Refused at beforeSignIn', code }]);
});

it.each<[string, Record<string, unknown>, string | undefined]>([
  ['a listed GitHub account', byGithub(1001, { 'github.com': '1001' }), undefined],
  ['a GitHub account not listed', byGithub(1002, { 'github.com': '1002' }), 'not-listed'],
  ['Google, though a listed GitHub account is linked', byGithub(1001, { 'github.com': '1001', 'google.com': '2002' }, { sign_in_method: 'google.com' }), 'unverified-address'],
  ['Google, by an account with the listed GitHub number', byGithub(1001, { 'google.com': '1001' }, { sign_in_method: 'google.com' }), 'unverified-address'],
  ['GitHub, when only the linked Google account has the listed number', byGithub(1002, { 'google.com': '1001', 'github.com': '1002' }), 'not-listed'],
  ['GitHub, when the token does not settle which account', byGithub(1001, { 'github.com': '1002' }), 'no-github-id'],
])('with only github:1001 listed, for both events: %s', async (_name, payload, code) => {
  const { logs, ask } = await start({ list: 'github:1001' });
  for (const event of ['beforeCreate', 'beforeSignIn']) expect(await ask(signed({ ...payload, event_type: event }))).toEqual(code === undefined ? { status: 200, body: {} } : REFUSED);
  expect(logs.map((line) => line.code)).toEqual(code === undefined ? [] : [code, code]);
  expect(JSON.stringify(logs)).not.toMatch(/1001|1002|2002|ann/);
});

it.each([undefined, '', 'ann@example.com; bob', 'ann@example.com, github:ann'])('refuses even Ann when the list is %j, and says so as an error', async (list) => {
  const { logs, ask } = await start({ list: list as string });
  expect(await ask(signed(claims()))).toEqual(REFUSED);
  expect(logs).toMatchObject([{ severity: 'ERROR', code: 'bad-list' }]);
});

it.each<[string, string, string]>([
  ['expired', signed(claims({ exp: 1 })), 'expired'],
  ['wrong-audience', signed(claims({ aud: 'https://other.example.com' })), 'wrong-audience'],
  ['wrong-key', signed(claims(), undefined, strangers.privateKey), 'bad-signature'],
  ['unsigned', `${unsigned(claims(), { alg: 'none' })}.`, 'not-a-token'],
])('tells the sender of an %s token nothing, though Ann is listed', async (_name, token, code) => {
  const { logs, ask } = await start();
  expect(await ask(token)).toEqual(NOT_BELIEVED);
  expect(logs).toMatchObject([{ severity: 'WARNING', code }]);
  expect(JSON.stringify(logs)).not.toMatch(/ann|eyJ/i);
});

it('logs a stranger’s requests once a minute, not once each', async () => {
  const { logs, world, ask } = await start();
  for (let i = 0; i < 5; i += 1) await ask('x');
  expect(logs).toHaveLength(1);
  world.time += 60_000;
  await ask('x');
  expect(logs).toHaveLength(2);
});

it('says no, and that it could not tell, when Google’s keys cannot be had', async () => {
  const { logs, ask } = await start({ keys: 'none' });
  expect(await ask(signed(claims()))).toMatchObject({ status: 503, body: { error: { status: 'UNAVAILABLE' } } });
  expect(logs).toMatchObject([{ severity: 'ERROR', code: 'no-keys' }]);
});

it.each<[string, string, RequestInit]>([
  ['not JSON', 'secret', {}],
  ['null', 'null', {}],
  ['no token', '{"data":{}}', {}],
  ['a token that is not text', '{"data":{"jwt":{}}}', {}],
  ['a form', 'data=x', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }],
  ['a PUT', JSON.stringify({ data: { jwt: signed(claims()) } }), { method: 'PUT' }],
  ['a body over the limit', JSON.stringify({ data: { jwt: 'x'.repeat(70_000) } }), {}],
])('refuses a bad request, logging nothing: %s', async (_name, body, init) => {
  const { logs, send } = await start();
  expect(await send(body, init)).toEqual({ status: 400, body: { error: { status: 'INVALID_ARGUMENT', message: 'Bad Request' } } });
  expect(logs).toEqual([]);
});

/** The built service in a process of its own, on a port the system picks, and all it printed. */
function run(env: Record<string, string>): { output: () => string; exited: Promise<number | null> } {
  expect(existsSync(INDEX), 'run npm run build first').toBe(true);
  let output = '';
  const running = spawn(process.execPath, [INDEX], { env: { PATH: process.env['PATH'] ?? '', PORT: '0', ...env } });
  child = running;
  for (const stream of [running.stdout, running.stderr]) stream.on('data', (data: Buffer) => { output += data.toString(); });
  return { output: () => output, exited: new Promise((resolve) => { running.once('exit', resolve); }) };
}

it('starts with a list it cannot use, and says which entry without quoting it', async () => {
  const { output } = run({ GATE_PROJECT_ID: PROJECT, GATE_AUDIENCE: AUDIENCE, GATE_ALLOWED: 'ann@example.com\nbob-secret' });
  await expect.poll(output, { timeout: 15_000 }).toContain('account gate listening');
  expect(output()).toContain('GATE_ALLOWED is malformed, at entry 2, so everyone will be refused');
  expect(output()).not.toMatch(/ann|bob/);
}, 20_000);

it('does not start without its project and address', async () => {
  const { output, exited } = run({ GATE_ALLOWED: 'ann@example.com', GATE_PROJECT_ID: PROJECT });
  expect(await exited).not.toBe(0);
  expect(output()).toContain('GATE_PROJECT_ID and GATE_AUDIENCE must be set');
}, 20_000);
