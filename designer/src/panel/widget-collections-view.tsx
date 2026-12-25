/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/widget-collections-view.tsx
 * Purpose: The `<api>` editor's Data and Static children sections (ui_spec
 *          §7.2): a widget with a class of its own declares its `<data>`
 *          blocks and static-child `<element>` types here, so neither is
 *          XML-only. The C++ that takes them stays the author's (§14).
 * Description: `DataSection` lists each `<data>`: its name, access method,
 *              capacity and help, then its fields (name, type, `max_len` on a
 *              string, `values` on an enum, help, ✕), Add field and Remove.
 *              **Add data…** opens an inline form: a name, the access method
 *              (`add_` and the name made singular, until it is typed over),
 *              help, and the capacity: none, one of the widget's int props,
 *              or on a layout + C++ widget a new int prop (`max_` and the
 *              name, default 4), created with the block.
 *              `StaticChildTypesSection` lists each `<element>` likewise: name,
 *              access, help, its args (name, type, an enum's `values` and
 *              `emit`, help, ✕), Add arg and Remove; **Add static child…**
 *              opens a form with a name, access (`add_` and the name) and
 *              help. Every change is one undo stop through the controller; a
 *              refusal is shown, and nothing is written. Each row shows the
 *              validator's problems located inside it.
 *
 * Exports:
 * - DataSection:             The widget's `<data>` blocks and Add data…
 * - StaticChildTypesSection: The widget's static-child types and Add static child…
 */

import { useEffect, useState } from 'react';
import { useSelectOnEntry } from '../ui/select-name';
import { TextCell } from './text-cell';
import type { ApiView, PanelController } from './panel-controller';
import type { FieldProblem } from './element-facts';
import { API_ARG_TYPES, API_FIELD_TYPES, suggestedAccess, suggestedCapacityProp, type CapacityChoice } from './widget-collections';

/** A new capacity prop's default when it is offered. */
const NEW_CAPACITY_DEFAULT = '4';

/** The capacity select's value for "a new prop". */
const NEW_PROP = '+new';

/** The capacity select's value for "none". */
const NO_CAPACITY = '';

/** @brief A row's problems, as each props-table row shows them. */
function Problems({ problems }: { readonly problems: readonly FieldProblem[] }): React.JSX.Element {
  return (
    <>
      {problems.map((problem) => (
        <p key={problem.message} className={`field-problem ${problem.severity}`}>
          {problem.message}
        </p>
      ))}
    </>
  );
}

/** @brief A refusal from the last action, if any. */
function Refusal({ message }: { readonly message: string | undefined }): React.JSX.Element | null {
  return message === undefined ? null : (
    <p className="field-problem error api-refusal" role="alert">
      {message}
    </p>
  );
}

/** @brief A type dropdown, listing a type as written that is not one of `types` as itself. */
function TypeSelect({ label, value, types, onChange }: { readonly label: string; readonly value: string; readonly types: readonly string[]; readonly onChange: (type: string) => void }): React.JSX.Element {
  return (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      {types.includes(value) ? null : <option value={value}>{value || 'no type'}</option>}
      {types.map((type) => (
        <option key={type} value={type}>
          {type}
        </option>
      ))}
    </select>
  );
}

/**
 * @brief The capacity choice: none, one of the widget's int props, or (on a
 *        layout + C++ widget) a new int prop with its name and default.
 */
