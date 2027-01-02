/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/field-state.ts
 * Purpose: What one property field shows right now: the value written, or the
 *          default greyed; *mixed* across a multi-selection; the diagnostics at
 *          that attribute; and, when the field must not be edited, why. The
 *          panel teaches by saying why (ui_spec §9.2), so a disabled field
 *          always carries its reason. Kept apart from the layout because it
 *          changes on every edit while the layout almost never does: a drag
 *          changes one field's state and nothing else (EDITOR-DESIGN §3.3).
 * Description: `fieldState()` applies, in order of precedence:
 *              - text that is not well-formed: nothing is editable (§3.8);
 *              - `bind_<prop>` written: `<prop>` is live data (ui_spec §9.2);
 *              - `right` written disables `x`, `bottom` disables `y` (§7.2
 *                forbids over-constraint);
 *              - several elements: geometry shows their bounding box,
 *                read-only (§9.4).
 *              A geometry value written as an expression or constant offers
 *              **Detach**, the literal the scene computed for it (EDITOR-DESIGN
 *              §3.5). In widget context a field also says which of the
 *              widget's props it may take its value from, and which one a
 *              written `$name` names, with that prop's value in the frame
 *              (`from-prop.ts`). A required prop the element's named style sets
 *              is not missing: the field carries the style and the value it
 *              supplies (`style-supply.ts`), so the panel shows the value as
 *              the style's, and a Reset of the element's own attribute leaves
 *              it supplied, as `validate` accepts (§10). Any unwritten prop a
 *              style sets carries that value (`inherited`), for the controls
 *              that would otherwise show the manifest's default as if it were
 *              drawn. A binding's format is offered only while every element
 *              shown binds a number (§8.4). These are generic
 *              rules over attribute names that every element shares, never a
 *              rule about one widget ([UD-5]).
 *              `sameFieldState()` is the equality the field's observable uses,
 *              so an unchanged field is never re-rendered.
 *
 * Exports:
 * - FieldState:        What a field shows
 * - FieldChoices:      What an element chooses from
 * - FieldContext:      What the rules need beyond the elements
 * - DETACHABLE:        The geometry props Detach applies to
 * - fieldState():      A field's state for the selected elements
 * - sameFieldState():  Whether two states would render the same
 * - isIntegerLiteral(): Whether a written value is a plain integer
 * - intDraftError():   Why an int field's draft would be refused, as typed
 */

import { INT32_MAX, INT32_MIN } from '@u8g2gl/core/resolver/expression.js';
import { boundEnum, joinOptions, splitOptions } from '@u8g2gl/core/schema/choice-options.js';
import type { SubjectDecl } from '@u8g2gl/core/schema/globals.js';
import type { FormattedSubject } from '@u8g2gl/core/schema/text-format.js';
import { conditionHolds, propConditionOf, type ChoiceDef } from '@u8g2gl/core/schema/widget-manifest.js';
import type { ElementFacts, FieldProblem } from './element-facts';
import type { FieldSpec } from './panel-layout';
import type { Rect } from '../pipeline/live-pipeline';
import { compatibleProps, propReference, type WidgetProp } from './from-prop';
import type { StyleSupply } from './style-supply';

