/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/member-guard-dialog.tsx
 * Purpose: Asks the author before a rename or delete the designer makes takes
 *          a member a layout + C++ widget's class still uses (ui_spec §7.2):
 *          it lists each use — file, line and the line's text — so the author
 *          knows exactly what C++ to change, and writes the edit only on
 *          confirm.
 * Description: Shown while the workspace's `MemberGuard` has a question open.
 *              Each use opens its source at its line, read-only, without
 *              answering, so the author can look before choosing. Escape and
 *              Cancel answer no; the confirm button names the action. The C++
 *              is never edited from here.
 *
 * Exports:
 * - MemberGuardDialog:  The component
 */

import { useEffect } from 'react';
import type { MemberQuestion } from '../editing/member-guard';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The member guard's question, or nothing while none is open. */
export function MemberGuardDialog(): React.JSX.Element | null {
  const question = useObservable(useWorkspace().memberGuard.question);
  return question === undefined ? null : <Question question={question} />;
}

// Question
// The open question itself; a component of its own so Escape is listened
// for only while it shows.
function Question({ question }: { readonly question: MemberQuestion }): React.JSX.Element {
  const workspace = useWorkspace();
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') question.answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [question]);
  const verb = question.action === 'rename' ? 'Rename' : 'Delete';
  const members = [...new Set(question.uses.map((use) => use.member))];
  return (
    <div className="member-guard" role="alertdialog" aria-label={`${verb} a member ${question.widget}'s C++ uses`}>
      <p>
        {`${question.widget}'s class uses ${members.map((m) => `'${m}'`).join(', ')} by name. ${verb} it, and change these lines yourself:`}
      </p>
      <ul className="member-uses">
        {question.uses.map((use) => (
          <li key={`${use.path}:${use.line}:${use.member}`}>
            <button type="button" className="member-use" title={`Open ${use.path} at line ${use.line}`} onClick={() => workspace.openFile({ path: use.path, line: use.line })}>
              <span className="member-use-at">{`${use.path}:${use.line}`}</span>
              <code>{use.text}</code>
            </button>
          </li>
        ))}
      </ul>
      <div className="rename-actions">
        <button type="button" className="action primary" onClick={() => question.answer(true)}>
          {`${verb} anyway`}
        </button>
        <button type="button" className="action" autoFocus onClick={() => question.answer(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
