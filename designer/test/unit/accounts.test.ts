/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/accounts.test.ts
 * Purpose: The account's rules that need no browser (H-1 B3): which hosts have
 *          accounts; who is asked again when the terms change; that nothing is loaded until it is needed; who is a
 *          member and who has yet to agree; that leaving the first-time step
 *          keeps nobody; the order of a deletion and what a failure part-way
 *          leaves; what is said of every problem; and where a build may put
 *          the sign-in library.
 * Description: The session on a pretend provider that records every call and
 *              fails where a test tells it to, with a clock the test moves.
 *
 * Exports: none; Playwright runner tests.
 */

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, GoogleAuthProvider, initializeAuth, signInWithCredential } from 'firebase/auth';
import { libraryProblems, type BuiltChunk } from '../../scripts/accounts-chunk';
import { NOT_INVITED as GATE_WORD, NOT_INVITED_MESSAGE } from '../../../services/account-gate/src/refusal';
import { NOT_INVITED, problemOf, type ProblemKind } from '../../src/accounts/account-problem';
import { TERMS_CHANGE, TERMS_VERSION, termsAgreed, type AccountProvider, type Answers, type Person, type Profile } from '../../src/accounts/account-provider';
import { AccountSession, SIGNED_IN_FLAG } from '../../src/accounts/account-session';
import { problemText } from '../../src/accounts/account-text';
import { accountsOffered, landingSite } from '../../src/accounts/accounts-switch';

const ANN: Person = { uid: 'ann', name: 'Ann Example', email: 'ann@example.com', providers: ['github'] };
const ANSWERS: Answers = { buildingOn: 'a clock', emailConsent: false };
const profileOf = (answers: Answers): Profile => ({
  ...answers,
  createdAt: new Date(1),
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: new Date(1),
  emailConsentAt: answers.emailConsent ? new Date(1) : undefined,
});
/** Ann's profile from before the terms changed: a different version, date and answers. */
const OLDER: Profile = { ...profileOf({ buildingOn: 'a lamp', emailConsent: true }), termsVersion: 'draft-1', termsAcceptedAt: new Date(0) };
/** An error with a code; anything after a space is only in its message. */
const failure = (text: string): Error => Object.assign(new Error(text), { code: text.split(' ')[0] });

/** The provider, with a memory of accounts, and faults to order. */
class PretendProvider implements AccountProvider {
  readonly calls: string[] = [];
  /** The next call of a name throws this code. */
  readonly faults = new Map<string, string>();
  person: Person | undefined;
  accounts = new Set<string>();
  profiles = new Map<string, Profile>();
  age = 0;
  changed: (person: Person | undefined) => void = () => undefined;

  private step(name: string): void {
    this.calls.push(name);
    const code = this.faults.get(name);
    this.faults.delete(name);
    if (code !== undefined) throw failure(code);
  }
  private uid(): string {
    if (this.person === undefined) throw failure('auth/invalid-user-token');
    return this.person.uid;
  }
  async current(): Promise<Person | undefined> {
    this.step('current');
    return this.person;
  }
  onChange(listener: (person: Person | undefined) => void): void {
    this.changed = listener;
  }
  async signIn(): Promise<{ person: Person; isNew: boolean }> {
    this.step('signIn');
    const isNew = !this.accounts.has(ANN.uid);
    this.accounts.add(ANN.uid);
    this.person = ANN;
    return { person: ANN, isNew };
  }
  async signInAgain(): Promise<void> {
    this.step('signInAgain');
  }
  async signInAge(): Promise<number> {
    this.step('signInAge');
    return this.age;
  }
  async readProfile(): Promise<Profile | undefined> {
    this.step('readProfile');
    return this.profiles.get(this.uid());
  }
  async createProfile(answers: Answers): Promise<void> {
    this.step('createProfile');
    this.profiles.set(this.uid(), profileOf(answers));
  }
  async updateProfile(_before: Profile, answers: Answers): Promise<void> {
    this.step('updateProfile');
    this.profiles.set(this.uid(), profileOf(answers));
  }
  async agreeToTerms(emailConsent: boolean): Promise<void> {
    this.step('agreeToTerms');
    const before = this.profiles.get(this.uid());
    if (before === undefined) return;
    this.profiles.set(this.uid(), { ...before, termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(2), emailConsent, emailConsentAt: emailConsent ? new Date(2) : undefined });
  }
  async deleteProfile(): Promise<void> {
    this.step('deleteProfile');
    this.profiles.delete(this.uid());
  }
  async deleteAccount(): Promise<void> {
    this.step('deleteAccount');
    this.accounts.delete(this.uid());
    this.person = undefined;
  }
  async signOut(): Promise<void> {
    this.step('signOut');
    this.person = undefined;
  }
}

