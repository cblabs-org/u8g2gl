/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-bar.tsx
 * Purpose: Demo mode on screen (H-1 H4): a bar above the shell with the
 *          project's name, whether its changes are downloaded, the note that
 *          nothing is kept (hosting_design §10), the download of the project
 *          with its generated code, "Keep this project" (§8.3), which opens
 *          the demo's box (`demo-box.tsx`), and at the far right, where there
 *          are accounts, Sign in (`account-button.tsx`). A warning before leaving
 *          the page while the project has changes not yet downloaded.
 * Description: Rendered only when the page has a demo session, which only the
 *              static start makes (`DemoContext`). Opening another project and
 *              the rest are the side bar's menu, to which this bar publishes
 *              what the demo offers (`project-menu.ts`). Generate and every
 *              Save open the same box, which this bar shows. A download is
 *              saved through a temporary object URL and an `<a download>`, all
 *              on the page's own origin. A refused generation downloads
 *              nothing: its diagnostics go to Output and the bar says so. A
 *              sketch's is followed by what to install (`sketch-box.tsx`).
 *
 * Exports:
 * - DemoContext:        The demo session, when the page has one
 * - useDemo():          It, or undefined
 * - saveDownload():     Hand a download's bytes to the browser
 * - DemoBar:            The bar, and the box
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { DemoSession, DownloadOutcome } from '../static/demo-session';
import { projectOpenings } from '../static/project-openings';
import { AccountButton, useAccount } from './account-button';
import { DemoBox } from './demo-box';
import { DEMO_BOX, DOWNLOAD_GENERATED, DOWNLOAD_STATE, leftOutNote, NOTHING_IS_KEPT } from './demo-text';
import { useProjectOffer } from './project-menu';
import { SketchBox } from './sketch-box';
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
  const account = useAccount();
  const openings = projectOpenings(demo.samples, workspace.host.usage !== undefined, account);
  const name = useObservable(workspace.projectName);
  const edited = useObservable(demo.edited);
  const downloaded = useObservable(demo.lastDownload)?.ok === true;
  const box = useObservable(demo.box);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [noCode, setNoCode] = useState(false);
  const [sketchMade, setSketchMade] = useState(false);

  // --- The leave-page warning, while the project has changes not downloaded ---
  useEffect(() => {
    if (!edited) return;
    const guard = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [edited]);

  // download
  // Runs one download, reporting a refusal in the bar and its diagnostics in Output.
  // Returns whether the generator refused the project.
  //   make — the download to run
  //   then — what to do once it is made
  const download = async (make: () => Promise<DownloadOutcome>, then?: () => void): Promise<boolean> => {
    setBusy(true);
    setRefusal(undefined);
    try {
      const outcome = await make();
      if (outcome.ok) {
        saveDownload(outcome.fileName, outcome.bytes);
        workspace.log(`downloaded ${outcome.fileName}`);
        then?.();
      } else {
        setRefusal(outcome.message);
        for (const diagnostic of outcome.diagnostics) {
          workspace.log(`${diagnostic.file}:${diagnostic.line}:${diagnostic.column}: ${diagnostic.severity}: ${diagnostic.message}`);
        }
        workspace.showOutput();
        return true;
      }
    } catch (error) {
      setRefusal(`The download failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
    return false;
  };

  const closeBox = useCallback((): void => {
    setNoCode(false);
    demo.box.set(undefined);
  }, [demo]);
  const closeSketchBox = useCallback((): void => setSketchMade(false), []);
  const downloadGenerated = (): Promise<boolean> => download(() => demo.downloadWithGenerated());
  const downloadSketch = (): Promise<boolean> => download(() => demo.downloadSketch(), () => setSketchMade(true));
  // fromBox
  // The box's download. Refused, Save's and Keep's box stays, to offer the
  // project without its C++; every other end closes it.
  //   make — the download pressed; the box's own when it offers one
  const fromBox = async (make: () => Promise<boolean> = noCode ? () => download(() => demo.downloadProject()) : downloadGenerated): Promise<void> => {
    const refused = await make();
    if (refused && demo.box.get() !== 'generate') setNoCode(true);
    else closeBox();
  };

  useProjectOffer({
    place: 'demo',
    openings,
    unsaved: edited,
    saveAll: () => void demo.save(() => workspace.saveAll()),
    downloadSketch: busy ? undefined : () => void downloadSketch(),
    download: busy ? undefined : () => void downloadGenerated(),
    openGenerate: () => demo.box.set('generate'),
  });

  return (
    <div className="demo-bar" role="region" aria-label="Demo">
      <span className="project-name">{name}</span>
      <span className="project-state" data-state={edited ? 'at-risk' : 'safe'}>
        {edited ? DOWNLOAD_STATE.changed : downloaded ? DOWNLOAD_STATE.downloaded : DOWNLOAD_STATE.unchanged}
      </span>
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
        <button type="button" className="action quiet" onClick={() => demo.box.set('keep')}>
          {DEMO_BOX.keep.title}
        </button>
        <button type="button" className="action primary" disabled={busy} onClick={() => void downloadGenerated()}>
          {DOWNLOAD_GENERATED}
        </button>
      </span>
      <AccountButton />
      {box !== undefined ? (
        <DemoBox
          key={box}
          kind={box}
          busy={busy}
          noCode={noCode}
          openFolder={openings.openFolder}
          onClose={closeBox}
          onDownload={() => void fromBox()}
          onDownloadSketch={() => void fromBox(downloadSketch)}
        />
      ) : null}
      {sketchMade && box === undefined ? <SketchBox onClose={closeSketchBox} /> : null}
    </div>
  );
}
