/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/token.ts
 * Purpose: Checks the signed token that says who is signing in. The service's
 *          address is open to the internet, as Identity Platform needs, so
 *          this check is all that tells Identity Platform from a stranger:
 *          nothing in a token is believed before its signature is.
 * Description: RS256 only, as Google signs these. The issuer names the
 *              project, and the audience is the address registered for the
 *              trigger, so a token made for another project or another service
 *              is no use here.
 *
 * Exports:
 * - TokenFault:      What can be wrong
 * - TokenError:      Thrown for it
 * - SignIn:          What a good token says
 * - Expected:        Whom a token must be from and for
 * - createVerifier(): The check
 */

import { verify as verifySignature } from 'node:crypto';
import type { KeySource } from './google-keys.js';

export type TokenFault = 'not-a-token' | 'wrong-algorithm' | 'unknown-key' | 'bad-signature' | 'wrong-issuer' | 'wrong-audience' | 'expired' | 'not-yet-valid' | 'wrong-event';

/** A token that is not to be believed. */
export class TokenError extends Error {
  readonly fault: TokenFault;
  /** For `wrong-audience`: the address the token is for, which is the project's own setting and names nobody. */
  readonly audience: string | undefined;

  constructor(fault: TokenFault, audience?: string) {
    super(fault);
    this.fault = fault;
    this.audience = audience;
  }
}

/** Someone signing in, or making an account first. Their address is still to be judged. */
export interface SignIn {
  readonly event: 'beforeCreate' | 'beforeSignIn';
  readonly email: unknown;
  readonly emailVerified: unknown;
}

export interface Expected {
  readonly projectId: string;
  /** The address registered for both triggers, exactly. */
  readonly audience: string;
}

/** How far Google's clock may be ahead of this one. */
const CLOCK_SKEW_SECONDS = 60;

const TOKEN = /^([\w-]+)\.([\w-]+)\.([\w-]+)$/;

/** One part of a token as an object. */
function decoded(part: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Said below, without the parser's error, which quotes the text.
  }
  throw new TokenError('not-a-token');
}

/**
 * The check of a token.
 * @param keys     Google's keys
 * @param expected Whom it must be from and for
 * @param now      A clock in milliseconds
 * @returns A function that gives what a good token says. It throws TokenError
 *          for a bad one, and whatever `keys` throws when there are no keys.
 */
export function createVerifier(keys: KeySource, expected: Expected, now: () => number = Date.now): (token: string) => Promise<SignIn> {
  return async (token) => {
    // --- Step 1: The signature, over the parts exactly as sent ---
    const [, header, payload, signature] = TOKEN.exec(token) ?? [];
    if (header === undefined || payload === undefined || signature === undefined) throw new TokenError('not-a-token');
    const { alg, kid } = decoded(header);
    if (alg !== 'RS256') throw new TokenError('wrong-algorithm');
    const key = typeof kid === 'string' ? await keys.find(kid) : undefined;
    if (key?.asymmetricKeyType !== 'rsa') throw new TokenError('unknown-key');
    if (!verifySignature('sha256', Buffer.from(`${header}.${payload}`), key, Buffer.from(signature, 'base64url'))) throw new TokenError('bad-signature');

    // --- Step 2: From this project, for this service, and now ---
    const claims = decoded(payload);
    if (claims['iss'] !== `https://securetoken.google.com/${expected.projectId}`) throw new TokenError('wrong-issuer');
    if (claims['aud'] !== expected.audience) throw new TokenError('wrong-audience', String(claims['aud']));
    const { exp, iat } = claims;
    const seconds = now() / 1000;
    if (typeof exp !== 'number' || exp <= seconds) throw new TokenError('expired');
    if (typeof iat !== 'number' || iat > seconds + CLOCK_SKEW_SECONDS) throw new TokenError('not-yet-valid');

    // --- Step 3: One of the two events, and the person ---
    const event = claims['event_type'];
    if (event !== 'beforeCreate' && event !== 'beforeSignIn') throw new TokenError('wrong-event');
    const user = (claims['user_record'] ?? {}) as { email?: unknown; email_verified?: unknown };
    return { event, email: user.email, emailVerified: user.email_verified };
  };
}
