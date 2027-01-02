/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/editors.tsx
 * Purpose: One control per `<prop>` type, as ui_spec §9.1 tabulates them, so
 *          the panel can be generated from a manifest without knowing any
 *          widget: the type decides the control, never the prop's name
 *          ([UD-5]). Every control commits the same way (EDITOR-DESIGN §3.6):
 *          Enter, blur, a stepper, a toggle or a choice commits, as one undo
 *          stop; typing alone writes nothing to the document.
 * Description: `FieldEditor` picks the control:
 *              - `int`: a text field with − and + steppers, type-checked as
 *                typed (an integer, or an expression over `#constants`);
 *              - `bool`: a toggle;
 *              - `string`: a text field (the schema has no multiline flag);
 *              - `enum` and `color`: a segmented control for up to three
 *                options, a dropdown above that;
 *              - `font`: a dropdown, each option with its pixel height where
 *                the designer knows it;
 *              - `image`: a picker of thumbnails at 1:1;
 *              - `subject`: a dropdown filtered to the subject types the
 *                binding accepts, ending with *Declare a subject…*, which
 *                declares one in globals.xml inline and binds the field to
 *                it ([FD-5]); with no compatible subject, that entry alone,
 *                never an empty dropdown;
 *              - `style`: a dropdown of the styles in scope;
 *              - `points`: a list of corners, each with its x and its y.
 *              A prop of the manifest's `<choice>` has its own: the options
 *              are a list to edit, the value is chosen from them, and each has
 *              an icon to choose by its picture (`icon-list.tsx`).
 *              The format of a bound number is text, checked as it is typed.
 *              A draft being typed lives in the control's own state — it is
 *              not document state, and nothing reads it but the control.
 *
 * Exports:
 * - SEGMENTED_MAX:  The most options a segmented control shows
 * - CommitField:    How a control writes its field
 * - FieldEditor:    The control for a field's type
 */

import { useRef, useState } from 'react';
import { BOOLEAN_VALUES } from '@u8g2gl/core/validator/value-rules.js';
import { joinOptions, splitOptions } from '@u8g2gl/core/schema/choice-options.js';
import { cornersOf, MAX_CORNERS, MIN_CORNERS, pointsProblem, type Corner } from '@u8g2gl/core/schema/points.js';
import { textFormatProblem } from '@u8g2gl/core/schema/text-format.js';
import type { Observable } from '../state/observable';
import { focusSelected } from '../ui/select-name';
import { useObservable } from '../ui/use-observable';
import { useWorkspace } from '../ui/workspace-context';
import { declareSubject } from '../forms/form-controller';
import { GLOBALS_PATH } from '../forms/globals-file';
import { MAX_STRING_LEN_DEFAULT } from '@u8g2gl/core/schema/project-vocabulary.js';
import { checkDeclaration, declarableTypes, declaredNames, SERIES_SEED, seriesCostText, stringCostText, suggestSubjectName } from './declare-subject';
import { SERIES_READING_TYPES } from '@u8g2gl/core/schema/globals.js';
import { intDraftError, isIntegerLiteral, type FieldState } from './field-state';
import { propReference } from './from-prop';
import { editCorners, type CornerAction } from '../editing/corners';
import { IconListEditor } from './icon-list';
import { editIcons, editOptions, optionProblem, valueChoices, type OptionAction } from './option-edits';
import type { FieldSpec } from './panel-layout';
import type { PanelOptions } from './panel-controller';
import { PixelThumbnail } from './pixel-thumbnail';

/** The most options a segmented control shows before a dropdown is used instead (ui_spec §9.1). */
export const SEGMENTED_MAX = 3;

/** The furthest a corner can be from the shape's x and y: what its 16-bit number holds. */
const CORNER_LIMIT = 32767;

/**
 * Writes the field's value, or removes the attribute for undefined; true if the
 * text changed. `beside` is written with it, as one undo stop: what the value
 * settles, such as the icons of options that moved.
 */
export type CommitField = (value: string | undefined, beside?: Readonly<Record<string, string | undefined>>) => boolean;

/** What every control is given. */
interface EditorProps {
  readonly spec: FieldSpec;
  readonly field: FieldState;
  readonly commit: CommitField;
  /** True when the field must not be edited (its state carries why). */
  readonly disabled: boolean;
}

