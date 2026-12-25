/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/problems-panel.tsx
 * Purpose: The bottom panel's Problems list (ui_spec §6, §13): every
 *          diagnostic, located at file, line and column, with its stable code
 *          and suggestions. A row opens its file with the caret on the fault
 *          (F4: "click a row → land on the fault").
 * Description: Renders `Workspace.problems`, which the pipeline replaces only
 *              when the set of diagnostics changes, so typing that changes no
 *              diagnostic does not re-render this list.
 *
 *              A row with a one-click fix carries it as a button beside the
 *              row: a screen with no `<view>` has "Add `<view>`"
 *              (`editing/add-view-command.ts`), which opens the screen and
 *              writes the empty `<view>` into it as one undo stop, whether or
 *              not it was open.
 *
 *              A row whose code the manual explains ends with "Learn more"
 *              (`problem-help.ts`), which opens the entry in a new tab. It is
 *              beside the row, never in it: a link inside a button is not
 *              valid HTML, and a click on it would open the file as well.
 *
 * Exports:
 * - ProblemsPanel:  The component
 */

import { ADD_VIEW_LABEL, isMissingView } from '../editing/add-view';
import { runAddView } from '../editing/add-view-command';
import type { ProblemRow } from '../pipeline/diagnostics';
import { LEARN_MORE_LABEL, problemHelp } from './problem-help';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';

/** The glyph for each severity, as the CLI's own output marks them. */
const GLYPH = { error: '⛔', warning: '⚠', info: 'ⓘ' } as const;

/** @brief A row's link to the manual, or nothing for a code with no entry. */
function LearnMore({ row }: { readonly row: ProblemRow }): React.JSX.Element | null {
  const help = problemHelp(row);
  if (help === undefined) return null;
  return (
    <a className="problem-help" href={help.href} target="_blank" rel="noreferrer noopener" aria-label={help.name} title="Open the manual's entry in a new tab">
      {LEARN_MORE_LABEL}
    </a>
  );
}

/** @brief The Problems panel. */
export function ProblemsPanel(): React.JSX.Element {
  countRender('ProblemsPanel');
  const workspace = useWorkspace();
  const rows = useObservable(workspace.problems);
  if (rows.length === 0) {
    return <div className="panel-empty">No problems.</div>;
  }
  return (
    <ul className="problems" aria-label="Problems">
      {rows.map((row) => (
        <li key={row.key}>
          <button
            type="button"
            className={`problem ${row.severity}`}
            data-code={row.code}
            onClick={() => workspace.openFile({ path: row.file, line: row.line, column: row.column })}
          >
            <span className="glyph">{GLYPH[row.severity]}</span>
            <span className="where">
              {row.file}:{row.line}:{row.column}
            </span>
            <span className="message">{row.message}</span>
            {row.suggestions.length > 0 && <span className="suggest">did you mean {row.suggestions.join(', ')}?</span>}
            <span className="code">{row.code}</span>
          </button>
          {isMissingView(row, workspace.documents.textOf(row.file)) && (
            <button type="button" className="action problem-fix" onClick={() => void runAddView(workspace, row.file)}>
              {ADD_VIEW_LABEL}
            </button>
          )}
          <LearnMore row={row} />
        </li>
      ))}
    </ul>
  );
}
