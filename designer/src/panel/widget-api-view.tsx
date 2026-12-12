/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/widget-api-view.tsx
 * Purpose: The `<api>` editor (ui_spec §7.2): with nothing selected
 *          in widget context, the property panel lists the widget's props, so
 *          declaring what a widget takes is never XML-only. Below it, the free
 *          frame's prop values, which are view state.
 * Description: `WidgetApiSection` renders `PanelController.api`: a row per prop
 *              with its name, type, default (the typed control a field of that
 *              type gets, [UD-5]), required, help and, for an enum, its values;
 *              move up and down and remove; and Add prop. Each change is one
 *              undo stop. A new name is not written at once: the rename box
 *              lists every file it changes and how many changes each gets, and
 *              writes only on Rename, one undo stop per file (ui_spec §6.4). A
 *              refused action says why, and writes nothing. For a widget with
 *              C++ only the defaults and help are enabled, and the section
 *              says why (ui_spec §7.2).
 *
 *              Then its binds (§13.1), each as its props are edited: name,
 *              subject type, and its target — `setter=` a bind method, or on a
 *              layout + C++ widget `prop=` one of its props, chosen from them
 *              — with remove, Add bind, and each row's problems. A widget with
 *              C++ edits these too: a `prop=` bind is generated, and a
 *              `setter=` bind names a method its author writes.
 *
 *              Below the table, the frame's values: on the free frame, view
 *              state of this browser; on a saved frame, edits shown at once on
 *              the canvas and written only by **Update** (or dropped by
 *              **Revert**); on a usage, the free frame's, since a usage's
 *              values are its arguments on the screen. Then the frame's rows,
 *              one grid per collection, in the Sample data view's rows editor:
 *              a saved frame's (written by Update), the free frame's, or a
 *              usage's from the active sample set.
 *
 * Exports:
 * - WidgetApiSection:  The props and binds tables, and the frame's values and rows
 */

import { memo, useEffect, useState } from 'react';
import { useObservable } from '../ui/use-observable';
import { countRender } from '../perf/render-count';
import { FieldEditor } from './editors';
import type { FieldState } from './field-state';
import type { FieldSpec } from './panel-layout';
import type { ApiView, PanelController } from './panel-controller';
import { API_BIND_TYPES, API_PROP_TYPES, bindTypeOfProp, type ApiRow, type PropRenamePlan } from './widget-api';
import { RowsGrid } from '../samples/samples-view';

/**
 * A refusal, and the attempt that raised it: the widget's manifest and its
 * table as it stood. It is shown only while both are the same, so neither
 * another widget nor a later state of this one inherits it.
 */
interface Refusal {
  readonly attempt: string;
  readonly message: string;
}

// attemptOf
// The widget and the state of its table an action is attempted on.
function attemptOf(api: ApiView): string {
  return `${api.file}\n${api.rows.map((row) => `${row.name}:${row.type}`).join(',')}`;
}

/** A rename typed into a row's name, waiting to be confirmed. */
interface PendingRename {
  /** The widget's manifest: a rename belongs to the table it was typed into. */
  readonly file: string;
  readonly index: number;
  readonly from: string;
  readonly to: string;
}

/**
 * @brief The shown widget's props table, then the frame's values and rows.
 *        Memoised on the controller, which never changes, so it renders on
 *        its own observable alone and not each time the panel around it does.
 */
