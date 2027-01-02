/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/inert-attributes.ts
 * Purpose: The attributes an element takes but does nothing with, the conditions
 *          that its own `hidden` or `disabled` makes pointless, and the pairs
 *          of which only one could be drawn (Pass 4, validate-widget-props.ts).
 *          Said before 1.0 so that a later minor version may give an inert
 *          attribute an effect without moving a design that carries one.
 * Description: Which attributes those are is the manifest's to say, never a tag
 *              list ([D-17]): `unused` on `<api>` for a property the element's
 *              drawing never reads, a `<variant>`'s props for one that only
 *              another of its classes has, and `excludes` on a `<prop>` for a
 *              pair. A named style is not judged: one style serves many
 *              elements, and each takes from it what it uses.
 *
 * Exports:
 * - inertAttributes():     A warning for each written attribute with no effect
 * - inertConditions():     A warning for each condition with no effect
 * - exclusiveAttributes(): An error for each pair written together
 */

import type { EffectiveManifest, ManifestRegistry } from '../manifest/manifest-registry.js';
import { unusedPropsOf, variantSourceOf } from '../manifest/class-variant.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { isStyleAttribute } from '../schema/globals.js';
import { conditionHolds, propConditionOf } from '../schema/widget-manifest.js';
import { flagAlwaysSet, type WidgetNode } from '../schema/widget-node.js';

// located
// A diagnostic at one attribute's name.
//   code      — its code
//   severity  — an error or a warning
//   message   — what it says
//   node      — the element
//   attribute — the attribute, also the offending text
function located(
  code: string,
  severity: Diagnostic['severity'],
  message: string,
  node: WidgetNode,
  attribute: string,
): Diagnostic {
  const loc = node.attributeNameLocs?.[attribute] ?? node.loc;
  return {
    code,
    severity,
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    offendingText: attribute,
  };
}

// describe
// The element for a message: its tag, and its name when it has one.
function describe(node: WidgetNode): string {
  const name = node.attributes.name;
  return typeof name === 'string' && name !== '' ? `<${node.tag}> '${name}'` : `<${node.tag}>`;
}

/**
 * @brief A warning for each attribute written on an element that does nothing
 *        there, a `style_*` override of one included.
 *
 * @param node      The element as written.
 * @param manifest  Its effective manifest.
 * @param manifests The registry.
 * @return The warnings, in the manifest's order.
 */
export function inertAttributes(
  node: WidgetNode,
  manifest: EffectiveManifest,
  manifests: ManifestRegistry,
): Diagnostic[] {
  const inert = (attribute: string, reason: string): Diagnostic[] =>
    node.attributes[attribute] === undefined
      ? []
      : [
          located(
            DIAGNOSTIC_CODES.INERT_ATTRIBUTE,
            'warning',
            `${attribute} has no effect on ${describe(node)}: ${reason}. Remove it: a later version may use it.`,
            node,
            attribute,
          ),
        ];

  // --- Step 1: What its drawing never reads ---
  const found = (manifest.declared.api.unused ?? []).flatMap((name) => [
    ...inert(name, `<${node.tag}> does not use ${name}`),
    ...(isStyleAttribute(name) ? inert(`style_${name}`, `<${node.tag}> does not use ${name}`) : []),
  ]);

  // --- Step 2: What only another of its classes has ---
  // A chooser, written as the default, is what the author means by none.
  const variants = variantSourceOf(manifest, manifests)?.declared.api.variants ?? [];
  const conditions = variants.flatMap((variant) => variant.conditions);
  const chosenLater = conditions.some((condition) => /^[$#]/.test(String(node.attributes[condition.when] ?? '')));
  const unused = new Set(chosenLater ? [] : unusedPropsOf(manifest, manifests, node.attributes));
  for (const condition of conditions) unused.delete(condition.when);
  for (const condition of conditions) {
    for (const name of condition.props) {
      // Several classes may have the prop, on the same condition.
      if (unused.delete(name)) {
        const when = condition.values.length === 0 ? 'set' : condition.values.join(' or ');
        found.push(...inert(name, `it is used only when ${condition.when} is ${when}`));
      }
    }
  }

  // --- Step 3: What needs another attribute to have another value ---
  const reported = new Set(found.map((diagnostic) => diagnostic.offendingText));
  for (const prop of manifest.api.props) {
    if (prop.usedWhen === undefined || reported.has(prop.name)) continue;
    const isDefault = node.attributes[prop.name] === prop.default && prop.type === 'bool';
    if (isDefault || conditionHolds(prop.usedWhen, (name) => node.attributes[name], manifest.api.props)) continue;
    const { prop: other, value } = propConditionOf(prop.usedWhen)!;
    found.push(...inert(prop.name, `it is used only when ${other} is ${value}`));
  }

  // --- Step 4: A font for characters that are not written ---
  for (const prop of manifest.api.props) {
    const characters = node.attributes[prop.name];
    if (prop.drawnIn !== undefined && (characters === undefined || characters === '')) {
      found.push(...inert(prop.drawnIn, `it is the font of ${prop.name}, which is not written`));
    }
  }
  return found;
}

/**
 * @brief A warning for each condition on a flag the element sets itself: the
 *        flag is set while anything says so, and `hidden="true"` always does.
 *
 * @param node The element as written.
 */
export function inertConditions(node: WidgetNode): Diagnostic[] {
  return node.children.flatMap((child) => {
    if (!('kind' in child) || child.kind !== 'binding' || !flagAlwaysSet(node, child.flag)) return [];
    const loc = child.loc ?? node.loc;
    return [
      {
        code: DIAGNOSTIC_CODES.INERT_ATTRIBUTE,
        severity: 'warning' as const,
        file: loc?.file ?? '',
        line: loc?.line ?? 1,
        column: loc?.column ?? 1,
        message:
          `<${child.type}> has no effect on ${describe(node)}: ${child.flag}="true" always holds. ` +
          `Remove one of them: remove ${child.flag}="true" to let the condition decide.`,
        offendingText: child.type,
      },
    ];
  });
}

/**
 * @brief An error for each two attributes of which only one could be drawn
 *        (`excludes` on a `<prop>`), written together.
 *
 * @param node     The element as written.
 * @param manifest Its effective manifest.
 */
export function exclusiveAttributes(node: WidgetNode, manifest: EffectiveManifest): Diagnostic[] {
  return manifest.api.props.flatMap((prop) => {
    const other = prop.excludes;
    if (other === undefined || node.attributes[prop.name] === undefined || node.attributes[other] === undefined) return [];
    return [
      located(
        DIAGNOSTIC_CODES.OVERCONSTRAINED,
        'error',
        `${describe(node)} has both ${prop.name} and ${other}, and only one of them can be drawn. Remove one.`,
        node,
        prop.name,
      ),
    ];
  });
}
