/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/folder-bar.tsx
 * Purpose: The bar above the shell while a project is open from the author's
 *          folder (H-1 B1): which folder, whether the project is saved, that
 *          it stays there, whether it can be edited and still be reached, and
 *          what Generate did.
 * Description: Takes the demo bar's place, in a chunk of its own, so a visitor
 *              to the demo never fetches it. Each file written is a line in
 *              Output; the bar gives the counts. The commands themselves,
 *              Generate, reopening and forgetting the folder among them, are in
 *              the side bar, to which this bar publishes them
 *              (`project-menu.ts`).
 *
 * Exports:
 * - FolderBar: The bar
 */

import { useState } from 'react';
import { logOutcome, type GenerateOutcome } from '../project/generate';
import type { FolderSession } from '../static/folder-session';
import { forgetFolder } from '../static/last-folder';
import { projectOpenings } from '../static/project-openings';
import type { SampleEntry } from '../static/static-start';
import { AccountButton, useAccount } from './account-button';
import { FOLDER_BAR, FOLDER_PAGE, STAYS_IN_FOLDER } from './folder-text';
import { useProjectOffer, type GenerateOffer } from './project-menu';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/**
 * @brief The bar for a project in a folder.
 * @param session The folder's session.
 * @param samples The bundled samples, which the menu offers to open instead.
 */
export function FolderBar({ session, samples }: { readonly session: FolderSession; readonly samples: readonly SampleEntry[] }): React.JSX.Element {
  const workspace = useWorkspace();
  const account = useAccount();
  const unsaved = useObservable(workspace.documents.dirty).size > 0;
  const readOnly = useObservable(workspace.documents.readOnly);
  const problem = useObservable(session.problem);
  const [running, setRunning] = useState<'generate' | 'folder' | undefined>(undefined);
  const busy = running !== undefined;
  const [outcome, setOutcome] = useState<Pick<GenerateOutcome, 'ok' | 'message' | 'cancelled'> | undefined>(
    session.nextStep === undefined ? undefined : { ok: true, message: session.nextStep },
  );
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [forgotten, setForgotten] = useState(false);

  // run
  // Runs one action at a time; whatever it throws is shown, never lost.
  //   action — what to run
  //   what   — whether it is Generate, or a command about the folder itself
  const run = async (action: () => Promise<void>, what: 'generate' | 'folder' = 'folder'): Promise<void> => {
    setRunning(what);
    try {
      await action();
    } catch (error) {
      setOutcome({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setRunning(undefined);
    }
  };

  const generate = async (): Promise<void> => {
    setOutcome(undefined);
    const result = await session.generate();
    logOutcome((line) => workspace.log(line), result);
    if (!result.ok && result.cancelled === undefined) workspace.showOutput();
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

  // offerGenerate
  // Generate, or why it can't run: what lasts is said before what will pass.
  const offerGenerate = (): GenerateOffer => {
    if (readOnly !== undefined) return { state: 'read-only', why: readOnly };
    if (running === 'generate') return { state: 'busy' };
    if (problem !== undefined) return { state: 'no-access', why: problem.message };
    return busy ? { state: 'waiting' } : { state: 'ready', run: () => void run(generate, 'generate') };
  };

  useProjectOffer({
    place: 'folder',
    openings: projectOpenings(samples, false, account),
    unsaved,
    saveAll: () => void workspace.saveAll(),
    folder: session.name,
    reopen: busy ? undefined : () => void run(reopen),
    forget: forgotten ? undefined : () => void run(forget),
    generate: offerGenerate(),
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
      ) : outcome === undefined ? null : outcome.ok || outcome.cancelled ? (
        <span role="status">{outcome.message}</span>
      ) : (
        <span className="demo-refusal" role="alert">
          {outcome.message}
        </span>
      )}
      <AccountButton />
    </div>
  );
}