// setUp
// A session on a pretend provider.
//   flagged — whether somebody has signed in in this browser before
function setUp(flagged = false) {
  const provider = new PretendProvider();
  const kept = new Map<string, string>(flagged ? [[SIGNED_IN_FLAG, '1']] : []);
  const world = { provider, kept, loads: 0, loadFails: undefined as string | undefined, folderFails: false, forgotten: 0, now: 0, online: true };
  const session = new AccountSession({
    load: async () => {
      world.loads += 1;
      if (world.loadFails !== undefined) throw failure(world.loadFails);
      return provider;
    },
    storage: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value), removeItem: (key) => void kept.delete(key) },
    forgetFolder: async () => {
      provider.calls.push('forgetFolder');
      if (world.folderFails) throw new Error('blocked');
      world.forgotten += 1;
    },
    online: () => world.online,
    now: () => world.now,
  });
  return { session, world, provider };
}

// member
// A session with Ann signed in and a member, and the calls so far forgotten.
async function member() {
  const made = setUp();
  await made.session.signIn('github');
  await made.session.join(ANSWERS);
  expect(made.session.state.get().kind).toBe('member');
  made.provider.calls.length = 0;
  return made;
}

// agreedBefore
// A session in which Ann has an account that agreed to older terms.
//   signedIn — whether she is still signed in in this browser, and the page has just opened
function agreedBefore(signedIn: boolean) {
  const made = setUp(signedIn);
  made.provider.accounts.add(ANN.uid);
  made.provider.profiles.set(ANN.uid, OLDER);
  if (signedIn) made.provider.person = ANN;
  return made;
}

// The browser's folder picker, which this process has none of.
const withFolders = (): void => void Object.assign(globalThis, { window: { showDirectoryPicker: () => undefined } });
test.afterEach(() => {
  Reflect.deleteProperty(globalThis, 'window');
});

test('the hosted designer, its development site and this computer have accounts, and nowhere else; each host has its own landing site', () => {
  for (const host of ['localhost', '127.0.0.1', 'design.dev.u8g2gl.com']) {
    expect(accountsOffered(host), host).toBe(true);
    expect(landingSite(host), host).toBe('https://dev.u8g2gl.com');
  }
  expect(accountsOffered('design.u8g2gl.com')).toBe(true);
  expect(landingSite('design.u8g2gl.com')).toBe('https://u8g2gl.com');
  // Look-alikes, the project's other addresses, and a copy somewhere else.
  const others = [
    'design.u8g2gl.com.example.org', 'design.dev.u8g2gl.com.example.org', 'xdesign.u8g2gl.com', 'design-u8g2gl.com', 'a.design.u8g2gl.com', 'design.u8g2gl.co',
    'u8g2gl.com', 'www.u8g2gl.com', 'dev.u8g2gl.com', 'u8g2gl-prod-designer.web.app', 'designer.example.org', 'xlocalhost', '192.168.1.20', '',
  ];
  for (const host of others) {
    expect(accountsOffered(host), host).toBe(false);
    expect(landingSite(host), host).toBe('https://u8g2gl.com');
  }
});

test('the terms agreed to are the ones published', () => {
  const terms = readFileSync(new URL('../../../docs/hosting/terms-of-service.md', import.meta.url), 'utf8');
  const [, version] = /^Version: ([^,]+), \d{1,2} \w+ \d{4}\.$/m.exec(terms) ?? [];
  expect(version?.replaceAll(' ', '-')).toBe(TERMS_VERSION);
  // The longest the database's rules take.
  expect(TERMS_VERSION.length).toBeLessThanOrEqual(20);
});

test('whoever changes the terms has chosen who is asked again; anything nobody listed is asked', () => {
  expect(TERMS_CHANGE.to, 'choose in TERMS_CHANGE who is asked about the new version').toBe(TERMS_VERSION);
  expect(TERMS_CHANGE.whatChanged).toMatch(/^[A-Z].*\.$/);
  expect(termsAgreed(TERMS_VERSION)).toBe(true);
  for (const good of TERMS_CHANGE.stillGood) expect(termsAgreed(good), good).toBe(true);
  for (const other of ['draft-1', 'draft-2', '', 'undefined', `${TERMS_VERSION}0`, ` ${TERMS_VERSION}`]) expect(termsAgreed(other), other).toBe(false);
});

