/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/style-supply.ts
 * Purpose: Which of an element's properties its named styles set, and to what,
 *          so the property panel can show a required prop a style supplies as
 *          the style's rather than as missing. The validator already accepts
 *          such an element (a label whose `font` comes from its style,
 *          `suppliedByStyle` in validate-widget-props.ts); this is the same
 *          rule, read from the same tables, so the panel and `validate` cannot
 *          disagree about what is supplied.
 * Description: An element names styles by its `style` attribute and then by
 *              each `<style>` child, in that order (`namedStyles`, §10); each
 *              resolves in the scope the validator uses (`styleScope`: the
 *              globals' styles, and on a screen that screen's own, which
 *              override a global of the same name). A style's properties are
 *              `styleProperties()`'s, the one table the styles unit is emitted
 *              from. The styles layer in order, so where two set a property the
 *              later one's value is the one shown. A name that resolves to no
 *              declared style supplies nothing. Pure: no React, no Monaco.
 *
 * Exports:
 * - StyleSupply:     A property's value, and the style that sets it
 * - styleSupplies(): Each property an element's styles set
 */

import type { CstElement } from '@u8g2gl/core/cst/index.js';
import { styleProperties, type StyleDecl } from '@u8g2gl/core/schema/globals.js';

/** A property's value as a named style sets it, and which style. */
export interface StyleSupply {
  /** The style's name, as the element names it. */
  readonly style: string;
  /** The value the style declares, as the styles unit would apply it. */
  readonly value: string;
}

/**
 * @brief Each property the element's named styles set, by attribute.
 *
 * @param element The element as written in the current text.
 * @param scope   The styles it can name, by name: the globals', then the
 *                screen's own over them (none in a widget's `<view>`).
 * @return The value each property takes from a style, the last style that sets
 *         it winning; empty when it names no declared style.
 */
export function styleSupplies(element: CstElement, scope: ReadonlyMap<string, StyleDecl>): Map<string, StyleSupply> {
  // --- Step 1: The styles it names, in the order they layer (§10) ---
  const named: string[] = [];
  const attribute = element.attributes.find((candidate) => candidate.name === 'style')?.value;
  if (attribute !== undefined && attribute !== '') named.push(attribute);
  for (const child of element.children) {
    if (child.kind !== 'element' || child.name !== 'style') continue;
    const name = child.attributes.find((candidate) => candidate.name === 'name')?.value;
    if (name !== undefined && name !== '') named.push(name);
  }

  // --- Step 2: Each declared style's properties, a later style over an earlier ---
  const supplies = new Map<string, StyleSupply>();
  for (const style of named) {
    const declaration = scope.get(style);
    if (declaration === undefined) continue;
    for (const property of styleProperties(declaration)) {
      supplies.set(property.attribute, { style, value: String(property.value) });
    }
  }
  return supplies;
}
