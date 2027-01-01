/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/forms/globals-subjects.tsx
 * Purpose: globals.xml's subjects as a table (ui_spec §6.4): one row per
 *          subject with its name, type, the value the firmware boots with,
 *          its value in each sample set beside it (ruling 10, ui_spec §11),
 *          an enum subject's values, with its initial value a choice of them,
 *          a string's `max_len` with what it costs, and who binds it, so the
 *          author sees at a glance what each subject is for and what it
 *          costs, and can go straight to a binding.
 * Description: Replaces the generic list through `renderSection`. Every cell
 *              that edits is the generic form's own `FieldControl`, so each
 *              field still commits on Enter or blur as one undo stop and shows
 *              its own problems. A row's problems that name no field follow
 *              the row. "Used by" is the reference finder's answer; a click
 *              selects that element on its screen. Remove goes through the
 *              form's own guard, which refuses a subject still bound.
 *
 *              The sample columns, one per set, are the Sample data view's own
 *              cells (`samples/sample-cells.tsx`): a value a set leaves out is
 *              shown as inherited from the initial value, and an edit writes
 *              the set's file, never globals.xml. "Initial value" stays
 *              labelled as what the firmware boots with: it is compiled in,
 *              and a sample value never is.
 *
 * Exports:
 * - SubjectsTable:    The table, for the subjects section
 * - stringCost():     The bytes a string subject's buffer takes
 */

import type { ReactNode } from 'react';
import type { ProblemRow } from '../pipeline/diagnostics';
import type { Workspace } from '../workspace';
import { goToReference, workspaceReferences } from '../project/project-references';
import { nameUsers } from './asset-usage';
import { FieldControl } from './form-controls';
import type { FormField, FormList, FormNode } from './form-model';
import type { FormActions, FormViewState } from './form-view';
import { seriesCostText } from '../panel/declare-subject';
import { SubjectValueCell } from '../samples/sample-cells';
import { withValue } from '../samples/sample-sets';
import { useObservable } from '../ui/use-observable';

/** No rows. */
const NONE: readonly ProblemRow[] = [];

/** What the "Initial value" heading's ⓘ says. */
const INITIAL_VALUE_HELP = 'The value the firmware boots with. It is compiled in: the device starts with it until the application calls ui_set_<name>().';

/**
 * @brief The bytes a string subject's buffer takes: `max_len` bytes of text and
 *        the terminator (§8.2). Undefined for a value that is not a count.
 *
 * @param maxLen The `max_len` as written, or the vocabulary's default.
 */
export function stringCost(maxLen: string | undefined): number | undefined {
  const count = maxLen === undefined ? Number.NaN : Number(maxLen.trim());
  return Number.isInteger(count) && count >= 0 ? count + 1 : undefined;
}

// enumValuesOf
// An enum subject's values as written, split as the parser splits them, with
// the empty ones dropped; undefined for any other subject.
function enumValuesOf(item: FormNode): readonly string[] | undefined {
  const field = fieldOf(item, 'values');
  if (field === undefined) return undefined;
  return (field.value ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '');
}

// enumChoice
// An enum subject's initial value offered as a choice of its values (§8.1),
// rather than as free text: the field as the vocabulary declares it, typed as
// an enum of the values the row writes.
function enumChoice(field: FormField, values: readonly string[]): FormField {
  return { ...field, attribute: { ...field.attribute, type: { kind: 'enum', values } } };
}

// fieldOf
// An item's field for an attribute.
function fieldOf(item: FormNode, attribute: string): FormField | undefined {
  return item.fields.find((field) => field.attribute.name === attribute);
}

/**
 * @brief The subjects table.
 *
 * @param workspace The session: its references, and where a user goes.
 * @param list      The subjects list.
 * @param state     The form, for each field's problems and options.
 * @param actions   The form's edits, and Remove's guard.
 * @param readOnly  The text cannot be read: nothing edits.
 * @param rowExtra  Anything to add to a row's actions (Rename…).
 */