test('nothing is loaded until the box is opened, or for somebody who has signed in here before', async () => {
  const { session, world } = setUp();
  session.resume();
  expect((await session.settled()).kind).toBe('signed-out');
  expect(world.loads).toBe(0);
  session.openBox();
  await expect.poll(() => session.busy.get()).toBeUndefined();
  expect(world.loads).toBe(1);

  const back = setUp(true);
  back.provider.person = ANN;
  back.provider.profiles.set(ANN.uid, profileOf(ANSWERS));
  back.session.resume();
  expect(back.session.state.get().kind).toBe('checking');
  expect(await back.session.settled()).toMatchObject({ kind: 'member', person: ANN });
  expect(back.session.showing()).toBe(false);
});

test('a flag with nobody behind it is removed', async () => {
  const { session, world } = setUp(true);
  session.resume();
  expect((await session.settled()).kind).toBe('signed-out');
  expect(world.kept.size).toBe(0);
});

test('joining: signed in without a profile is not a member; agreeing makes one; the flag says nothing of who', async () => {
  const { session, world, provider } = setUp();
  let went = 0;
  withFolders();
  session.forFolder(() => (went += 1));
  await expect.poll(() => session.busy.get()).toBeUndefined();
  await session.signIn('github');
  expect(session.state.get()).toEqual({ kind: 'needs-profile', person: ANN });
  expect(session.showing()).toBe(true);
  expect(went, 'not a member yet').toBe(0);
  await session.join({ buildingOn: 'a clock', emailConsent: true });
  expect(session.state.get()).toMatchObject({ kind: 'member', profile: { buildingOn: 'a clock', emailConsent: true, termsVersion: TERMS_VERSION } });
  expect(went, 'and on to the folder').toBe(1);
  expect(session.showing()).toBe(false);
  expect([...world.kept]).toEqual([[SIGNED_IN_FLAG, '1']]);
  expect(provider.accounts.size).toBe(1);
});

test('joining again after a lost answer changes the profile made, rather than being refused', async () => {
  const { session, provider } = setUp();
  await session.signIn('github');
  // Made, and then the read that would have said so fails.
  provider.calls.length = 0;
  const read = provider.readProfile.bind(provider);
  let reads = 0;
  provider.readProfile = async () => {
    reads += 1;
    if (reads === 2) throw failure('unavailable');
    return read();
  };
  await session.join(ANSWERS);
  expect(session.state.get().kind).toBe('needs-profile');
  expect(session.problem.get()?.kind).toBe('offline');
  await session.join({ ...ANSWERS, buildingOn: 'a lamp' });
  expect(provider.calls.filter((call) => call.endsWith('eProfile'))).toEqual(['createProfile', 'updateProfile']);
  expect(session.state.get()).toMatchObject({ kind: 'member', profile: { buildingOn: 'a lamp' } });
});

test('a returning member goes straight in, and to where they were going', async () => {
  const { session, provider } = setUp();
  provider.accounts.add(ANN.uid);
  provider.profiles.set(ANN.uid, profileOf(ANSWERS));
  withFolders();
  let went = 0;
  session.forFolder(() => (went += 1));
  await expect.poll(() => session.busy.get()).toBeUndefined();
  await session.signIn('google');
  expect([session.state.get().kind, session.showing(), went]).toEqual(['member', false, 1]);
  session.forFolder(() => (went += 1));
  expect(went, 'a member is asked nothing').toBe(2);
});

test('a browser without folders is not asked to sign in for one', () => {
  Object.assign(globalThis, { window: {} });
  const { session, world } = setUp();
  let went = 0;
  session.forFolder(() => (went += 1));
  expect([went, session.showing(), world.loads]).toEqual([1, false, 0]);
});

test('older terms: asked on signing in and on a later visit; no member until they agree, with an answer about emails; an old yes is not one; and on to the folder', async () => {
  for (const [signedIn, emails] of [[false, false], [false, true], [true, false], [true, true]] as const) {
    const { session, provider } = agreedBefore(signedIn);
    withFolders();
    let went = 0;
    if (signedIn) {
      session.resume();
      await session.settled();
      expect(session.showing(), 'asked without being pressed').toBe(true);
    } else {
      await session.signIn('github');
    }
    expect(session.state.get()).toEqual({ kind: 'needs-terms', person: ANN, profile: OLDER });
    await expect.poll(() => session.busy.get()).toBeUndefined();
    session.forFolder(() => (went += 1));
    await expect.poll(() => session.busy.get()).toBeUndefined();
    expect([went, session.showing()], 'the folder waits').toEqual([0, true]);

    await session.agreeToTerms(emails);
    // A yes is dated by this answer, not by the one to the older question.
    const agreed = { ...OLDER, termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(2), emailConsent: emails, emailConsentAt: emails ? new Date(2) : undefined };
    expect(session.state.get()).toEqual({ kind: 'member', person: ANN, profile: agreed });
    expect(provider.profiles.get(ANN.uid)).toEqual(agreed);
    expect([went, session.showing()]).toEqual([1, false]);
    expect(provider.calls.filter((call) => /^(create|update|delete)/.test(call))).toEqual([]);
  }
});

