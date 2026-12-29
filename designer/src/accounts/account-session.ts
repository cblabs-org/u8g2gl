/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/account-session.ts
 * Purpose: The account as this page knows it (H-1 B3): nobody signed in,
 *          someone who has yet to agree to the terms, a member who agreed to
 *          older ones, or a member; and everything that moves between them.
 *          Its one promise to a visitor is that nothing is fetched or
 *          contacted until they ask to sign in, or have signed in here before;
 *          its one promise to a member is that deleting leaves nothing half
 *          done without saying so.
 * Description: Holds no Firebase: the provider (`account-provider.ts`) is
 *              loaded by a function given to it, the first time it is needed.
 *              That a session exists is kept as one word in this browser's
 *              storage, which says nothing of whose.
 *
 *              An account without a profile is someone who has not agreed. The
 *              first-time step is shown whenever that is the state, and leaving
 *              it deletes the account. Deleting asks for a fresh sign-in
 *              first when the service would, because the service refuses only
 *              at the last step, when the profile would already be gone.
 *
 *              Someone whose profile has older terms (`termsAgreed()`) has an
 *              account and is no member until they agree. The box opens on that
 *              step whenever it is found out, and closing it changes nothing.
 *              Opening it again reads the profile afresh, as they may have
 *              agreed in another tab.
 *
 * Exports:
 * - SIGNED_IN_FLAG:  The storage key of "somebody has signed in here"
 * - AccountState:    Who is signed in, as far as is known
 * - AccountTask:     What is running
 * - AccountParts:    What the session is made of
 * - AccountSession:  The session
 *
 *     What it is:
 *     - state, box, busy, problem:  For the screen to follow
 *     - signInFirst:                Whether deleting starts with signing in again
 *     - leaveProject:               How the page leaves a project only a member may have open
 *     - showing():                  Whether the box is on screen
 *     - settled():                  The state once it is known
 *
 *     What it does:
 *     - resume():         Find out who is signed in, if someone has been
 *     - openBox(), closeBox(): The box
 *     - forFolder():      Go to a folder, signing in first if need be
 *     - signIn():         With a provider
 *     - join():           Agree, and make the profile
 *     - agreeToTerms():   Agree to terms that have changed
 *     - leave():          Do not agree: delete the account just made
 *     - retry():          Read the account again
 *     - saveAnswers():    Change the profile
 *     - signOut():        And forget the last folder
 *     - prepareDelete():  Ask whether deleting needs a sign-in first
 *     - deleteAccount():  Profile, then account
 */

import { Observable } from '../state/observable';
import { codeOf, problemOf, type AccountProblem } from './account-problem';
import { termsAgreed, type AccountProvider, type Answers, type Person, type Profile, type ProviderId } from './account-provider';
import { foldersSupported } from './accounts-switch';

/** Kept while somebody is signed in in this browser. Its value says nothing of who. */
export const SIGNED_IN_FLAG = 'u8g2gl.signed-in';

/**
 * The service deletes an account within 5 minutes of a sign-in. A minute less
 * leaves time to press the button and for the request to arrive.
 */
const RECENT_SECONDS = 240;

/** Who is signed in, as far as this page knows. */
export type AccountState =
  | { readonly kind: 'signed-out' }
  /** Somebody has been, and the page is finding out. */
  | { readonly kind: 'checking' }
  /** Somebody may be, and the account could not be read. */
  | { readonly kind: 'unread'; readonly isNew: boolean }
  /** Signed in, with no profile: they have not agreed to the terms. */
  | { readonly kind: 'needs-profile'; readonly person: Person }
  /** They have an account, and the terms have changed since they agreed. */
  | { readonly kind: 'needs-terms'; readonly person: Person; readonly profile: Profile }
  | { readonly kind: 'member'; readonly person: Person; readonly profile: Profile }
  /** The profile is deleted and the account is not, yet. */
  | { readonly kind: 'half-deleted'; readonly person: Person };

