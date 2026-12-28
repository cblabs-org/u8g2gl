/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-folder-page.tsx
 * Purpose: "New project in a folder" (H-1 B4): the page that asks what the
 *          project will be built with, then for the folder, and starts it
 *          there. An author with no command line gets what `u8g2gl init` gives.
 * Description: Shown before the workspace starts (main.tsx), as the
 *              open-folder page is, and in a chunk of its own. A folder that
 *              has a project already is offered to be opened instead, without
 *              asking for it again. A folder is remembered only once a project
 *              is open in it. Nothing is recorded (hosting_design §9).
 *
 * Exports:
 * - NewFolderPage: The page
 */

import type { DirectoryHandleLike } from '@u8g2gl/core/project-fs/directory-handles.js';
import { useRef, useState } from 'react';
import { foldersSupported } from '../accounts/accounts-switch';
import { rememberFolder } from '../static/last-folder';
import { createProject, starterOf, type NewProjectLayout } from '../static/new-project';
import { openFolder, pickFolder, type OpenedFolder } from '../static/open-folder';
import { openFolderUrl, sampleUrl } from '../static/static-start';
import { OPEN_ZIP } from './demo-text';
import { FolderGuideLink } from './folder-guide-link';
import { FOLDER_PAGE, NEW_FOLDER_PAGE, nextStepOf, STAYS_IN_FOLDER } from './folder-text';

/** The layouts as the page offers them, the first one chosen. */
const LAYOUTS: ReadonlyArray<{ readonly id: NewProjectLayout; readonly name: string; readonly about: string }> = [
  { id: 'arduino', name: NEW_FOLDER_PAGE.arduino, about: NEW_FOLDER_PAGE.arduinoAbout },
  { id: 'platformio', name: NEW_FOLDER_PAGE.platformio, about: NEW_FOLDER_PAGE.platformioAbout },
];

/** Why no project was made. */
interface Refusal {
  readonly message: string;
  /** The folder, when it has a project already. */
  readonly existing?: DirectoryHandleLike;
}

/**
 * @brief The page that starts a project in a folder.
 * @param onOpen Given the project, once, when one is made, or opened instead.
 */
export function NewFolderPage({ onOpen }: { readonly onOpen: (folder: OpenedFolder) => void }): React.JSX.Element {
  const supported = foldersSupported();
  const busy = useRef(false);
  const [layout, setLayout] = useState<NewProjectLayout>('arduino');
  const [working, setWorking] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | undefined>(undefined);

  // run
  // Runs one step at a time, and opens the project it gives or says why not.
  //   step — makes a project, or opens the one that is there
  const run = async (step: () => Promise<OpenedFolder | Refusal>): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setRefusal(undefined);
    const result = await step().catch((cause: unknown): Refusal => ({ message: cause instanceof Error ? cause.message : String(cause) }));
    if (!('message' in result)) {
      await rememberFolder(result.chosen);
      return onOpen(result);
    }
    setRefusal(result);
    setWorking(false);
    busy.current = false;
  };

  const create = async (): Promise<OpenedFolder | Refusal> => {
    const folder = await pickFolder();
    if (!folder.ok) return folder;
    const made = await createProject(folder.value, layout);
    if (made.ok) return { ...made.value, nextStep: nextStepOf(starterOf(layout, folder.value.name)) };
    return made.existing === true ? { message: made.message, existing: folder.value } : { message: made.message };
  };

  const openExisting = async (folder: DirectoryHandleLike): Promise<OpenedFolder | Refusal> => {
    const opened = await openFolder(folder);
    return opened.ok ? opened.value : opened;
  };

  const existing = refusal?.existing;
  return (
    <main className="open-zip">
      <div className="open-zip-card">
        <h1>{NEW_FOLDER_PAGE.title}</h1>
        {supported ? (
          <>
            <fieldset className="new-folder-layouts" disabled={working}>
              <legend>{NEW_FOLDER_PAGE.layouts}</legend>
              {LAYOUTS.map(({ id, name, about }) => (
                <label key={id}>
                  <input type="radio" name="layout" value={id} checked={layout === id} aria-describedby={`layout-${id}`} onChange={() => setLayout(id)} />
                  <span>
                    {name}
                    <small id={`layout-${id}`}>{about}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <p>{NEW_FOLDER_PAGE.body}</p>
            <p>{STAYS_IN_FOLDER}</p>
            <button type="button" className="action primary" disabled={working} onClick={() => void run(create)}>
              {working ? NEW_FOLDER_PAGE.creating : NEW_FOLDER_PAGE.choose}
            </button>
          </>
        ) : (
          <>
            <p>{FOLDER_PAGE.unsupported}</p>
            <p>
              {NEW_FOLDER_PAGE.local} <code>{NEW_FOLDER_PAGE.localCommand}</code>
            </p>
          </>
        )}
        {refusal !== undefined ? (
          <p className="open-zip-refusal" role="alert">
            {refusal.message}
          </p>
        ) : null}
        {existing !== undefined ? (
          <button type="button" className="action" onClick={() => void run(() => openExisting(existing))}>
            {NEW_FOLDER_PAGE.openInstead}
          </button>
        ) : null}
        <a href={openFolderUrl(location.href)}>{NEW_FOLDER_PAGE.existing}</a>
        <FolderGuideLink />
        <a href={sampleUrl(location.href)}>{OPEN_ZIP.samples}</a>
      </div>
    </main>
  );
}