function CapacityPicker({
  label,
  value,
  intProps,
  canCreate,
  suggestion,
  onChange,
}: {
  readonly label: string;
  /** The choice shown. */
  readonly value: CapacityChoice;
  readonly intProps: readonly string[];
  readonly canCreate: boolean;
  /** The new prop's name when "a new prop" is first chosen. */
  readonly suggestion: string;
  readonly onChange: (choice: CapacityChoice) => void;
}): React.JSX.Element {
  const selectOnEntry = useSelectOnEntry();
  const selected = value.kind === 'new' ? NEW_PROP : value.kind === 'prop' ? value.prop : NO_CAPACITY;
  return (
    <>
      <select
        aria-label={label}
        value={selected}
        onChange={(event) => {
          const next = event.target.value;
          onChange(next === NEW_PROP ? { kind: 'new', prop: suggestion, default: NEW_CAPACITY_DEFAULT } : next === NO_CAPACITY ? { kind: 'none' } : { kind: 'prop', prop: next });
        }}
      >
        <option value={NO_CAPACITY}>no capacity</option>
        {value.kind === 'prop' && !intProps.includes(value.prop) && <option value={value.prop}>{value.prop}</option>}
        {intProps.map((prop) => (
          <option key={prop} value={prop}>
            {`prop ${prop}`}
          </option>
        ))}
        {canCreate && <option value={NEW_PROP}>a new int prop…</option>}
      </select>
      {value.kind === 'new' && (
        <>
          <input type="text" aria-label={`${label} new prop name`} value={value.prop} spellCheck={false} {...selectOnEntry} onChange={(event) => onChange({ ...value, prop: event.target.value })} />
          <input type="text" aria-label={`${label} new prop default`} value={value.default} spellCheck={false} size={4} onChange={(event) => onChange({ ...value, default: event.target.value })} />
        </>
      )}
    </>
  );
}

// intPropsOf
// The widget's int props by name, which a capacity may take.
function intPropsOf(api: ApiView): string[] {
  return api.rows.filter((row) => row.type === 'int' && row.name !== '').map((row) => row.name);
}

/**
 * @brief The widget's `<data>` blocks (design_spec §6.5, §9.2): each with its
 *        name, access, capacity, help and fields, and Add data….
 */
export function DataSection({ api, controller }: { readonly api: ApiView; readonly controller: PanelController }): React.JSX.Element {
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  // Another widget drops the last refusal and the open form.
  useEffect(() => {
    setRefusal(undefined);
    setAdding(false);
  }, [api.file]);
  const act = (outcome: string | undefined): boolean => {
    setRefusal(outcome);
    return outcome === undefined;
  };
  const intProps = intPropsOf(api);
  return (
    <section className="panel-section widget-collections widget-data" data-section="data">
      <h3>Data</h3>
      {api.data.length === 0 && <p className="panel-note">No data: the widget takes no rows at run time. A &lt;data&gt; names the method its class takes each row through (§9.2).</p>}
      {api.data.map((block, index) => (
        <DataBlockView key={`${index}:${block.name}`} block={block} index={index} api={api} intProps={intProps} controller={controller} act={act} />
      ))}
      {adding ? (
        <AddDataForm api={api} intProps={intProps} onAdd={(action) => act(controller.editData(action)) && setAdding(false)} onCancel={() => setAdding(false)} />
      ) : (
        <div className="field-actions">
          <button type="button" className="action" onClick={() => setAdding(true)}>
            Add data…
          </button>
        </div>
      )}
      <Refusal message={refusal} />
    </section>
  );
}

