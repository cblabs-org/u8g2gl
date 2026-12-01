/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/preview/widget-usages.ts
 * Purpose: A widget's frame is not the widget's (ui_spec §7.2):
 *          the size and prop values it is previewed at come from how the
 *          project already uses it. This module answers "where, at what size
 *          and with what arguments is this widget used?", so the designer's
 *          frame picker can offer each usage and the preview can draw at one.
 * Description: Walks the expanded screens a `ScreenPipeline` already built,
 *              pairing each element with its resolved geometry by node
 *              identity, and lists every instance of one tag: in a screen, or
 *              nested inside another composite's `<view>`. Each usage carries
 *              the screen, the instance's names as written from the screen
 *              down, its resolved size, the value each declared prop is
 *              bound to (the supplied argument, after any enclosing instance's
 *              substitution, else the prop's default) and the static children
 *              written in it (`<column>`, §6.5), which configure a widget as
 *              its props do, so a preview at the usage draws what it draws. Deterministic: screens in
 *              load order, elements depth-first in document order.
 *              Isomorphic; reads only, never throws for user input.
 *
 * Exports:
 * - WidgetUsage:     One instance of a widget in the project
 * - widgetUsages():  Every instance of one widget, in document order
 */

import type { ManifestRegistry } from '../manifest/manifest-registry.js';
import { walkExpanded, type ExpandedElement } from '../resolver/expand.js';
import type { ScreenPipeline } from '../resolver/pipeline.js';
import type { ResolvedElement } from '../resolver/resolve.js';
import type { SourceLocation } from '../schema/source-location.js';
import { staticChildrenOf, type StaticChild, type WidgetNode } from '../schema/widget-node.js';

/** One instance of a widget in the project. */
export interface WidgetUsage {
  /** The screen it is drawn on. */
  readonly screen: string;
  /** The file that screen is written in; undefined for a screen with no location. */
  readonly screenFile: string | undefined;
  /**
   * The instance's names as written, outermost first: one name for an
   * instance written in a screen; for one written inside another widget's
   * `<view>`, the enclosing instances' names, then its own.
   */
  readonly chain: readonly string[];
  /** Its mangled identifier (§13.4), unique on its screen. */
  readonly identifier: string;
  /** Its resolved width; undefined when it does not resolve at build time (a bound width). */
  readonly width: number | undefined;
  /** Its resolved height; undefined when it does not resolve at build time. */
  readonly height: number | undefined;
  /**
   * Each declared prop the instance binds, in declaration order, to its value
   * as written: the supplied argument, else the default. A prop with neither
   * is left out, as expansion leaves it unset.
   */
  readonly values: ReadonlyMap<string, string>;
  /** The static children written in the instance, in document order (§6.5). */
  readonly staticChildren: readonly StaticChild[];
  /** Where the instance element is written. */
  readonly loc?: SourceLocation;
}

/**
 * @brief Lists every instance of one widget in the project, in document order.
 *
 * @param pipeline  The project's pipeline, built for the display the sizes are
 *                  to be resolved against (the active target's).
 * @param manifests The effective manifests, for a C++ widget's declared props.
 * @param widget    The widget's tag, e.g. `status_bar`.
 * @return Each usage; empty for a widget the project does not use.
 */
export function widgetUsages(pipeline: ScreenPipeline, manifests: ManifestRegistry, widget: string): WidgetUsage[] {
  // --- Step 1: Each resolved element by node, so geometry pairs with expansion ---
  const resolvedByNode = new Map<WidgetNode, ResolvedElement>();
  const index = (elements: readonly ResolvedElement[]): void => {
    for (const element of elements) {
      resolvedByNode.set(element.node, element);
      index(element.children);
    }
  };
  for (const screen of pipeline.resolution.screens) index(screen.elements);

  // --- Step 2: Every instance of the tag, screen by screen, depth-first ---
  const props = manifests.get(widget)?.declared.api.props ?? [];
  const usages: WidgetUsage[] = [];
  for (const expanded of pipeline.expansion.screens) {
    walkExpanded(expanded.elements, (element) => {
      if (element.node.tag !== widget) return;
      const geometry = resolvedByNode.get(element.node)?.geometry;
      usages.push({
        screen: expanded.screen.name,
        screenFile: expanded.screen.loc?.file,
        chain: [...element.instantiation.map((site) => site.name), element.name],
        identifier: element.identifier,
        width: geometry?.width?.value,
        height: geometry?.height?.value,
        values: boundValues(element, props),
        staticChildren: staticChildrenOf(element.node),
        ...(element.source.loc ? { loc: element.source.loc } : {}),
      });
    });
  }
  return usages;
}

// boundValues
// The value each declared prop is bound to on one instance. A composite's
// expansion already bound them (§13.6 step 1); a C++ widget has no expansion
// arguments, so its own attributes, substituted by any enclosing template, are
// read the same way: the supplied value, else the default.
//   element — the expanded instance
//   props   — the widget's declared props, in declaration order
function boundValues(element: ExpandedElement, props: readonly { readonly name: string; readonly default?: string }[]): Map<string, string> {
  const values = new Map<string, string>();
  if (element.arguments !== undefined) {
    for (const argument of element.arguments) values.set(argument.prop, argument.value);
    return values;
  }
  for (const prop of props) {
    const supplied = element.node.attributes[prop.name];
    if (typeof supplied === 'string' && supplied !== '') values.set(prop.name, supplied);
    else if (prop.default !== undefined) values.set(prop.name, prop.default);
  }
  return values;
}
