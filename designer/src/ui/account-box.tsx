/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/account-box.tsx
 * Purpose: The account's one box (H-1 B3, ui_spec §6): signing in, the
 *          first-time step, terms that have changed, the account panel, and
 *          the questions before signing out and deleting. What it shows follows the account's
 *          state (`account-session.ts`), so there is no step it can be on that
 *          the account is not.
 * Description: Modal, by `use-modal.ts`. Escape closes it, and in the
 *              first-time step means not joining; from changed terms it changes
 *              nothing, so the account asks another time. While something runs its
 *              buttons are aria-disabled rather than disabled, so the focus
 *              stays; the sign-in buttons stay live while a window is open, so
 *              an author who lost it can press again. The terms and the notice
 *              open in tabs of their own, so the project is not lost.
 *
 * Exports:
 * - AccountBox:  The box
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { BUILDING_ON_MAX, PROVIDER_NAMES, TERMS_CHANGE, type Answers, type Person, type Profile, type ProviderId } from '../accounts/account-provider';
import type { AccountSession } from '../accounts/account-session';
import { ACCOUNT, DELETE, FIRST_TIME, LINKS, problemText, SIGN_IN, SIGN_OUT, TERMS_CHANGED, UNREAD } from '../accounts/account-text';
import { foldersSupported, landingSite } from '../accounts/accounts-switch';
import { FolderGuideLink } from './folder-guide-link';
import { useModal } from './use-modal';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** The providers, in the order offered. */
const PROVIDERS: readonly ProviderId[] = ['github', 'google'];

/** A page of the landing site. */
type Page = 'terms' | 'privacy';

/** A question asked over the account panel. */
type Question = 'sign-out' | 'delete';

/**
 * @brief The box.
 * @param account The page's account.
 */
export function AccountBox({ account }: { readonly account: AccountSession }): React.JSX.Element {
  const state = useObservable(account.state);
  const problem = useObservable(account.problem);
  const busy = useObservable(account.busy);
  const unsaved = useObservable(useWorkspace().documents.dirty).size > 0;
  const box = useRef<HTMLDivElement>(null);
  const [question, setQuestion] = useState<Question | undefined>(undefined);
  const asked = state.kind === 'member' || state.kind === 'needs-terms' ? question : undefined;

  const close = useCallback((): void => {
    if (account.state.get().kind !== 'needs-profile') account.closeBox();
    else if (account.busy.get() === undefined) void account.leave();
  }, [account]);
  // Escape on a question goes back to where it was asked from.
  const escape = useCallback((): void => {
    if (asked === undefined) close();
    else if (account.busy.get() === undefined) setQuestion(undefined);
  }, [asked, close, account]);
  useModal(box, `${state.kind} ${asked ?? ''}`, escape);

  // What the page would lose: only a folder's project closes with the account.
  const losing = unsaved && account.leaveProject !== undefined;
  const signOut = (): void => (losing ? setQuestion('sign-out') : void account.signOut());

  // --- What the state calls for ---
  let title: string;
  let content: React.JSX.Element;
  if (state.kind === 'signed-out') {
    title = SIGN_IN.title;
    content = <SignIn account={account} onClose={close} />;
  } else if (state.kind === 'needs-profile') {
    title = FIRST_TIME.title;
    content = <FirstTime account={account} person={state.person} />;
  } else if (state.kind === 'half-deleted' || asked === 'delete') {
    const half = state.kind === 'half-deleted';
    title = half ? DELETE.halfTitle : DELETE.title;
    content = <Delete account={account} half={half} losing={losing} onBack={() => (half ? close() : setQuestion(undefined))} />;
  } else if (asked === 'sign-out') {
    title = SIGN_OUT.title;
    content = (
      <>
        <p>{SIGN_OUT.body}</p>
        <Actions>
          <Act busy={busy !== undefined} onPress={() => void account.signOut()}>
            {SIGN_OUT.go}
          </Act>
          <Act main busy={busy !== undefined} onPress={() => setQuestion(undefined)}>
            {SIGN_OUT.back}
          </Act>
        </Actions>
      </>
    );
  } else if (state.kind === 'needs-terms') {
    title = TERMS_CHANGED.title;
    content = <ChangedTerms account={account} onClose={close} onSignOut={signOut} onDelete={() => setQuestion('delete')} />;
  } else if (state.kind === 'member') {
    title = ACCOUNT.title;
    content = (
      <Member
        account={account}
        person={state.person}
        profile={state.profile}
        onClose={close}
        onSignOut={signOut}
        onDelete={() => setQuestion('delete')}
      />
    );
  } else {
    title = UNREAD.title;
    content = <Unread account={account} checking={state.kind === 'checking' || busy === 'connect'} onClose={close} />;
  }

  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off demo-box account-box" role="dialog" aria-modal="true" aria-label={title}>
        <h4>{title}</h4>
        {problem !== undefined ? (
          <p className="account-problem" role="alert">
            {problemText(problem)}
          </p>
        ) : null}
        {content}
      </div>
    </div>,
    document.body,
  );
}