/** @brief One `<data>`: its own attributes, its fields, and its actions. */
function DataBlockView({
  block,
  index,
  api,
  intProps,
  controller,
  act,
}: {
  readonly block: ApiView['data'][number];
  readonly index: number;
  readonly api: ApiView;
  readonly intProps: readonly string[];
  readonly controller: PanelController;
  readonly act: (outcome: string | undefined) => boolean;
}): React.JSX.Element {
  const label = block.name === '' ? `data ${index + 1}` : block.name;
  // A new capacity prop is chosen here before it is created, by Create.
  const [pending, setPending] = useState<CapacityChoice | undefined>(undefined);
  const written: CapacityChoice = block.capacity === undefined ? { kind: 'none' } : { kind: 'prop', prop: block.capacity };
  const set = (attribute: 'name' | 'access' | 'help', value: string): void => {
    act(controller.editData({ kind: 'set', index, attribute, value: value === '' ? undefined : value }));
  };
  return (
    <div className="collection-block data-block" data-data={block.name}>
      <div className="api-line">
        <span className="api-label">name</span>
        <TextCell label={`${label} name`} isName value={block.name} disabled={false} commit={(value) => set('name', value)} />
      </div>
      <div className="api-line">
        <span className="api-label">access</span>
        <TextCell label={`${label} access`} value={block.access} disabled={false} commit={(value) => set('access', value)} />
      </div>
      <div className="api-line">
        <span className="api-label">capacity</span>
        <CapacityPicker
          label={`${label} capacity`}
          value={pending ?? written}
          intProps={intProps}
          canCreate={api.hybrid}
          suggestion={suggestedCapacityProp(block.name)}
          onChange={(choice) => {
            if (choice.kind === 'new') setPending(choice);
            else {
              setPending(undefined);
              act(controller.editData({ kind: 'capacity', index, capacity: choice }));
            }
          }}
        />
        {pending !== undefined && (
          <button
            type="button"
            className="action"
            onClick={() => {
              if (act(controller.editData({ kind: 'capacity', index, capacity: pending }))) setPending(undefined);
            }}
          >
            Create
          </button>
        )}
      </div>
      <div className="api-line">
        <span className="api-label">help</span>
        <TextCell label={`${label} help`} value={block.help ?? ''} disabled={false} commit={(value) => set('help', value)} />
      </div>
      <Problems problems={block.problems} />
      {block.fields.map((field, at) => {
        const name = field.name === '' ? `field ${at + 1}` : field.name;
        const fieldLabel = `${label} ${name}`;
        const setField = (attribute: 'name' | 'type' | 'max_len' | 'values' | 'help', value: string): void => {
          act(controller.editData({ kind: 'set-field', index, field: at, attribute, value: value === '' ? undefined : value }));
        };
        return (
          <div key={`${at}:${field.name}`} className="collection-member data-field" data-field-name={field.name}>
            <div className="api-line">
              <TextCell label={`${fieldLabel} name`} isName value={field.name} disabled={false} commit={(value) => setField('name', value)} />
              <TypeSelect label={`${fieldLabel} type`} value={field.type} types={API_FIELD_TYPES} onChange={(type) => setField('type', type)} />
              <button type="button" className="action" aria-label={`Remove field ${fieldLabel}`} onClick={() => act(controller.editData({ kind: 'remove-field', index, field: at }))}>
                ✕
              </button>
            </div>
            {field.type === 'string' && (
              <div className="api-line">
                <span className="api-label">max_len</span>
                <TextCell label={`${fieldLabel} max_len`} value={field.maxLen ?? ''} disabled={false} commit={(value) => setField('max_len', value)} />
              </div>
            )}
            {field.type === 'enum' && (
              <div className="api-line">
                <span className="api-label">values</span>
                <TextCell label={`${fieldLabel} values`} value={field.values ?? ''} disabled={false} commit={(value) => setField('values', value)} />
              </div>
            )}
            <div className="api-line">
              <span className="api-label">help</span>
              <TextCell label={`${fieldLabel} help`} value={field.help ?? ''} disabled={false} commit={(value) => setField('help', value)} />
            </div>
            <Problems problems={field.problems} />
          </div>
        );
      })}
      <div className="field-actions">
        <button type="button" className="action" aria-label={`Add field to ${label}`} onClick={() => act(controller.editData({ kind: 'add-field', index }))}>
          Add field
        </button>
        <button type="button" className="action" aria-label={`Remove data ${label}`} onClick={() => act(controller.editData({ kind: 'remove', index }))}>
          Remove
        </button>
      </div>
    </div>
  );
}