test('older terms, not now: closing changes nothing, and it is asked again when pressed and on the next visit', async () => {
  const { session, provider, world } = agreedBefore(true);
  session.resume();
  await session.settled();
  await expect.poll(() => session.busy.get()).toBeUndefined();
  session.closeBox();
  expect([session.showing(), session.state.get().kind, world.kept.size]).toEqual([false, 'needs-terms', 1]);
  // Closed again while the profile is being read afresh: it stays closed.
  session.openBox();
  session.closeBox();
  await expect.poll(() => session.busy.get()).toBeUndefined();
  expect([session.showing(), session.state.get().kind]).toEqual([false, 'needs-terms']);
  session.openBox();
  expect(session.showing()).toBe(true);
  expect(provider.profiles.get(ANN.uid)).toBe(OLDER);
});

test('older terms, not agreed: signing out keeps the account and its answers; signing in asks again', async () => {
  const { session, provider, world } = agreedBefore(false);
  await session.signIn('github');
  // Leaving is the first-time step's, which deletes. It does nothing here.
  await session.leave();
  expect(session.state.get().kind).toBe('needs-terms');
  await session.signOut();
  expect([session.state.get().kind, session.showing(), world.kept.size]).toEqual(['signed-out', false, 0]);
  expect([provider.accounts.size, provider.profiles.get(ANN.uid)]).toEqual([1, OLDER]);
  expect(provider.calls.filter((call) => call.startsWith('delete'))).toEqual([]);
  await session.signIn('google');
  expect(session.state.get().kind).toBe('needs-terms');
});

test('older terms: the account can be deleted from there, as from the panel', async () => {
  const { session, provider } = agreedBefore(true);
  provider.age = 600;
  session.resume();
  await session.settled();
  await expect.poll(() => session.busy.get()).toBeUndefined();
  await session.prepareDelete();
  provider.calls.length = 0;
  await session.deleteAccount();
  expect(provider.calls).toEqual(['signInAgain', 'forgetFolder', 'deleteProfile', 'deleteAccount']);
  expect([session.state.get().kind, provider.accounts.size, provider.profiles.size]).toEqual(['signed-out', 0, 0]);
});

test('older terms, with no connection: said, nothing lost, and the next try works without agreeing twice', async () => {
  const { session, provider } = agreedBefore(false);
  await session.signIn('github');
  withFolders();
  let went = 0;

  // --- Read afresh on the way to a folder, and not reached: still asked, not "could not be read" ---
  provider.faults.set('readProfile', 'unavailable');
  session.forFolder(() => (went += 1));
  await expect.poll(() => session.busy.get()).toBeUndefined();
  expect([session.state.get().kind, session.problem.get()?.kind, session.showing()]).toEqual(['needs-terms', 'offline', true]);

  // --- The write refused ---
  provider.faults.set('agreeToTerms', 'unavailable');
  await session.agreeToTerms(true);
  expect([session.state.get().kind, session.problem.get()?.kind, provider.profiles.get(ANN.uid)]).toEqual(['needs-terms', 'offline', OLDER]);

  // --- Written, and the answer lost ---
  provider.calls.length = 0;
  const read = provider.readProfile.bind(provider);
  let reads = 0;
  provider.readProfile = async () => {
    reads += 1;
    if (reads === 2) throw failure('unavailable');
    return read();
  };
  await session.agreeToTerms(true);
  expect([session.state.get().kind, session.problem.get()?.kind, went]).toEqual(['needs-terms', 'offline', 0]);
  // The tick about emails taken off before trying again is the answer kept.
  await session.agreeToTerms(false);
  expect(provider.calls.filter((call) => call === 'agreeToTerms')).toHaveLength(1);
  expect(provider.profiles.get(ANN.uid)).toMatchObject({ termsVersion: TERMS_VERSION, buildingOn: OLDER.buildingOn, emailConsent: false });
  expect([session.state.get().kind, session.problem.get(), went]).toEqual(['member', undefined, 1]);
});