/** @brief The control for a field's type. */
export function FieldEditor(props: EditorProps & { readonly options: Observable<PanelOptions> }): React.JSX.Element {
  const { spec, field } = props;
  const { choice } = spec;
  if (spec.formats !== undefined) return <FormatEditor {...props} />;
  if (choice?.options === spec.key && !(field.value ?? '').startsWith('$') && !field.mixed) return <OptionsEditor {...props} />;
  if (choice?.value === spec.key && field.choices !== undefined) {
    const choices = valueChoices(field.choices, field.value);
    if (choices !== undefined) return <ChoiceEditor {...props} field={{ ...field, value: choices.chosen }} choices={choices.entries} />;
  }
  if (choice?.icons?.includes(spec.key) === true && !(field.value ?? '').startsWith('$') && !field.mixed) return <IconListEditor {...props} />;
  switch (spec.type) {
    case 'int':
    case 'time':
      return <IntEditor {...props} />;
    case 'bool':
      return <BoolEditor {...props} />;
    case 'enum':
    case 'color':
      return spec.options.length <= SEGMENTED_MAX ? <SegmentedEditor {...props} choices={spec.options} /> : <ChoiceEditor {...props} choices={spec.options.map((o) => ({ value: o, label: o }))} />;
    case 'font':
      return <FontEditor {...props} />;
    case 'subject':
      return <SubjectEditor {...props} />;
    case 'style':
      return <StyleEditor {...props} />;
    case 'image':
      return <ImageEditor {...props} />;
    case 'points':
      return <PointsEditor {...props} />;
    case 'images':
    case 'string':
      return <TextEditor {...props} check={() => undefined} />;
  }
}

// --- Typed text: int and string -------------------------------------------

/**
 * @brief A text field that commits on Enter or blur, cancels on Escape, and
 *        flags a draft its type would refuse instead of writing it. One that
 *        takes line breaks adds a line on Shift+Enter.
 */
function TextEditor({ spec, field, commit, disabled, check, steppers }: EditorProps & { readonly check: (draft: string) => string | undefined; readonly steppers?: React.ReactNode }): React.JSX.Element {
  // Undefined while not being typed in; a refused draft stays, so its reason does.
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const error = draft === undefined ? undefined : check(draft);

  const finish = (): void => {
    if (draft === undefined || error !== undefined) return;
    if (draft === (field.value ?? '') && (field.written || draft === '')) {
      setDraft(undefined);
      return;
    }
    commit(draft);
    setDraft(undefined);
  };
  const value = draft ?? (field.shown ?? field.value ?? '');
  const shared = {
    'aria-label': spec.key,
    'aria-invalid': error !== undefined,
    className: field.written ? '' : 'default',
    value,
    placeholder: field.mixed ? 'mixed' : (spec.default ?? ''),
    disabled,
    spellCheck: false,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === 'Enter' && !(field.multiline === true && event.shiftKey)) {
        event.preventDefault();
        finish();
      }
      if (event.key === 'Escape') setDraft(undefined);
    },
    onBlur: finish,
  };
  return (
    <div className="field-controls">
      {field.multiline === true ? (
        <textarea {...shared} rows={Math.min(8, Math.max(2, value.split('\n').length))} title="Shift+Enter starts a new line" />
      ) : (
        <input type="text" {...shared} />
      )}
      {steppers}
      {error !== undefined && <p className="field-problem error draft">{error}</p>}
    </div>
  );
}

/**
 * @brief The format a bound number is written with: checked as it is typed, in
 *        the validator's own words (§8.4). Emptied, it is removed, which an
 *        empty format could only be an error for.
 */
function FormatEditor(props: EditorProps): React.JSX.Element {
  const { spec, field, commit } = props;
  const check = (draft: string): string | undefined =>
    draft === '' || field.formatted === undefined || propReference(draft) !== undefined ? undefined : textFormatProblem(spec.key, draft, field.formatted);
  return <TextEditor {...props} commit={(value) => commit(value === '' ? undefined : value)} check={check} />;
}

