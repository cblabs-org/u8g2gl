/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/main.tsx
 * Purpose: The designer's entry point: find the project and the host this
 *          page runs on, load the project, and mount the shell. Anything that
 *          can fail here — a page opened without the server, a lost token, a
 *          sample that is not there — is shown as a sentence on the page, not
 *          as a blank one.
 * Description: Two builds, by `__U8G2GL_STATIC__` (vite.config.ts), and the
 *              other's code is removed from each:
 *              - served (`u8g2gl design`): reads the session from the URL,
 *                connects the served `ProjectFileSystem` (its event stream
 *                must be attached before the first read, so no external edit
 *                between the two is missed) and gives the workspace the
 *                served host;
 *              - static (`npm run build:static`): opens a bundled sample, or
 *                an empty project, in memory, on the static host
 *                (`static/static-start.ts`), in demo mode: its samples,
 *                its downloads and "Nothing is kept" (`static/demo-session.ts`,
 *                `ui/demo-bar.tsx`), and, only on the hosted site, its
 *                anonymous usage events (`static/demo-usage.ts`); or, where
 *                the host has accounts (`accounts/accounts-switch.ts`) and the
 *                author one, a project in a folder on the author's computer,
 *                which is no demo: it has its own bar and session
 *                (`static/folder-session.ts`). A screen
 *                too small for the shell is told so first
 *                (`ui/small-screen.tsx`).
 *              Then it loads the documents and renders; Monaco is loaded once the
 *              canvas has drawn its first frame (`monaco/monaco.ts`). The
 *              end-to-end test build also installs its hooks
 *              (`test-hooks.ts`); a production build contains none of them.
 *
 * Exports: none; runs on load.
 */

import type { ProjectFileSystem } from '@u8g2gl/core/project-fs/project-file-system.js';
import { ServedProjectFileSystem } from '@u8g2gl/core/project-fs/served-project-file-system.js';
import { parseProjectFile } from '@u8g2gl/core/parser/index.js';
import { createRoot } from 'react-dom/client';
import 'dockview-react/dist/styles/dockview.css';
import './styles.css';
import { loadMonaco } from './monaco/monaco';
import { localBuild } from './host/build-facts';
import type { DesignerHost } from './host/designer-host';
import { ServedHost } from './host/served-host';
import { StaticHost } from './host/static-host';
import { readSession } from './session';
import type { AccountProvider } from './accounts/account-provider';
import { AccountSession } from './accounts/account-session';
import { accountsOffered, foldersSupported } from './accounts/accounts-switch';
import { loadChunk } from './accounts/load-chunk';
import { DemoSession } from './static/demo-session';
import { recordDemoUsage } from './static/demo-usage';
import { forgetFolder } from './static/last-folder';
import type { OpenedFolder } from './static/open-folder';
import { asksForFolder, asksForNewFolder, asksForZip, listSamples, openFolderUrl, openStaticProject, openZipProject, sampleUrl, type SampleEntry, type StaticProject } from './static/static-start';
import { App } from './ui/app';
import type { OpenedZip } from './ui/open-zip-page';
import { isSmallScreen, SmallScreenNotice } from './ui/small-screen';
import { leaveUnasked } from './ui/use-unsaved-guard';
import { Workspace } from './workspace';

// fail
// Replaces the page with one sentence saying what went wrong.
//   message — what to tell the user
function fail(message: string): void {
  const root = document.getElementById('root');
  if (root !== null) {
    root.className = 'fatal';
    root.textContent = message;
  }
}

// openServed
// The project through the design server this page came from, and the served
// host; undefined, with the page's sentence shown, when there is no session.
async function openServed(): Promise<{ readonly fs: ProjectFileSystem; readonly host: DesignerHost } | undefined> {
  const session = readSession(location.href);
  if (session === undefined) {
    fail("This page must be opened from the URL 'u8g2gl design' prints.");
    return undefined;
  }
  const fs = new ServedProjectFileSystem({ origin: session.origin, token: session.token });
  const [build] = await Promise.all([localBuild(), fs.connect()]);
  return { fs, host: new ServedHost(session, fs, build) };
}

/** What the static designer opened: a project in memory, for the demo, or one in a folder. */
type StaticStart = { readonly demo: StaticProject } | { readonly folder: OpenedFolder };

