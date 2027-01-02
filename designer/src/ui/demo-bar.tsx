/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/demo-bar.tsx
 * Purpose: Demo mode on screen (H-1 H4): a bar above the shell with the
 *          project's name in the middle, whether its changes are downloaded
 *          and the note that it is only in this tab (hosting_design §10);
 *          then Download, one button with a menu of the ways to take the
 *          project away (`WAYS_OUT`), and at the far right, where there are
 *          accounts, Sign in (`account-button.tsx`). A warning before leaving
 *          the page while the project has changes not yet downloaded.
 * Description: Rendered only when the page has a demo session, which only the
 *              static start makes (`DemoContext`). Opening another project and
 *              the rest are the side bar's menu, to which this bar publishes
 *              what the demo offers (`project-menu.ts`). Generate and every
 *              Save open the same box, which this bar shows. A download is
 *              saved through a temporary object URL and an `<a download>`, all
 *              on the page's own origin. A refused generation downloads
 *              nothing: its diagnostics go to Output, the bar says so, and the box
 *              offers the project without its C++. A
 *              sketch's is followed by what to install (`sketch-box.tsx`).
 *
 * Exports:
 * - DemoContext:        The demo session, when the page has one
 * - useDemo():          It, or undefined
 * - DemoBar:            The bar, and the box
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { DemoSession, DownloadOutcome } from '../static/demo-session';
import { projectOpenings } from '../static/project-openings';
import { AccountButton, useAccount } from './account-button';
import { DemoBox, useFolderWay } from './demo-box';
import { ContextMenu } from './context-menu';
import { DOWNLOAD, DOWNLOAD_STATE, leftOutNote, NOTHING_IS_KEPT, WAYS_OUT } from './demo-text';
import type { MenuItem } from './menu-item';
import { useProjectOffer } from './project-menu';
import { saveDownload } from './save-download';
import { SketchBox } from './sketch-box';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** The demo session; undefined on the served designer. */
export const DemoContext = createContext<DemoSession | undefined>(undefined);

/** @brief The page's demo session, or undefined when it is not the demo. */
export function useDemo(): DemoSession | undefined {
  return useContext(DemoContext);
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
  const button = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<{ readonly x: number; readonly y: number } | undefined>(undefined);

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
  const closeMenu = useCallback((refocus: boolean): void => {
    setMenu(undefined);
    if (refocus) button.current?.focus();
  }, []);
  const closeSketchBox = useCallback((): void => setSketchMade(false), []);
  // take
  // A download. Refused for want of C++, the box offers the project without it;
  // every other end closes the box, if one is open.
  //   make, then — as download()'s
  const take = async (make: () => Promise<DownloadOutcome>, then?: () => void): Promise<void> => {
    if (!(await download(make, then))) return closeBox();
    setNoCode(true);
    if (demo.box.get() === undefined) demo.box.set('save');
  };
  const downloads = {
    sketch: () => void take(() => demo.downloadSketch(), () => setSketchMade(true)),
    zip: () => void take(() => demo.downloadWithGenerated()),
    project: () => void take(() => demo.downloadProject()),
  };
  const folder = useFolderWay(openings.openFolder);
  const ways: MenuItem[] = [
    { id: 'sketch', ...WAYS_OUT.sketch, onSelect: downloads.sketch },
    { id: 'zip', ...WAYS_OUT.zip, onSelect: downloads.zip },
  ];
  if (folder !== undefined) ways.push({ id: 'folder', label: folder.label, hint: folder.hint, onSelect: folder.go, startsGroup: true });
  useProjectOffer({
    place: 'demo',
    openings,
    unsaved: edited,
    saveAll: () => void demo.save(() => workspace.saveAll()),
    downloadSketch: busy ? undefined : downloads.sketch,
    download: busy ? undefined : downloads.zip,
    openGenerate: () => demo.box.set('generate'),
  });

  return (
    <div className="demo-bar" role="region" aria-label="Demo">
      <span className="project-name">{name}</span>
      {edited || downloaded ? (
        <span className="project-state" data-state={edited ? 'at-risk' : 'safe'}>
          {edited ? DOWNLOAD_STATE.changed : DOWNLOAD_STATE.downloaded}
        </span>
      ) : null}
      <span className="demo-note" role="note" title={NOTHING_IS_KEPT.whole}>
        {NOTHING_IS_KEPT.short}
      </span>
      {demo.leftOut > 0 ? <span className="demo-left-out">{leftOutNote(demo.leftOut)}</span> : null}
      {refusal !== undefined ? (
        <span className="demo-refusal" role="alert">
          {refusal}
        </span>
      ) : null}
      <span className="demo-actions">
        <button
          ref={button}
          type="button"
          className="action primary"
          disabled={busy}
          aria-haspopup="menu"
          aria-expanded={menu !== undefined}
          onClick={() => {
            const at = button.current?.getBoundingClientRect();
            setMenu(menu !== undefined || at === undefined ? undefined : { x: at.left, y: at.bottom + 1 });
          }}
        >
          {DOWNLOAD} <span aria-hidden="true">▾</span>
        </button>
        {menu !== undefined ? <ContextMenu label={DOWNLOAD} items={ways} x={menu.x} y={menu.y} opener={button} onClose={closeMenu} /> : null}
      </span>
      <AccountButton />
      {box !== undefined ? (
        <DemoBox
          key={box}
          kind={box}
          busy={busy}
          noCode={noCode}
          folder={folder}
          onClose={closeBox}
          downloads={downloads}
        />
      ) : null}
      {sketchMade && box === undefined ? <SketchBox onClose={closeSketchBox} /> : null}
    </div>
  );
}
