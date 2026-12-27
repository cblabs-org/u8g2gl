/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/folder-bar.tsx
 * Purpose: The bar above the shell while a project is open from the author's
 *          folder (H-1 B1): which folder, whether the project is saved, that
 *          it stays there, whether it can be edited and still be reached, and
 *          Generate, with what it did.
 * Description: Takes the demo bar's place, in a chunk of its own, so a visitor
 *              to the demo never fetches it. With unsaved edits the button
 *              says it saves first. Each file written is a line in Output; the
 *              bar gives the counts. What else a folder offers, reopening and
 *              forgetting it among them, is the side bar's menu, to which this
 *              bar publishes it (`project-menu.ts`).
 *
 * Exports:
 * - FolderBar: The bar
 */

import { useState } from 'react';
import type { FolderSession, GenerateOutcome } from '../static/folder-session';
import { forgetFolder } from '../static/last-folder';
import { projectOpenings } from '../static/project-openings';
import type { SampleEntry } from '../static/static-start';
import { FOLDER_BAR, FOLDER_PAGE, STAYS_IN_FOLDER } from './folder-text';
import { useProjectOffer } from './project-menu';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/**
 * @brief The bar for a project in a folder.
 * @param session The folder's session.
 * @param samples The bundled samples, which the menu offers to open instead.
 */
export function FolderBar({ session, samples }: { readonly session: FolderSession; readonly samples: readonly SampleEntry[] }): React.JSX.Element {
  const workspace = useWorkspace();
  const unsaved = useObservable(workspace.documents.dirty).size > 0;
  const readOnly = useObservable(workspace.documents.readOnly);
  const problem = useObservable(session.problem);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Pick<GenerateOutcome, 'ok' | 'message'> | undefined>(undefined);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [forgotten, setForgotten] = useState(false);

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

  // reopen
  // Asks for the folder and reads it again. A refusal is the outcome when the
  // folder still works, and the alert's own words when it does not.
  const reopen = async (): Promise<void> => {
    const refused = await session.reconnect();
    setRefusal(refused);
    setOutcome(refused === undefined ? { ok: true, message: FOLDER_BAR.reopened } : { ok: false, message: refused });
  };

  const forget = async (): Promise<void> => {
    try {
      await forgetFolder();
      setForgotten(true);
      setOutcome({ ok: true, message: FOLDER_BAR.forgotten });
    } catch {
      setOutcome({ ok: false, message: FOLDER_PAGE.forgetFailed });
    }
  };

  const generateLabel = unsaved ? FOLDER_BAR.saveAndGenerate : FOLDER_BAR.generate;
  const canGenerate = !busy && problem === undefined;
  useProjectOffer({
    place: 'folder',
    openings: projectOpenings(samples, false),
    unsaved,
    saveAll: () => void workspace.saveAll(),
    folder: session.name,
    reopen: busy ? undefined : () => void run(reopen),
    forget: forgotten ? undefined : () => void run(forget),
    generate: readOnly !== undefined ? 'read-only' : { label: generateLabel, run: canGenerate ? () => void run(generate) : undefined },
  });

  return (
    <div className="demo-bar" role="region" aria-label="Folder">
      <span className="project-name">
        {session.name}
        {session.within === '' ? null : <span className="demo-left-out"> (project in {session.within})</span>}
      </span>
      <span className="project-state" data-state={unsaved ? 'at-risk' : 'safe'}>
        {unsaved ? FOLDER_BAR.unsaved : FOLDER_BAR.saved}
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
        {readOnly === undefined ? (
          <button
            type="button"
            className="action primary"
            disabled={!canGenerate}
            title={unsaved ? FOLDER_BAR.saveAndGenerateTitle : FOLDER_BAR.generateTitle}
            onClick={() => void run(generate)}
          >
            {generateLabel}
          </button>
        ) : null}
      </span>
    </div>
  );
}