// openStaticStart
// The folder the author chooses, where the page asks for one, to open or to
// start a project in, and they have an account; else what openStatic() opens.
// A browser that has no folders gets the page all the same, which says so:
// nobody should sign up to learn it.
//   account — the page's account, undefined where there are none
async function openStaticStart(account: AccountSession | undefined): Promise<StaticStart | undefined> {
  if (account !== undefined && wantsFolder() && (!foldersSupported() || (await signedInMember(account)))) {
    if (isSmallScreen()) await askOnSmallScreen(undefined);
    return { folder: await askForFolder() };
  }
  const demo = await openStatic();
  return demo === undefined ? undefined : { demo };
}

// wantsFolder
// Whether the address asks for a folder, with a project in it or for a new one.
function wantsFolder(): boolean {
  return asksForFolder(location.href) || asksForNewFolder(location.href);
}

// signedInMember
// Whether the author has an account, saying so while that is found out.
async function signedInMember(account: AccountSession): Promise<boolean> {
  if (account.state.get().kind === 'checking') rootElement().textContent = 'Checking your account…';
  return (await account.settled()).kind === 'member';
}

// openAccount
// The page's account, where the host has accounts. Nothing is fetched unless
// somebody has signed in here before.
function openAccount(): AccountSession | undefined {
  if (!accountsOffered(location.hostname)) return undefined;
  const account = new AccountSession({
    load: loadProvider,
    storage: ownStorage(),
    forgetFolder,
    online: () => navigator.onLine,
    now: () => performance.now(),
  });
  account.resume();
  return account;
}

// loadProvider
// The sign-in library, from its own chunk, ready.
async function loadProvider(): Promise<AccountProvider> {
  const { openProvider } = await loadChunk('firebase-provider', () => import('./accounts/firebase-provider')).catch(() => {
    throw Object.assign(new Error('the sign-in library was not loaded'), { code: 'library/not-loaded' });
  });
  return openProvider();
}

// ownStorage
// The page's storage, or null where even asking for it is refused.
function ownStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// leaveFolder
// Goes from a member's folder to the demo, without the browser's own question:
// the account's box has asked it.
function leaveFolder(): void {
  leaveUnasked();
  location.assign(sampleUrl(location.href));
}

// askForFolder
// Shows the page that asks for a folder and waits until a project opens. It
// comes before the workspace for the zip page's reason, and in its own chunk;
// so does the page that starts a project in one.
async function askForFolder(): Promise<OpenedFolder> {
  const Page = asksForNewFolder(location.href) ? (await import('./ui/new-folder-page')).NewFolderPage : (await import('./ui/open-folder-page')).OpenFolderPage;
  const root = createRoot(rootElement());
  const folder = await new Promise<OpenedFolder>((resolve) => root.render(<Page onOpen={resolve} />));
  root.unmount();
  // The project is there now, so a reload offers to reopen it, not to make it again.
  if (asksForNewFolder(location.href)) history.replaceState(history.state, '', openFolderUrl(location.href));
  return folder;
}

// folderBar
// The bar of a project in a folder, and the session behind it, in a chunk of
// their own; following the folder starts once the documents are loaded.
//   folder    — the folder, opened
//   workspace — the workspace on it, loaded
async function folderBar(folder: OpenedFolder, workspace: Workspace): Promise<React.JSX.Element> {
  const [{ FolderSession }, { FolderBar }, samples] = await Promise.all([import('./static/folder-session'), import('./ui/folder-bar'), listSamples()]);
  const session = new FolderSession(folder, workspace);
  void session.start();
  return <FolderBar session={session} samples={samples} />;
}

// openStatic
// A bundled sample, an empty project or the project in the visitor's own zip,
// in memory on the static host; undefined, with the page's sentence shown,
// when it cannot be had. On a small screen the visitor is asked first.
async function openStatic(): Promise<StaticProject | undefined> {
  if (asksForZip(location.href)) {
    if (isSmallScreen()) await askOnSmallScreen(undefined);
    return askForZip();
  }
  const opened = await openStaticProject(location.href);
  if ('error' in opened) {
    fail(opened.error);
    return undefined;
  }
  if (isSmallScreen()) await askOnSmallScreen(opened.samples.find((entry) => entry.id === opened.id));
  return opened;
}

