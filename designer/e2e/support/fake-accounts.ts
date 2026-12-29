/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/fake-accounts.ts
 * Purpose: Pretend accounts for the browser tests (H-1 B3), so the very build
 *          that ships is tested in three engines with no service, no pop-up of
 *          anybody's and no hook in the build. The real library is tested
 *          against Google's emulators (`e2e/accounts/`).
 * Description: The designer has its sign-in library in a chunk of its own,
 *              behind the `AccountProvider` interface. `fakeAccounts()` answers
 *              the request for that chunk with a module that has the same one
 *              export. Its accounts are in the page's own storage, under a
 *              name of its own, so they outlive a page load and a test can
 *              read and change them.
 *
 * Exports:
 * - FakeWorld:       The pretend service's accounts and faults
 * - ANN:             A person to sign in as
 * - fakeAccounts():  Put it in place, with accounts if given
 * - ANN_IS_MEMBER:   Accounts in which Ann has joined and is signed in
 * - ANN_AGREED_BEFORE: The same, from before the terms changed, with a yes to the emails of then
 * - world():         Read it
 * - setWorld():      Change it
 */

import type { Page } from '@playwright/test';
import { TERMS_VERSION, type AccountProvider, type Answers, type Person, type Profile } from '../../src/accounts/account-provider';

/** A profile with its dates as text, as storage keeps them. */
type KeptProfile = Omit<Profile, 'createdAt' | 'termsAcceptedAt' | 'emailConsentAt'> & {
  readonly createdAt: string;
  readonly termsAcceptedAt: string;
  readonly emailConsentAt?: string;
};

/** The pretend service. */
export interface FakeWorld {
  /** Every account, by uid. */
  accounts: Record<string, { person: Person; profile?: KeptProfile }>;
  /** Who is signed in in this browser. */
  current: string | null;
  /** Who signs in next, whichever provider is pressed. */
  next: Person;
  /** The next call of each name throws this: a code, and after a space whatever else its message says. */
  faults: Record<string, string>;
  /** Seconds since the last sign-in. */
  age: number;
  /** Every call, in order. */
  calls: string[];
}

export const ANN: Person = { uid: 'ann', name: 'Ann Example', email: 'ann@example.com', providers: ['github'] };

const EMPTY: FakeWorld = { accounts: {}, current: null, next: ANN, faults: {}, age: 0, calls: [] };

// annWhoAgreedTo
// Accounts in which Ann has joined and is signed in.
//   termsVersion — the terms she agreed to
//   emails       — her answer about emails
const annWhoAgreedTo = (termsVersion: string, emails: Pick<KeptProfile, 'emailConsent' | 'emailConsentAt'>): Partial<FakeWorld> => ({
  accounts: {
    ann: {
      person: ANN,
      profile: { buildingOn: 'a clock', ...emails, createdAt: '2026-12-01T12:00:00Z', termsVersion, termsAcceptedAt: '2026-12-01T12:00:00Z' },
    },
  },
  current: 'ann',
});

export const ANN_IS_MEMBER = annWhoAgreedTo(TERMS_VERSION, { emailConsent: false });
export const ANN_AGREED_BEFORE = annWhoAgreedTo('draft-1', { emailConsent: true, emailConsentAt: '2026-12-01T12:00:00Z' });