// SignIn
// The two providers, what an account is for, and where to read about it.
function SignIn({ account, onClose }: { readonly account: AccountSession; readonly onClose: () => void }): React.JSX.Element {
  const busy = useObservable(account.busy);
  return (
    <>
      <p>{SIGN_IN.body}</p>
      {foldersSupported() ? null : <p className="account-warning">{SIGN_IN.noFolders}</p>}
      <div className="account-providers">
        {PROVIDERS.map((provider, i) => (
          <button
            key={provider}
            type="button"
            className="action"
            data-first-focus={i === 0 ? '' : undefined}
            aria-disabled={busy === 'connect'}
            onClick={busy === 'connect' ? undefined : () => void account.signIn(provider)}
          >
            Continue with {PROVIDER_NAMES[provider]}
          </button>
        ))}
      </div>
      <p className="account-status" role="status">
        {busy === 'connect' ? SIGN_IN.connecting : busy === 'sign-in' ? SIGN_IN.waiting : SIGN_IN.newHere}
      </p>
      <p>
        <FolderGuideLink />
      </p>
      <Actions links={['privacy', 'terms']}>
        <Act onPress={onClose}>Cancel</Act>
      </Actions>
    </>
  );
}

// FirstTime
// The one step between a new sign-in and an account: two choices, and the terms.
function FirstTime({ account, person }: { readonly account: AccountSession; readonly person: Person }): React.JSX.Element {
  const busy = useObservable(account.busy) !== undefined;
  const [answers, setAnswers] = useState<Answers>({ buildingOn: '', emailConsent: false });
  return (
    <AgreeForm
      busy={busy}
      mustAgree={FIRST_TIME.mustAgree}
      onAgree={() => void account.join(tidy(answers))}
      before={
        <>
          <p>
            {FIRST_TIME.hello} <strong>{person.name || person.email || PROVIDER_NAMES[person.providers[0] ?? 'github']}</strong>.
          </p>
          <AnswerFields first answers={answers} onChange={setAnswers} />
        </>
      }
    >
      <p className="account-status">{FIRST_TIME.leaveHint}</p>
      <Actions links={['privacy']}>
        <Act busy={busy} onPress={() => void account.leave()}>
          {FIRST_TIME.leave}
        </Act>
        <button type="submit" className="action primary-look" aria-disabled={busy}>
          {FIRST_TIME.join}
        </button>
      </Actions>
    </AgreeForm>
  );
}

// ChangedTerms
// The step for someone who agreed to older terms: what changed, agreeing, the
// question about emails, and the ways not to agree. None of them but deleting, which asks, loses the account.
function ChangedTerms(props: {
  readonly account: AccountSession;
  readonly onClose: () => void;
  readonly onSignOut: () => void;
  readonly onDelete: () => void;
}): React.JSX.Element {
  const { account } = props;
  const busy = useObservable(account.busy) !== undefined;
  // Unticked even after an earlier yes, which was to another question.
  const [emails, setEmails] = useState(false);
  return (
    <AgreeForm
      first
      busy={busy}
      mustAgree={TERMS_CHANGED.mustAgree}
      onAgree={() => void account.agreeToTerms(emails)}
      before={
        <>
          <p>
            {TERMS_CHANGED.body} {TERMS_CHANGE.whatChanged}
          </p>
          <p>{TERMS_CHANGED.until}</p>
        </>
      }
    >
      <EmailField checked={emails} onChange={setEmails} />
      <p className="account-status">{TERMS_CHANGED.outHint}</p>
      <p>
        <Outside page="privacy" />
      </p>
      <Actions>
        <Act busy={busy} onPress={props.onDelete}>
          {ACCOUNT.remove}
        </Act>
        <Act busy={busy} onPress={props.onSignOut}>
          {ACCOUNT.signOut}
        </Act>
        <Act onPress={props.onClose}>{TERMS_CHANGED.notNow}</Act>
        <button type="submit" className="action primary-look" aria-disabled={busy}>
          {TERMS_CHANGED.agree}
        </button>
      </Actions>
    </AgreeForm>
  );
}