test('older terms, agreed in another tab: pressing agree here with the same answer writes nothing, and asking for a folder goes straight on', async () => {
  const elsewhere = { ...OLDER, termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(3) };
  for (const how of ['agree', 'folder'] as const) {
    const { session, provider } = agreedBefore(false);
    await session.signIn('github');
    provider.profiles.set(ANN.uid, elsewhere);
    withFolders();
    let went = 0;
    if (how === 'agree') await session.agreeToTerms(elsewhere.emailConsent);
    else session.forFolder(() => (went += 1));
    await expect.poll(() => session.state.get()).toEqual({ kind: 'member', person: ANN, profile: elsewhere });
    expect([provider.calls.includes('agreeToTerms'), went, session.showing()]).toEqual([false, how === 'folder' ? 1 : 0, false]);
  }

  // --- Signed out in another tab: signed out here too, with the step gone ---
  const { session, provider } = agreedBefore(false);
  await session.signIn('github');
  session.closeBox();
  provider.changed(undefined);
  expect([session.state.get().kind, session.showing()]).toEqual(['signed-out', false]);

  // --- Signed in in another tab, which is asking: known here, and not asked twice ---
  provider.person = ANN;
  provider.changed(ANN);
  await expect.poll(() => session.state.get().kind).toBe('needs-terms');
  expect(session.showing()).toBe(false);
});

test('leaving the first-time step deletes the account; a failure says so and can be tried again', async () => {
  const { session, world, provider } = setUp();
  await session.signIn('github');
  provider.faults.set('deleteAccount', 'auth/network-request-failed');
  await session.leave();
  expect(session.state.get().kind).toBe('needs-profile');
  expect(session.problem.get()?.kind).toBe('offline');
  await session.leave();
  expect(session.state.get().kind).toBe('signed-out');
  expect([provider.accounts.size, provider.profiles.size, world.kept.size, session.showing()]).toEqual([0, 0, 0, false]);
  expect(provider.calls, 'just signed in, so not asked again').not.toContain('signInAgain');
});

test('somebody who closed the tab at the first-time step finds it again, and can still leave', async () => {
  const { session, provider } = setUp(true);
  provider.person = ANN;
  provider.accounts.add(ANN.uid);
  provider.age = 9000;
  session.resume();
  expect((await session.settled()).kind).toBe('needs-profile');
  await expect.poll(() => session.signInFirst.get()).toBe(true);
  provider.calls.length = 0;
  await session.leave();
  expect(provider.calls).toEqual(['signInAgain', 'deleteAccount']);
  expect(provider.accounts.size).toBe(0);
});

test('an account that cannot be read is not taken for a new one', async () => {
  const { session, provider } = setUp();
  provider.accounts.add(ANN.uid);
  provider.profiles.set(ANN.uid, profileOf(ANSWERS));
  provider.faults.set('readProfile', 'unavailable');
  await session.signIn('github');
  expect(session.state.get()).toEqual({ kind: 'unread', isNew: false });
  await session.retry();
  expect(session.state.get().kind).toBe('member');

  // --- Left instead: an old account is signed out of, a new one deleted ---
  for (const isNew of [false, true]) {
    const again = setUp();
    if (!isNew) again.provider.accounts.add(ANN.uid);
    again.provider.faults.set('readProfile', 'unavailable');
    await again.session.signIn('github');
    await again.session.leave();
    expect(again.session.state.get().kind).toBe('signed-out');
    expect(again.provider.calls.includes('deleteAccount'), `new: ${isNew}`).toBe(isNew);
  }
});

test('starting with no connection is said, and is not signed out', async () => {
  const { session, world } = setUp(true);
  world.loadFails = 'settings/unreachable';
  session.resume();
  expect((await session.settled()).kind).toBe('unread');
  expect(session.problem.get()?.kind).toBe('offline');
  expect(world.kept.size).toBe(1);
  // The next try loads afresh.
  world.loadFails = undefined;
  await session.retry();
  expect([world.loads, session.state.get().kind]).toEqual([2, 'signed-out']);
});

test('signing out forgets the folder first, and leaves a project only a member may have open', async () => {
  const { session, world, provider } = await member();
  let left = 0;
  session.leaveProject = () => (left += 1);
  world.folderFails = true;
  session.openBox();
  await session.signOut();
  expect([session.state.get().kind, session.problem.get()?.kind, left]).toEqual(['member', 'folder-kept', 0]);
  world.folderFails = false;
  provider.calls.length = 0;
  await session.signOut();
  expect(provider.calls).toEqual(['forgetFolder', 'signOut']);
  expect([session.state.get().kind, world.kept.size, left, session.showing()]).toEqual(['signed-out', 0, 1, false]);
  expect(provider.accounts.size, 'the account stays').toBe(1);
});