export function SubjectsTable({
  workspace,
  list,
  state,
  actions,
  readOnly,
  rowExtra,
}: {
  readonly workspace: Workspace;
  readonly list: FormList;
  readonly state: FormViewState;
  readonly actions: FormActions;
  readonly readOnly: boolean;
  readonly rowExtra?: (item: FormNode) => ReactNode;
}): React.JSX.Element {
  const refs = workspaceReferences(workspace);
  // The sets, and a run after each edit to one, so the columns follow the sets' text.
  const sets = useObservable(workspace.samples.names);
  const run = useObservable(workspace.loop.lastRun);
  const sampleSubjects = run?.result.sampleShape.subjects ?? [];
  const setDocuments = new Map(sets.map((set) => [set, workspace.samples.documentOf(set)]));
  // cell
  // One field's generic control, or nothing for an attribute this kind lacks.
  const cell = (item: FormNode, attribute: string, shown?: (field: FormField) => FormField): ReactNode => {
    const field = fieldOf(item, attribute);
    if (field === undefined) return <span className="subject-none">—</span>;
    return <FieldControl field={shown?.(field) ?? field} options={state.options} readOnly={readOnly} problems={state.problems.byField.get(field.key) ?? NONE} commit={(value) => actions.set(field.key, value)} />;
  };
  return (
    <div className="subjects-table-wrap" data-list={list.key}>
      {list.items.length === 0 ? (
        <p className="form-empty">None yet.</p>
      ) : (
        <table className="subjects-table" aria-label="Subjects">
          <thead>
            <tr>
              <th scope="col" data-column="name">
                Name
              </th>
              <th scope="col">Type</th>
              <th scope="col" data-column="value">
                Initial value{' '}
                <span className="field-info" role="img" aria-label={INITIAL_VALUE_HELP} title={INITIAL_VALUE_HELP}>
                  ⓘ
                </span>
                <span className="subject-heading-note">boots with</span>
              </th>
              {sets.map((set) => (
                <th key={set} scope="col" data-column="sample" data-set={set} title={`The value in the sample set ${set}: never compiled in`}>
                  {set} <span className="subject-heading-note">sample</span>
                </th>
              ))}
              <th scope="col" title="A string's max_len, or a series's length">
                max_len, length
              </th>
              <th scope="col">Used by</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((item, i) => {
              const name = fieldOf(item, 'name')?.value ?? '';
              const maxLen = fieldOf(item, 'max_len');
              const values = enumValuesOf(item);
              const cost = maxLen === undefined ? undefined : stringCost(maxLen.value ?? maxLen.attribute.default);
              // A series, by the attributes only it has: how it stores a reading, and how many.
              const length = fieldOf(item, 'length');
              const seriesCost = length === undefined ? undefined : seriesCostText(fieldOf(item, 'type')?.value, length.value);
              const users = refs === undefined || name === '' ? [] : nameUsers(refs, 'subject', name);
              const label = `${item.element.label} ${name}`;
              const before = list.items[i - 1];
              const after = list.items[i + 1];
              return (
                <tr
                  key={item.key}
                  className="form-item"
                  data-node={item.key}
                  data-element={item.element.id}
                  data-subject={name}
                  data-current={state.current === item.key}
                  onFocus={(event) => {
                    event.stopPropagation();
                    actions.focusRange(item.range);
                  }}
                >
                  <td data-column="name">{cell(item, 'name')}</td>
                  <td data-column="type">
                    <span className="subject-type" title={item.element.help}>
                      {item.element.tag}
                    </span>
                    {values !== undefined && <div className="subject-values">{cell(item, 'values')}</div>}
                    {length !== undefined && <div className="subject-values">{cell(item, 'type')}</div>}
                  </td>
                  <td data-column="value">{cell(item, 'value', values === undefined ? undefined : (field) => enumChoice(field, values))}</td>
                  {sets.map((set) => {
                    const subject = sampleSubjects.find((candidate) => candidate.name === name);
                    const document = setDocuments.get(set);
                    return (
                      <td key={set} data-column="sample" data-set={set}>
                        {subject === undefined || document === undefined ? (
                          <span className="subject-none">—</span>
                        ) : (
                          <SubjectValueCell subject={subject} set={set} value={document.values[name]} onCommit={(value) => void workspace.samples.edit(set, (d) => withValue(d, name, value))} />
                        )}
                      </td>
                    );
                  })}
                  <td data-column="max_len">
                    {cell(item, length === undefined ? 'max_len' : 'length')}
                    {seriesCost !== undefined && <span className="subject-cost">{seriesCost}</span>}
                    {cost !== undefined && (
                      <span className="subject-cost" data-bytes={cost} title="max_len bytes and the terminator, in RAM">
                        {cost} bytes
                      </span>
                    )}
                  </td>
                  <td data-column="users">
                    {users.length === 0 ? (
                      <span className="asset-users" data-users="0">
                        not used
                      </span>
                    ) : (
                      <ul className="subject-users" data-users={users.length}>
                        {users.map((user) => (
                          <li key={user.label}>
                            <button type="button" className="link" data-user={user.label} title={`Go to ${user.label}`} onClick={() => goToReference(workspace, user.reference)}>
                              {user.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {(state.problems.byNode.get(item.key) ?? NONE).map((row) => (
                      <p key={row.key} className={`field-problem ${row.severity}`} data-code={row.code}>
                        <code>{row.code}</code> {row.message}
                      </p>
                    ))}
                  </td>
                  <td data-column="actions" className="subject-actions">
                    {rowExtra?.(item)}
                    <button type="button" aria-label={`Move ${label} up`} title="Move up" disabled={readOnly || before === undefined || before.parentStart !== item.parentStart} onClick={() => actions.move(item.key, -1)}>
                      ↑
                    </button>
                    <button type="button" aria-label={`Move ${label} down`} title="Move down" disabled={readOnly || after === undefined || after.parentStart !== item.parentStart} onClick={() => actions.move(item.key, 1)}>
                      ↓
                    </button>
                    <button type="button" aria-label={`Remove ${label}`} title="Remove" disabled={readOnly} onClick={() => actions.remove(item.key)}>
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="form-add">
        {list.kinds.map((kind) => (
          <button key={kind.id} type="button" className="action" disabled={readOnly} title={kind.help} onClick={() => actions.add(list.key, kind.id)}>
            + {kind.label}
          </button>
        ))}
      </div>
    </div>
  );
}
