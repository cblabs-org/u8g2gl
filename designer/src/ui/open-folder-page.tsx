/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/open-folder-page.tsx
 * Purpose: "Open a folder" (H-1 B1): the page that asks the author for the
 *          folder their project is in, offers the last one again, and can
 *          forget it. In a browser that cannot open folders it says which can
 *          and what works here, with no button that does nothing.
 * Description: Shown before the workspace starts (main.tsx), as the zip's page
 *              is. The browser asks for permission only from a click, so
 *              nothing opens by itself. A folder is remembered only once a
 *              project has been found in it. Nothing is recorded (§9).
 *
 * Exports:
 * - OpenFolderPage: The page
 */

import type { DirectoryHandleLike } from '@u8g2gl/core/project-fs/directory-handles.js';
import { useEffect, useRef, useState } from 'react';
import { foldersSupported } from '../accounts/accounts-switch';
import { forgetFolder, rememberedFolder, rememberFolder } from '../static/last-folder';
import { allowFolder, openFolder, pickFolder, type FolderOutcome, type OpenedFolder } from '../static/open-folder';
import { newFolderUrl, openZipUrl, sampleUrl } from '../static/static-start';
import { NEW_IN_FOLDER, OPEN_ZIP } from './demo-text';
import { FolderGuideLink } from './folder-guide-link';
import { FOLDER_PAGE } from './folder-text';
import { LOCAL_DESIGN_COMMAND } from './hand-off';

/**
 * @brief The page that asks for a folder.
 * @param onOpen Given the project, once, when one is found.
 */
export function OpenFolderPage({ onOpen }: { readonly onOpen: (folder: OpenedFolder) => void }): React.JSX.Element {
  const supported = foldersSupported();
  const busy = useRef(false);
  const [opening, setOpening] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [last, setLast] = useState<DirectoryHandleLike | undefined>(undefined);

  useEffect(() => {
    if (supported) void rememberedFolder().then(setLast);
  }, [supported]);

  // open
  // Opens the project in a folder, or says why not. One at a time.
  //   ask — how the folder is come by: the picker, or permission for the last one
  const open = async (ask: () => Promise<FolderOutcome<DirectoryHandleLike>>): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    setRefusal(undefined);
    const folder = await ask();
    const project = folder.ok ? await openFolder(folder.value) : folder;
    if (project.ok) {
      await rememberFolder(project.value.chosen);
      return onOpen(project.value);
    }
    setRefusal(project.message);
    setOpening(false);
    busy.current = false;
  };

  const forget = (): void => {
    setRefusal(undefined);
    forgetFolder().then(
      () => setLast(undefined),
      () => setRefusal(FOLDER_PAGE.forgetFailed),
    );
  };

  return (
    <main className="open-zip">
      <div className="open-zip-card">
        <h1>{FOLDER_PAGE.title}</h1>
        {supported ? (
          <>
            <p>{FOLDER_PAGE.body}</p>
            <button type="button" className="action primary" disabled={opening} onClick={() => void open(pickFolder)}>
              {opening ? FOLDER_PAGE.opening : FOLDER_PAGE.choose}
            </button>
            {last !== undefined ? (
              <div className="open-folder-last">
                <button type="button" className="action" disabled={opening} onClick={() => void open(() => allowFolder(last))}>
                  Reopen {last.name}
                </button>
                <button type="button" className="action" disabled={opening} onClick={forget}>
                  {FOLDER_PAGE.forget}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p>{FOLDER_PAGE.unsupported}</p>
            <p>
              {FOLDER_PAGE.local} <code>{LOCAL_DESIGN_COMMAND}</code>
            </p>
          </>
        )}
        {refusal !== undefined ? (
          <p className="open-zip-refusal" role="alert">
            {refusal}
          </p>
        ) : null}
        <a href={newFolderUrl(location.href)}>{NEW_IN_FOLDER}</a>
        <a href={openZipUrl(location.href)}>{FOLDER_PAGE.zip}</a>
        <FolderGuideLink />
        <a href={sampleUrl(location.href)}>{OPEN_ZIP.samples}</a>
      </div>
    </main>
  );
}
