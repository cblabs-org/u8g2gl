/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/account-problem.ts
 * Purpose: What went wrong with an account, as one of a few kinds the author
 *          can do something about (H-1 B3), from the error a provider threw.
 * Description: A pure function of the error: its code, and for one refusal its
 *              message, because Firebase gives a person turned away by the
 *              account gate the code of any internal failure. The words for
 *              each kind are in `account-text.ts`, which loads with the box.
 *
 * Exports:
 * - ProblemKind:     The kinds
 * - AccountProblem:  One, with what its words need
 * - NOT_INVITED:     The account gate's word for someone it turned away
 * - codeOf():        A thrown error's code
 * - problemOf():     The problem in a thrown error, or undefined for one that needs no words
 */

import type { ProviderId } from './account-provider';

/** What can be wrong, by what the author can do about it. */
export type ProblemKind =
  | 'popup-blocked'
  | 'offline'
  | 'sign-ups-closed'
  | 'not-invited'
  | 'other-provider'
  | 'someone-else'
  | 'sign-in-again'
  | 'turned-off'
  | 'too-many'
  | 'no-storage'
  | 'could-not-start'
  | 'not-loaded'
  | 'not-set-up'
  | 'folder-kept'
  | 'unknown';

/** Something went wrong. */
export interface AccountProblem {
  readonly kind: ProblemKind;
  /** The provider's code, for someone reporting it. */
  readonly code: string;
  /** For `other-provider`: the one to use instead. */
  readonly use?: ProviderId;
}

/** The author's own doing: a pop-up they closed, or a second press that replaced the first. */
const SILENT: ReadonlySet<string> = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

/** Every code with words of its own. */
const KINDS: Readonly<Record<string, ProblemKind>> = {
  'auth/popup-blocked': 'popup-blocked',
  'auth/network-request-failed': 'offline',
  'auth/timeout': 'offline',
  unavailable: 'offline',
  'deadline-exceeded': 'offline',
  'settings/unreachable': 'offline',
  'auth/admin-restricted-operation': 'sign-ups-closed',
  'auth/account-exists-with-different-credential': 'other-provider',
  'auth/user-mismatch': 'someone-else',
  'auth/requires-recent-login': 'sign-in-again',
  'auth/user-token-expired': 'sign-in-again',
  'auth/invalid-user-token': 'sign-in-again',
  unauthenticated: 'sign-in-again',
  'auth/user-disabled': 'turned-off',
  'auth/too-many-requests': 'too-many',
  'resource-exhausted': 'too-many',
  'auth/web-storage-unsupported': 'no-storage',
  // Google's script, which both providers' pop-ups need, did not load.
  'auth/internal-error': 'could-not-start',
  // The page's own chunk with the library in it.
  'library/not-loaded': 'not-loaded',
  'folder/kept': 'folder-kept',
  'settings/missing': 'not-set-up',
  'auth/unauthorized-domain': 'not-set-up',
  'auth/operation-not-allowed': 'not-set-up',
  'auth/configuration-not-found': 'not-set-up',
};

/**
 * What the account gate (`services/account-gate`) puts in every refusal. The
 * library calls that `auth/internal-error`, as it does Google's script not
 * loading, but keeps the service's message; whatever words are around it, only
 * the gate says this one. A unit test holds it to the gate's own.
 */
export const NOT_INVITED = 'U8G2GL_NOT_INVITED';

// turnedAway
// Whether an error is the account gate's refusal.
function turnedAway(cause: unknown): boolean {
  const message = (cause as { message?: unknown } | null | undefined)?.message;
  return typeof message === 'string' && message.includes(NOT_INVITED);
}

/** @brief The code of a thrown error; empty when it has none. */
export function codeOf(cause: unknown): string {
  const code = (cause as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'string' ? code : '';
}

/**
 * @brief The problem in a thrown error.
 *
 * @param cause  What was thrown.
 * @param online What the browser says of its connection: offline explains a failure of no known kind.
 * @param chosen The provider the author pressed, if this was a sign-in.
 * @return Undefined for what the author did on purpose, which needs no words.
 */
export function problemOf(cause: unknown, online: boolean, chosen?: ProviderId): AccountProblem | undefined {
  const code = codeOf(cause);
  if (SILENT.has(code)) return undefined;
  if (turnedAway(cause)) return { kind: 'not-invited', code };
  const kind = KINDS[code] ?? 'unknown';
  if (!online && (kind === 'unknown' || kind === 'could-not-start')) return { kind: 'offline', code };
  // There are two providers, so the account was made with the one not pressed.
  if (kind === 'other-provider') return { kind, code, use: chosen === 'github' ? 'google' : 'github' };
  return { kind, code };
}