/** What a field shows. */
export interface FieldState {
  /** The value written on every selected element alike; undefined if none writes it, or if mixed. */
  readonly value: string | undefined;
  /** The selected elements disagree: some differ, or some write it and some do not. */
  readonly mixed: boolean;
  /** At least one selected element writes the attribute, so it can be reset. */
  readonly written: boolean;
  /** Diagnostics at this attribute, on any selected element. */
  readonly problems: readonly FieldProblem[];
  /** Why the field cannot be edited, or undefined when it can. */
  readonly disabled: string | undefined;
  /** The literal Detach would write, when the value is an expression or constant. */
  readonly detach: string | undefined;
  /**
   * The attribute *Edit in XML* reveals, when the panel cannot or should not
   * edit this field itself: the binding or anchor that disables it, or the
   * field's own expression. Undefined when the field edits normally.
   */
  readonly reveal: string | undefined;
  /** A read-only value shown instead of the written one (a multi-selection's bounding box). */
  readonly shown: string | undefined;
  /**
   * In widget context, the props the field may take its value from, in
   * declaration order; undefined outside widget context, where there is no
   * prop to take.
   */
  readonly propChoices?: readonly string[] | undefined;
  /** The prop the value names as a whole (`$name`), in widget context. */
  readonly prop?: string | undefined;
  /** That prop's value in the frame on the canvas, previewed beside it. */
  readonly propValue?: string | undefined;
  /**
   * For a required prop, the named style that supplies it on every selected
   * element, and its value, so the field is not shown as missing (§10);
   * undefined when a style does not, or the elements' styles disagree.
   */
  readonly fromStyle?: StyleSupply | undefined;
  /**
   * What the elements' named styles set an unwritten prop to, required or not,
   * so a control can show the value the element is drawn with rather than the
   * manifest's default; `'mixed'` when the elements' styles give different
   * values, or only some give one. Undefined when no style sets it, or when
   * any element writes its own.
   */
  readonly inherited?: StyleSupply | 'mixed' | undefined;
  /**
   * On the props of an element that chooses one of several things
   * (`FieldSpec.choice`), what there is to choose from, in order: the enum
   * subject's names, or the options written. Undefined when nothing says, or
   * the selected elements differ.
   */
  readonly choices?: FieldChoices | undefined;
  /** On the options of an element that has an icon for each: the attribute that holds them, its type and its text. */
  readonly icons?: { readonly key: string; readonly type: FieldSpec['type']; readonly text: string } | undefined;
  /** The font the field's characters are drawn in (`FieldSpec.drawnIn`), when written alike on every element. */
  readonly drawnIn?: string | undefined;
  /**
   * No selected element does anything with the prop, because another prop is
   * not what it needs (`FieldSpec.usedWhen`): not offered, unless written.
   */
  readonly unused?: true;
  /** On a binding's format (`FieldSpec.formats`), the subject it writes, for the check as it is typed. */
  readonly formatted?: FormattedSubject | undefined;
  /** The text may have line breaks: every selected element draws more than one line, or one is written already. */
  readonly multiline?: true | undefined;
}

/** What an element chooses from, as its fields offer it. */
export interface FieldChoices {
  /** Each choice as it is drawn, in order. */
  readonly labels: readonly string[];
  /** The enum subject the labels are the names of; undefined for written options. */
  readonly subject: string | undefined;
}

/** What the rules need beyond the elements themselves. */
export interface FieldContext {
  /** False while the document is not well-formed: no edit may be computed from it. */
  readonly wellFormed: boolean;
  /** The bounding box of the selected elements as drawn, for a multi-selection's geometry. */
  readonly box: Rect | undefined;
  /** In widget context, the widget's props with their values in the frame; undefined on a screen. */
  readonly props?: readonly WidgetProp[] | undefined;
  /** What each selected element's named styles set, by element name then attribute (`style-supply.ts`). */
  readonly supplies?: ReadonlyMap<string, ReadonlyMap<string, StyleSupply>> | undefined;
  /** The project's subjects, for the names of an enum one. */
  readonly subjects?: readonly SubjectDecl[] | undefined;
}

/** The geometry props whose computed literal Detach can write (EDITOR-DESIGN §3.5). */
export const DETACHABLE: readonly (keyof Rect)[] = ['x', 'y', 'width', 'height'];

/** The anchors that take over an axis (§7.2), by the prop they disable. */
const ANCHORS: Readonly<Record<string, string>> = { x: 'right', y: 'bottom' };

/** @brief Whether a written value is a plain integer literal, `-?[0-9]+`. */
export function isIntegerLiteral(value: string): boolean {
  return /^\s*-?[0-9]+\s*$/.test(value);
}

/**
 * @brief Why an `int` draft would be refused, as typed (ui_spec §9.2's live
 *        validation); undefined when it is acceptable.
 *
 * An integer within `int32_t`, or an expression over integers and
 * `#constants` (§7.2), which the validator evaluates once committed. An
 * integer outside the field's own bounds is refused too.
 *
 * @param draft  The text typed.
 * @param bounds The field's inclusive bounds (`FieldSpec.bounds`).
 */
