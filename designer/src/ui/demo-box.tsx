/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-box.tsx
 * Purpose: The demo's one box (ui_spec §6): what the online page cannot do,
 *          and the two ways on: a download, and the author's own folder, which
 *          takes an account (`account-box.tsx`). A copy of the designer with
 *          no accounts offers the download alone.
 *          "Keep this project", Generate and Save all open it, with words of
 *          their own (`DEMO_BOX`), so what sign-up changes is changed once.
 * Description: Modal: the keyboard stays in it, Escape closes it, and what had
 *              the focus before has it again after. The download has the focus
 *              first, so Enter downloads. Generate's has two, the sketch for
 *              the Arduino IDE first, because the C++ is what was asked for and
 *              that is where most of it goes. The box closes when the download
 *              is made. Refused, Generate's closes too, because the bar and
 *              Output say why and it would cover them; the other two stay, and
 *              offer the project without the C++, because an author who asked
 *              to keep unfinished work must be able to.
 *
 * Exports:
 * - DemoBox:   The box
 */

import { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { AccountState } from '../accounts/account-session';
import { Observable } from '../state/observable';
import type { DemoBoxKind } from '../static/demo-session';
import { useAccount } from './account-button';
import { CREATE_ACCOUNT, DEMO_BOX, DOWNLOAD_GENERATED, DOWNLOAD_PROJECT, DOWNLOAD_SKETCH, IN_LOCAL_DESIGNER, NO_CODE_YET, OPEN_FOLDER } from './demo-text';
import { useModal } from './use-modal';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

// CreateAccount
// "Create a free account" (§8.3), recorded where visits are, under the name it
// had in the beta: a new one would break the counts.
//   onJoin — what it does
function CreateAccount({ onJoin }: { readonly onJoin: () => void }): React.JSX.Element {
  const usage = useWorkspace().host.usage;
  return (
    <button
      type="button"
      className="action"
      data-action="join-beta"
      onClick={() => {
        usage?.record({ event: 'join_beta_clicked' });
        onJoin();
      }}
    >
      {CREATE_ACCOUNT}
    </button>
  );
}

/** Nobody signed in, for a page without accounts. */
const NOBODY = new Observable<AccountState>({ kind: 'signed-out' });

/**
 * @brief The box.
 *
 * @param kind       What the author pressed, which chooses the words.
 * @param busy       A download is running.
 * @param onClose    Close it.
 * @param openFolder Opens the author's own folder; undefined where there are no accounts.
 * @param noCode     The generator refused the project: offer it without the C++.
 * @param onDownload Make the download the box offers.
 * @param onDownloadSketch Make the Arduino sketch, which only Generate's box offers.
 */
export function DemoBox(props: {
  readonly kind: DemoBoxKind;
  readonly busy: boolean;
  readonly noCode: boolean;
  readonly openFolder: (() => void) | undefined;
  readonly onClose: () => void;
  readonly onDownload: () => void;
  readonly onDownloadSketch: () => void;
}): React.JSX.Element {
  const { busy, noCode, onClose, onDownload, onDownloadSketch } = props;
  const box = useRef<HTMLDivElement>(null);
  const { title, body, join, member } = DEMO_BOX[props.kind];
  const account = useAccount();
  const { kind } = useObservable(account?.state ?? NOBODY);
  // The author's own folder is what an account gives: creating one, or for a member,
  // opening one. Someone the changed terms are waiting for has joined, and is
  // asked about them on the way there.
  const joined = kind === 'member' || kind === 'needs-terms';
  const beyond = account === undefined ? '' : ` ${joined ? member : join}`;

  // Refused, the focus goes to the new offer, which a click in Safari does not leave there.
  useModal(box, noCode ? 'no-code' : 'code', onClose);

  // On the body, as the hand-off is at the window's end, so nothing the shell
  // stacks above the bar can cover it. The download is aria-disabled while it
  // runs, not disabled, so that it keeps the focus.
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off demo-box" role="dialog" aria-modal="true" aria-label={title} aria-describedby="demo-box-body">
        <h4>{title}</h4>
        <p id="demo-box-body">{body + beyond}</p>
        {noCode ? <p role="alert">{NO_CODE_YET}</p> : null}
        <p>{IN_LOCAL_DESIGNER}</p>
        {props.kind === 'generate' ? (
          <div className="demo-box-downloads">
            <button type="button" className="action primary" aria-disabled={busy} onClick={busy ? undefined : onDownloadSketch}>
              {DOWNLOAD_SKETCH}
            </button>
            <button type="button" className="action" aria-disabled={busy} onClick={busy ? undefined : onDownload}>
              {DOWNLOAD_GENERATED}
            </button>
          </div>
        ) : null}
        <div className="hand-off-actions">
          {joined ? (
            <button
              type="button"
              className="action"
              data-action="open-folder"
              onClick={() => {
                onClose();
                props.openFolder?.();
              }}
            >
              {OPEN_FOLDER}
            </button>
          ) : account === undefined ? null : (
            <CreateAccount
              onJoin={() => {
                onClose();
                account.openBox();
              }}
            />
          )}
          <button type="button" className="action" onClick={onClose}>
            Cancel
          </button>
          {props.kind === 'generate' ? null : (
            <button type="button" className="action primary" aria-disabled={busy} onClick={busy ? undefined : onDownload}>
              {noCode ? DOWNLOAD_PROJECT : DOWNLOAD_GENERATED}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