// openFake
// The chunk's one export, run in the page; it can use nothing outside itself.
//   key   — where in the page's storage the accounts are
//   terms — the version of the terms agreed to
async function openFake(key: string, terms: string): Promise<AccountProvider> {
  const read = (): FakeWorld => JSON.parse(localStorage.getItem(key) ?? 'null') as FakeWorld;
  const change = (edit: (world: FakeWorld) => void): void => {
    const world = read();
    edit(world);
    localStorage.setItem(key, JSON.stringify(world));
  };
  const step = (name: string): void => {
    const fault = read().faults[name];
    change((world) => {
      world.calls.push(name);
      delete world.faults[name];
    });
    if (fault !== undefined) throw Object.assign(new Error(fault), { code: fault.split(' ')[0] });
  };
  const mine = (world: FakeWorld): { person: Person; profile?: KeptProfile } => {
    const account = world.accounts[world.current ?? ''];
    if (account === undefined) throw Object.assign(new Error('nobody'), { code: 'auth/user-token-expired' });
    return account;
  };
  const now = (): string => new Date().toISOString();
  // Dates written together are one moment, as the server's are.
  const answered = ({ buildingOn, emailConsent }: Answers, at = now()): Pick<KeptProfile, 'buildingOn' | 'emailConsent' | 'emailConsentAt'> => ({
    buildingOn,
    emailConsent,
    ...(emailConsent ? { emailConsentAt: at } : {}),
  });
  step('open');
  return {
    current: async () => {
      const world = read();
      return world.current === null ? undefined : world.accounts[world.current]?.person;
    },
    onChange: () => undefined,
    signIn: async (provider) => {
      step(`signIn ${provider}`);
      const { next, accounts } = read();
      const isNew = accounts[next.uid] === undefined;
      change((world) => {
        world.accounts[next.uid] ??= { person: { ...next, providers: [provider] } };
        world.current = next.uid;
        world.age = 0;
      });
      return { person: mine(read()).person, isNew };
    },
    signInAgain: async () => {
      step('signInAgain');
      change((world) => (world.age = 0));
    },
    signInAge: async () => read().age,
    readProfile: async () => {
      step('readProfile');
      const profile = mine(read()).profile;
      if (profile === undefined) return undefined;
      return {
        ...profile,
        createdAt: new Date(profile.createdAt),
        termsAcceptedAt: new Date(profile.termsAcceptedAt),
        emailConsentAt: profile.emailConsentAt === undefined ? undefined : new Date(profile.emailConsentAt),
      };
    },
    createProfile: async (answers) => {
      step('createProfile');
      change((world) => (mine(world).profile = { ...answered(answers), createdAt: now(), termsVersion: terms, termsAcceptedAt: now() }));
    },
    updateProfile: async (_before, answers) => {
      step('updateProfile');
      change((world) => {
        const account = mine(world);
        if (account.profile === undefined) return;
        const { emailConsentAt: _, ...rest } = account.profile;
        account.profile = { ...rest, ...answered(answers) };
      });
    },
    agreeToTerms: async (emailConsent) => {
      step('agreeToTerms');
      change((world) => {
        const account = mine(world);
        if (account.profile === undefined) return;
        const { emailConsentAt: _, ...rest } = account.profile;
        const at = now();
        account.profile = { ...rest, ...answered({ buildingOn: rest.buildingOn, emailConsent }, at), termsVersion: terms, termsAcceptedAt: at };
      });
    },
    deleteProfile: async () => {
      step('deleteProfile');
      change((world) => delete mine(world).profile);
    },
    deleteAccount: async () => {
      step('deleteAccount');
      change((world) => {
        delete world.accounts[world.current ?? ''];
        world.current = null;
      });
    },
    signOut: async () => {
      step('signOut');
      change((world) => (world.current = null));
    },
  };
}

/** Where in the page's storage the pretend accounts are. */
const KEY = 'test.fake-accounts';

/**
 * @brief Puts pretend accounts behind every page of a test. Call it before
 *        the page is opened.
 * @param start What there is at first; nobody when omitted.
 */
export async function fakeAccounts(page: Page, start: Partial<FakeWorld> = {}): Promise<void> {
  await page.addInitScript(
    ([key, world, signedIn]) => {
      if (location.protocol === 'about:' || localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, world);
      if (signedIn) localStorage.setItem('u8g2gl.signed-in', '1');
    },
    [KEY, JSON.stringify({ ...EMPTY, ...start }), (start.current ?? null) !== null] as const,
  );
  await page.route(/\/assets\/firebase-provider-[^/]*\.js$/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: `const open = ${openFake.toString()};\nexport const openProvider = () => open(${JSON.stringify(KEY)}, ${JSON.stringify(TERMS_VERSION)});\n` }),
  );
}

/** @brief The pretend service as it is now. */
export async function world(page: Page): Promise<FakeWorld> {
  return JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY)) ?? 'null') as FakeWorld;
}

/** @brief Changes part of the pretend service. */
export async function setWorld(page: Page, change: Partial<FakeWorld>): Promise<void> {
  await page.evaluate(([key, edit]) => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? '{}'), ...JSON.parse(edit) })), [
    KEY,
    JSON.stringify(change),
  ] as const);
}