/** What is running, for the box to show; one at a time. */
export type AccountTask = 'connect' | 'sign-in' | 'join' | 'agree' | 'leave' | 'save' | 'sign-out' | 'delete';

/** What the session is made of; a unit test gives its own. */
export interface AccountParts {
  /** Loads the provider: called at the first need, and again after a failure. */
  readonly load: () => Promise<AccountProvider>;
  /** Where the flag is kept; null where the browser refuses storage. */
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  /** Forgets the last folder opened. */
  readonly forgetFolder: () => Promise<void>;
  readonly online: () => boolean;
  /** A clock that only goes forward, in milliseconds. */
  readonly now: () => number;
}

const SIGNED_OUT: AccountState = { kind: 'signed-out' };

// stateOf
// The state of someone signed in, by their profile and the terms it says they agreed to.
function stateOf(person: Person, profile: Profile | undefined): AccountState {
  if (profile === undefined) return { kind: 'needs-profile', person };
  return { kind: termsAgreed(profile.termsVersion) ? 'member' : 'needs-terms', person, profile };
}

/** The account, as this page knows it. */
export class AccountSession {
  readonly state = new Observable<AccountState>(SIGNED_OUT);
  /** Whether the box was asked for. The first-time step is shown regardless (`showing()`). */
  readonly box = new Observable<boolean>(false);
  readonly busy = new Observable<AccountTask | undefined>(undefined);
  /** What went wrong last, until the next thing is tried. */
  readonly problem = new Observable<AccountProblem | undefined>(undefined);
  /** Whether deleting must start with signing in again; undefined until prepareDelete() knows. */
  readonly signInFirst = new Observable<boolean | undefined>(undefined);
  /** Set while the page has a project open that only a member may: leaves it, asking nothing. */
  leaveProject: (() => void) | undefined = undefined;

  private readonly parts: AccountParts;
  private provider: Promise<AccountProvider> | undefined;
  /** What the author was on their way to when asked to sign in. */
  private next: (() => void) | undefined;
  /** Counts sign-ins, so a pop-up replaced by another says nothing when it fails. */
  private attempt = 0;
  /** Until when, by `now()`, the service will delete without another sign-in. */
  private recentUntil = 0;

  /** @param parts What it is made of. */
  constructor(parts: AccountParts) {
    this.parts = parts;
  }

  /** @brief Whether the box is on screen: asked for, or the first-time step, which must be answered. */
  showing(): boolean {
    return this.box.get() || this.state.get().kind === 'needs-profile';
  }

  /** @brief The state, once it is no longer being found out. */
  settled(): Promise<AccountState> {
    return new Promise((resolve) => {
      const known = (): boolean => this.state.get().kind !== 'checking';
      if (known()) return resolve(this.state.get());
      const off = this.state.subscribe(() => {
        if (!known()) return;
        off();
        resolve(this.state.get());
      });
    });
  }

  /** @brief At the page's start: if somebody has signed in here, finds out who. Otherwise nothing at all. */
  resume(): void {
    if (!this.flagged()) return;
    this.state.set({ kind: 'checking' });
    void this.refresh();
  }

  /**
   * @brief Opens the box.
   * @param next Where the author was going: done as soon as they are a member.
   */
  openBox(next?: () => void): void {
    this.next = next;
    if (this.busy.get() === undefined && this.state.get().kind !== 'unread') this.problem.set(undefined);
    this.box.set(true);
    // The library is had before a provider is pressed, or the browser may take
    // the pop-up, which has to wait for it, for one nobody asked for.
    // And someone asked about the terms may have agreed in another tab.
    const { kind } = this.state.get();
    if ((kind === 'signed-out' || kind === 'needs-terms') && this.busy.get() === undefined) void this.run('connect', () => this.look());
  }

  /** @brief Closes the box. The first-time step has its own way out, `leave()`. */
  closeBox(): void {
    this.next = undefined;
    this.box.set(false);
  }