/** @brief An int or a time: the typed field, with ±1 steppers that each commit. */
function IntEditor(props: EditorProps): React.JSX.Element {
  const { spec, field, commit, disabled } = props;
  // Steps from the written value, else the default, else 0; an expression has no step.
  const current = field.value ?? spec.default ?? '0';
  const literal = isIntegerLiteral(current) ? Number(current) : undefined;
  const why = literal === undefined ? `${spec.key} is not a literal; edit it as text` : undefined;
  const step = (delta: number): void => {
    if (literal !== undefined) commit(String(literal + delta));
  };
  // A step the field would refuse is not offered.
  const stepRefused = (delta: number): boolean => literal === undefined || intDraftError(String(literal + delta), spec.bounds) !== undefined;
  const steppers = (
    <>
      <button type="button" className="stepper" aria-label={`${spec.key} − 1`} title={why} disabled={disabled || field.mixed || stepRefused(-1)} onClick={() => step(-1)}>
        −
      </button>
      <button type="button" className="stepper" aria-label={`${spec.key} + 1`} title={why} disabled={disabled || field.mixed || stepRefused(1)} onClick={() => step(1)}>
        +
      </button>
    </>
  );
  return <TextEditor {...props} check={(draft) => intDraftError(draft, spec.bounds)} steppers={steppers} />;
}

// --- Options ----------------------------------------------------------------

/**
 * @brief The options of an element that chooses one: a list to add to, reorder
 *        and type in. With none written on one bound to an enum subject, the
 *        subject's names, which it shows, and a way to write others.
 */
function OptionsEditor({ spec, field, commit, disabled }: EditorProps): React.JSX.Element {
  const text = field.value ?? '';
  const options = splitOptions(text);
  const names = field.choices;
  // An option's icon moves, goes and comes with it.
  const { icons } = field;
  const act = (action: OptionAction): void =>
    void commit(editOptions(text, action), icons === undefined ? {} : { [icons.key]: editIcons(icons.text, icons.type, options.length, action) });
  return (
    <div className="options-editor">
      {options.length > 0 && (
        <ol className="option-list" aria-label={spec.key}>
          {options.map((option, index) => (
            <OptionRow key={index} index={index} count={options.length} text={option} disabled={disabled} act={act} />
          ))}
        </ol>
      )}
      {options.length === 0 && names !== undefined && (
        <p className="field-reason">
          Shows the names of <code>{names.subject}</code>: {names.labels.join(', ')}.
        </p>
      )}
      <div className="field-actions">
        <button type="button" className="action" disabled={disabled} onClick={() => act({ kind: 'add' })}>
          Add option
        </button>
        {options.length === 0 && names !== undefined && (
          <button type="button" className="action" disabled={disabled} onClick={() => commit(joinOptions(names.labels))}>
            Write them differently
          </button>
        )}
      </div>
    </div>
  );
}

/** @brief One option: its text, committed on Enter or blur, and its move and remove buttons. */
function OptionRow({
  index,
  count,
  text,
  disabled,
  act,
}: {
  readonly index: number;
  readonly count: number;
  readonly text: string;
  readonly disabled: boolean;
  readonly act: (action: OptionAction) => void;
}): React.JSX.Element {
  // Undefined while not being typed in; a refused draft stays, so its reason does.
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const error = draft === undefined ? undefined : optionProblem(draft);
  const what = `option ${index + 1}`;
  const finish = (): void => {
    if (draft === undefined || error !== undefined) return;
    if (draft !== text) act({ kind: 'set', index, text: draft });
    setDraft(undefined);
  };
  return (
    <li className="field-controls">
      <input
        type="text"
        aria-label={`Option ${index + 1}`}
        aria-invalid={error !== undefined}
        value={draft ?? text}
        disabled={disabled}
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') finish();
          if (event.key === 'Escape') setDraft(undefined);
        }}
        onBlur={finish}
      />
      <span className="row-actions">
        <button type="button" aria-label={`Move ${what} up`} title="Move up" disabled={disabled || index === 0} onClick={() => act({ kind: 'move', index, by: -1 })}>
          ↑
        </button>
        <button type="button" aria-label={`Move ${what} down`} title="Move down" disabled={disabled || index === count - 1} onClick={() => act({ kind: 'move', index, by: 1 })}>
          ↓
        </button>
        <button type="button" aria-label={`Remove ${what}`} title="Remove" disabled={disabled} onClick={() => act({ kind: 'remove', index })}>
          ×
        </button>
      </span>
      {error !== undefined && <p className="field-problem error draft">{error}</p>}
    </li>
  );
}

// --- Corners ----------------------------------------------------------------

