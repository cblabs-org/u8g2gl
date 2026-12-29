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
 *              it can be logged. An address counts only when the provider says
 *              it verified it: otherwise anyone could write an invited
 *              person's address into an account of their own.
 *
 * Exports:
 * - AllowList:     A usable list, or why there is none
 * - readList():    The list from its text
 * - Refused:       Why somebody is turned away
 * - whyRefused():  The reason, or undefined for someone who may come in
 */

/** The list, or what is wrong with its text. `entry` counts from 1. */
export type AllowList =
  | { readonly addresses: ReadonlySet<string> }
  | { readonly fault: 'missing' | 'empty' }
  | { readonly fault: 'malformed'; readonly entry: number };

export type Refused = 'bad-list' | 'no-address' | 'unverified-address' | 'not-listed';

/**
 * An address in printable ASCII. Anything else is refused, not converted:
 * lower-casing turns some other alphabets' letters into these.
 */
const ADDRESS = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

/** An address as it is compared, or undefined when it is not one. */
function comparable(text: string): string | undefined {
  const address = text.trim();
  return ADDRESS.test(address) ? address.toLowerCase() : undefined;
}

/**
 * The list from its text: addresses, one to a line or with commas between.
 * One bad entry spoils the list, because the text is then not what was meant.
 * @param text The setting; undefined when it was not given
 */
export function readList(text: string | undefined): AllowList {
  if (text === undefined) return { fault: 'missing' };
  const entries = text.split(/[\n,]/).filter((entry) => entry.trim() !== '');
  if (entries.length === 0) return { fault: 'empty' };
  const addresses = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const address = comparable(entry);
    if (address === undefined) return { fault: 'malformed', entry: index + 1 };
    addresses.add(address);
  }
  return { addresses };
}

/**
 * Whether a person is turned away, and why.
 * @param list     The list
 * @param email    Their address, as the signed token has it, whatever it is
 * @param verified Whether the provider verified it; only `true` counts
 */
export function whyRefused(list: AllowList, email: unknown, verified: unknown): Refused | undefined {
  if (!('addresses' in list)) return 'bad-list';
  if (typeof email !== 'string' || email.trim() === '') return 'no-address';
  if (verified !== true) return 'unverified-address';
  const address = comparable(email);
  return address !== undefined && list.addresses.has(address) ? undefined : 'not-listed';
}
