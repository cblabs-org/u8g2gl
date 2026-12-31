/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/replace-dialog.tsx
 * Purpose: "Replace your changes?" (ui_spec §6): before Generate replaces a
 *          generated file the author has edited, it names the file and says
 *          where code of their own is safe, so work typed into one is lost
 *          only by choice.
 * Description: Shown while the workspace's `ReplaceGuard` has a question open.
 *              Modal, on the body, as the demo's box is. Cancel has the focus,
 *              and Escape is Cancel, so no key pressed by habit loses work.
 *              A few files are named and the rest counted.
 *
 * Exports:
 * - ReplaceDialog: The component
 */

import { useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { documentUrl } from '@u8g2gl/core/version/documents.js';
import { documentsRef } from '../host/build-facts';
import { namedAndCounted, type ReplaceQuestion } from '../project/replace-guard';
import { useModal } from './use-modal';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** True of a file that will be replaced and of one that will be deleted. */
const LOST = 'If you go on, your changes will be lost.';

/** The guide to code of the author's own. */
const CPP_GUIDE = 'docs/reference/customising-with-cpp.md';

/** @brief The replace guard's question, or nothing while none is open. */
export function ReplaceDialog(): React.JSX.Element | null {
  const question = useObservable(useWorkspace().replaceGuard.question);
  return question === undefined ? null : <Question question={question} />;
}

// Question
// The open question itself; a component of its own so it has the keyboard only
// while it shows.
function Question({ question }: { readonly question: ReplaceQuestion }): React.JSX.Element {
  const { host } = useWorkspace();
  const box = useRef<HTMLDivElement>(null);
  const cancel = useCallback(() => question.answer(false), [question]);
  useModal(box, 'question', cancel);
  const { named, more } = namedAndCounted(question.files);
  const only = question.files.length === 1 ? named[0] : undefined;
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off replace-box" role="alertdialog" aria-modal="true" aria-labelledby="replace-title" aria-describedby="replace-body">
        <h4 id="replace-title">Replace your changes?</h4>
        <div id="replace-body">
          {question.again ? <p>A file was edited while this question was open, so nothing has been replaced yet.</p> : null}
          {only !== undefined ? (
            <p>
              You’ve edited <code>{only}</code> since it was generated. {LOST}
            </p>
          ) : (
            <>
              <p>You’ve edited these files since they were generated:</p>
              <ul>
                {named.map((file) => (
                  <li key={file}>
                    <code>{file}</code>
                  </li>
                ))}
                {more === '' ? null : <li>{more}</li>}
              </ul>
              <p>{LOST}</p>
            </>
          )}
          <p>
            To keep your code, press Cancel and move it into your own files, which Generate never changes:{' '}
            <a href={documentUrl(CPP_GUIDE, documentsRef(host.build))} target="_blank" rel="noopener noreferrer">
              Customise with C++
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            .
          </p>
        </div>
        <div className="hand-off-actions">
          <button type="button" className="action primary" onClick={cancel}>
            Cancel
          </button>
          <button type="button" className="action" onClick={() => question.answer(true)}>
            Replace
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