/** @brief Add data…'s form: name, access (suggested), help and capacity. */
function AddDataForm({
  api,
  intProps,
  onAdd,
  onCancel,
}: {
  readonly api: ApiView;
  readonly intProps: readonly string[];
  readonly onAdd: (action: { readonly kind: 'add'; readonly name: string; readonly access: string; readonly help: string | undefined; readonly capacity: CapacityChoice }) => void;
  readonly onCancel: () => void;
}): React.JSX.Element {
  const [name, setName] = useState('');
  // Undefined while it follows the name's suggestion; typed, it is kept.
  const [access, setAccess] = useState<string | undefined>(undefined);
  const [help, setHelp] = useState('');
  // Likewise a new prop's name follows the data's name until it is typed over.
  const [capacity, setCapacity] = useState<CapacityChoice>(api.hybrid ? { kind: 'new', prop: '', default: NEW_CAPACITY_DEFAULT } : { kind: 'none' });
  const [propName, setPropName] = useState<string | undefined>(undefined);
  const shownCapacity: CapacityChoice = capacity.kind === 'new' ? { ...capacity, prop: propName ?? suggestedCapacityProp(name) } : capacity;
  return (
    <form
      className="collection-form"
      aria-label="Add data"
      onSubmit={(event) => {
        event.preventDefault();
        onAdd({ kind: 'add', name, access: access ?? suggestedAccess(name), help: help === '' ? undefined : help, capacity: shownCapacity });
      }}
    >
      <div className="api-line">
        <span className="api-label">name</span>
        <input type="text" aria-label="Data name" value={name} spellCheck={false} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="api-line">
        <span className="api-label">access</span>
        <input type="text" aria-label="Data access" value={access ?? suggestedAccess(name)} spellCheck={false} onChange={(event) => setAccess(event.target.value)} />
      </div>
      <div className="api-line">
        <span className="api-label">capacity</span>
        <CapacityPicker
          label="Data capacity"
          value={shownCapacity}
          intProps={intProps}
          canCreate={api.hybrid}
          suggestion={suggestedCapacityProp(name)}
          onChange={(choice) => {
            if (choice.kind === 'new' && shownCapacity.kind === 'new' && choice.prop !== shownCapacity.prop) setPropName(choice.prop);
            setCapacity(choice);
          }}
        />
      </div>
      <div className="api-line">
        <span className="api-label">help</span>
        <input type="text" aria-label="Data help" value={help} spellCheck={false} onChange={(event) => setHelp(event.target.value)} />
      </div>
      <div className="field-actions">
        <button type="submit" className="action primary">
          Add
        </button>
        <button type="button" className="action" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * @brief The widget's static-child `<element>` types (design_spec §6.5): each
 *        with its name, access, help and args, and Add static child….
 */
export function StaticChildTypesSection({ api, controller }: { readonly api: ApiView; readonly controller: PanelController }): React.JSX.Element {
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  // Another widget drops the last refusal and the open form.
  useEffect(() => {
    setRefusal(undefined);
    setAdding(false);
  }, [api.file]);
  const act = (outcome: string | undefined): boolean => {
    setRefusal(outcome);
    return outcome === undefined;
  };
  return (
    <section className="panel-section widget-collections widget-child-types" data-section="static-child-types">
      <h3>Static children</h3>
      {api.elements.length === 0 && <p className="panel-note">No static children: an instance writes no child elements. Each type names the method its class takes one through (§6.5).</p>}
      {api.elements.map((element, index) => {
        const label = element.name === '' ? `static child ${index + 1}` : element.name;
        const set = (attribute: 'name' | 'access' | 'help', value: string): void => {
          act(controller.editElements({ kind: 'set', index, attribute, value: value === '' ? undefined : value }));
        };
        return (
          <div key={`${index}:${element.name}`} className="collection-block element-block" data-element={element.name}>
            <div className="api-line">
              <span className="api-label">name</span>
              <TextCell label={`${label} name`} isName value={element.name} disabled={false} commit={(value) => set('name', value)} />
            </div>
            <div className="api-line">
              <span className="api-label">access</span>
              <TextCell label={`${label} access`} value={element.access} disabled={false} commit={(value) => set('access', value)} />
            </div>
            <div className="api-line">
              <span className="api-label">help</span>
              <TextCell label={`${label} help`} value={element.help ?? ''} disabled={false} commit={(value) => set('help', value)} />
            </div>
            <Problems problems={element.problems} />
            {element.args.map((arg, at) => {
              const argLabel = `${label} ${arg.name === '' ? `arg ${at + 1}` : arg.name}`;
              const setArg = (attribute: 'name' | 'type' | 'values' | 'emit' | 'help', value: string): void => {
                act(controller.editElements({ kind: 'set-arg', index, arg: at, attribute, value: value === '' ? undefined : value }));
              };
              return (
                <div key={`${at}:${arg.name}`} className="collection-member element-arg" data-arg-name={arg.name}>
                  <div className="api-line">
                    <TextCell label={`${argLabel} name`} isName value={arg.name} disabled={false} commit={(value) => setArg('name', value)} />
                    <TypeSelect label={`${argLabel} type`} value={arg.type} types={API_ARG_TYPES} onChange={(type) => setArg('type', type)} />
                    <button type="button" className="action" aria-label={`Remove arg ${argLabel}`} onClick={() => act(controller.editElements({ kind: 'remove-arg', index, arg: at }))}>
                      ✕
                    </button>
                  </div>
                  {arg.type === 'enum' && (
                    <>
                      <div className="api-line">
                        <span className="api-label">values</span>
                        <TextCell label={`${argLabel} values`} value={arg.values ?? ''} disabled={false} commit={(value) => setArg('values', value)} />
                      </div>
                      <div className="api-line" title="The enumerator each value is spelled as in C++, e.g. U8G2GL_ALIGN_{VALUE^^}; none passes the value as written">
                        <span className="api-label">emit</span>
                        <TextCell label={`${argLabel} emit`} value={arg.emit ?? ''} disabled={false} commit={(value) => setArg('emit', value)} />
                      </div>
                    </>
                  )}
                  <div className="api-line">
                    <span className="api-label">help</span>
                    <TextCell label={`${argLabel} help`} value={arg.help ?? ''} disabled={false} commit={(value) => setArg('help', value)} />
                  </div>
                  <Problems problems={arg.problems} />
                </div>
              );
            })}
            <div className="field-actions">
              <button type="button" className="action" aria-label={`Add arg to ${label}`} onClick={() => act(controller.editElements({ kind: 'add-arg', index }))}>
                Add arg
              </button>
              <button type="button" className="action" aria-label={`Remove static child ${label}`} onClick={() => act(controller.editElements({ kind: 'remove', index }))}>
                Remove
              </button>
            </div>
          </div>
        );
      })}
      {adding ? (
        <AddElementForm onAdd={(name, access, help) => act(controller.editElements({ kind: 'add', name, access, help })) && setAdding(false)} onCancel={() => setAdding(false)} />
      ) : (
        <div className="field-actions">
          <button type="button" className="action" onClick={() => setAdding(true)}>
            Add static child…
          </button>
        </div>
      )}
      <Refusal message={refusal} />
    </section>
  );
}

/** @brief Add static child…'s form: name, access (suggested) and help. */
function AddElementForm({ onAdd, onCancel }: { readonly onAdd: (name: string, access: string, help: string | undefined) => void; readonly onCancel: () => void }): React.JSX.Element {
  const [name, setName] = useState('');
  // Undefined while it follows the name's suggestion; typed, it is kept.
  const [access, setAccess] = useState<string | undefined>(undefined);
  const [help, setHelp] = useState('');
  return (
    <form
      className="collection-form"
      aria-label="Add static child"
      onSubmit={(event) => {
        event.preventDefault();
        onAdd(name, access ?? suggestedAccess(name), help === '' ? undefined : help);
      }}
    >
      <div className="api-line">
        <span className="api-label">name</span>
        <input type="text" aria-label="Static child name" value={name} spellCheck={false} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="api-line">
        <span className="api-label">access</span>
        <input type="text" aria-label="Static child access" value={access ?? suggestedAccess(name)} spellCheck={false} onChange={(event) => setAccess(event.target.value)} />
      </div>
      <div className="api-line">
        <span className="api-label">help</span>
        <input type="text" aria-label="Static child help" value={help} spellCheck={false} onChange={(event) => setHelp(event.target.value)} />
      </div>
      <div className="field-actions">
        <button type="submit" className="action primary">
          Add
        </button>
        <button type="button" className="action" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
