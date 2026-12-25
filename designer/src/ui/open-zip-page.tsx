/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/open-zip-page.tsx
 * Purpose: The hosted demo's "Open a zip" (H-1 H4c): the page that asks the
 *          visitor for a zip, by the file picker or by dropping it anywhere,
 *          and opens the project in it. A zip that cannot be opened is
 *          refused in a sentence, and another can be tried.
 * Description: Shown before the workspace starts (main.tsx), so the zip goes
 *              from the picker to memory without being stored or sent. The one
 *              thing recorded, on the hosted demo, is whether it opened (§9).
 *
 * Exports:
 * - OpenedZip:     What the page gives: the project's files, and how many were left out
 * - OpenZipPage:   The page
 */

import { useEffect, useRef, useState } from 'react';
import { hostedUsage, thisPage } from '../host/usage-events';
import { MAX_ZIP_BYTES, projectFromZip, TOO_BIG, type ZipProject } from '../static/open-zip';
import { sampleUrl } from '../static/static-start';
import { OPEN_ZIP } from './demo-text';

/** A project that opened. */
export type OpenedZip = Extract<ZipProject, { readonly ok: true }>;

/**
 * @brief The page that asks for a zip.
 * @param onOpen Given the project, once, when a zip opens.
 */
export function OpenZipPage({ onOpen }: { readonly onOpen: (project: OpenedZip) => void }): React.JSX.Element {
  const picker = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [opening, setOpening] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);

  // open
  // Opens one file, or says why not. One at a time: a second is ignored.
  //   file — what was chosen or dropped
  const open = async (file: File): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    setRefusal(undefined);
    const project = await read(file);
    hostedUsage(thisPage())?.record({ event: 'project_opened', result: project.ok ? 'ok' : 'refused' });
    if (project.ok) return onOpen(project);
    setRefusal(project.message);
    setOpening(false);
    busy.current = false;
  };

  // --- A drop anywhere: on the window, or a browser opens the file in place of the page ---
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    const over = (event: DragEvent): void => {
      event.preventDefault();
      setDropping(true);
    };
    const leave = (event: DragEvent): void => {
      // Only when it leaves the window, not each element it crosses.
      if (event.relatedTarget === null) setDropping(false);
    };
    const drop = (event: DragEvent): void => {
      event.preventDefault();
      setDropping(false);
      const file = event.dataTransfer?.files[0];
      if (file !== undefined) void latest.current(file);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);

  return (
    <main className={dropping ? 'open-zip dropping' : 'open-zip'}>
      <div className="open-zip-card">
        <h1>{OPEN_ZIP.title}</h1>
        <p>{OPEN_ZIP.body}</p>
        <div>
          <button type="button" className="action primary" disabled={opening} onClick={() => picker.current?.click()}>
            {opening ? OPEN_ZIP.opening : OPEN_ZIP.choose}
          </button>
          <span className="open-zip-drop">{OPEN_ZIP.drop}</span>
          <input
            ref={picker}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared, so choosing the same file again is a change.
              event.target.value = '';
              if (file !== undefined) void open(file);
            }}
          />
        </div>
        {refusal !== undefined ? (
          <p className="open-zip-refusal" role="alert">
            {refusal}
          </p>
        ) : null}
        <a href={sampleUrl(location.href)}>{OPEN_ZIP.samples}</a>
      </div>
    </main>
  );
}

// read
// The project in a file. A file over the limit is refused before it is read,
// and one that cannot be read (a folder, a file since deleted) says so.
//   file — what was chosen or dropped
async function read(file: File): Promise<ZipProject> {
  if (file.size > MAX_ZIP_BYTES) return { ok: false, message: TOO_BIG };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, message: 'That file can’t be read. If it’s a folder, zip it and open the zip.' };
  }
  return projectFromZip(bytes);
}