/**
 * @brief A shape's corners: a list to add to, reorder and type in. A list with
 *        a mistake in it, or none, is a text field, so it can be put right.
 */
function PointsEditor(props: EditorProps): React.JSX.Element {
  const { spec, field, commit, disabled } = props;
  const text = field.value ?? '';
  // The list as last committed: the panel shows a commit only after the next
  // run, and an action before then must build on it, not undo it.
  const latest = useRef({ shown: text, text });
  if (latest.current.shown !== text) latest.current = { shown: text, text };
  const corners = field.mixed ? undefined : cornersOf(text);
  if (corners === undefined) return <TextEditor {...props} check={(draft) => (draft === '' ? undefined : pointsProblem(draft))} />;
  const act = (action: CornerAction): void => {
    const after = editCorners(latest.current.text, action);
    if (after !== latest.current.text && commit(after)) latest.current.text = after;
  };
  return (
    <ol className="option-list corner-list" aria-label={spec.key}>
      {corners.map((corner, index) => (
        <CornerRow key={index} index={index} count={corners.length} corner={corner} disabled={disabled} act={act} />
      ))}
    </ol>
  );
}

/** @brief One corner: its x and y, and its add, move and remove buttons. */
function CornerRow({
  index,
  count,
  corner,
  disabled,
  act,
}: {
  readonly index: number;
  readonly count: number;
  readonly corner: Corner;
  readonly disabled: boolean;
  readonly act: (action: CornerAction) => void;
}): React.JSX.Element {
  const what = `corner ${index + 1}`;
  const fewest = count <= MIN_CORNERS;
  const most = count >= MAX_CORNERS;
  const set = (part: 'x' | 'y', value: number): void => act({ kind: 'set', index, corner: { ...corner, [part]: value } });
  return (
    <li className="field-controls">
      <CornerNumber label={`Corner ${index + 1} x`} value={corner.x} disabled={disabled} commit={(value) => set('x', value)} />
      <CornerNumber label={`Corner ${index + 1} y`} value={corner.y} disabled={disabled} commit={(value) => set('y', value)} />
      <span className="row-actions">
        <button type="button" aria-label={`Add a corner after ${what}`} title={most ? `At most ${MAX_CORNERS} corners` : 'Add a corner after this one'} disabled={disabled || most} onClick={() => act({ kind: 'add', after: index })}>
          +
        </button>
        <button type="button" aria-label={`Move ${what} up`} title="Move up" disabled={disabled || index === 0} onClick={() => act({ kind: 'move', index, by: -1 })}>
          ↑
        </button>
        <button type="button" aria-label={`Move ${what} down`} title="Move down" disabled={disabled || index === count - 1} onClick={() => act({ kind: 'move', index, by: 1 })}>
          ↓
        </button>
        <button type="button" aria-label={`Remove ${what}`} title={fewest ? `At least ${MIN_CORNERS} corners` : 'Remove'} disabled={disabled || fewest} onClick={() => act({ kind: 'remove', index })}>
          ×
        </button>
      </span>
    </li>
  );
}

/** @brief One coordinate: a whole number, committed on Enter or blur, and stepped by the up and down arrows. */
function CornerNumber({ label, value, disabled, commit }: { readonly label: string; readonly value: number; readonly disabled: boolean; readonly commit: (value: number) => void }): React.JSX.Element {
  // Undefined while not being typed in; a refused draft stays, marked, until it is put right.
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const refused = (text: string): boolean => !isIntegerLiteral(text) || Math.abs(Number(text)) > CORNER_LIMIT;
  const invalid = draft !== undefined && refused(draft);
  const finish = (): void => {
    if (draft === undefined || invalid) return;
    if (Number(draft) !== value) commit(Number(draft));
    setDraft(undefined);
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      aria-invalid={invalid}
      title={invalid ? 'A whole number of pixels' : `${label}, in pixels from the shape's own x and y`}
      value={draft ?? String(value)}
      disabled={disabled}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish();
        if (event.key === 'Escape') setDraft(undefined);
        const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
        if (step === 0 || invalid) return;
        event.preventDefault();
        const next = Number(draft ?? value) + step;
        if (refused(String(next))) return;
        commit(next);
        setDraft(undefined);
      }}
      onBlur={finish}
    />
  );
}

// --- Choices ----------------------------------------------------------------

