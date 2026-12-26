/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/styles.ts
 * Purpose: The styles unit — every `u8g2gl_style` the firmware holds (§10,
 *          §13.4), each a constant the compiler builds, so all of them are in
 *          flash and none costs RAM or start-up code.
 * Description: One constant per declared `<style>`, then the `ui_looks[]`
 *              table: the styles `looks.ts` worked out for elements that no
 *              declared style fits exactly. Each is built with the runtime's
 *              `with_<property>()` calls, never a brace initialiser: the calls
 *              record which properties were set, without which a style laid over
 *              an element would change nothing.
 *
 *              A constant nothing points at is dropped by the linker, and with
 *              it any font only it names. So a `<style>` no element uses is
 *              still emitted, for C++ to apply, and costs nothing until it is.
 *
 *              A screen-local style of the same name as a global one overrides
 *              it (one `ui_style_<name>`), which is how `mangle.ts` keys it and
 *              how the capacities count it. This module emits the list
 *              `Capacities.styleNames` holds, in the same order.
 *
 * Exports:
 * - STYLES_UNIT:          The unit's file name
 * - styleIdentifiers():   The distinct styles emitted, in order
 * - emitStylesUnit():     Emit `ui_styles.cpp`
 */

import type { StyleDecl } from '../../schema/globals.js';
import { styleIdentifier } from '../../resolver/index.js';
import { declaredProperties, LOOKS_TABLE, type Look, type LookProperty } from './looks.js';
import { section, type EmittedUnit, type ProjectEmitInput } from './unit.js';

/**
 * The styles unit.
 *
 * §13.7 lists one unit each for subjects, fonts and images and does not mention
 * styles; this work order requires a styles unit. The disagreement is recorded
 * rather than resolved here — a style needs a translation unit to live in
 * exactly as a subject does, and folding it into the subjects unit would put two
 * unrelated concerns in one file.
 */
export const STYLES_UNIT = 'ui_styles.cpp';

/** The longest line of a comment that lists elements. */
const COMMENT_WIDTH = 100;

// styleExpression
// A style as the compiler builds it: a default one, then one call per property.
//   properties — what it sets, in the fixed order
//   indent     — the indent of each call's line
function styleExpression(properties: readonly LookProperty[], indent: string): string {
  return ['u8g2gl_style()', ...properties.map(({ property, cpp }) => `.${property.setter.replace(/^set_/, 'with_')}(${cpp})`)].join(
    `\n${indent}`,
  );
}

// usersComment
// `[n] used by a, b, c`, wrapped, so a reviewer can see whose look changed.
//   index  — the look's place in the table
//   look   — the look
//   indent — the comment's indent
function usersComment(index: number, look: Look, indent: string): string[] {
  const lines: string[] = [];
  let line = `${indent}// [${index}]`;
  look.users.forEach((user, position) => {
    const word = ` ${user}${position < look.users.length - 1 ? ',' : ''}`;
    if (line.length + word.length > COMMENT_WIDTH && position > 0) {
      lines.push(line);
      line = `${indent}//    `;
    }
    line += word;
  });
  return [...lines, line];
}

/**
 * @brief The distinct styles the project emits, in the order
 *        {@link ProjectEmitInput.capacities} counted them.
 *
 * Driven by `capacities.styleNames` rather than by a fresh walk of globals and
 * screens, so the emitted set is by construction the set that was counted
 * ([D-21]) — there is no second list to drift.
 *
 * @param input Globals, screens and the counted capacities.
 * @return Each style's declaration (the last one to declare that name wins, as
 *         an override does) and its `ui_style_<name>` identifier.
 */
export function styleIdentifiers(
  input: Pick<ProjectEmitInput, 'globals' | 'screens' | 'capacities'>,
): readonly { readonly name: string; readonly identifier: string; readonly declaration: StyleDecl | undefined }[] {
  // A screen style overriding a global one is the same identifier, so the
  // effective declaration is the last seen under that name — globals first,
  // then each screen in load order.
  const byName = new Map<string, StyleDecl>();
  for (const style of input.globals.styles ?? []) {
    byName.set(style.name, style);
  }
  for (const screen of input.screens) {
    for (const style of screen.styles ?? []) {
      byName.set(style.name, style);
    }
  }
  return input.capacities.styleNames.map((name) => ({
    name,
    identifier: styleIdentifier(name),
    declaration: byName.get(name),
  }));
}

/**
 * @brief Emits the styles unit (§10).
 *
 * @param input Globals, screens, capacities, the project's looks and this
 *              file's stamp.
 * @return The unit. Never raises: every style name was checked by Pass 2 and
 *         every value by Pass 1.
 */
export function emitStylesUnit(input: ProjectEmitInput): EmittedUnit {
  const styles = styleIdentifiers(input);
  const table = input.looks?.table ?? [];
  const lines: string[] = [input.stamp.trimEnd(), '', '#include "ui.hpp"', ''];

  // --- Step 1: One constant per declared style ---
  lines.push(
    section('Styles'),
    '// Every style here is a constant in flash. One that nothing uses is left out of',
    '// the firmware, with any font only it names.',
  );
  if (styles.length === 0) lines.push('// The project declares no styles.');
  const byExpression = new Map<string, string>();
  for (const { name, identifier, declaration } of styles) {
    const expression = styleExpression(declaredProperties(declaration, input.manifests), '    ');
    // An element with one of two equal styles is given the first.
    const twin = byExpression.get(expression);
    if (twin === undefined) byExpression.set(expression, name);
    const unused = input.looks !== undefined && !input.looks.usedStyles.has(name);
    const why =
      twin !== undefined
        ? `: the same as ${twin}, which elements use in its place`
        : ': no element looks exactly like it, so only C++ that applies it links it';
    lines.push('', `// ${name}${unused ? why : ''}`, `constexpr u8g2gl_style ${identifier} = ${expression};`);
  }

  // --- Step 2: The looks no declared style fits exactly, once each ---
  if (table.length > 0) {
    lines.push(
      '',
      section("Elements' own combinations"),
      "// An element's named styles, its style_ overrides and its own attributes, worked",
      '// out when the project was generated. Elements that look the same share one.',
      `constexpr u8g2gl_style ${LOOKS_TABLE}[] = {`,
      ...table.flatMap((look, index) => [
        ...usersComment(index, look, '    '),
        `    ${styleExpression(look.properties, '        ')},`,
      ]),
      '};',
    );
  }
  lines.push('');
  return { content: lines.join('\n'), diagnostics: [] };
}