export const WidgetApiSection = memo(function WidgetApiSection({ controller }: { readonly controller: PanelController }): React.JSX.Element | null {
  countRender('PanelWidgetApi');
  const api = useObservable(controller.api);
  // Kept with the widget whose table raised them, so another widget's panel,
  // which this same component shows, never inherits them.
  const [refusal, setRefusal] = useState<Refusal | undefined>(undefined);
  const [rename, setRename] = useState<PendingRename | undefined>(undefined);
  // Showing another widget, or none, ends the attempt: coming back starts clean.
  const file = api?.file;
  useEffect(() => {
    setRefusal(undefined);
    setRename(undefined);
  }, [file]);
  if (api === undefined) return null;
  const act = (outcome: string | undefined): void => setRefusal(outcome === undefined ? undefined : { attempt: attemptOf(api), message: outcome });
  const shownRefusal = refusal?.attempt === attemptOf(api) ? refusal.message : undefined;
  const shownRename = rename?.file === api.file ? rename : undefined;
  return (
    <>
      <section className="panel-section widget-api" data-section="api">
        <h3>Props</h3>
        {api.cpp && <p className="panel-note">{"This widget has C++: its props are its class's interface, so only each prop's default and help are edited here."}</p>}
        {api.rows.length === 0 && <p className="panel-note">No props: an instance takes only the attributes every element does.</p>}
        {api.rows.map((row, index) => (
          <ApiRowView
            key={`${index}:${row.name}`}
            row={row}
            index={index}
            count={api.rows.length}
            cpp={api.cpp}
            controller={controller}
            onResult={act}
            onRename={(to) => {
              setRefusal(undefined);
              if (to.trim() !== row.name) setRename({ file: api.file, index, from: row.name, to: to.trim() });
            }}
          />
        ))}
        <div className="field-actions">
          <button type="button" className="action" disabled={api.cpp} title={api.cpp ? 'A prop of a widget with C++ is declared with its class' : undefined} onClick={() => act(controller.editApi({ kind: 'add' }))}>
            Add prop
          </button>
        </div>
        {shownRename !== undefined && <RenameBox pending={shownRename} controller={controller} onClose={() => setRename(undefined)} />}
        {shownRefusal !== undefined && (
          <p className="field-problem error api-refusal" role="alert">
            {shownRefusal}
          </p>
        )}
      </section>
      <BindsSection api={api} controller={controller} />
      <SavedFrameEdits api={api} controller={controller} />
      <FreeValues api={api} controller={controller} />
      <FrameRows api={api} controller={controller} />
    </>
  );
});

