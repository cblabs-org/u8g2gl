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
 * Description: Types, constants and one rule. Every call that fails throws an error
 *              whose `code` is Firebase's (`auth/popup-blocked`), which
 *              `account-problem.ts` turns into something to say.
 *
 * Exports:
 * - TERMS_VERSION:    The terms of service agreed to today
 * - TERMS_CHANGE:     Who is asked to agree to them again, and what they are told
 * - termsAgreed():    Whether agreeing to a version is agreeing to today's
 * - BUILDING_ON_MAX:  The longest answer to "What are you building on?"
 * - ProviderId:       Who can vouch for a person
 * - PROVIDER_NAMES:   Their names
 * - Person:           Someone signed in, as the provider tells it
 * - Answers:          What a person chooses
 * - Profile:          All that `users/{uid}` holds
 * - AccountProvider:  The interface
 */

/** The version of the terms of service a person agrees to: the one `docs/hosting/terms-of-service.md` names, which a unit test checks. */
export const TERMS_VERSION = '1';

/**
 * The choice made when the terms last changed: who is asked to agree again.
 * Anyone who agreed to a version that is neither today's nor listed here is.
 * A unit test fails until this names today's version, so that no change of the
 * terms goes out without the choice. Whoever is asked is asked about emails as
 * well, unticked, because version 1 changed what they are about; when the
 * question has not changed since, `account-box.tsx` should keep a yes.
 */
export const TERMS_CHANGE: { readonly to: string; readonly stillGood: readonly string[]; readonly whatChanged: string } = {
  /** The version this choice is about. */
  to: '1',
  /**
   * Earlier versions that count as agreeing to it. For a change that does not
   * matter to a member, such as a spelling, add the version before and keep
   * those listed; for one that does, empty the list.
   */
  stillGood: [],
  /** Said to whoever is asked: everything that has changed for the oldest version still asked about, in a sentence or two. */
  whatChanged: 'U8G2GL has reached version 1.0, so the terms no longer call the service a beta. It is still free, and what you can expect from us, and we from you, is the same.',
};

/** @brief Whether somebody who agreed to a version of the terms need not be asked again. One nobody listed must ask. */
export function termsAgreed(version: string): boolean {
  return version === TERMS_VERSION || TERMS_CHANGE.stillGood.includes(version);
}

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

/**
 * All that `users/{uid}` holds. A yes to emails answers the question as it was
 * asked with the version of the terms beside it: one given with a version that
 * `termsAgreed()` refuses is no yes to today's question.
 */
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
  /**
   * Records agreement to TERMS_VERSION as of now, with the answer about emails
   * given beside it, a yes dated now whatever was there. Changes nothing else.
   */
  agreeToTerms(emailConsent: boolean): Promise<void>;
  /** Deletes the profile. There being none is no failure. */
  deleteProfile(): Promise<void>;
  /** Deletes the account itself, which the service allows only soon after signing in. */
  deleteAccount(): Promise<void>;
  signOut(): Promise<void>;
}
