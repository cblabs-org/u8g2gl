/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/app.tsx
 * Purpose: The designer's shell, laid out as ui_spec §6 draws it: the side
 *          bar and the panel it opens (Project, Add, Data or Fonts) down the
 *          left, the editor area — canvas beside the XML — in the middle, the
 *          property panel on the right, Problems and Output below, and the
 *          status bar along the bottom. Dockview owns the editor area and
 *          bottom panel, so tabs split, move and resize as in an IDE; the
 *          fixed chrome around it is plain React.
 * Description: The side bar chooses the panel's view, or closes it, which
 *              gives its width to the editor area; the choice is remembered
 *              (`side-bar-state.ts`). On Dockview's ready event the editor area is
 *              built as it was last left, or on a first visit as the canvas
 *              with Problems and Output beneath it (`editor-dock.ts`). Editor
 *              tabs open where files belong in it, at first to the canvas's
 *              right, all in one group, when the workspace is asked to open a
 *              file; a file already open is brought to the front. A file that is not a project document —
 *              a widget's C++, from View source or a Problems row — opens in
 *              a read-only source tab instead, in the same group, as does
 *              every file of a read-only project.
 *
 *              When the design session ends, a banner shows above it all
 *              (`session-banner.tsx`), and while any buffer is unsaved the
 *              browser asks before the page is reloaded or closed. The member
 *              guard's question (`member-guard-dialog.tsx`) shows over it all
 *              while one is open. On the static designer's demo, the demo's
 *              bar (`demo-bar.tsx`) sits above the shell, and on a project
 *              open from a folder, that folder's (`folder-bar.tsx`). Where
 *              there are accounts, either bar has the account's button, and
 *              its box shows over the shell (`account-button.tsx`).
 *
 * Exports:
 * - AppProps:  What it shows
 * - App:       The shell
 */

import { DockviewReact, themeDark, type DockviewReadyEvent } from 'dockview-react';
import { useEffect, useRef, useState } from 'react';
import type { AccountSession } from '../accounts/account-session';
import type { DemoSession } from '../static/demo-session';
import { Observable } from '../state/observable';
import type { Workspace } from '../workspace';
import { AccountBoxHost, AccountContext } from './account-button';
import { ActivityBar } from './activity-bar';
import { CanvasPanel } from './canvas-panel';
import { EditorDock, FILE_PANEL, SOURCE_PANEL } from './editor-dock';
import { EditorPanel } from './editor-panel';
import { Explorer } from './explorer';
import { OutputPanel } from './output-panel';
import { ProblemsPanel } from './problems-panel';
import { sourceTitle } from './file-actions';
import { SourcePanel } from './source-panel';
import { StatusBar } from './status-bar';
import { ToolchainInstallDialog } from './toolchain-install';
import { useWorkspace, WorkspaceContext } from './workspace-context';
import { countRender } from '../perf/render-count';
import { PropertyPanel } from '../panel/property-panel';
import { MenuBar } from './menu-bar';
import { PreReleaseBanner } from './pre-release-banner';
import { SessionBanner } from './session-banner';
import { MemberGuardDialog } from './member-guard-dialog';
import { ReplaceDialog } from './replace-dialog';
import { ImageImportDialog } from '../image-import/image-import-dialog';
import { listenForFileDrops } from '../image-import/ways-in';
import { HandOffScreen } from './hand-off-screen';
import { DemoBar, DemoContext } from './demo-bar';
import { ProjectOfferContext, type ProjectOffer } from './project-menu';
import { pressView, readSideBar, writeSideBar, type SideBarState } from './side-bar-state';
import { useObservable } from './use-observable';
import { useUnsavedGuard } from './use-unsaved-guard';
import { Palette } from '../palette/palette';
import { FontsView } from '../fonts/fonts-view';
import { SamplesView } from '../samples/samples-view';

/** The Dockview component of each panel kind. */
const COMPONENTS = {
  canvas: CanvasPanel,
  editor: EditorPanel,
  source: SourcePanel,
  problems: ProblemsPanel,
  output: OutputPanel,
};

