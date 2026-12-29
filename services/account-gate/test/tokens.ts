/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/test/tokens.ts
 * Purpose: Tokens such as Identity Platform signs, made with keys of the
 *          tests' own, so that nothing real is needed or contacted.
 *
 * Exports:
 * - KEY_ID, PROJECT, AUDIENCE, NOW: What a good token here has
 * - ours, strangers: Two key pairs; only the first is "Google's"
 * - claims():        A good token's claims, with changes
 * - byGithub():      The same for a sign-in with GitHub
 * - unsigned():      The first two parts of a token
 * - signed():        A whole token
 */

import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

export const KEY_ID = 'key-1';
export const PROJECT = 'demo-project';
export const AUDIENCE = 'https://account-gate.example.com';
export const NOW = Date.parse('2026-12-29T12:00:00Z');
export const ours = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const strangers = generateKeyPairSync('rsa', { modulusLength: 2048 });

const part = (value: unknown): string => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

export function claims(changes: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    iss: `https://securetoken.google.com/${PROJECT}`,
    aud: AUDIENCE,
    iat: NOW / 1000 - 1,
    exp: NOW / 1000 + 600,
    event_type: 'beforeSignIn',
    sub: 'uid-of-ann',
    user_record: { uid: 'uid-of-ann', email: 'ann@example.com', email_verified: true, display_name: 'Ann Example' },
    ...changes,
  };
}

/**
 * A sign-in with GitHub, whose address Firebase never calls verified.
 *   id      — in GitHub's own details, a number there
 *   linked  — the account's linked identities, by provider and ID
 *   changes — to the claims
 */
export function byGithub(id: unknown, linked: Record<string, string>, changes: Record<string, unknown> = {}): Record<string, unknown> {
  return claims({
    sign_in_method: 'github.com',
    raw_user_info: JSON.stringify({ login: 'ann', id, email: null }),
    user_record: { uid: 'uid-of-ann', email: 'ann@example.com', email_verified: false, provider_data: Object.entries(linked).map(([provider_id, uid]) => ({ provider_id, uid })) },
    ...changes,
  });
}

export function unsigned(payload: unknown, header: unknown = { alg: 'RS256', kid: KEY_ID, typ: 'JWT' }): string {
  return `${part(header)}.${part(payload)}`;
}

export function signed(payload: unknown, header?: unknown, key: KeyObject = ours.privateKey): string {
  const text = unsigned(payload, header);
  return `${text}.${sign('sha256', Buffer.from(text), key).toString('base64url')}`;
}
