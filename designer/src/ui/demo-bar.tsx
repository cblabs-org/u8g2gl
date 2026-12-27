/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-bar.tsx
 * Purpose: Demo mode on screen (H-1 H4): a bar above the shell with the sample
 *          chooser, the note that nothing is kept (hosting_design §10), the
 *          download of the project with its generated code, and "Keep this
 *          project" (§8.3), whose dialog offers the same download and "Join
 *          the beta", disabled until the beta opens. A warning before leaving
 *          the page while the project has changes not yet downloaded.
 * Description: Rendered only when the page has a demo session, which only the
 *              static start makes (`DemoContext`). The chooser navigates to
 *              `?sample=<id>`, so the URL names what is open and the browser's
 *              own leave-page prompt guards the visitor's work. A download is
 *              saved through a temporary object URL and an `<a download>`, all
 *              on the page's own origin. A refused generation downloads
 *              nothing: its diagnostics go to Output and the bar says so.
 *
 * Exports:
 * - DemoContext:        The demo session, when the page has one
 * - useDemo():          It, or undefined
 * - saveDownload():     Hand a download's bytes to the browser
 * - DemoBar:            The bar, and the dialog it opens
 * - JoinBeta:           "Join the beta": disabled until the beta opens
 */

import { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DemoSession, DownloadOutcome } from '../static/demo-session';
import { CHOSEN } from '../static/demo-usage';
import { foldersOffered } from '../static/folder-switch';
import { EMPTY_PROJECT, OPENED_PROJECT, openFolderUrl, openZipUrl, sampleUrl } from '../static/static-start';
import { DOWNLOAD_GENERATED, EMPTY_PROJECT_LABEL, JOIN_BETA_SOON, KEEP_PROJECT, leftOutNote, NOTHING_IS_KEPT, OPEN_FOLDER, OPEN_ZIP } from './demo-text';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** The demo session; undefined on the served designer. */
export const DemoContext = createContext<DemoSession | undefined>(undefined);

/** @brief The page's demo session, or undefined when it is not the demo. */
export function useDemo(): DemoSession | undefined {
  return useContext(DemoContext);
}

/**
 * @brief Hands a download to the browser under its file name.
 * @param fileName What it is saved as.
 * @param bytes    Its contents.
 */
export function saveDownload(fileName: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Well after the click has handed the URL to the download: a browser that
  // starts it asynchronously (Firefox) fails if it is revoked at once.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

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

/** @brief The demo's bar, on a page with a demo session; nothing otherwise. */
export function DemoBar(): React.JSX.Element | null {
  const demo = useDemo();
  return demo === undefined ? null : <Bar demo={demo} />;
}

// Bar
// The bar itself, and the warning before leaving while there are changes.
//   demo — the session
function Bar({ demo }: { readonly demo: DemoSession }): React.JSX.Element {
  const workspace = useWorkspace();
  const edited = useObservable(demo.edited);
  const [keeping, setKeeping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);

  // --- The leave-page warning, while the project has changes not downloaded ---
  useEffect(() => {
    if (!edited) return;
    const guard = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [edited]);

  // download
  // Runs one download, reporting a refusal in the bar and its diagnostics in Output.
  //   make — the download to run
  const download = async (make: () => Promise<DownloadOutcome>): Promise<void> => {
    setBusy(true);
    setRefusal(undefined);
    try {
      const outcome = await make();
      if (outcome.ok) {
        saveDownload(outcome.fileName, outcome.bytes);
        workspace.log(`downloaded ${outcome.fileName}`);
      } else {
        setRefusal(outcome.message);
        for (const diagnostic of outcome.diagnostics) {
          workspace.log(`${diagnostic.file}:${diagnostic.line}:${diagnostic.column}: ${diagnostic.severity}: ${diagnostic.message}`);
        }
        workspace.showOutput();
      }
    } catch (error) {
      setRefusal(`The download failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const choose = (id: string): void => {
    const url = new URL(sampleUrl(location.href, id));
    // Tells a choice from an arrival (demo-usage.ts), where anything records it.
    if (workspace.host.usage !== undefined) url.hash = CHOSEN;
    location.assign(url.href);
  };

  return (
    <div className="demo-bar" role="region" aria-label="Demo">
      <label className="demo-chooser">
        Sample
        <select aria-label="Sample" value={demo.sampleId} onChange={(event) => choose(event.target.value)}>
          {demo.sampleId === OPENED_PROJECT ? <option value={OPENED_PROJECT}>{OPEN_ZIP.project}</option> : null}
          {demo.samples.map((sample) => (
            <option key={sample.id} value={sample.id}>
              {sample.id === EMPTY_PROJECT ? EMPTY_PROJECT_LABEL : sample.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="action" onClick={() => location.assign(openZipUrl(location.href))}>
        {OPEN_ZIP.action}
      </button>
      {__U8G2GL_STATIC__ && foldersOffered(location.hostname) ? (
        <button type="button" className="action" onClick={() => location.assign(openFolderUrl(location.href))}>
          {OPEN_FOLDER}
        </button>
      ) : null}
      <span className="demo-note" role="note">
        {NOTHING_IS_KEPT}
      </span>
      {demo.leftOut > 0 ? <span className="demo-left-out">{leftOutNote(demo.leftOut)}</span> : null}
      {refusal !== undefined ? (
        <span className="demo-refusal" role="alert">
          {refusal}
        </span>
      ) : null}
      <span className="demo-actions">
        <button type="button" className="action" disabled={busy} onClick={() => void download(() => demo.downloadWithGenerated())}>
          {DOWNLOAD_GENERATED}
        </button>
        <button type="button" className="action primary" onClick={() => setKeeping(true)}>
          {KEEP_PROJECT.title}
        </button>
      </span>
      {keeping ? (
        <KeepDialog
          busy={busy}
          onClose={() => setKeeping(false)}
          onDownload={() => void download(() => demo.downloadWithGenerated()).then(() => setKeeping(false))}
        />
      ) : null}
    </div>
  );
}

// KeepDialog
// "Keep this project": the download, and Join the beta, disabled.
//   busy       — a download is running
//   onClose    — close it
//   onDownload — download the project with its generated code
function KeepDialog({ busy, onClose, onDownload }: { readonly busy: boolean; readonly onClose: () => void; readonly onDownload: () => void }): React.JSX.Element {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // On the body, as the hand-off is at the window's end, so nothing the shell
  // stacks above the bar can cover it.
  return createPortal(
    <div className="hand-off-backdrop">
      <div className="hand-off" role="dialog" aria-modal="true" aria-label={KEEP_PROJECT.title}>
        <h4>{KEEP_PROJECT.title}</h4>
        <p>{KEEP_PROJECT.body}</p>
        <p>{KEEP_PROJECT.local}</p>
        <div className="hand-off-actions">
          <JoinBeta />
          <button type="button" className="action" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="action primary" autoFocus disabled={busy} onClick={onDownload}>
            {DOWNLOAD_GENERATED}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