/** What a control shows for a field, and the hover text saying where an unwritten value comes from. */
interface EffectiveValue {
  /** The value; undefined when the selected elements disagree, or nothing gives one. */
  readonly value: string | undefined;
  /** The selected elements disagree, in what they write or in what their styles set. */
  readonly mixed: boolean;
  readonly title: string | undefined;
}

// effectiveValue
// The value an element is drawn with: its own, else its style's (§10), else
// the manifest's default. The control dims either of the last two, because
// nothing is written; a click on it still writes.
function effectiveValue(field: FieldState, spec: FieldSpec): EffectiveValue {
  if (field.mixed || field.inherited === 'mixed') return { value: undefined, mixed: true, title: undefined };
  const style = field.inherited;
  return { value: field.value ?? style?.value ?? spec.default, mixed: false, title: style === undefined ? undefined : `From style ${style.style}` };
}

/** @brief A bool: a toggle that commits the other value. */
function BoolEditor({ spec, field, commit, disabled }: EditorProps): React.JSX.Element {
  const effective = effectiveValue(field, spec);
  const value = effective.value ?? 'false';
  const on = value === 'true';
  const known = BOOLEAN_VALUES.includes(value);
  return (
    <div className="field-controls">
      <button
        type="button"
        role="switch"
        aria-label={spec.key}
        aria-checked={effective.mixed ? 'mixed' : on}
        title={effective.title}
        className={`toggle${field.written ? '' : ' default'}`}
        disabled={disabled}
        onClick={() => commit(on ? 'false' : 'true')}
      />
      <span className={`field-value${field.written ? '' : ' default'}`}>{effective.mixed ? 'mixed' : known ? value : field.prop !== undefined ? `from prop ${field.prop}` : `${value} (written)`}</span>
    </div>
  );
}

/** @brief Up to three options, side by side; a click commits one. */
function SegmentedEditor({ spec, field, commit, disabled, choices }: EditorProps & { readonly choices: readonly string[] }): React.JSX.Element {
  const { value, title } = effectiveValue(field, spec);
  return (
    <div className="field-controls">
      <div className={`segmented${field.written ? '' : ' default'}`} role="group" aria-label={spec.key} title={title}>
        {choices.map((choice) => (
          <button key={choice} type="button" aria-pressed={choice === value} disabled={disabled} onClick={() => commit(choice)}>
            {choice}
          </button>
        ))}
      </div>
      {value !== undefined && !choices.includes(value) && <span className="field-value">{field.prop !== undefined ? `from prop ${field.prop}` : value}</span>}
    </div>
  );
}

/** One dropdown entry. */
interface Choice {
  readonly value: string;
  readonly label: string;
}

/**
 * @brief A dropdown; choosing commits. The first entry, *not set*, resets the
 *        field; a written value that is not among the choices is kept as an
 *        entry of its own, so it is shown rather than silently replaced. An
 *        action, when given, is the last entry: choosing it runs it and
 *        changes nothing (*Declare a subject…*).
 */
function ChoiceEditor({
  spec,
  field,
  commit,
  disabled,
  choices,
  action,
}: EditorProps & { readonly choices: readonly Choice[]; readonly action?: ChoiceAction }): React.JSX.Element {
  const value = field.mixed ? MIXED : (field.value ?? '');
  let unset = spec.kind === 'binding' ? 'not bound' : 'not set';
  if (spec.default !== undefined) unset = `not set (${spec.default})`;
  // A required prop a named style supplies is not missing: its value is the style's (§10).
  if (field.fromStyle !== undefined) unset = `from style ${field.fromStyle.style} (${field.fromStyle.value})`;
  // A written value that is not a choice is kept as an entry of its own: in
  // widget context, a `$name` the field takes from one of the widget's props
  // (ui_spec §7.2), which is bound, not undeclared.
  const unlisted = field.prop !== undefined ? `from prop ${field.prop}` : `${field.value ?? ''} (not declared)`;
  const extra = field.value !== undefined && !choices.some((choice) => choice.value === field.value) ? [{ value: field.value, label: unlisted }] : [];
  return (
    <div className="field-controls">
      <select
        aria-label={spec.key}
        className={field.written ? '' : 'default'}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const chosen = event.target.value;
          // The action is not a value: choosing it runs it, and the field keeps its own.
          if (chosen === ACTION) action?.run();
          else if (chosen !== MIXED) commit(chosen === '' ? undefined : chosen);
        }}
      >
        {field.mixed && <option value={MIXED}>mixed</option>}
        <option value="">{unset}</option>
        {[...choices, ...extra].map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
        {action !== undefined && <option value={ACTION}>{action.label}</option>}
      </select>
    </div>
  );
}