/** @brief One prop's row: its name, type, default, required, help, and actions. */
function ApiRowView({
  row,
  index,
  count,
  cpp,
  controller,
  onResult,
  onRename,
}: {
  readonly row: ApiView['rows'][number];
  readonly index: number;
  readonly count: number;
  readonly cpp: boolean;
  readonly controller: PanelController;
  readonly onResult: (refusal: string | undefined) => void;
  readonly onRename: (to: string) => void;
}): React.JSX.Element {
  const set = (attribute: 'type' | 'default' | 'required' | 'help' | 'values', value: string | undefined): boolean => {
    onResult(controller.editApi({ kind: 'set', index, attribute, value }));
    return true;
  };
  const label = row.name === '' ? `prop ${index + 1}` : row.name;
  const defaultSpec = defaultField(row, label);
  return (
    <div className="api-row" data-prop={row.name}>
      <div className="api-line">
        <TextCell label={`${label} name`} value={row.name} disabled={cpp} commit={onRename} />
        <select aria-label={`${label} type`} value={row.type} disabled={cpp} onChange={(event) => set('type', event.target.value)}>
          {API_PROP_TYPES.includes(row.type as (typeof API_PROP_TYPES)[number]) ? null : <option value={row.type}>{row.type || 'no type'}</option>}
          {API_PROP_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <label className="api-required" title={row.default !== undefined && !row.required ? 'A required prop has no default (§13.1): reset the default first' : undefined}>
          <input
            type="checkbox"
            aria-label={`${label} required`}
            checked={row.required}
            disabled={cpp || (row.default !== undefined && !row.required)}
            onChange={(event) => set('required', event.target.checked ? 'true' : undefined)}
          />
          required
        </label>
      </div>
      <div className="api-line">
        <span className="api-label">default</span>
        <FieldEditor spec={defaultSpec} field={stateOf(row.default)} commit={(value) => set('default', value)} disabled={row.required} options={controller.options} />
      </div>
      {row.type === 'enum' && (
        <div className="api-line">
          <span className="api-label">values</span>
          <TextCell label={`${label} values`} value={row.values ?? ''} disabled={cpp} commit={(value) => set('values', value === '' ? undefined : value)} />
        </div>
      )}
      <div className="api-line">
        <span className="api-label">help</span>
        <TextCell label={`${label} help`} value={row.help ?? ''} disabled={false} commit={(value) => set('help', value === '' ? undefined : value)} />
      </div>
      <div className="field-actions">
        <button type="button" className="action" aria-label={`Move ${label} up`} disabled={cpp || index === 0} onClick={() => onResult(controller.editApi({ kind: 'move', index, by: -1 }))}>
          ↑
        </button>
        <button type="button" className="action" aria-label={`Move ${label} down`} disabled={cpp || index === count - 1} onClick={() => onResult(controller.editApi({ kind: 'move', index, by: 1 }))}>
          ↓
        </button>
        <button type="button" className="action" aria-label={`Remove ${label}`} disabled={cpp} onClick={() => onResult(controller.editApi({ kind: 'remove', index }))}>
          ✕
        </button>
      </div>
      {row.problems.map((problem) => (
        <p key={problem.message} className={`field-problem ${problem.severity}`}>
          {problem.message}
        </p>
      ))}
    </div>
  );
}

/**
 * @brief The widget's `<bind>` declarations (§13.1): a row each, with its name,
 *        subject type and target, and Add bind. On a layout + C++ widget a new
 *        bind may feed one of its props (`prop=`), offered first for a prop no
 *        bind feeds yet.
 */
function BindsSection({ api, controller }: { readonly api: ApiView; readonly controller: PanelController }): React.JSX.Element {
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  // Another widget drops the last refusal.
  useEffect(() => setRefusal(undefined), [api.file]);
  const bindable = api.rows.filter((row) => row.name !== '' && bindTypeOfProp(row.type) !== undefined).map((row) => row.name);
  const fed = new Set(api.binds.map((bind) => bind.prop));
  const firstFree = api.hybrid ? (bindable.find((name) => !fed.has(name)) ?? '') : '';
  const [adding, setAdding] = useState<string | undefined>(undefined);
  const target = adding !== undefined && (adding === '' || bindable.includes(adding)) ? adding : firstFree;
  const act = (outcome: string | undefined): void => setRefusal(outcome);
  return (
    <section className="panel-section widget-binds" data-section="binds">
      <h3>Binds</h3>
      {api.binds.length === 0 && <p className="panel-note">No binds: an instance binds only the subjects its base element takes.</p>}
      {api.binds.map((bind, index) => {
        const label = bind.name === '' ? `bind ${index + 1}` : bind.name;
        const mode = bind.prop !== undefined ? 'prop' : 'setter';
        return (
          <div key={`${index}:${bind.name}`} className="bind-row" data-bind={bind.name}>
            <div className="api-line">
              <TextCell label={`${label} name`} value={bind.name} disabled={false} commit={(value) => act(controller.editBinds({ kind: 'set', index, attribute: 'name', value: value.trim() }))} />
              <select aria-label={`${label} type`} value={bind.type} onChange={(event) => act(controller.editBinds({ kind: 'set', index, attribute: 'type', value: event.target.value }))}>
                {API_BIND_TYPES.includes(bind.type) ? null : <option value={bind.type}>{bind.type || 'no type'}</option>}
                {API_BIND_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="api-line">
              <select
                aria-label={`${label} target`}
                value={mode}
                onChange={(event) => {
                  const next = event.target.value as 'setter' | 'prop';
                  act(controller.editBinds({ kind: 'target', index, mode: next, value: next === 'prop' ? (firstFree || bindable[0] || '') : bind.name }));
                }}
              >
                <option value="setter">setter</option>
                {(api.hybrid || mode === 'prop') && <option value="prop">prop</option>}
              </select>
              {mode === 'prop' ? (
                <select aria-label={`${label} prop`} value={bind.prop} onChange={(event) => act(controller.editBinds({ kind: 'target', index, mode: 'prop', value: event.target.value }))}>
                  {bindable.includes(bind.prop ?? '') ? null : <option value={bind.prop}>{bind.prop || 'no prop'}</option>}
                  {bindable.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <TextCell
                  label={`${label} setter`}
                  value={bind.setter ?? bind.name}
                  disabled={false}
                  commit={(value) => act(controller.editBinds({ kind: 'target', index, mode: 'setter', value: value.trim() }))}
                />
              )}
              <button type="button" className="action" aria-label={`Remove ${label}`} onClick={() => act(controller.editBinds({ kind: 'remove', index }))}>
                ✕
              </button>
            </div>
            {bind.problems.map((problem) => (
              <p key={problem.message} className={`field-problem ${problem.severity}`}>
                {problem.message}
              </p>
            ))}
          </div>
        );
      })}
      <div className="field-actions">
        {api.hybrid && (
          <select aria-label="New bind feeds" value={target} onChange={(event) => setAdding(event.target.value)}>
            <option value="">a setter</option>
            {bindable.map((name) => (
              <option key={name} value={name}>
                {`prop ${name}`}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="action" onClick={() => act(controller.editBinds({ kind: 'add', prop: target === '' ? undefined : target }))}>
          Add bind
        </button>
      </div>
      {refusal !== undefined && (
        <p className="field-problem error api-refusal" role="alert">
          {refusal}
        </p>
      )}
    </section>
  );
}

/** @brief A text cell that commits on Enter or blur and cancels on Escape. */
function TextCell({ label, value, disabled, commit }: { readonly label: string; readonly value: string; readonly disabled: boolean; readonly commit: (value: string) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const finish = (): void => {
    if (draft !== undefined && draft !== value) commit(draft);
    setDraft(undefined);
  };
  return (
    <input
      type="text"
      aria-label={label}
      value={draft ?? value}
      disabled={disabled}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish();
        if (event.key === 'Escape') setDraft(undefined);
      }}
      onBlur={finish}
    />
  );
}

/**
 * @brief The rename box: every file a rename changes, before anything is
 *        written, then Rename or Cancel.
 */
function RenameBox({ pending, controller, onClose }: { readonly pending: PendingRename; readonly controller: PanelController; readonly onClose: () => void }): React.JSX.Element {
  const plan: PropRenamePlan = controller.planPropRename(pending.index, pending.to);
  const [refused, setRefused] = useState<string | undefined>(undefined);
  const title = `Rename prop ${pending.from} to ${pending.to}`;
  return (
    <div className="rename-dialog" role="dialog" aria-modal="false" aria-label={title}>
      <h4>
        Rename prop <code>{pending.from}</code> to <code>{pending.to}</code>
      </h4>
      {!plan.ok || refused !== undefined ? (
        <p className="field-problem error rename-refusal" role="alert">
          {refused ?? (plan.ok ? '' : plan.reason)}
        </p>
      ) : (
        <>
          <ul className="rename-files" aria-label="Files it changes">
            {plan.files.map((part) => (
              <li key={part.file} data-file={part.file} data-changes={part.edits.length}>
                <code>{part.file}</code> {part.edits.length} {part.edits.length === 1 ? 'change' : 'changes'}
              </li>
            ))}
          </ul>
          <p className="field-reason">Each file is changed as its own edit, so undo takes the rename back one file at a time, in that file.</p>
        </>
      )}
      <div className="rename-actions">
        <button
          type="button"
          className="action primary"
          disabled={!plan.ok}
          onClick={() => {
            const done = controller.renameProp(pending.index, pending.to);
            if (done.ok) onClose();
            else setRefused(done.reason);
          }}
        >
          Rename
        </button>
        <button type="button" className="action" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/**
 * @brief The frame's prop values: each prop's typed control. On a saved
 *        frame an edit shows at once and is written only by Update; on the
 *        free frame (or a usage, which then shows the free frame) it is view
 *        state only.
 */
function FreeValues({ api, controller }: { readonly api: ApiView; readonly controller: PanelController }): React.JSX.Element | null {
  const saved = api.frame.kind === 'saved' ? api.frame.name : undefined;
  const named = api.rows.filter((row) => row.name !== '');
  if (named.length === 0) return null;
  return (
    <section className="panel-section free-values" data-section="free-values" data-frame-kind={api.frame.kind}>
      <h3>{saved !== undefined ? `Frame values: ${saved}` : 'Free frame values'}</h3>
      <p className="panel-note">
        {saved !== undefined
          ? 'The values this saved frame previews the widget with. An edit shows at once; Update writes it to samples/widget-previews.json (§7.2).'
          : `${api.frame.kind === 'free' ? 'The values the free frame previews the widget with.' : 'Setting one shows the widget in the free frame.'} Kept by this browser, never written to the project unless saved as a frame (§7.2).`}
      </p>

      {named.map((row) => {
        // A prop the widget requires and gives no default for: the frame is
        // neither drawn nor run until it has a value (ui_spec §7.2).
        const needed = row.required && row.default === undefined;
        const missing = needed && api.frame.kind !== 'usage' && (api.frame.values[row.name] ?? '') === '';
        return (
          <div key={row.name} className="field" data-field={row.name} data-required={needed} data-missing={missing}>
            <div className="field-label">
              <span className="field-name">
                <label>{row.name}</label>
                {needed && <span className="field-required"> required</span>}
              </span>
            </div>
            <FieldEditor
              spec={{ ...defaultField(row, row.name), key: row.name, default: row.default, required: needed }}
              field={stateOf(api.frame.values[row.name])}
              commit={(value) => {
                controller.setFrameValue(row.name, value);
                return true;
              }}
              disabled={false}
              options={controller.options}
            />
            {missing && (
              <p className="field-problem error" role="alert">
                {`Required, with no default: the frame is neither drawn nor run until ${row.name} has a value.`}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

/**
 * @brief On a saved frame with edits not yet written, to its values or its
 *        rows: Update writes them to `samples/widget-previews.json`, Revert
 *        drops them, and a refusal says why.
 */
function SavedFrameEdits({ api, controller }: { readonly api: ApiView; readonly controller: PanelController }): React.JSX.Element | null {
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const saved = api.frame.kind === 'saved' ? api.frame.name : undefined;
  // Another widget or frame drops the last refusal.
  useEffect(() => setRefusal(undefined), [api.file, saved]);
  if (saved === undefined || (!api.frame.edited && !api.frameRows.edited)) return null;
  return (
    <div className="frame-edits" role="group" aria-label={`Unsaved edits to frame ${saved}`}>
      <span className="panel-note">{`Frame '${saved}' has edits not yet written.`}</span>
      <button
        type="button"
        className="action primary"
        onClick={() => {
          void controller.updateSavedFrame().then(setRefusal);
        }}
      >
        Update frame
      </button>
      <button type="button" className="action" onClick={() => controller.revertSavedFrame()}>
        Revert
      </button>
      {refusal !== undefined && (
        <p className="field-problem warning" role="alert">
          {refusal}
        </p>
      )}
    </div>
  );
}

/**
 * @brief The frame's collections, each with its rows in the rows editor the
 *        Sample data view uses (`RowsGrid`), writing where the frame keeps
 *        them: a saved frame's edits (written by Update), the free frame's
 *        view state, or a usage's active sample set.
 */
function FrameRows({ api, controller }: { readonly api: ApiView; readonly controller: PanelController }): React.JSX.Element | null {
  const { collections, values, target } = api.frameRows;
  if (collections.length === 0) return null;
  const where =
    target.kind === 'saved'
      ? `Edits show at once; Update writes them to frame '${target.name}' in samples/widget-previews.json.`
      : target.kind === 'free'
        ? 'Kept by this browser with the free frame; Save frame… keeps them in the project.'
        : target.kind === 'set'
          ? `This usage's rows are the sample set '${target.set}''s for ${target.element}: an edit here is an edit to that set.`
          : target.reason;
  return (
    <section className="panel-section frame-rows" data-section="frame-rows">
      <h3>Frame rows</h3>
      <p className="panel-note">{where} Only rows that check clean are drawn (§7.2).</p>
      {collections.map((collection) => {
        const block = collection.blocks[0];
        const name = collection.key === '.' ? api.tag : collection.key;
        const editable = target.kind !== 'none' && (target.kind !== 'set' || collection.key === '.');
        return (
          <div key={collection.key} className="frame-collection" data-collection={collection.key}>
            <h4>
              <code>{name}</code> <span className="dim">&lt;{collection.tag}&gt;</span>
            </h4>
            {block === undefined || collection.blocks.length > 1 ? (
              <p className="panel-note">{`<${collection.tag}> declares ${collection.blocks.length} <data> blocks; rows fill only an element with one.`}</p>
            ) : editable ? (
              <RowsGrid
                block={block}
                rows={values[collection.key] ?? []}
                label={`${name} rows in this frame`}
                pasteLabel={`Paste rows into ${name}`}
                write={(rows) => controller.setFrameRows(collection.key, rows)}
              />
            ) : (
              <p className="panel-note">{target.kind === 'none' ? target.reason : 'A sample set gives rows only to the instance itself, not to the collections inside it.'}</p>
            )}
          </div>
        );
      })}
    </section>
  );
}

// defaultField
// A prop's default as a field of the prop's own type, so it gets the control
// a field of that type gets ([UD-5]). An unknown type is edited as text.
//   row   — the prop
//   label — its name in the table
function defaultField(row: ApiRow, label: string): FieldSpec {
  const type = API_PROP_TYPES.includes(row.type as (typeof API_PROP_TYPES)[number]) ? (row.type as FieldSpec['type']) : 'string';
  return {
    key: `${label} default`,
    kind: 'prop',
    type,
    subjectTypes: [],
    options: type === 'enum' ? (row.values ?? '').split(',').map((value) => value.trim()).filter((value) => value !== '') : [],
    default: undefined,
    required: false,
    help: undefined,
    source: 'widget',
  };
}

// stateOf
// A cell's state: its value as written, editable.
//   value — the attribute's value, or undefined when it is not written
function stateOf(value: string | undefined): FieldState {
  return { value, mixed: false, written: value !== undefined, problems: [], disabled: undefined, detach: undefined, shown: undefined, reveal: undefined };
}
