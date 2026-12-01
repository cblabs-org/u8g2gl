/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/documents/element-scope.ts
 * Purpose: Where a document's canvas elements are written. In a screen they
 *          are everything below `<screen>`; in a widget manifest only its
 *          `<view>` (ui_spec §7.2, E-4 ruling 1), because the `<api>` beside it
 *          holds `<prop name="…">` declarations that are not elements, and a
 *          prop and a view child may share a name (`caption`). Every lookup by
 *          name — the selection, the Explorer's tree, the panel, the canvas's
 *          edits — starts here, so in widget context they all key an element
 *          by where it is written in the manifest's `<view>`, never by the
 *          mangled name an instance gives it.
 * Description: Two forms of the one rule, for the two trees the designer
 *              reads: the CLI's CST (edits) and its raw tokeniser (spans).
 *
 * Exports:
 * - elementScope():     The CST element whose descendants are the canvas elements
 * - rawElementScope():  The same, in the tokeniser's tree
 */

import type { CstElement } from '@u8g2gl/core/cst/index.js';
import type { RawXmlElement } from '@u8g2gl/core/parser/index.js';

/** The root tag whose canvas elements are only those in its `<view>`. */
const WIDGET_ROOT = 'widget';

/**
 * @brief The element under which a document's canvas elements are written.
 *
 * @param root The document's root element.
 * @return The root itself; for a `<widget>`, its `<view>`, or undefined when
 *         it has none (a widget drawn by C++ has no elements to edit).
 */
export function elementScope(root: CstElement | undefined): CstElement | undefined {
  if (root?.name !== WIDGET_ROOT) return root;
  return root.children.find((child): child is CstElement => child.kind === 'element' && child.name === 'view');
}

/**
 * @brief {@link elementScope} in the tokeniser's tree.
 *
 * @param root The document's root element.
 */
export function rawElementScope(root: RawXmlElement | undefined): RawXmlElement | undefined {
  if (root?.name !== WIDGET_ROOT) return root;
  return root.children.find((child) => child.name === 'view');
}
