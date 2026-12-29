/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/test/token.test.ts
 * Purpose: Which tokens are believed: a good one, and no other.
 */

import { createHmac } from 'node:crypto';
import { expect, it } from 'vitest';
import { createVerifier, TokenError } from '../src/token.js';
import { AUDIENCE, byGithub, claims, KEY_ID, NOW, ours, PROJECT, signed, strangers, unsigned } from './tokens.js';

const verify = createVerifier({ find: async (id) => (id === KEY_ID ? ours.publicKey : undefined) }, { projectId: PROJECT, audience: AUDIENCE }, () => NOW);

/** What is wrong with a token. */
const faultOf = (token: string): Promise<unknown> => verify(token).then(() => 'none', (error: unknown) => (error instanceof TokenError ? error.fault : error));

it.each(['beforeCreate', 'beforeSignIn'])('believes a good token for %s', async (event) => {
  expect(await verify(signed(claims({ event_type: event })))).toEqual({ event, email: 'ann@example.com', emailVerified: true });
});

it('gives a missing person as nobody, for the list to refuse', async () => {
  expect(await verify(signed(claims({ user_record: undefined })))).toEqual({ event: 'beforeSignIn', email: undefined, emailVerified: undefined });
});

it.each<[string, Record<string, unknown>, unknown]>([
  ['in both claims', byGithub(1001, { 'github.com': '1001' }), { id: '1001' }],
  ['only in GitHub’s details', byGithub(1001, {}), { id: '1001' }],
  ['only as a linked identity', byGithub(undefined, { 'github.com': '1001' }), { id: '1001' }],
  ['beside another provider’s', byGithub(1001, { 'google.com': '2002', 'github.com': '1001' }), { id: '1001' }],
  ['two that differ', byGithub(1001, { 'github.com': '1002' }), { id: undefined }],
  ['only another provider’s', byGithub(undefined, { 'google.com': '1001' }), { id: undefined }],
  ['an object', byGithub({ id: 1001 }, {}), { id: undefined }],
  ['a number too long to be exact', byGithub(2 ** 60, {}), { id: undefined }],
  ['details that are not JSON', byGithub(1, {}, { raw_user_info: 'x' }), { id: undefined }],
  ['no person at all', byGithub(1, {}, { raw_user_info: 'null', user_record: undefined }), { id: undefined }],
  ['a sign-in with Google, GitHub linked', byGithub(1001, { 'github.com': '1001' }, { sign_in_method: 'google.com' }), undefined],
  ['a sign-in by no named provider', byGithub(1001, { 'github.com': '1001' }, { sign_in_method: undefined }), undefined],
])('reads the GitHub account signing in, in both events: %s', async (_name, payload, github) => {
  for (const event of ['beforeCreate', 'beforeSignIn']) expect((await verify(signed({ ...payload, event_type: event }))).github).toEqual(github);
});

const good = signed(claims());
const [header = '', , signature = ''] = good.split('.');
const hmacText = unsigned(claims(), { alg: 'HS256', kid: KEY_ID });
const publicPem = ours.publicKey.export({ type: 'spki', format: 'pem' });

it.each<[string, string, string]>([
  ['an expired token', signed(claims({ exp: NOW / 1000 })), 'expired'],
  ['no expiry', signed(claims({ exp: undefined })), 'expired'],
  ['an expiry that is text', signed(claims({ exp: '9999999999' })), 'expired'],
  ['a token from the future', signed(claims({ iat: NOW / 1000 + 120 })), 'not-yet-valid'],
  ['another service’s token', signed(claims({ aud: 'https://other.example.com' })), 'wrong-audience'],
  ['an audience that only begins the same', signed(claims({ aud: `${AUDIENCE}.evil.example.com` })), 'wrong-audience'],
  ['no audience', signed(claims({ aud: undefined })), 'wrong-audience'],
  ['another project’s token', signed(claims({ iss: 'https://securetoken.google.com/other' })), 'wrong-issuer'],
  ['no issuer', signed(claims({ iss: undefined })), 'wrong-issuer'],
  ['a stranger’s key under a good ID', signed(claims(), undefined, strangers.privateKey), 'bad-signature'],
  ['a key nobody published', signed(claims(), { alg: 'RS256', kid: 'key-2' }), 'unknown-key'],
  ['no key ID', signed(claims(), { alg: 'RS256' }), 'unknown-key'],
  ['no signature', `${unsigned(claims())}.`, 'not-a-token'],
  ['two parts', unsigned(claims()), 'not-a-token'],
  ['the algorithm "none"', `${unsigned(claims(), { alg: 'none', kid: KEY_ID })}.x`, 'wrong-algorithm'],
  ['the public key used as a password', `${hmacText}.${createHmac('sha256', publicPem).update(hmacText).digest('base64url')}`, 'wrong-algorithm'],
  ['claims changed after signing', `${header}.${unsigned(claims({ user_record: { email: 'eve@example.com', email_verified: true } })).split('.')[1]}.${signature}`, 'bad-signature'],
  ['claims that are not an object', signed('[]'), 'not-a-token'],
  ['a header that is not JSON', signed(claims(), 'x'), 'not-a-token'],
  ['another event', signed(claims({ event_type: 'beforeSendEmail' })), 'wrong-event'],
  ['nothing', '', 'not-a-token'],
])('does not believe %s', async (_name, token, fault) => {
  expect(await faultOf(token)).toBe(fault);
});

it('says for whom a token of this project was, so the setting can be put right', async () => {
  await expect(verify(signed(claims({ aud: 'https://other.example.com' })))).rejects.toMatchObject({ audience: 'https://other.example.com' });
  await expect(verify(signed(claims({ iss: 'x', aud: 'https://other.example.com' })))).rejects.toMatchObject({ audience: undefined });
});

it('passes on that there are no keys, which is not the token’s fault', async () => {
  const without = createVerifier({ find: () => Promise.reject(new Error('no network')) }, { projectId: PROJECT, audience: AUDIENCE }, () => NOW);
  await expect(without(good)).rejects.toThrow('no network');
});
