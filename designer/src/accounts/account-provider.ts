/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/account-provider.ts
 * Purpose: What the designer needs from whoever keeps its accounts (H-1 B3),
 *          so the rest of it knows nothing of Firebase: the library is one
 *          file behind this interface (`firebase-provider.ts`), in a chunk of
 *          its own, and the browser tests put a pretend one in its place.
 * Description: Types and constants only. Every call that fails throws an error
 *              whose `code` is Firebase's (`auth/popup-blocked`), which
 *              `account-problem.ts` turns into something to say.
 *
 * Exports:
 * - TERMS_VERSION:    The terms of service agreed to today
 * - BUILDING_ON_MAX:  The longest answer to "What are you building on?"
 * - ProviderId:       Who can vouch for a person
 * - PROVIDER_NAMES:   Their names
 * - Person:           Someone signed in, as the provider tells it
 * - Answers:          What a person chooses
 * - Profile:          All that `users/{uid}` holds
 * - AccountProvider:  The interface
 */

/** The version of the terms of service a person agrees to: the one `docs/hosting/terms-of-service.md` names, which a unit test checks. */
export const TERMS_VERSION = 'draft-2';

/** The longest answer `infra/workload/firestore.rules` takes, in characters. */
export const BUILDING_ON_MAX = 200;

/** Who can vouch for a person. */
export type ProviderId = 'github' | 'google';

export const PROVIDER_NAMES: Readonly<Record<ProviderId, string>> = { github: 'GitHub', google: 'Google' };

/** Someone signed in. */
export interface Person {
  readonly uid: string;
  /** Empty when the provider gives none, as GitHub may. */
  readonly name: string;
  /** Empty when the provider gives none. */
  readonly email: string;
  /** Whom they sign in with: one, or both when the two share an email address. */
  readonly providers: readonly ProviderId[];
}

/** What a person chooses, on joining and later. */
export interface Answers {
  /** Empty for no answer. */
  readonly buildingOn: string;
  readonly emailConsent: boolean;
}

/** All that `users/{uid}` holds. */
export interface Profile extends Answers {
  readonly createdAt: Date;
  readonly termsVersion: string;
  readonly termsAcceptedAt: Date;
  /** Undefined without consent. */
  readonly emailConsentAt: Date | undefined;
}

/** Whoever keeps the accounts. */
export interface AccountProvider {
  /** Who is signed in in this browser, once that is known. */
  current(): Promise<Person | undefined>;
  /** Calls back whenever that changes, in this tab or another. */
  onChange(listener: (person: Person | undefined) => void): void;
  /** Signs in, in a pop-up. Call it from a click. `isNew` when this made the account. */
  signIn(provider: ProviderId): Promise<{ readonly person: Person; readonly isNew: boolean }>;
  /** The same person signs in again, in a pop-up; anyone else is refused. Call it from a click. */
  signInAgain(): Promise<void>;
  /** Seconds since the person last signed in, by the service's own clock. */
  signInAge(): Promise<number>;
  /** The person's profile; undefined when there is none. */
  readProfile(): Promise<Profile | undefined>;
  /** Makes the profile, with agreement to TERMS_VERSION as of now. */
  createProfile(answers: Answers): Promise<void>;
  /** Changes the answers, and nothing else. */
  updateProfile(before: Profile, answers: Answers): Promise<void>;
  /** Deletes the profile. There being none is no failure. */
  deleteProfile(): Promise<void>;
  /** Deletes the account itself, which the service allows only soon after signing in. */
  deleteAccount(): Promise<void>;
  signOut(): Promise<void>;
}