/** The dropdown value standing for a mixed selection; no name can contain a newline. */
const MIXED = '\n(mixed)';

/** The dropdown value standing for its trailing action; no name can contain a newline. */
const ACTION = '\n(action)';

/** A dropdown's last entry that does something rather than choose a value. */
interface ChoiceAction {
  readonly label: string;
  readonly run: () => void;
}

/**
 * @brief A font: the project's fonts, each with its pixel height where known,
 *        then "Browse fonts…", which opens the Fonts view to choose any font
 *        and returns the choice to this field (ui_spec §6.4).
 */
function FontEditor(props: EditorProps & { readonly options: Observable<PanelOptions> }): React.JSX.Element {
  const { fonts } = useObservable(props.options);
  const workspace = useWorkspace();
  const browse = (): void => {
    const names = workspace.selection.current.get().names;
    workspace.fontBrowse.set({
      target: `${names.length === 1 ? names[0] : `${names.length} elements`}.${props.spec.key}`,
      current: props.field.value,
      fixedWidth: props.spec.fixedWidth === true,
      choose: (name) => void props.commit(name),
    });
  };
  return (
    <div className="font-editor">
      <ChoiceEditor {...props} choices={fonts.map((font) => ({ value: font.name, label: font.height === undefined ? font.name : `${font.name} · ${font.height} px` }))} />
      <button type="button" className="action browse-fonts" disabled={props.disabled} onClick={browse}>
        Browse fonts…
      </button>
    </div>
  );
}

/** The entry that opens the declaration (ui_flows §3.3). */
const DECLARE_LABEL = 'Declare a subject…';

/**
 * @brief A binding: the subjects of a type it accepts (§8.4), then *Declare a
 *        subject…*. With no compatible subject the control is that entry
 *        alone, saying why, never an empty dropdown (ui_flows §3.7).
 */