  /**
   * @brief Goes to a folder if the author may, or opens the box first. In a
   *        browser that has no folders it goes: the page there says so, which
   *        nobody should have to sign up to learn.
   * @param go Goes there.
   */
  forFolder(go: () => void): void {
    if (!foldersSupported() || this.state.get().kind === 'member') go();
    else this.openBox(go);
  }

  /**
   * @brief Signs in with a provider, in a pop-up. Call it from a click.
   *        Pressed again, or with the other one, it starts afresh.
   */
  async signIn(chosen: ProviderId): Promise<void> {
    const attempt = (this.attempt += 1);
    this.busy.set('sign-in');
    this.problem.set(undefined);
    try {
      const { person, isNew } = await (await this.connected()).signIn(chosen);
      this.signedInNow();
      await this.admit(person, isNew);
      if (this.state.get().kind === 'member') this.arrive();
    } catch (cause) {
      if (attempt === this.attempt) this.problem.set(problemOf(cause, this.parts.online(), chosen));
    } finally {
      if (attempt === this.attempt) this.busy.set(undefined);
    }
  }

  /** @brief The person agrees to the terms: makes their profile. */
  async join(answers: Answers): Promise<void> {
    const state = this.state.get();
    if (state.kind !== 'needs-profile') return;
    await this.run('join', async (provider) => {
      // Asked first, because an earlier try may have made it and lost the answer.
      const made = await provider.readProfile();
      if (made === undefined) await provider.createProfile(answers);
      else await provider.updateProfile(made, answers);
      const profile = await provider.readProfile();
      if (profile === undefined) throw new Error('the profile made is not there');
      this.found(state.person, profile);
      if (this.state.get().kind === 'member') this.arrive();
    });
  }

  /**
   * @brief Someone who agreed to older terms agrees to today's, and says
   *        whether they want emails; what they are building on stays as it is.
   */
  async agreeToTerms(emailConsent: boolean): Promise<void> {
    const state = this.state.get();
    if (state.kind !== 'needs-terms') return;
    await this.run('agree', async (provider) => {
      // Asked first: an earlier try, or another tab, may have done it, and the date is then that one's.
      let profile = await provider.readProfile();
      if (profile !== undefined && !termsAgreed(profile.termsVersion)) {
        await provider.agreeToTerms(emailConsent);
        profile = await provider.readProfile();
      } else if (profile !== undefined && profile.emailConsent !== emailConsent) {
        // The answer given last is the one kept.
        await provider.updateProfile(profile, { buildingOn: profile.buildingOn, emailConsent });
        profile = await provider.readProfile();
      }
      this.found(state.person, profile);
      if (this.state.get().kind === 'member') this.arrive();
    });
  }

  /** @brief The person does not agree, or an account could not be read: a new account is deleted, any other signed out. */
  async leave(): Promise<void> {
    const state = this.state.get();
    if (state.kind === 'unread' && !state.isNew) return this.signOut();
    if (state.kind !== 'needs-profile' && state.kind !== 'unread') return;
    await this.run('leave', async (provider) => {
      try {
        await this.freshSignIn(provider);
      } catch (cause) {
        // No longer invited, so never able to finish this step or leave it: signed out, and told why.
        if (problemOf(cause, true)?.kind === 'not-invited') {
          await provider.signOut();
          this.signedOut();
          this.box.set(true);
        }
        throw cause;
      }
      await this.deleteAccountOnly(provider);
      this.signedOut();
      this.closeBox();
    });
  }

  /** @brief Tries again to read an account that could not be read. */
  async retry(): Promise<void> {
    const state = this.state.get();
    await this.run('connect', () => this.look(state.kind === 'unread' && state.isNew));
  }

  /**
   * @brief Changes the member's answers.
   * @return Whether they were saved.
   */
  async saveAnswers(answers: Answers): Promise<boolean> {
    const state = this.state.get();
    if (state.kind !== 'member') return false;
    return this.run('save', async (provider) => {
      await provider.updateProfile(state.profile, answers);
      const profile = await provider.readProfile();
      if (profile !== undefined) this.state.set({ ...state, profile });
    });
  }

