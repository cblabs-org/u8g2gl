/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/folder-bar.tsx
 * Purpose: The bar above the shell while a project is open from the author's
 *          folder (H-1 B1): which folder, that it stays there, whether it can
 *          be edited and still be reached, and Generate, with what it did.
 * Description: Takes the demo bar's place, in a chunk of its own, so a visitor
 *              to the demo never fetches it. With unsaved edits the button
 *              says it saves first. Each file written is a line in Output; the
 *              bar gives the counts.
 *
 * Exports:
 * - FolderBar: The bar
 */

import { useState } from 'react';
import type { FolderSession, GenerateOutcome } from '../static/folder-session';
import { openFolderUrl } from '../static/static-start';
import { FOLDER_BAR, STAYS_IN_FOLDER } from './folder-text';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The bar for a project in a folder. */
export function FolderBar({ session }: { readonly session: FolderSession }): React.JSX.Element {
  const workspace = useWorkspace();
  const unsaved = useObservable(workspace.documents.dirty).size > 0;
  const readOnly = useObservable(workspace.documents.readOnly);
  const problem = useObservable(session.problem);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Pick<GenerateOutcome, 'ok' | 'message'> | undefined>(undefined);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);

  // run
  // Runs one action at a time; whatever it throws is shown, never lost.
  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setOutcome({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const generate = async (): Promise<void> => {
    setOutcome(undefined);
    const result = await session.generate();
    for (const change of result.changes) if (change.action !== 'unchanged') workspace.log(`${change.action} ${result.outputDir}/${change.path}`);
    for (const diagnostic of result.diagnostics) {
      workspace.log(`${diagnostic.file}:${diagnostic.line}:${diagnostic.column}: ${diagnostic.severity}: ${diagnostic.message}`);
    }
    workspace.log(result.message);
    if (!result.ok) workspace.showOutput();
    setOutcome(result);
  };

  return (
    <div className="demo-bar" role="region" aria-label="Folder">
      <span className="folder-name">
        {session.name}
        {session.within === '' ? null : <span className="demo-left-out"> (project in {session.within})</span>}
      </span>
      <span className="demo-note" role="note">
        {STAYS_IN_FOLDER}
      </span>
      {readOnly !== undefined ? <span className="folder-read-only">{readOnly}</span> : null}
      {problem !== undefined ? (
        <span className="demo-refusal" role="alert">
          {refusal ?? problem.message}{' '}
          <button type="button" className="action" disabled={busy} onClick={() => void run(async () => setRefusal(await session.reconnect()))}>
            {problem.kind === 'permission' ? FOLDER_BAR.allow : FOLDER_BAR.retry}
          </button>
        </span>
      ) : outcome === undefined ? null : outcome.ok ? (
        <span role="status">{outcome.message}</span>
      ) : (
        <span className="demo-refusal" role="alert">
          {outcome.message}
        </span>
      )}
      <span className="demo-actions">
        <button type="button" className="action" onClick={() => location.assign(openFolderUrl(location.href))}>
          {FOLDER_BAR.another}
        </button>
        {readOnly === undefined ? (
          <button
            type="button"
            className="action primary"
            disabled={busy || problem !== undefined}
            title={unsaved ? FOLDER_BAR.saveAndGenerateTitle : FOLDER_BAR.generateTitle}
            onClick={() => void run(generate)}
          >
            {unsaved ? FOLDER_BAR.saveAndGenerate : FOLDER_BAR.generate}
          </button>
        ) : null}
      </span>
    </div>
  );
}
