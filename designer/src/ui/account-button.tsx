/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/account-button.tsx
 * Purpose: The account's place on screen (H-1 B3): at the far right of the bar
 *          above the shell, "Sign in", or the initial of who is; and the box
 *          it opens. On a page without accounts there is neither.
 * Description: The box and its words are a chunk of their own, fetched when it
 *              first opens, so a visitor who never signs in never has them. If
 *              that fetch fails there is no box to say so, and the bar does.
 *              No picture of the person is shown: it would come from GitHub
 *              or Google, whom the page's policy does not allow and who would
 *              learn of every visit.
 *
 * Exports:
 * - AccountContext:  The page's account, where there are accounts
 * - useAccount():    It, or undefined
 * - initialOf():     A person's initial
 * - AccountButton:   The button
 * - AccountBoxHost:  Shows the box while it is wanted
 */

import { createContext, useContext, useEffect, useState } from 'react';
import type { AccountSession } from '../accounts/account-session';
import { loadChunk } from '../accounts/load-chunk';
import type { Person } from '../accounts/account-provider';
import { Observable } from '../state/observable';
import { useObservable } from './use-observable';

/** The page's account; undefined where there are none. */
export const AccountContext = createContext<AccountSession | undefined>(undefined);

/** @brief The page's account, or undefined on a page without accounts. */
export function useAccount(): AccountSession | undefined {
  return useContext(AccountContext);
}

/** Whether the box's chunk could not be fetched when last wanted. */
const boxFailed = new Observable<boolean>(false);

/** @brief The first letter of a person's name, or of their email; a dot when they gave neither. */
export function initialOf(person: Person): string {
  const [first] = (person.name.trim() || person.email.trim()).toUpperCase();
  return first ?? '•';
}

/** @brief "Sign in", or who is signed in; nothing on a page without accounts. */
export function AccountButton(): React.JSX.Element | null {
  const account = useAccount();
  return account === undefined ? null : <Button account={account} />;
}

// Button
// The button itself: one element whatever the state, so the focus stays on it.
//   account — the page's account
function Button({ account }: { readonly account: AccountSession }): React.JSX.Element {
  const state = useObservable(account.state);
  const failed = useObservable(boxFailed);
  const person = 'person' in state && state.kind !== 'needs-profile' ? state.person : undefined;
  const signedOut = state.kind === 'signed-out' || state.kind === 'needs-profile';
  return (
    <span className="account-place">
      {failed ? (
        <span className="demo-refusal" role="alert">
          Sign-in couldn’t be loaded. Check your connection, then try again.
        </span>
      ) : null}
      <button
        type="button"
        className={signedOut ? 'action account-button' : 'action account-button signed-in'}
        aria-haspopup="dialog"
        aria-busy={state.kind === 'checking'}
        aria-label={signedOut ? undefined : person === undefined ? 'Your account' : `Your account: ${person.name || person.email || 'signed in'}`}
        title={signedOut ? undefined : 'Your account'}
        onClick={() => {
          boxFailed.set(false);
          account.openBox();
        }}
      >
        {signedOut ? 'Sign in' : person === undefined ? '•' : initialOf(person)}
      </button>
    </span>
  );
}

/** The box, once its chunk is here. */
type Box = (typeof import('./account-box'))['AccountBox'];

/** @brief The account's box while it is wanted, on a page with accounts. */
export function AccountBoxHost({ account }: { readonly account: AccountSession }): React.JSX.Element | null {
  // Both are what showing() reads.
  useObservable(account.state);
  useObservable(account.box);
  const showing = account.showing();
  const [Shown, setShown] = useState<Box | undefined>(undefined);

  useEffect(() => {
    if (!showing || Shown !== undefined) return;
    loadChunk('account-box', () => import('./account-box')).then(
      ({ AccountBox }) => setShown(() => AccountBox),
      () => {
        account.closeBox();
        boxFailed.set(true);
      },
    );
  }, [showing, Shown, account]);

  return showing && Shown !== undefined ? <Shown account={account} /> : null;
}