// AgreeForm
// A form that goes nowhere until its box, "I agree to the terms of service", is
// ticked: pressed without it, it says so and puts the focus there.
//   first     — whether the box has the focus when shown
//   mustAgree — what it says then
//   before    — what stands above the box
//   children  — what stands below it, the submit button included
function AgreeForm(props: {
  readonly first?: boolean;
  readonly busy: boolean;
  readonly mustAgree: string;
  readonly onAgree: () => void;
  readonly before: React.ReactNode;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const [agreed, setAgreed] = useState(false);
  const [reminded, setReminded] = useState(false);
  const agree = useRef<HTMLInputElement>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (props.busy) return;
    if (!agreed) {
      setReminded(true);
      agree.current?.focus();
      return;
    }
    props.onAgree();
  };

  return (
    <form onSubmit={submit}>
      {props.before}
      <label className="account-tick">
        <input
          ref={agree}
          type="checkbox"
          checked={agreed}
          aria-required="true"
          data-first-focus={props.first === true ? '' : undefined}
          aria-invalid={reminded && !agreed}
          aria-describedby={reminded && !agreed ? 'account-must-agree' : undefined}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        <span>
          {FIRST_TIME.agree} <Outside inline page="terms" />
        </span>
      </label>
      {reminded && !agreed ? (
        <p id="account-must-agree" className="account-problem" role="alert">
          {props.mustAgree}
        </p>
      ) : null}
      {props.children}
    </form>
  );
}

// Member
// The account panel: who the person is, everything held, the answers to change, and the ways out.
function Member(props: {
  readonly account: AccountSession;
  readonly person: Person;
  readonly profile: Profile;
  readonly onClose: () => void;
  readonly onSignOut: () => void;
  readonly onDelete: () => void;
}): React.JSX.Element {
  const { account, person, profile } = props;
  const busy = useObservable(account.busy) !== undefined;
  const [answers, setAnswers] = useState<Answers>({ buildingOn: profile.buildingOn, emailConsent: profile.emailConsent });
  const [saved, setSaved] = useState(false);
  const tidied = tidy(answers);
  const changed = tidied.buildingOn !== profile.buildingOn || tidied.emailConsent !== profile.emailConsent;

  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (busy || !changed) return;
    void account.saveAnswers(tidied).then(setSaved);
  };

  return (
    <form className="account-panel" onSubmit={save}>
      <dl className="account-held">
        <Held name={ACCOUNT.name}>{person.name || ACCOUNT.notGiven}</Held>
        <Held name={ACCOUNT.email}>{person.email || ACCOUNT.notGiven}</Held>
        <Held name={ACCOUNT.provider}>{person.providers.map((provider) => PROVIDER_NAMES[provider]).join(' and ')}</Held>
        <Held name={ACCOUNT.joined}>{day(profile.createdAt)}</Held>
        <Held name={ACCOUNT.terms}>
          {day(profile.termsAcceptedAt)}, version {profile.termsVersion}
        </Held>
        {profile.emailConsentAt === undefined ? null : <Held name={ACCOUNT.emailsSince}>{day(profile.emailConsentAt)}</Held>}
      </dl>
      <AnswerFields
        answers={answers}
        onChange={(next) => {
          setSaved(false);
          setAnswers(next);
        }}
      />
      <div className="account-save">
        <button type="submit" className="action" aria-disabled={busy || !changed}>
          {ACCOUNT.save}
        </button>
        <span role="status">{saved && !changed ? ACCOUNT.saved : ''}</span>
      </div>
      <p className="account-status">{ACCOUNT.all}</p>
      <Actions links={['privacy', 'terms']}>
        <Act busy={busy} onPress={props.onDelete}>
          {ACCOUNT.remove}
        </Act>
        <Act busy={busy} onPress={props.onSignOut}>
          {ACCOUNT.signOut}
        </Act>
        <Act main onPress={props.onClose}>
          {ACCOUNT.close}
        </Act>
      </Actions>
    </form>
  );
}

// Delete
// The question before deleting, or what is left after a deletion stopped part-way.
//   half   — the answers are gone and the account is not
//   losing — unsaved changes will be lost with it
function Delete(props: { readonly account: AccountSession; readonly half: boolean; readonly losing: boolean; readonly onBack: () => void }): React.JSX.Element {
  const { account, half, losing } = props;
  const busy = useObservable(account.busy) !== undefined;
  const again = useObservable(account.signInFirst);
  useEffect(() => {
    if (!half) void account.prepareDelete();
  }, [account, half]);
  // Unknown for a moment, while the service is asked how long ago the sign-in was.
  const waiting = busy || again === undefined;
  return (
    <>
      <p>{half ? DELETE.half : DELETE.body}</p>
      {losing ? <p className="account-warning">{DELETE.unsaved}</p> : null}
      {again === true ? <p>{DELETE.again}</p> : null}
      <Actions>
        <Act busy={waiting} danger onPress={() => void account.deleteAccount()}>
          {half ? (again === true ? DELETE.finishAgain : DELETE.finish) : again === true ? DELETE.goAgain : DELETE.go}
        </Act>
        <Act main busy={busy} onPress={props.onBack}>
          {half ? ACCOUNT.close : DELETE.back}
        </Act>
      </Actions>
    </>
  );
}