/** The dirty set the demo's shell guards: none, as the demo's bar guards its changes. */
const NOTHING_DIRTY = new Observable<ReadonlySet<string>>(new Set());

/** What the shell shows. */
export interface AppProps {
  readonly workspace: Workspace;
  /** The demo session, on the static designer's demo. */
  readonly demo?: DemoSession | undefined;
  /** The page's account, where there are accounts. */
  readonly account?: AccountSession | undefined;
  /** Another bar above the shell; handed in, so its code is loaded only where it is used. */
  readonly bar?: React.ReactNode;
}

/** @brief The designer shell. */
export function App({ workspace, demo, account, bar }: AppProps): React.JSX.Element {
  countRender('App');
  const area = useRef<HTMLElement>(null);
  const dock = useRef<{ readonly api: DockviewReadyEvent['api']; readonly editor: EditorDock } | undefined>(undefined);
  const [sideBar, setSideBar] = useState<SideBarState>(() => readSideBar());
  // What the bar above the shell offers, which the project menu shows.
  const [offer] = useState(() => new Observable<ProjectOffer | undefined>(undefined));

  // --- "Browse fonts…" from a font field opens the Fonts view, and what was
  //     there, a closed panel included, comes back once the request is served
  //     or cancelled. Not remembered: the author did not choose it ---
  useEffect(() => {
    let previous: SideBarState | undefined;
    return workspace.fontBrowse.subscribe(() => {
      const request = workspace.fontBrowse.get();
      setSideBar((current) => {
        if (request !== undefined) {
          if (!current.open || current.view !== 'fonts') previous = current;
          return { view: 'fonts', open: true };
        }
        const back = previous ?? current;
        previous = undefined;
        return back;
      });
    });
  }, [workspace]);

  // --- Opening files: a tab per file, in one group ---
  // A project document gets an editor; anything else (a widget's C++) a
  // read-only source tab, since the designer edits only the documents. In a
  // read-only project only a document already being edited gets an editor.
  useEffect(
    () =>
      workspace.onOpenFile((request) => {
        if (dock.current === undefined) return;
        const { api, editor } = dock.current;
        const { documents } = workspace;
        const isDocument =
          documents.isDocument(request.path) && (documents.readOnly.get() === undefined || documents.modelOf(request.path) !== undefined);
        const id = `${isDocument ? FILE_PANEL : SOURCE_PANEL}${request.path}`;
        const existing = api.getPanel(id);
        if (existing !== undefined) {
          existing.api.setActive();
          return;
        }
        editor.openFile({
          id,
          component: isDocument ? 'editor' : 'source',
          title: isDocument ? request.path.slice(request.path.lastIndexOf('/') + 1) : sourceTitle(request.path),
          params: { path: request.path, line: request.line, column: request.column },
        });
      }),
    [workspace],
  );

  // --- ⌘S or Ctrl-S anywhere in the shell saves the active document, else the canvas's screen ---
  // --- ⌘⌥S or Ctrl-Alt-S saves every unsaved document ---
  // --- ⌘↵ or Ctrl+Enter anywhere, Monaco included, presses Run ---
  // One handler, in the capture phase, rather than a Monaco keybinding: Monaco
  // binds its "CtrlCmd" by the user agent's platform, so a browser reporting
  // another platform than the keyboard's would never save. Either modifier
  // works, and the browser's own "Save page" never opens. Capturing at the
  // window also means Monaco never sees ⌘↵, which it binds to Insert Line
  // Below: Run overrides it, and the Run button's tooltip says so.
  // The S key is matched by its code as well as its character, because with
  // Option held a Mac keyboard reports the character ß, not s.
  // In the demo a save then opens its box, once however long the key is held,
  // and not over another question already on screen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey) return;
      const isS = event.code === 'KeyS' || event.key.toLowerCase() === 's';
      if (isS) {
        event.preventDefault();
        event.stopPropagation();
        const save = (): Promise<unknown> => (event.altKey ? workspace.saveAll() : workspace.saveActive());
        const asked = workspace.handOff.get() !== undefined || workspace.memberGuard.question.get() !== undefined || account?.showing() === true;
        if (demo === undefined || asked) void save();
        else if (!event.repeat) void demo.save(save);
      } else if (event.key === 'Enter' && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        if (account?.showing() !== true) workspace.testRun.run();
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [workspace, demo, account]);

  // --- ⌥] / Alt+] and ⌥[ / Alt+[ anywhere cycle the canvas's sample set ---
  // Matched by code, because with Option held a Mac keyboard reports another
  // character than the bracket, as for ⌘⌥S above.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const by = event.code === 'BracketRight' ? 1 : event.code === 'BracketLeft' ? -1 : 0;
      if (by === 0) return;
      event.preventDefault();
      event.stopPropagation();
      workspace.samples.cycle(by);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [workspace]);

  // --- A file dropped anywhere is the designer's, never the browser's ---
  useEffect(() => listenForFileDrops(workspace), [workspace]);

  // --- Requests to bring Output to the front, as after a failed save ---
  useEffect(() => workspace.onShowOutput(() => dock.current?.api.getPanel('output')?.api.setActive()), [workspace]);

  // --- The unsaved-changes guard: armed exactly while a buffer is dirty ---
  // In the demo, saving keeps nothing, so a dirty buffer is not the question:
  // the demo's bar asks instead while there are changes not yet downloaded.
  useUnsavedGuard(demo === undefined ? workspace.documents.dirty : NOTHING_DIRTY);

  // press
  // A view's button: opens its panel, or closes it if it is the open one.
  //   pressed — the view
  const press = (pressed: SideBarState['view']): void => {
    const next = pressView(sideBar, pressed);
    setSideBar(next);
    writeSideBar(next);
  };

  // onReady
  // Builds the editor area; closing a document's tab closes the document.
  const onReady = (event: DockviewReadyEvent): void => {
    if (area.current === null) return;
    const editor = new EditorDock(event.api, area.current);
    dock.current = { api: event.api, editor };
    editor.start();
    event.api.onDidRemovePanel((panel) => {
      if (panel.id.startsWith(FILE_PANEL)) {
        const path = panel.id.slice(FILE_PANEL.length);
        workspace.documents.close(path);
        if (workspace.activeFile.get() === path) workspace.activeFile.set(undefined);
      }
    });
  };

  useEffect(() => () => dock.current?.editor.dispose(), []);

  const { view } = sideBar;
  return (
    <WorkspaceContext.Provider value={workspace}>
      <DemoContext.Provider value={demo}>
      <AccountContext.Provider value={account}>
      <ProjectOfferContext.Provider value={offer}>
      <div className="window">
        <PreReleaseBanner />
        <SessionBanner />
        <div className="top-bar">
          <MenuBar sideBar={sideBar} onPressPanel={press} onResetLayout={() => dock.current?.editor.resetLayout()} />
          <DemoBar />
          {bar}
          {demo === undefined && bar === undefined && <LocalProjectName />}
        </div>
        <div className="shell" data-sidebar={sideBar.open ? view : 'closed'}>
          <ActivityBar state={sideBar} onPress={press} />
          {!sideBar.open ? null : view === 'explorer' ? <Explorer /> : view === 'palette' ? <Palette /> : view === 'fonts' ? <FontsView /> : <SamplesView />}
          <main className="editor-area" ref={area}>
            <DockviewReact components={COMPONENTS} onReady={onReady} theme={themeDark} />
          </main>
          <PropertyPanel />
          <StatusBar onShowOutput={() => workspace.showOutput()} />
        </div>
        <MemberGuardDialog />
        <ReplaceDialog />
        <ImageImportDialog />
        <ToolchainInstallDialog />
        <HandOffScreen />
        {__U8G2GL_STATIC__ && account !== undefined ? <AccountBoxHost account={account} /> : null}
      </div>
      </ProjectOfferContext.Provider>
      </AccountContext.Provider>
      </DemoContext.Provider>
    </WorkspaceContext.Provider>
  );
}

// LocalProjectName
// The project's name beside the menus, where no bar of the project's place says it.
function LocalProjectName(): React.JSX.Element {
  return <span className="project-name">{useObservable(useWorkspace().projectName)}</span>;
}
