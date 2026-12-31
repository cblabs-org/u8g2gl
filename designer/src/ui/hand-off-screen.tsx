/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/hand-off-screen.tsx
 * Purpose: The hand-off to the local designer (hosting_design §4), in one
 *          component, and the two places that open it: the status bar, while
 *          the project has C++ widgets this host cannot draw, and Run, which
 *          this host cannot do. A host with the design server never shows any
 *          of them.
 * Description: The screen is a dialog over the shell, shown while the
 *              workspace's `handOff` holds a reason: the words of `hand-off.ts`,
 *              the command with a Copy button, Download project (the
 *              project's own files as a zip, no generated code, from demo
 *              mode's session, H4; a project in the author's folder needs none), and Continue in the browser, which closes it, as Escape
 *              does. The workspace opens it once by itself, when a project
 *              with C++ widgets is opened here.
 *
 * Exports:
 * - HandOffScreen:   The screen, or nothing while no hand-off is open
 * - HandOffStatus:   The status bar's way back to it, for a project with C++ widgets
 * - RunHandOff:      Run, on a host that cannot run: opens the hand-off
 */

import { useEffect, useState } from 'react';
import { useDemo } from './demo-bar';
import { saveDownload } from './save-download';
import { DOWNLOAD_PROJECT } from './demo-text';
import { handOffText, LOCAL_DESIGN_COMMAND, projectNeedsLocalBuild, type HandOffReason } from './hand-off';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The hand-off screen, while the workspace has one open. */
export function HandOffScreen(): React.JSX.Element | null {
  const reason = useObservable(useWorkspace().handOff);
  return reason === undefined ? null : <Screen reason={reason} />;
}

// Screen
// The open screen; a component of its own so Escape is listened for only while it shows.
//   reason — why the author is handed off
function Screen({ reason }: { readonly reason: HandOffReason }): React.JSX.Element {
  const workspace = useWorkspace();
  const project = useObservable(workspace.projectName);
  const demo = useDemo();
  const [copied, setCopied] = useState(false);
  const close = (): void => workspace.handOff.set(undefined);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') workspace.handOff.set(undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [workspace]);
  const text = handOffText(reason, project, demo === undefined);
  const copy = (): void => {
    navigator.clipboard.writeText(LOCAL_DESIGN_COMMAND).then(
      () => {
        setCopied(true);
        workspace.host.usage?.record({ event: 'command_copied' });
      },
      () => workspace.log('Copy command: the clipboard refused'),
    );
  };
  return (
    <div className="hand-off-backdrop">
      <div className="hand-off" role="dialog" aria-modal="true" aria-label={text.title} data-reason={reason}>
        <h4>{text.title}</h4>
        <p>{text.missing}</p>
        <p>{text.local}</p>
        <p>{text.steps}</p>
        <div className="hand-off-command">
          <code>{LOCAL_DESIGN_COMMAND}</code>
          <button type="button" className="action" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div className="hand-off-actions">
          {demo === undefined ? null : (
            <button
              type="button"
              className="action"
              data-action="download"
              title="The project's own files, as a zip"
              onClick={() => {
                void demo.downloadProject().then(
                  (outcome) => {
                    if (outcome.ok) saveDownload(outcome.fileName, outcome.bytes);
                  },
                  (error: unknown) => workspace.log(`Download project: ${error instanceof Error ? error.message : String(error)}`),
                );
              }}
            >
              {DOWNLOAD_PROJECT}
            </button>
          )}
          <button type="button" className="action primary" autoFocus onClick={close}>
            Continue in the browser
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * @brief The status bar's way back to the hand-off, while the project has C++
 *        widgets and the host cannot build them; nothing otherwise.
 */
export function HandOffStatus(): React.JSX.Element | null {
  const workspace = useWorkspace();
  const files = useObservable(workspace.documents.files);
  if (workspace.host.capabilities.projectWasm || !projectNeedsLocalBuild(files)) return null;
  return (
    <button type="button" className="status-item hand-off-status" title="Why C++ widgets are placeholders here" onClick={() => workspace.handOff.set('cpp-widgets')}>
      C++ widgets: use the local designer…
    </button>
  );
}

/** @brief Run on a host that cannot run: the same place in the toolbar, opening the hand-off. */
export function RunHandOff(): React.JSX.Element {
  const workspace = useWorkspace();
  return (
    <span className="test-run">
      <button type="button" className="run-button" data-availability="hand-off" title="Run needs the local designer" onClick={() => workspace.handOff.set('run')}>
        ▶ Run…
      </button>
    </span>
  );
}
