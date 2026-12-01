/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/from-prop.ts
 * Purpose: The commonest thing a widget does is pass one of its props to a
 *          child: `bind_text="$title_subject"`, `font="$font"`. In widget
 *          context (ui_spec §7.2, E-4 ruling 4) every property field offers
 *          that as a third choice beside a value and a subject, *from prop*,
 *          so it is never XML-only. This module decides which props a field
 *          may take and reads a written `$name` back.
 * Description: A prop fits a field when their types agree, by the same type
 *              names the manifests declare ([UD-5], never a rule about one
 *              widget): an `int` prop for a number or a geometry field, a
 *              `subject` prop for a `bind_*`, a `font`, `image`, `style`,
 *              `string`, `bool` or `color` prop for a field of that type, and
 *              an `enum` prop whose every value the field's enum accepts.
 *              Only a whole-value reference is a prop: expansion substitutes
 *              `$name` inside a longer value only into an expression, which is
 *              the computed-value path, not this one.
 *
 * Exports:
 * - WidgetProp:        One of the widget's props, as the panel offers it
 * - propReference():   The prop a written value names as a whole, if any
 * - compatibleProps(): The props a field may take, in declaration order
 */

import type { PropDef } from '@u8g2gl/core/schema/widget-manifest.js';
import type { FieldSpec } from './panel-layout';

/** One of the widget's props, with its value in the frame drawn. */
export interface WidgetProp {
  readonly name: string;
  readonly type: PropDef['type'];
  /** An enum prop's values; empty for any other type. */
  readonly values: readonly string[];
  /** Its value in the frame on the canvas; undefined when it has none there. */
  readonly value: string | undefined;
}

/** A value that is exactly one prop reference, as expansion reads one. */
const WHOLE_REFERENCE = /^\$([A-Za-z_][A-Za-z0-9_]*)$/;

/**
 * @brief The prop a written value names as a whole: `title` for `$title`.
 *
 * @return The name, or undefined for any other value, including one that only
 *         contains a reference (`$gap * 2`).
 */
export function propReference(value: string | undefined): string | undefined {
  return value === undefined ? undefined : WHOLE_REFERENCE.exec(value)?.[1];
}

/**
 * @brief The props a field may take its value from.
 *
 * @param spec  The field.
 * @param props The widget's props, in declaration order.
 * @return Their names, in declaration order; empty when none fits.
 */
export function compatibleProps(spec: FieldSpec, props: readonly WidgetProp[]): string[] {
  return props.filter((prop) => fits(spec, prop)).map((prop) => prop.name);
}

// fits
// Whether one prop's type is one the field takes.
//   spec — the field
//   prop — the prop
function fits(spec: FieldSpec, prop: WidgetProp): boolean {
  if (prop.type !== spec.type) return false;
  if (prop.type !== 'enum') return true;
  return prop.values.length > 0 && prop.values.every((value) => spec.options.includes(value));
}
