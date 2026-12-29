/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/account-text.ts
 * Purpose: What the designer says about accounts (H-1 B3), in one place, so
 *          what a person is told on joining is what the terms of service and
 *          the privacy notice say (hosting_design §8, §10).
 * Description: Plain constants and one function; they load with the box.
 *
 * Exports:
 * - SIGN_IN:       The sign-in box
 * - FIRST_TIME:    The first-time step
 * - TERMS_CHANGED: The step for a member who agreed to older terms
 * - UNREAD:        An account that could not be read
 * - ACCOUNT:       The account panel
 * - SIGN_OUT:      The question before signing out of a folder with unsaved changes
 * - DELETE:        Deleting the account
 * - LINKS:         The names of the terms and the notice
 * - problemText(): A problem, in words
 */

import type { AccountProblem } from './account-problem';
import { PROVIDER_NAMES } from './account-provider';

export const LINKS = { privacy: 'Privacy notice', terms: 'Terms of service', newTab: '(opens in a new tab)' } as const;

export const SIGN_IN = {
  title: 'Sign in',
  body: 'With a free account you can open your own folder here, save into it and generate into it. Your project stays on your computer.',
  newHere: 'New here? The same buttons make your account.',
  noFolders: 'This browser can’t open a folder, so an account adds nothing here yet. Chrome and Edge can, on a computer.',
  connecting: 'Getting sign-in ready…',
  waiting: 'Waiting for you to sign in, in the window that opened…',
} as const;

export const FIRST_TIME = {
  title: 'Finish joining',
  hello: 'You’re signed in as',
  buildingOn: 'What are you building on?',
  buildingOnHint: 'Optional: your board, display or IDE. Up to 200 characters.',
  emails: 'Email me about the beta',
  emailsHint: 'Optional. You can turn this off at any time.',
  agree: 'I agree to the',
  mustAgree: 'To join, agree to the terms of service.',
  join: 'Join the beta',
  leave: 'Don’t join',
  leaveHint: 'If you don’t join, the account just made is deleted.',
} as const;

export const TERMS_CHANGED = {
  title: 'The terms have changed',
  body: 'The terms of service have changed since you agreed to them.',
  until: 'Until you agree, you can’t open a folder here. The demo still works, and so do its zips.',
  mustAgree: 'To go on, agree to the terms of service.',
  agree: 'Agree',
  notNow: 'Not now',
  outHint: 'If you don’t agree, sign out. Your account is kept, and you’ll be asked again when you sign in.',
} as const;

export const UNREAD = {
  title: 'Your account',
  checking: 'Checking your account…',
  body: 'You’re signed in, but your account couldn’t be read. The project you have open is not affected.',
  retry: 'Try again',
} as const;

export const ACCOUNT = {
  title: 'Your account',
  name: 'Name',
  email: 'Email',
  provider: 'Signs in with',
  joined: 'Joined',
  terms: 'Terms of service agreed',
  emailsSince: 'Emails agreed',
  notGiven: 'Not given',
  all: 'The sign-in service also keeps an account number, the address of your picture there, and when you joined and last signed in.',
  save: 'Save changes',
  saved: 'Saved',
  signOut: 'Sign out',
  remove: 'Delete my account…',
  close: 'Close',
} as const;

export const SIGN_OUT = {
  title: 'Sign out?',
  body: 'This folder has unsaved changes. Signing out closes the project, and they will be lost.',
  go: 'Sign out and lose them',
  back: 'Go back',
} as const;

export const DELETE = {
  title: 'Delete your account?',
  body: 'This deletes your name, email and answers. It can’t be undone. Backups of your answers are gone within 28 days. Your projects are on your computer and are not touched.',
  unsaved: 'This folder has unsaved changes. Deleting your account closes the project, and they will be lost.',
  again: 'For your safety you’ll sign in once more first.',
  go: 'Delete my account',
  goAgain: 'Sign in and delete my account',
  back: 'Keep my account',
  halfTitle: 'Your account is not fully deleted',
  half: 'Your answers are deleted. Your name, email and sign-in are not, yet.',
  finish: 'Finish deleting',
  finishAgain: 'Sign in and finish deleting',
} as const;

/** What a person can do while nobody can sign in: said with every problem that signing in cannot get past. */
const STILL_WORKS = 'The demo still works without it: you can edit, and open and download zips.';

/** @brief A problem, in words that say what to do. */
export function problemText(problem: AccountProblem): string {
  switch (problem.kind) {
    case 'popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups for this page, then try again.';
    case 'offline':
      return `The sign-in service couldn’t be reached. Check your connection, then try again. ${STILL_WORKS}`;
    case 'sign-ups-closed':
      return 'New sign-ups are closed for now, so no account was made. If you already have one, sign in with the provider you used before.';
    case 'not-invited':
      // GitHub does not vouch for an address, so the gate can let nobody in by it.
      return `Accounts here are for invited people. If you were invited, choose Continue with Google and the address you were invited at. The demo still works without an account: you can edit, and open and download zips. The live designer is open to everyone, at design.u8g2gl.com.`;
    case 'other-provider': {
      const use = PROVIDER_NAMES[problem.use ?? 'google'];
      return `Your email address already has an account that signs in with ${use}. Choose Continue with ${use}.`;
    }
    case 'someone-else':
      return 'That was a different account, so nothing was done. Try again, and choose the account shown here.';
    case 'sign-in-again':
      return 'Your sign-in has run out. Sign in again to go on.';
    case 'turned-off':
      return 'This account has been turned off. Write to privacy@u8g2gl.com if you think that’s a mistake.';
    case 'too-many':
      return 'There have been too many tries. Wait a few minutes, then try again.';
    case 'no-storage':
      return 'Your browser is blocking the storage sign-in needs. Allow this site to keep data, then try again.';
    case 'could-not-start':
      return `Sign-in couldn’t start. An ad blocker or a strict network may be blocking apis.google.com, which signing in needs with either provider. ${STILL_WORKS}`;
    case 'not-loaded':
      return `Sign-in couldn’t be loaded. Check your connection, then try again. ${STILL_WORKS}`;
    case 'not-set-up':
      return `Sign-in isn’t set up on this site. ${STILL_WORKS}`;
    case 'folder-kept':
      return 'This browser couldn’t forget your last folder, so nothing else was done. Close other designer tabs, then try again.';
    case 'unknown':
      return `Something went wrong, and we don’t know what. Try again in a moment.${problem.code === '' ? '' : ` (${problem.code})`}`;
  }
}