  /** @brief Signs out and forgets the last folder, then leaves a project only a member may have open. */
  async signOut(): Promise<void> {
    await this.run('sign-out', async (provider) => {
      // First, so that a refusal leaves the author signed in and able to try again.
      await this.forgetFolder();
      await provider.signOut();
      this.gone();
    });
  }

  /** @brief Finds out whether deleting must start with a sign-in, so the button can say so. */
  async prepareDelete(): Promise<void> {
    this.signInFirst.set(undefined);
    this.recentUntil = 0;
    try {
      const age = await (await this.connected()).signInAge();
      this.recentUntil = this.parts.now() + (RECENT_SECONDS - age) * 1000;
    } catch {
      // Not known, so the sign-in is asked for; what is wrong will be said then.
    }
    this.signInFirst.set(this.parts.now() >= this.recentUntil);
  }

  /**
   * @brief Deletes the profile, then the account, after signing in again if the
   *        service will ask for it. Call it from a click. Stopped part-way, the
   *        state says what is left, and calling it again finishes.
   */
  async deleteAccount(): Promise<void> {
    const state = this.state.get();
    if (state.kind !== 'member' && state.kind !== 'needs-terms' && state.kind !== 'half-deleted') return;
    await this.run('delete', async (provider) => {
      // --- Step 1: Anything that can refuse, before anything is deleted ---
      await this.freshSignIn(provider);
      await this.forgetFolder();
      // --- Step 2: The profile, which only its owner can delete, so while there is one ---
      if (state.kind !== 'half-deleted') {
        await provider.deleteProfile();
        this.state.set({ kind: 'half-deleted', person: state.person });
      }
      // --- Step 3: The account ---
      await this.deleteAccountOnly(provider);
      this.gone();
    });
  }

  // run
  // Runs one task, showing that it runs and what goes wrong. Returns whether it succeeded.
  //   task — which
  //   work — the task, given the provider
  private async run(task: AccountTask, work: (provider: AccountProvider) => Promise<void>): Promise<boolean> {
    if (this.busy.get() !== undefined) return false;
    this.busy.set(task);
    this.problem.set(undefined);
    try {
      await work(await this.connected());
      return true;
    } catch (cause) {
      if (this.busy.get() === task) this.problem.set(problemOf(cause, this.parts.online()));
      return false;
    } finally {
      // A sign-in may have started while the box was connecting; what is running, and wrong, is then its own.
      if (this.busy.get() === task) this.busy.set(undefined);
    }
  }

  // connected
  // The provider, loaded the first time. A failure is forgotten, so the next need tries again.
  private connected(): Promise<AccountProvider> {
    this.provider ??= this.parts.load().then(
      (provider) => {
        provider.onChange((person) => void this.changed(person));
        return provider;
      },
      (cause: unknown) => {
        this.provider = undefined;
        throw cause;
      },
    );
    return this.provider;
  }

  // refresh
  // At the start: who is signed in, or that it could not be found out.
  private async refresh(): Promise<void> {
    if (!(await this.run('connect', () => this.look())) && this.state.get().kind === 'checking') this.state.set({ kind: 'unread', isNew: false });
  }

  // look
  // Who is signed in in this browser now, another tab's sign-in included.
  //   isNew — whether an account found is one made on this page and never agreed to
  private async look(isNew = false): Promise<void> {
    const person = await (await this.connected()).current();
    // A pop-up pressed meanwhile will have its own answer.
    if (this.busy.get() === 'sign-in') return;
    if (person === undefined) return this.signedOut();
    await this.admit(person, isNew);
    if (this.next !== undefined && this.state.get().kind === 'member') this.arrive();
  }

  // admit
  // Reads the profile of someone signed in, and takes it from there.
  private async admit(person: Person, isNew: boolean): Promise<void> {
    this.flag(true);
    try {
      const profile = await (await this.connected()).readProfile();
      this.found(person, profile);
      // Someone who left this step by closing the tab, and now may leave it properly.
      if (profile === undefined && this.parts.now() >= this.recentUntil) void this.prepareDelete();
    } catch (cause) {
      // Not the same as having no profile: nobody is asked to join twice for want of a connection.
      // Someone being asked about the terms goes on being asked.
      if (this.state.get().kind !== 'needs-terms') this.state.set({ kind: 'unread', isNew });
      throw cause;
    }
  }