function SubjectEditor(props: EditorProps & { readonly options: Observable<PanelOptions> }): React.JSX.Element {
  const { subjects } = useObservable(props.options);
  const [declaring, setDeclaring] = useState(false);
  const accepted = props.spec.subjectTypes;
  const compatible = subjects.filter((subject) => accepted.length === 0 || accepted.includes(subject.type));
  const types = declarableTypes(accepted);
  const canDeclare = !props.disabled && types.length > 0;
  const open = (): void => setDeclaring(true);
  // Nothing to choose and nothing chosen: the declaration is the control.
  const alone = compatible.length === 0 && props.field.value === undefined && !props.field.mixed;
  return (
    <div className="subject-editor">
      {alone ? (
        <div className="field-controls">
          <button type="button" className="action declare-subject" aria-label={`${props.spec.key}: ${DECLARE_LABEL}`} disabled={!canDeclare || declaring} onClick={open}>
            {DECLARE_LABEL}
          </button>
        </div>
      ) : (
        <ChoiceEditor
          {...props}
          choices={compatible.map((subject) => ({ value: subject.name, label: `${subject.name} · ${subject.type}` }))}
          {...(canDeclare ? { action: { label: DECLARE_LABEL, run: open } } : {})}
        />
      )}
      {compatible.length === 0 && subjects.length > 0 && (
        <p className="field-reason subject-none-compatible">
          {subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'} declared, none of type {accepted.join(' or ')}.
        </p>
      )}
      {declaring && <DeclareSubjectForm spec={props.spec} types={types} commit={props.commit} close={() => setDeclaring(false)} />}
    </div>
  );
}

/**
 * @brief *Declare a subject…*, inline beneath the binding ([FD-5]): a name
 *        suggested from the element and the field, the type when the binding
 *        takes more than one, and a string's `max_len` with its RAM cost.
 *        Refused as typed, before anything is written. Declaring is two
 *        edits in two documents — the subject in globals.xml, created if
 *        missing, then the binding — each undone in its own (ui_spec §14).
 */
function DeclareSubjectForm({
  spec,
  types,
  commit,
  close,
}: {
  readonly spec: FieldSpec;
  readonly types: readonly string[];
  readonly commit: CommitField;
  readonly close: () => void;
}): React.JSX.Element {
  const workspace = useWorkspace();
  // Read as the form renders, never subscribed: it re-renders as it is typed in.
  const taken = declaredNames(workspace.documents.textOf(GLOBALS_PATH));
  const [name, setName] = useState(() => {
    const names = workspace.selection.current.get().names;
    return suggestSubjectName(names.length === 1 ? names[0] : undefined, spec.key, taken);
  });
  const [type, setType] = useState(types[0] ?? '');
  const [maxLen, setMaxLen] = useState(MAX_STRING_LEN_DEFAULT);
  const [readingType, setReadingType] = useState(SERIES_SEED.readingType);
  const [length, setLength] = useState(SERIES_SEED.length);
  const [failed, setFailed] = useState(false);
  const check = checkDeclaration({ name, type, maxLen, readingType, length }, types, taken);
  const cost = type === 'string' ? stringCostText(maxLen) : type === 'series' ? seriesCostText(readingType, length) : undefined;

  const declare = async (): Promise<void> => {
    if (!check.ok) return;
    if (!(await declareSubject(workspace, check))) {
      setFailed(true);
      return;
    }
    commit(check.name);
    close();
  };
  return (
    <form
      className="declare-subject-form"
      aria-label="Declare a subject"
      onSubmit={(event) => {
        event.preventDefault();
        void declare();
      }}
    >
      <label>
        Name <input type="text" aria-label="Subject name" value={name} spellCheck={false} ref={focusSelected} onChange={(event) => setName(event.target.value)} />
      </label>
      {types.length === 1 ? (
        <p className="field-value declare-subject-type">
          Type <code>{type}</code>
        </p>
      ) : (
        <label>
          Type{' '}
          <select aria-label="Subject type" value={type} onChange={(event) => setType(event.target.value)}>
            {types.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      )}
      {type === 'string' && (
        <label>
          max_len <input type="text" aria-label="max_len" inputMode="numeric" value={maxLen} spellCheck={false} onChange={(event) => setMaxLen(event.target.value)} />
          {cost !== undefined && <span className="subject-cost declare-subject-cost">{cost}</span>}
        </label>
      )}
      {type === 'series' && (
        <>
          <label>
            Reading type{' '}
            <select aria-label="Reading type" value={readingType} onChange={(event) => setReadingType(event.target.value)}>
              {SERIES_READING_TYPES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label>
            Length <input type="text" aria-label="Length" inputMode="numeric" value={length} spellCheck={false} onChange={(event) => setLength(event.target.value)} />
            {cost !== undefined && <span className="subject-cost declare-subject-cost">{cost}</span>}
          </label>
        </>
      )}
      <p className="field-reason">Written to globals.xml; {type === 'series' ? 'give it sample readings there.' : 'set its initial value there.'} Each file is undone on its own.</p>
      {!check.ok && (
        <p className="field-problem error" role="alert">
          {check.reason}
        </p>
      )}
      {failed && (
        <p className="field-problem error" role="alert">
          globals.xml could not take it: see Output.
        </p>
      )}
      <div className="rename-actions">
        <button type="submit" className="action primary" disabled={!check.ok}>
          Declare
        </button>
        <button type="button" className="action" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** @brief A style: the styles in scope, the globals' and the screen's. */
function StyleEditor(props: EditorProps & { readonly options: Observable<PanelOptions> }): React.JSX.Element {
  const { styles } = useObservable(props.options);
  return <ChoiceEditor {...props} choices={styles.map((style) => ({ value: style, label: style }))} />;
}

/** @brief An image: a thumbnail per declared image, at 1:1; a click commits it. */
function ImageEditor({ spec, field, commit, disabled, options }: EditorProps & { readonly options: Observable<PanelOptions> }): React.JSX.Element {
  const { images } = useObservable(options);
  return (
    <div className="image-picker" role="group" aria-label={spec.key}>
      {images.map((image) => (
        <button key={image.name} type="button" aria-pressed={field.value === image.name} disabled={disabled} title={`${image.name}, ${image.width}×${image.height}`} onClick={() => commit(image.name)}>
          <PixelThumbnail picture={image} name={image.name} />
          <span>{image.name}</span>
        </button>
      ))}
      {images.length === 0 && <span className="field-value default">The project declares no images.</span>}
    </div>
  );
}