// Unread
// Somebody is signed in, and the account is being read or could not be.
function Unread({ account, checking, onClose }: { readonly account: AccountSession; readonly checking: boolean; readonly onClose: () => void }): React.JSX.Element {
  const busy = useObservable(account.busy) !== undefined;
  return (
    <>
      <p role="status">{checking ? UNREAD.checking : UNREAD.body}</p>
      <Actions>
        {checking ? null : (
          <>
            <Act busy={busy} onPress={() => void account.leave()}>
              {ACCOUNT.signOut}
            </Act>
            <Act busy={busy} onPress={() => void account.retry()}>
              {UNREAD.retry}
            </Act>
          </>
        )}
        <Act main onPress={onClose}>
          {ACCOUNT.close}
        </Act>
      </Actions>
    </>
  );
}

// AnswerFields
// The two choices a person makes, on joining and later.
//   first — whether they have the focus when shown
function AnswerFields({ first = false, answers, onChange }: { readonly first?: boolean; readonly answers: Answers; readonly onChange: (answers: Answers) => void }): React.JSX.Element {
  return (
    <>
      <label className="account-field">
        {FIRST_TIME.buildingOn}
        <textarea
          rows={2}
          maxLength={BUILDING_ON_MAX}
          value={answers.buildingOn}
          aria-describedby="account-building-on"
          data-first-focus={first ? '' : undefined}
          onChange={(event) => onChange({ ...answers, buildingOn: event.target.value })}
        />
      </label>
      <p id="account-building-on" className="account-status">
        {FIRST_TIME.buildingOnHint}
      </p>
      <EmailField checked={answers.emailConsent} onChange={(emailConsent) => onChange({ ...answers, emailConsent })} />
    </>
  );
}

// EmailField
// The question about emails, in the same words wherever it is asked.
function EmailField({ checked, onChange }: { readonly checked: boolean; readonly onChange: (checked: boolean) => void }): React.JSX.Element {
  return (
    <>
      <label className="account-tick">
        <input type="checkbox" checked={checked} aria-describedby="account-emails" onChange={(event) => onChange(event.target.checked)} />
        {FIRST_TIME.emails}
      </label>
      <p id="account-emails" className="account-status">
        {FIRST_TIME.emailsHint}
      </p>
    </>
  );
}

// Actions
// The row of buttons a view ends with.
//   links — the landing site's pages offered beside them
function Actions({ links = [], children }: { readonly links?: readonly Page[]; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="hand-off-actions">
      {links.length > 0 ? (
        <span className="account-links">
          {links.map((page) => (
            <Outside key={page} page={page} />
          ))}
        </span>
      ) : null}
      {children}
    </div>
  );
}

// Act
// One button.
//   main   — the one that has the focus first, unless a field does
//   danger — it cannot be undone
//   busy   — it cannot be pressed now, and keeps the focus
function Act(props: {
  readonly main?: boolean;
  readonly danger?: boolean;
  readonly busy?: boolean;
  readonly onPress: () => void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { main = false, danger = false, busy = false, onPress, children } = props;
  return (
    <button type="button" className={`action${main ? ' primary' : ''}${danger ? ' danger' : ''}`} aria-disabled={busy} onClick={busy ? undefined : onPress}>
      {children}
    </button>
  );
}

// Outside
// A link to a page of the landing site, in a tab of its own.
//   page   — which
//   inline — whether it is in the middle of a sentence
function Outside({ page, inline = false }: { readonly page: Page; readonly inline?: boolean }): React.JSX.Element {
  return (
    <a href={`${landingSite(location.hostname)}/${page}.html`} target="_blank" rel="noopener">
      {inline ? LINKS[page].toLowerCase() : LINKS[page]}
      <span className="visually-hidden"> {LINKS.newTab}</span>
    </a>
  );
}

// Held
// One thing the account holds.
function Held({ name, children }: { readonly name: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </>
  );
}

// day
// A date, as the author's own computer writes one.
function day(date: Date): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

// tidy
// Answers without the space round them, as they are kept.
function tidy({ buildingOn, emailConsent }: Answers): Answers {
  return { buildingOn: buildingOn.trim(), emailConsent };
}
