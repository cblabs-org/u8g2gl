/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/allow-list.ts
 * Purpose: Who may have an account: reads the list the service is started
 *          with, and decides about one person. Everything uncertain is a no,
 *          so a mistake in the list closes the site rather than opening it.
 * Description: Pure functions. A reason is a fixed code that names nobody, so
 *              it can be logged.
 *
 *              Each sign-in is judged by itself, in one of two ways:
 *              - By address, whichever provider is used. The address is the
 *                account's, and counts only when a provider verified it:
 *                otherwise anyone could write an invited person's address into
 *                an account of their own. The project keeps one account to an
 *                address, so every provider linked to a verified one is its
 *                owner's.
 *              - By GitHub account ID, for a sign-in with GitHub and no other,
 *                because Firebase never counts GitHub's addresses as verified.
 *                A listed GitHub account that is linked to the account does not
 *                let in a sign-in with Google: that is another identity, which
 *                the list does not name.
 *
 * Exports:
 * - AllowList:     A usable list, or why there is none
 * - Person:        What is known of somebody signing in
 * - readList():    The list from its text
 * - Refused:       Why somebody is turned away
 * - whyRefused():  The reason, or undefined for someone who may come in
 */

/** The list, or what is wrong with its text. `entry` counts from 1. */
export type AllowList =
  | { readonly addresses: ReadonlySet<string>; readonly githubIds: ReadonlySet<string> }
  | { readonly fault: 'missing' | 'empty' }
  | { readonly fault: 'malformed'; readonly entry: number };

/** Somebody signing in. The address is the token's, whatever it is, and still to be judged. */
export interface Person {
  readonly email: unknown;
  /** Only `true` counts. */
  readonly emailVerified: unknown;
  /** For a sign-in with GitHub, and no other: the account's ID, or undefined when the token does not settle it. */
  readonly github?: { readonly id: string | undefined };
}

export type Refused = 'bad-list' | 'no-address' | 'unverified-address' | 'no-github-id' | 'not-listed';

/**
 * An address in printable ASCII. Anything else is refused, not converted:
 * lower-casing turns some other alphabets' letters into these.
 */
const ADDRESS = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

/**
 * A GitHub entry: the account's number, never its handle, which its owner can
 * give up and a stranger then take. Written one way only, as it is compared as text.
 */
const GITHUB_ENTRY = /^github:([1-9]\d*)$/;

/** An address as it is compared, or undefined when it is not one. */
function comparable(text: string): string | undefined {
  const address = text.trim();
  return ADDRESS.test(address) ? address.toLowerCase() : undefined;
}

/**
 * The list from its text: addresses and `github:<account ID>`, one to a line
 * or with commas between.
 * One bad entry spoils the list, because the text is then not what was meant.
 * @param text The setting; undefined when it was not given
 */
export function readList(text: string | undefined): AllowList {
  if (text === undefined) return { fault: 'missing' };
  const entries = text.split(/[\n,]/).filter((entry) => entry.trim() !== '');
  if (entries.length === 0) return { fault: 'empty' };
  const addresses = new Set<string>();
  const githubIds = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const githubId = GITHUB_ENTRY.exec(entry.trim())?.[1];
    const address = comparable(entry);
    if (githubId !== undefined) githubIds.add(githubId);
    else if (address !== undefined) addresses.add(address);
    else return { fault: 'malformed', entry: index + 1 };
  }
  return { addresses, githubIds };
}

/** Whether a person is turned away, and why. */
export function whyRefused(list: AllowList, { email, emailVerified, github }: Person): Refused | undefined {
  if (!('addresses' in list)) return 'bad-list';

  // --- Step 1: Either way in is enough ---
  const address = typeof email === 'string' && emailVerified === true ? comparable(email) : undefined;
  if (address !== undefined && list.addresses.has(address)) return undefined;
  if (github?.id !== undefined && list.githubIds.has(github.id)) return undefined;

  // --- Step 2: Why neither was, for whoever keeps the list ---
  if (github !== undefined) return github.id === undefined ? 'no-github-id' : 'not-listed';
  if (typeof email !== 'string' || email.trim() === '') return 'no-address';
  return emailVerified === true ? 'not-listed' : 'unverified-address';
}