// askForZip
// Shows the page that asks for a zip and waits until one opens. It comes
// before the workspace, which cannot change project once it is made, so the
// zip never has to outlive a page load and nothing is stored.
async function askForZip(): Promise<StaticProject> {
  // Its own chunk: most visitors open a sample and never fetch it.
  const { OpenZipPage } = await import('./ui/open-zip-page');
  const root = createRoot(rootElement());
  const { files, leftOut } = await new Promise<OpenedZip>((resolve) => root.render(<OpenZipPage onOpen={resolve} />));
  root.unmount();
  return openZipProject(files, leftOut);
}

// rootElement
// The page's one mount point.
function rootElement(): HTMLElement {
  const root = document.getElementById('root');
  if (root === null) throw new Error('index.html has no #root');
  return root;
}

// askOnSmallScreen
// Shows the small-screen page and waits until the visitor opens the designer
// anyway; for most, that is never, and nothing more is fetched.
//   sample — the sample the designer would open; undefined for none
async function askOnSmallScreen(sample: SampleEntry | undefined): Promise<void> {
  const root = createRoot(rootElement());
  await new Promise<void>((resolve) => root.render(<SmallScreenNotice sample={sample} onOpen={resolve} />));
  root.unmount();
}

// start
// Connects, loads and mounts.
async function start(): Promise<void> {
  // --- Step 1 and 2: The project and its host, served or static ---
  const account = __U8G2GL_STATIC__ ? openAccount() : undefined;
  const started = __U8G2GL_STATIC__ ? await openStaticStart(account) : undefined;
  const staticProject = started !== undefined && 'demo' in started ? started.demo : undefined;
  const folder = started !== undefined && 'folder' in started ? started.folder : undefined;
  const opened = !__U8G2GL_STATIC__
    ? await openServed()
    : folder === undefined
      ? staticProject
      : { fs: folder.fs, host: new StaticHost((path, version) => folder.fs.removeSampleSet(path, version)) };
  if (opened === undefined) return;
  const workspace = new Workspace(opened.fs, opened.host);
  workspace.documents.readOnly.set(folder?.readOnly);
  await workspace.documents.load();
  const projectText = workspace.documents.texts().get('u8g2gl.xml');
  const projectName = projectText === undefined ? '' : (parseProjectFile(projectText, 'u8g2gl.xml').value?.name ?? '');
  workspace.projectName.set(projectName);
  // Demo mode (H4): the static start's sample, its chooser and downloads.
  const demo =
    staticProject === undefined
      ? undefined
      : new DemoSession(staticProject.fs, workspace.documents, staticProject.id, staticProject.samples, () => workspace.projectName.get(), staticProject.leftOut);
  document.title = projectName === '' ? 'u8g2gl design' : `${projectName} · u8g2gl design`;

  // --- Step 3: The shell ---
  const bar = __U8G2GL_STATIC__ && folder !== undefined ? await folderBar(folder, workspace) : undefined;
  if (__U8G2GL_STATIC__ && account !== undefined && folder !== undefined) account.leaveProject = leaveFolder;
  createRoot(rootElement()).render(<App workspace={workspace} demo={demo} account={account} bar={bar} />);
  // The test build's hooks (test-hooks.ts). A production build defines the
  // flag as false, so this branch and the module it imports are removed. They
  // go in before start(), so the probe sees the first frame and the first key.
  if (__U8G2GL_TEST_HOOKS__) {
    const { installTestHooks } = await import('./test-hooks');
    installTestHooks(workspace);
  }
  // Before start(), which can open the hand-off: the hosted demo's usage events (§9).
  if (__U8G2GL_STATIC__ && demo !== undefined) recordDemoUsage(workspace, demo);
  workspace.start();
  // Asked for a folder without an account: the demo, and the box that leads there.
  if (__U8G2GL_STATIC__ && account !== undefined && folder === undefined && wantsFolder()) {
    account.openBox(() => location.reload());
  }

  // --- Step 4: Monaco, once the canvas has drawn its first frame ---
  // The shell and the canvas need none of Monaco, which is most of the code,
  // so it is fetched and evaluated only after they are running. An editor tab
  // opened sooner asks for it itself.
  const offFrame = workspace.loop.frameState.subscribe(() => {
    if (workspace.loop.frameState.get().frame === 0) return;
    offFrame();
    void loadMonaco();
  });
}

start().catch((error: unknown) => fail(`The designer could not start: ${error instanceof Error ? error.message : String(error)}`));
