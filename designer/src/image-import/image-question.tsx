/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/image-question.tsx
 * Purpose: The box that asks before an import replaces a changed image or
 *          changes elements' sizes, and says why something could not be done.
 * Description: Shows `ImageImport.question` while there is one. Modal, on the
 *              body, as the import window is. Escape answers no.
 *
 * Exports:
 * - ImageQuestionBox:  The component
 */

import { useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from '../ui/use-modal';
import { useObservable } from '../ui/use-observable';
import { useWorkspace } from '../ui/workspace-context';
import type { ImageQuestion } from './image-import';

/** @brief The question or message showing, or nothing. */
export function ImageQuestionBox(): React.JSX.Element | null {
  const { imageImport } = useWorkspace();
  const question = useObservable(imageImport.question);
  return question === undefined ? null : <Box question={question} />;
}

// Box
// A component of its own, so that it has the keyboard only while it shows.
//   question — what is asked
function Box({ question }: { readonly question: ImageQuestion }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const no = useCallback(() => question.answer(false), [question]);
  useModal(box, question.title, no);
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off image-question" role="alertdialog" aria-modal="true" aria-labelledby="image-question-title">
        <h4 id="image-question-title">{question.title}</h4>
        {question.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {question.files !== undefined && (
          <ul aria-label="Files that change">
            {question.files.map(({ file, elements }) => (
              <li key={file} data-file={file}>
                <code>{file}</code>: {elements.join(', ')}
              </li>
            ))}
          </ul>
        )}
        <div className="hand-off-actions">
          <button type="button" className={question.confirm === undefined ? 'action primary' : 'action'} onClick={no}>
            {question.confirm === undefined ? 'Close' : 'Cancel'}
          </button>
          {question.confirm !== undefined && (
            <button type="button" className="action primary" onClick={() => question.answer(true)}>
              {question.confirm}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