test('deleting: the profile, then the account; signed in again first only when the last time is too long ago', async () => {
  const recent = await member();
  await recent.session.prepareDelete();
  expect(recent.session.signInFirst.get()).toBe(false);
  recent.provider.calls.length = 0;
  await recent.session.deleteAccount();
  expect(recent.provider.calls).toEqual(['forgetFolder', 'deleteProfile', 'deleteAccount']);
  expect([recent.session.state.get().kind, recent.world.kept.size, recent.provider.accounts.size, recent.provider.profiles.size]).toEqual(['signed-out', 0, 0, 0]);

  // --- By the service's clock; and a question left open past the limit counts too ---
  for (const [age, wait] of [[600, 0], [100, 200_000]] as const) {
    const old = await member();
    old.provider.age = age;
    await old.session.prepareDelete();
    expect(old.session.signInFirst.get()).toBe(age === 600);
    old.world.now += wait;
    old.provider.calls.length = 0;
    await old.session.deleteAccount();
    expect(old.provider.calls).toEqual(['signInAgain', 'forgetFolder', 'deleteProfile', 'deleteAccount']);
  }
});

test('a deletion refused before it starts deletes nothing', async () => {
  for (const [step, code, kind] of [
    ['signInAgain', 'auth/popup-closed-by-user', undefined],
    ['signInAgain', 'auth/user-mismatch', 'someone-else'],
    ['signInAgain', 'auth/popup-blocked', 'popup-blocked'],
    ['deleteProfile', 'unavailable', 'offline'],
  ] as const) {
    const { session, provider } = await member();
    provider.age = 600;
    await session.prepareDelete();
    provider.faults.set(step, code);
    await session.deleteAccount();
    expect(session.problem.get()?.kind, code).toBe(kind);
    expect([session.state.get().kind, provider.accounts.size, provider.profiles.size], code).toEqual(['member', 1, 1]);
  }
});

test('a deletion that fails part-way says what is left, and finishes when repeated', async () => {
  const { session, provider } = await member();
  await session.prepareDelete();
  provider.faults.set('deleteAccount', 'auth/requires-recent-login');
  await session.deleteAccount();
  expect(session.state.get()).toEqual({ kind: 'half-deleted', person: ANN });
  expect([session.problem.get()?.kind, session.signInFirst.get()]).toEqual(['sign-in-again', true]);
  expect([provider.accounts.size, provider.profiles.size]).toEqual([1, 0]);

  // --- Not a member, so no folder ---
  withFolders();
  let went = 0;
  session.forFolder(() => (went += 1));
  expect(went).toBe(0);

  provider.calls.length = 0;
  await session.deleteAccount();
  expect(provider.calls).toEqual(['signInAgain', 'forgetFolder', 'deleteAccount']);
  expect([session.state.get().kind, provider.accounts.size]).toEqual(['signed-out', 0]);
});

test('an account already gone counts as deleted', async () => {
  const { session, provider } = await member();
  await session.prepareDelete();
  provider.faults.set('deleteAccount', 'auth/user-token-expired');
  await session.deleteAccount();
  expect([session.state.get().kind, session.problem.get()]).toEqual(['signed-out', undefined]);
});

test('another tab signing out or in is followed, and its first-time step is not shown here too', async () => {
  const { session, provider, world } = await member();
  provider.changed(undefined);
  expect([session.state.get().kind, world.kept.size]).toEqual(['signed-out', 0]);
  const bob: Person = { ...ANN, uid: 'bob' };
  provider.person = bob;
  provider.changed(bob);
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(session.showing()).toBe(false);
  provider.profiles.set('bob', profileOf(ANSWERS));
  provider.changed(bob);
  await expect.poll(() => session.state.get()).toMatchObject({ kind: 'member', person: bob });
});

test('a pop-up replaced by another says nothing, and the second one counts', async () => {
  const { session, provider } = setUp();
  provider.accounts.add(ANN.uid);
  provider.profiles.set(ANN.uid, profileOf(ANSWERS));
  let refuse: (cause: Error) => void = () => undefined;
  const real = provider.signIn.bind(provider);
  provider.signIn = () => new Promise((_, reject) => (refuse = reject));
  const first = session.signIn('github');
  await new Promise((resolve) => setTimeout(resolve, 5));
  provider.signIn = real;
  const second = session.signIn('google');
  refuse(failure('auth/popup-blocked'));
  await Promise.all([first, second]);
  expect([session.state.get().kind, session.problem.get(), session.busy.get()]).toEqual(['member', undefined, undefined]);
});