export function intDraftError(draft: string, bounds: NonNullable<FieldSpec['bounds']> = {}): string | undefined {
  const text = draft.trim();
  if (/^-?[0-9]+$/.test(text)) {
    const value = Number(text);
    const { min, max } = bounds;
    if (min !== undefined && value < min) return max === undefined ? `At least ${min}.` : `From ${min} to ${max}.`;
    if (max !== undefined && value > max) return min === undefined ? `At most ${max}.` : `From ${min} to ${max}.`;
    if (max !== undefined && min !== undefined) return undefined;
    return value >= INT32_MIN && value <= INT32_MAX ? undefined : 'Outside int32_t, which an int property is.';
  }
  if (/^[#$A-Za-z0-9_+\-*/()\s]+$/.test(text) && /[#$]/.test(text)) return undefined;
  return 'An int is an integer, or an expression of integers and #constants such as #margin + 4.';
}

// isImageName
// Whether an image prop names an image, rather than a widget's own prop
// (`$icon`), whose image each instance chooses.
function isImageName(value: string | undefined): boolean {
  return value !== undefined && value !== '' && propReference(value) === undefined;
}

/**
 * @brief The state of one field for the selected elements.
 *
 * @param spec     The field, from the layout.
 * @param elements The selected elements' facts; at least one.
 * @param context  Well-formedness and the selection's bounding box.
 */
export function fieldState(spec: FieldSpec, elements: readonly ElementFacts[], context: FieldContext): FieldState {
  // --- Step 1: The value: common, mixed, or unwritten ---
  const values = elements.map((element) => element.attributes.get(spec.key));
  const first = values[0];
  const mixed = values.some((value) => value !== first);
  const written = values.some((value) => value !== undefined);
  const problems = uniqueProblems(elements.flatMap((element) => element.problems.get(spec.key) ?? []));

  // --- Step 2: Why it cannot be edited, most fundamental first ---
  const geometry = (DETACHABLE as readonly string[]).includes(spec.key);
  const several = elements.length > 1;
  const box = context.box;
  let disabled: string | undefined;
  let shown: string | undefined;
  let reveal: string | undefined;
  // One of several choices keeps its value while bound: it is what a press writes.
  const isOwnValue = spec.choice !== undefined && spec.choice.options === undefined;
  const subject = spec.kind === 'prop' && !isOwnValue ? boundBy(spec.key, elements) : undefined;
  const anchor = ANCHORS[spec.key];
  const anchorValue = anchoredBy(spec.key, elements);
  const clash = written ? undefined : spec.excludes?.find((other) => elements.some((element) => element.attributes.has(other)));
  if (!context.wellFormed) {
    disabled = 'The XML is not well-formed, so no edit can be placed in it; the panel edits again once it parses.';
  } else if (subject !== undefined) {
    disabled = `${spec.key} is bound to '${subject}' by bind_${spec.key}: the subject's value replaces it, so edit the binding or the sample data instead.`;
    reveal = `bind_${spec.key}`;
  } else if (anchor !== undefined && anchorValue !== undefined) {
    disabled = `${spec.key} is set by ${anchor}="${anchorValue}": the element is anchored to its container's ${anchor} edge, and setting both would position it twice.`;
    reveal = anchor;
  } else if (spec.sizedBy !== undefined && !several && isImageName(elements[0]?.attributes.get(spec.sizedBy))) {
    disabled = `An image is drawn at its own size: choosing the image in ${spec.sizedBy} sets ${spec.key}.`;
    reveal = spec.key;
  } else if (clash !== undefined) {
    disabled = `${clash} is written, and only one of the two can be drawn: remove ${clash} to use ${spec.key}.`;
    reveal = clash;
  } else if (several && geometry) {
    disabled = `The bounding box of ${elements.length} elements, read-only here: move or align them on the canvas.`;
    shown = box === undefined ? undefined : String(box[spec.key as keyof Rect]);
  }

  // --- Step 3: Detach, for one element's geometry written as an expression ---
  // Only when nothing disabled it: a bound value is live data, not a
  // computation, so it offers Edit in XML and never Detach (EDITOR-DESIGN §3.5).
  let detach: string | undefined;
  const placed = elements[0]?.placed;
  if (!several && geometry && disabled === undefined && first !== undefined && !isIntegerLiteral(first) && placed !== undefined) {
    detach = String(placed[spec.key as keyof Rect]);
    reveal = spec.key;
  }
  // A multi-selection has no single attribute to reveal.
  if (several) reveal = undefined;

  // --- Step 4: In widget context, the props it may take, and the one it names ---
  const props = context.props;
  const prop = props === undefined || mixed ? undefined : propReference(first);
  const fromProp =
    props === undefined
      ? {}
      : {
          propChoices: compatibleProps(spec, props),
          prop,
          propValue: prop === undefined ? undefined : props.find((candidate) => candidate.name === prop)?.value,
        };

  // --- Step 5: A required prop a named style supplies, alike on every element ---
  const fromStyle = spec.required && spec.kind === 'prop' ? suppliedAlike(spec.key, elements, context.supplies) : undefined;

  // --- Step 6: What an unwritten prop takes from the styles ---
  const inherited = !written && spec.kind === 'prop' ? inheritedValue(spec.key, elements, context.supplies) : undefined;

  // --- Step 7: What an element that chooses has to choose from ---
  const choices = spec.choice === undefined ? undefined : choicesFor(spec, spec.choice, elements, context.subjects ?? []);
  const alike = (name: string): string | undefined => {
    const text = elements[0]?.attributes.get(name);
    return elements.every((element) => element.attributes.get(name) === text) ? text : undefined;
  };
  const icons = [...(spec.iconTypes ?? [])].flatMap(([key, type]) => {
    const text = alike(key) ?? '';
    return text === '' || propReference(text) !== undefined ? [] : [{ key, type, text }];
  })[0];
  const drawnIn = spec.drawnIn === undefined ? undefined : alike(spec.drawnIn);

  // --- Step 8: Whether any of them does something with it ---
  const { usedWhen } = spec;
  const usedBy = (element: ElementFacts): boolean => {
    if (usedWhen === undefined) return true;
    const wanted = propConditionOf(usedWhen)?.prop ?? '';
    return element.attributes.has(wanted) ? conditionHolds(usedWhen, (name) => element.attributes.get(name), []) : spec.usedByDefault === true;
  };
  // A format is offered only when every element shows a number: writing one
  // beside a string subject, or no binding, is an error.
  const formatted = spec.formats === undefined ? undefined : elements.map((element) => formattedSubject(element.attributes.get(spec.formats ?? ''), context));
  const unused = formatted === undefined ? !elements.some(usedBy) : formatted.includes(undefined);

  // --- Step 9: Whether the text takes line breaks ---
  // A one-line field would drop the breaks of a text that has some.
  const lines = spec.multiline;
  const multiline = first?.includes('\n') === true || (lines !== undefined && elements.every((element) => element.attributes.get(lines.when) === lines.value));

  return {
    value: mixed ? undefined : first,
    mixed,
    written,
    problems,
    disabled,
    detach,
    shown,
    reveal,
    ...fromProp,
    ...(fromStyle === undefined ? {} : { fromStyle }),
    ...(inherited === undefined ? {} : { inherited }),
    ...(choices === undefined ? {} : { choices }),
    ...(icons === undefined ? {} : { icons }),
    ...(drawnIn === undefined ? {} : { drawnIn }),
    ...(unused ? { unused: true as const } : {}),
    ...(formatted?.[0] === undefined ? {} : { formatted: formatted[0] }),
    ...(multiline ? { multiline: true as const } : {}),
  };
}

/**
 * @brief Whether two states would render identically, so the field's
 *        observable stays silent and the field does not re-render.
 */
export function sameFieldState(a: FieldState, b: FieldState): boolean {
  return (
    a.value === b.value &&
    a.mixed === b.mixed &&
    a.written === b.written &&
    a.disabled === b.disabled &&
    a.detach === b.detach &&
    a.reveal === b.reveal &&
    a.shown === b.shown &&
    a.unused === b.unused &&
    a.prop === b.prop &&
    a.propValue === b.propValue &&
    a.fromStyle?.style === b.fromStyle?.style &&
    a.fromStyle?.value === b.fromStyle?.value &&
    sameInherited(a.inherited, b.inherited) &&
    a.multiline === b.multiline &&
    a.formatted?.name === b.formatted?.name &&
    a.formatted?.type === b.formatted?.type &&
    a.choices?.subject === b.choices?.subject &&
    a.icons?.key === b.icons?.key &&
    a.icons?.text === b.icons?.text &&
    a.drawnIn === b.drawnIn &&
    joinOptions(a.choices?.labels ?? []) === joinOptions(b.choices?.labels ?? []) &&
    (a.propChoices ?? []).join(',') === (b.propChoices ?? []).join(',') &&
    (a.propChoices === undefined) === (b.propChoices === undefined) &&
    a.problems.length === b.problems.length &&
    a.problems.every((p, i) => p.message === b.problems[i]?.message && p.severity === b.problems[i]?.severity)
  );
}

// formattedSubject
// The subject a binding's format writes, or undefined when the binding takes
// none: it is not written, or its subject is a string, which is drawn as it is.
// One bound through a widget's own prop takes one unless the prop's value in
// the frame is a string subject.
//   bound   — the binding's value
//   context — the project's subjects, and the widget's props
function formattedSubject(bound: string | undefined, context: FieldContext): FormattedSubject | undefined {
  if (bound === undefined || bound === '') return undefined;
  const prop = propReference(bound);
  const name = (prop === undefined ? undefined : context.props?.find((candidate) => candidate.name === prop)?.value) ?? bound;
  const type = context.subjects?.find((subject) => subject.name === name)?.type ?? 'int';
  return type === 'string' ? undefined : { name, type };
}

// choicesFor
// What the selected elements choose from, when it is the same for all: on the
// options' own field the enum's names alone, which stand in for options not
// written; on the value's, the options written, else those names.
//   spec     — the options' field or the value's
//   choice   — the elements' `<choice>`
//   elements — the selected elements
//   subjects — the project's subjects
function choicesFor(spec: FieldSpec, choice: ChoiceDef, elements: readonly ElementFacts[], subjects: readonly SubjectDecl[]): FieldChoices | undefined {
  const each = elements.map((element): FieldChoices | undefined => {
    const written = choice.options === undefined || spec.key === choice.options ? undefined : element.attributes.get(choice.options);
    // A widget's own prop holds options no one element knows.
    if (written !== undefined && written !== '') return propReference(written) === undefined ? { labels: splitOptions(written), subject: undefined } : undefined;
    const subject = boundEnum(choice, Object.fromEntries(element.attributes), subjects);
    return subject === undefined ? undefined : { labels: subject.values, subject: subject.name };
  });
  const [first] = each;
  const same = each.every((one) => one?.subject === first?.subject && joinOptions(one?.labels ?? []) === joinOptions(first?.labels ?? []));
  return same ? first : undefined;
}

// suppliedAlike
// The style supply of `prop` shared by every selected element: the same style
// and value on each, or undefined when any element's styles do not set it.
//   prop     — the attribute
//   elements — the selected elements
//   supplies — each element's style supplies, by name
function suppliedAlike(
  prop: string,
  elements: readonly ElementFacts[],
  supplies: ReadonlyMap<string, ReadonlyMap<string, StyleSupply>> | undefined,
): StyleSupply | undefined {
  if (supplies === undefined) return undefined;
  const each = elements.map((element) => supplies.get(element.name)?.get(prop));
  const [first] = each;
  if (first === undefined) return undefined;
  return each.every((supply) => supply?.style === first.style && supply.value === first.value) ? first : undefined;
}

// inheritedValue
// The value the styles give an unwritten `prop`: the first element's supply
// when every element's styles give that value, `'mixed'` when they disagree or
// only some give one, undefined when none does.
//   prop     — the attribute
//   elements — the selected elements
//   supplies — each element's style supplies, by name
function inheritedValue(
  prop: string,
  elements: readonly ElementFacts[],
  supplies: ReadonlyMap<string, ReadonlyMap<string, StyleSupply>> | undefined,
): StyleSupply | 'mixed' | undefined {
  const each = elements.map((element) => supplies?.get(element.name)?.get(prop));
  const [first] = each;
  if (each.every((supply) => supply?.value === first?.value)) return first;
  return 'mixed';
}

// sameInherited
// Whether two inherited values would be shown alike.
function sameInherited(a: FieldState['inherited'], b: FieldState['inherited']): boolean {
  if (a === undefined || b === undefined || a === 'mixed' || b === 'mixed') return a === b;
  return a.style === b.style && a.value === b.value;
}

// boundBy
// The subject a `bind_<prop>` names on any selected element, if one does.
function boundBy(prop: string, elements: readonly ElementFacts[]): string | undefined {
  for (const element of elements) {
    const subject = element.attributes.get(`bind_${prop}`);
    if (subject !== undefined) return subject;
  }
  return undefined;
}

// anchoredBy
// The value of the anchor that takes over `prop`'s axis, on any selected element.
function anchoredBy(prop: string, elements: readonly ElementFacts[]): string | undefined {
  const anchor = ANCHORS[prop];
  if (anchor === undefined) return undefined;
  for (const element of elements) {
    const value = element.attributes.get(anchor);
    if (value !== undefined) return value;
  }
  return undefined;
}

// uniqueProblems
// One entry per distinct message, in first-seen order.
function uniqueProblems(problems: readonly FieldProblem[]): FieldProblem[] {
  const seen = new Set<string>();
  const unique: FieldProblem[] = [];
  for (const problem of problems) {
    if (seen.has(problem.message)) continue;
    seen.add(problem.message);
    unique.push(problem);
  }
  return unique;
}
