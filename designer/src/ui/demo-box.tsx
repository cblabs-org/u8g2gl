/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-box.tsx
 * Purpose: The demo's one box (ui_spec §6): what the online page cannot do,
 *          and the ways on, which are the bar's Download menu in the same
 *          words (`WAYS_OUT`): a sketch, a zip, and the author's own folder,
 *          which takes an account (`account-box.tsx`). A copy of the designer
 *          with no accounts offers the downloads alone. Generate and Save open
 *          it, and so does a download the generator refused.
 * Description: Modal: the keyboard stays in it, Escape closes it, and what had
 *              the focus before has it again after. The sketch has the focus
 *              first, so Enter downloads it. The box closes when a download is
 *              made. Refused, it stays, and offers the project without the
 *              C++, because an author must be able to keep unfinished work.
 *
 * Exports:
 * - DemoBox:        The box
 * - useFolderWay(): The way to the author's own folder, on a page that has accounts
 * - FolderWay:      What it says and does
 */

import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { AccountState } from '../accounts/account-session';
import { foldersSupported } from '../accounts/accounts-switch';
import { Observable } from '../state/observable';
import type { DemoBoxKind } from '../static/demo-session';
import { useAccount } from './account-button';
import { DEMO_BOX, IN_LOCAL_DESIGNER, NO_CODE_YET, WAYS_OUT } from './demo-text';
import { useModal } from './use-modal';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** The way out through a folder of the author's own. */
export interface FolderWay {
  readonly label: string;
  readonly hint: string;
  /** Whether it goes straight there, with no account to make first. */
  readonly joined: boolean;
  readonly go: () => void;
}

/** Nobody signed in, for a page without accounts. */
const NOBODY = new Observable<AccountState>({ kind: 'signed-out' });

/**
 * @brief The way to the author's own folder, which an account gives; undefined
 *        on a page without accounts. For someone with none it is recorded where
 *        visits are, under the name it had in the beta: a new one would break
 *        the counts.
 *
 * @param openFolder Goes to the folder's page, by way of signing in.
 */
export function useFolderWay(openFolder: (() => void) | undefined): FolderWay | undefined {
  const { usage } = useWorkspace().host;
  const account = useAccount();
  const { kind } = useObservable(account?.state ?? NOBODY);
  if (account === undefined || openFolder === undefined) return undefined;
  // Someone the changed terms are waiting for has joined, and is asked about them on the way there.
  const joined = kind === 'member' || kind === 'needs-terms';
  return {
    label: WAYS_OUT.folder.label,
    hint: joined ? WAYS_OUT.folderJoined : WAYS_OUT.folder.hint,
    joined,
    go: () => {
      if (!joined) usage?.record({ event: 'join_beta_clicked' });
      // Without folders to go on to, the sign-in box says so here; the folder's
      // page would say it too, but at the cost of the open project.
      if (joined || foldersSupported()) openFolder();
      else account.openBox();
    },
  };
}

// Way
// One way out: what it is, and what it is for.
//   way     — its words
//   primary — the first, which has the focus
//   busy    — a download is running: aria-disabled, not disabled, so that it keeps the focus
//   onPress — takes it
function Way({ way, primary = false, busy = false, action, onPress }: {
  readonly way: { readonly label: string; readonly hint: string };
  readonly primary?: boolean;
  readonly busy?: boolean;
  readonly action?: string;
  readonly onPress: () => void;
}): React.JSX.Element {
  const hint = useId();
  return (
    <button type="button" className={primary ? 'action primary' : 'action'} data-action={action} aria-label={way.label} aria-describedby={hint} aria-disabled={busy} onClick={busy ? undefined : onPress}>
      {way.label}
      <span id={hint} className="demo-box-hint">
        {way.hint}
      </span>
    </button>
  );
}

/**
 * @brief The box.
 *
 * @param kind      What the author pressed, which chooses the words.
 * @param busy      A download is running.
 * @param noCode    The generator refused the project: offer it without the C++.
 * @param folder    The way to the author's own folder; undefined where there are no accounts.
 * @param onClose   Close it.
 * @param downloads What makes each download.
 */
export function DemoBox(props: {
  readonly kind: DemoBoxKind;
  readonly busy: boolean;
  readonly noCode: boolean;
  readonly folder: FolderWay | undefined;
  readonly onClose: () => void;
  readonly downloads: { readonly sketch: () => void; readonly zip: () => void; readonly project: () => void };
}): React.JSX.Element {
  const { busy, noCode, folder, onClose, downloads } = props;
  const box = useRef<HTMLDivElement>(null);
  const { title, body } = DEMO_BOX[props.kind];

  // Refused, the focus goes to the new offer, which a click in Safari does not leave there.
  useModal(box, noCode ? 'no-code' : 'code', onClose);

  // On the body, as the hand-off is at the window's end, so nothing the shell
  // stacks above the bar can cover it.
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off demo-box" role="dialog" aria-modal="true" aria-label={title} aria-describedby="demo-box-body">
        <h4>{title}</h4>
        {noCode ? (
          <p id="demo-box-body" role="alert">
            {NO_CODE_YET}
          </p>
        ) : (
          <p id="demo-box-body">{body}</p>
        )}
        <div className="demo-box-ways">
          {noCode ? (
            <Way way={WAYS_OUT.project} primary busy={busy} onPress={downloads.project} />
          ) : (
            <>
              <Way way={WAYS_OUT.sketch} primary busy={busy} onPress={downloads.sketch} />
              <Way way={WAYS_OUT.zip} busy={busy} onPress={downloads.zip} />
            </>
          )}
          {folder === undefined ? null : (
            <Way
              way={folder}
              action={folder.joined ? 'open-folder' : 'join-beta'}
              onPress={() => {
                onClose();
                folder.go();
              }}
            />
          )}
        </div>
        <p>{IN_LOCAL_DESIGNER}</p>
        <div className="hand-off-actions">
          <button type="button" className="action" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