test('every problem has words that say what to do; what the author did on purpose has none', () => {
  for (const code of ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']) expect(problemOf(failure(code), true)).toBeUndefined();
  const said: ReadonlyArray<readonly [string, ProblemKind, RegExp]> = [
    ['auth/popup-blocked', 'popup-blocked', /Allow pop-ups/],
    ['auth/network-request-failed', 'offline', /Check your connection/],
    ['auth/admin-restricted-operation', 'sign-ups-closed', /sign-ups are closed/],
    ['auth/user-mismatch', 'someone-else', /different account/],
    ['auth/requires-recent-login', 'sign-in-again', /Sign in again/],
    ['auth/user-disabled', 'turned-off', /privacy@u8g2gl\.com/],
    ['auth/too-many-requests', 'too-many', /Wait a few minutes/],
    ['auth/web-storage-unsupported', 'no-storage', /storage/],
    ['auth/internal-error', 'could-not-start', /ad blocker/],
    ['library/not-loaded', 'not-loaded', /couldn’t be loaded/],
    ['settings/missing', 'not-set-up', /isn’t set up/],
    ['folder/kept', 'folder-kept', /last folder/],
  ];
  for (const [code, kind, words] of said) {
    const problem = problemOf(failure(code), true);
    expect(problem?.kind, code).toBe(kind);
    const text = problem === undefined ? '' : problemText(problem);
    expect(text, code).toMatch(words);
    expect(text, `${code}: no raw code`).not.toContain('/');
    // With no sign-in to be had, what can still be done.
    if (['offline', 'could-not-start', 'not-loaded', 'not-set-up'].includes(kind)) expect(text, code).toContain('The demo still works without it: you can edit, and open and download zips.');
  }

  // --- The same email with the other provider: which to use ---
  for (const [pressed, use] of [['github', 'Google'], ['google', 'GitHub']] as const) {
    const problem = problemOf(failure('auth/account-exists-with-different-credential'), true, pressed);
    expect(problem === undefined ? '' : problemText(problem)).toContain(`Continue with ${use}`);
  }

  // --- Anything else: words first, the code only after them; and offline explains what it can ---
  const unknown = problemOf(failure('auth/never-heard-of-it'), true);
  expect(unknown === undefined ? '' : problemText(unknown)).toMatch(/^Something went wrong.*\(auth\/never-heard-of-it\)$/);
  const bare = problemOf(new Error('x'), true);
  expect(bare === undefined ? '' : problemText(bare)).not.toContain('(');
  for (const code of ['auth/internal-error', 'auth/never-heard-of-it']) expect(problemOf(failure(code), false)?.kind).toBe('offline');
});

// thrownFor
// What Google's own library throws when the sign-in service answers with an error, over real HTTP.
//   message — the service's message; undefined for an answer the library makes an internal error of by itself
async function thrownFor(message: string | undefined): Promise<unknown> {
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(message === undefined ? 200 : 400, { 'content-type': 'application/json' }).end(JSON.stringify(message === undefined ? {} : { error: { code: 400, message } }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const app = initializeApp({ apiKey: 'not-a-key', projectId: 'demo' }, 'thrown-for');
  try {
    const auth = initializeAuth(app);
    connectAuthEmulator(auth, `http://127.0.0.1:${(server.address() as AddressInfo).port}`, { disableWarnings: true });
    const thrown: unknown = await signInWithCredential(auth, GoogleAuthProvider.credential('x')).then(() => undefined, (cause: unknown) => cause);
    expect(auth.currentUser, 'nobody is signed in').toBeNull();
    return thrown;
  } finally {
    await deleteApp(app);
    server.closeAllConnections();
    server.close();
  }
}

test('someone the account gate turned away is told so, by the word in the library’s own error; its other internal errors are not that', async () => {
  expect(NOT_INVITED).toBe(GATE_WORD);

  // --- As Google documents the service's answer, and as its emulator gives it ---
  const answers = [
    `BLOCKING_FUNCTION_ERROR_RESPONSE : HTTP Cloud Function returned an error. Code: 403, Status: "PERMISSION_DENIED", Message: "${NOT_INVITED_MESSAGE}"`,
    `BLOCKING_FUNCTION_ERROR_RESPONSE : ((HTTP request to https://gate.example.com returned HTTP error 403: {"error":{"status":"PERMISSION_DENIED","message":"${NOT_INVITED_MESSAGE}"}}))`,
  ];
  for (const answer of answers) {
    const thrown = await thrownFor(answer);
    expect(thrown).toMatchObject({ code: 'auth/internal-error', message: `Firebase: ${answer.replace('BLOCKING_FUNCTION_ERROR_RESPONSE : ', '')} (auth/internal-error).` });
    const problem = problemOf(thrown, true);
    expect(problem).toEqual({ kind: 'not-invited', code: 'auth/internal-error' });
    const text = problem === undefined ? '' : problemText(problem);
    for (const words of [/^Accounts here are for invited people\./, /The demo still works/, /The live designer is open to everyone, at design\.u8g2gl\.com\.$/]) expect(text).toMatch(words);
    expect(text).not.toContain(NOT_INVITED);
    expect(text, 'either provider may be the one').not.toMatch(/Google|GitHub/);
  }

  // --- The library's own internal error, and a gate that is broken rather than refusing ---
  expect(problemOf(await thrownFor(undefined), true)).toEqual({ kind: 'could-not-start', code: 'auth/internal-error' });
  const broken = await thrownFor('BLOCKING_FUNCTION_ERROR_RESPONSE : HTTP Cloud Function returned an error. Code: 503, Status: "UNAVAILABLE", Message: "Unavailable"');
  expect(problemOf(broken, true)?.kind).toBe('could-not-start');
});

const TURNED_AWAY = `auth/internal-error ${NOT_INVITED}`;

test('someone not invited is left signed out, and the browser keeps no sign of them', async () => {
  const { session, provider, world } = setUp();
  provider.faults.set('signIn', TURNED_AWAY);
  await session.signIn('google');
  expect([session.state.get().kind, session.problem.get()?.kind, session.busy.get()]).toEqual(['signed-out', 'not-invited', undefined]);
  expect([world.kept.size, provider.accounts.size]).toEqual([0, 0]);
});

test('someone no longer invited is not held at the first-time step: refused the sign-in that leaving needs, they are signed out and told', async () => {
  const { session, provider, world } = setUp();
  await session.signIn('google');
  world.now = 600_000;
  provider.faults.set('signInAgain', 'auth/popup-blocked');
  await session.leave();
  expect([session.state.get().kind, provider.person], 'any other refusal can be tried again').toEqual(['needs-profile', ANN]);
  provider.faults.set('signInAgain', TURNED_AWAY);
  await session.leave();
  expect([session.state.get().kind, session.showing(), session.problem.get()?.kind]).toEqual(['signed-out', true, 'not-invited']);
  expect([provider.person, world.kept.size]).toEqual([undefined, 0]);
  expect(provider.calls).not.toContain('deleteAccount');
});

test('a member no longer invited who asks to delete is told, with nothing deleted', async () => {
  const { session, provider, world } = await member();
  world.now = 600_000;
  provider.faults.set('signInAgain', TURNED_AWAY);
  await session.deleteAccount();
  expect([session.state.get().kind, session.problem.get()?.kind]).toEqual(['member', 'not-invited']);
  expect(provider.profiles.size).toBe(1);
});

test('a build may have the sign-in library only where a visitor never fetches it', () => {
  const chunk = (fileName: string, more: Partial<BuiltChunk> = {}): BuiltChunk => ({ fileName, isEntry: false, imports: [], moduleIds: ['/x/src/a.ts'], ...more });
  const library = chunk('lib.js', { moduleIds: ['/x/node_modules/@firebase/auth/dist/index.js'] });
  const entry = chunk('index.js', { isEntry: true, imports: ['shared.js'] });
  expect(libraryProblems([entry, chunk('shared.js'), library], true)).toEqual([]);
  // Each fault, planted.
  expect(libraryProblems([entry, chunk('shared.js', { imports: ['lib.js'] }), library], true)).toHaveLength(1);
  expect(libraryProblems([{ ...entry, moduleIds: library.moduleIds }], true)).toHaveLength(1);
  expect(libraryProblems([entry], true)).toHaveLength(1);
  expect(libraryProblems([entry, library], false)).toHaveLength(1);
  expect(libraryProblems([entry, chunk('p.js', { moduleIds: ['/x/src/accounts/firebase-provider.ts'] })], false)).toHaveLength(1);
  expect(libraryProblems([entry], false)).toEqual([]);
});