  // found
  // The state for someone signed in, now that their profile is read. Older
  // terms open the box, the first time that is found.
  private found(person: Person, profile: Profile | undefined): void {
    const asked = this.state.get().kind === 'needs-terms';
    this.state.set(stateOf(person, profile));
    if (!asked && this.state.get().kind === 'needs-terms') this.box.set(true);
  }

  // arrive
  // A member now: the box closes, and they go where they were going.
  private arrive(): void {
    const next = this.next;
    this.closeBox();
    next?.();
  }

  // changed
  // Another tab signed in or out. This tab's own doings are handled where they are done.
  private async changed(person: Person | undefined): Promise<void> {
    const state = this.state.get();
    if (this.busy.get() !== undefined || state.kind === 'checking') return;
    if (person === undefined) {
      if (state.kind !== 'signed-out') this.signedOut();
      return;
    }
    if ('person' in state && state.person.uid === person.uid) return;
    try {
      const profile = await (await this.connected()).readProfile();
      // Without one, the first-time step is on screen in the other tab, not here;
      // and so is the question about the terms, until something here needs a member.
      if (profile !== undefined) this.state.set(stateOf(person, profile));
    } catch {
      // Found out when the box is opened.
    }
  }

  // freshSignIn
  // Signs in again if the last time is too long ago for the service to delete an account.
  private async freshSignIn(provider: AccountProvider): Promise<void> {
    if (this.parts.now() < this.recentUntil) return;
    await provider.signInAgain();
    this.signedInNow();
  }

  // deleteAccountOnly
  // Deletes the account itself, just after a sign-in.
  private async deleteAccountOnly(provider: AccountProvider): Promise<void> {
    try {
      await provider.deleteAccount();
    } catch (cause) {
      const code = codeOf(cause);
      // The service's way of saying there is no such account: an earlier try
      // deleted it and lost the answer, or another tab did.
      if (code === 'auth/user-token-expired') return provider.signOut();
      if (code === 'auth/requires-recent-login') {
        this.recentUntil = 0;
        this.signInFirst.set(true);
      }
      throw cause;
    }
  }

  // forgetFolder
  // Forgets the last folder, which a shared computer would otherwise still offer.
  private async forgetFolder(): Promise<void> {
    try {
      await this.parts.forgetFolder();
    } catch {
      throw Object.assign(new Error('the browser kept the folder'), { code: 'folder/kept' });
    }
  }

  // gone
  // A member no longer: the box closes, and a project only a member may have open with it.
  private gone(): void {
    this.signedOut();
    this.closeBox();
    this.leaveProject?.();
  }

  // signedInNow
  // A sign-in has just happened, so the service would delete the account for a while.
  private signedInNow(): void {
    this.recentUntil = this.parts.now() + RECENT_SECONDS * 1000;
    this.signInFirst.set(false);
  }

  // signedOut
  // Nobody is signed in: this browser keeps no sign that anybody was.
  private signedOut(): void {
    this.flag(false);
    this.recentUntil = 0;
    this.state.set(SIGNED_OUT);
  }

  // flagged
  // Whether somebody has signed in in this browser and not out again.
  private flagged(): boolean {
    try {
      return this.parts.storage?.getItem(SIGNED_IN_FLAG) != null;
    } catch {
      return false;
    }
  }

  // flag
  // Keeps or removes the flag. Refused, the person only signs in again next time.
  private flag(signedIn: boolean): void {
    try {
      if (signedIn) this.parts.storage?.setItem(SIGNED_IN_FLAG, '1');
      else this.parts.storage?.removeItem(SIGNED_IN_FLAG);
    } catch {
      // Storage that refuses.
    }
  }
}
