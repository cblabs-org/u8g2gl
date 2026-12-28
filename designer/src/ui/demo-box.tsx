/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-box.tsx
 * Purpose: The demo's one box (ui_spec §6): what the online page cannot do,
 *          and the two ways on, the download now and the beta once it opens.
 *          "Keep this project", Generate and Save all open it, with words of
 *          their own (`DEMO_BOX`), so what sign-up changes is changed once.
 * Description: Modal: the keyboard stays in it, Escape closes it, and what had
 *              the focus before has it again after. The download has the focus
 *              first, so Enter downloads. The box closes when the download
 *              ends, made or refused: a refusal is said in the bar and in
 *              Output, which it would cover.
 *
 * Exports:
 * - JoinBeta:  "Join the beta": disabled until the beta opens
 * - DemoBox:   The box
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { DemoBoxKind } from '../static/demo-session';
import { DEMO_BOX, DOWNLOAD_GENERATED, IN_LOCAL_DESIGNER, JOIN_BETA_SOON } from './demo-text';
import { useWorkspace } from './workspace-context';

/** @brief "Join the beta" (§8.3). Disabled, saying so, until the beta opens. */
export function JoinBeta({ open = false }: { readonly open?: boolean }): React.JSX.Element {
  const usage = useWorkspace().host.usage;
  return (
    <button
      type="button"
      className="action"
      data-action="join-beta"
      disabled={!open}
      title={open ? 'Join the beta' : 'The beta is not open yet'}
      onClick={() => usage?.record({ event: 'join_beta_clicked' })}
    >
      {open ? 'Join the beta' : JOIN_BETA_SOON}
    </button>
  );
}

/**
 * @brief The box.
 *
 * @param kind       What the author pressed, which chooses the words.
 * @param busy       A download is running.
 * @param onClose    Close it.
 * @param onDownload Download the project with its generated code.
 */
export function DemoBox(props: {
  readonly kind: DemoBoxKind;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onDownload: () => void;
}): React.JSX.Element {
  const { busy, onClose, onDownload } = props;
  const box = useRef<HTMLDivElement>(null);
  const { title, body } = DEMO_BOX[props.kind];

  // --- The focus goes in, and back to where it was ---
  useEffect(() => {
    const before = document.activeElement;
    box.current?.querySelector<HTMLElement>('.primary')?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  // --- Escape closes; Tab goes round inside ---
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const stops = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
      const at = stops.findIndex((stop) => stop === document.activeElement);
      const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
      event.preventDefault();
      stops[next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // On the body, as the hand-off is at the window's end, so nothing the shell
  // stacks above the bar can cover it. The download is aria-disabled while it
  // runs, not disabled, so that it keeps the focus.
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off demo-box" role="dialog" aria-modal="true" aria-label={title} aria-describedby="demo-box-body">
        <h4>{title}</h4>
        <p id="demo-box-body">{body}</p>
        <p>{IN_LOCAL_DESIGNER}</p>
        <div className="hand-off-actions">
          <JoinBeta />
          <button type="button" className="action" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="action primary" aria-disabled={busy} onClick={busy ? undefined : onDownload}>
            {DOWNLOAD_GENERATED}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
