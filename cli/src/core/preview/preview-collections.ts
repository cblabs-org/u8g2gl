/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/preview/preview-collections.ts
 * Purpose: A widget previewed on its own can show rows (ui_spec §7.2): a
 *          collection widget drawn empty says nothing about its layout. Its
 *          rows are filled exactly as a screen's are, by the editor's fill
 *          path, which addresses each collection by its identifier on the
 *          screen. This module answers, for the synthetic screen a preview
 *          draws, "which elements take rows, by what path does an author name
 *          them, and what is each one's identifier?", so the designer can
 *          check a frame's rows and hand them to that fill path.
 * Description: `previewCollections()` expands the synthetic screen
 *              (`previewScreen()`) and lists every element whose manifest
 *              declares `<data>`, in document order: the widget's own instance
 *              when it is a collection, then every collection inside its
 *              `<view>`, nested composites included. Each is named by its
 *              **path** of names as written in the manifests, from the widget
 *              down (empty for the widget itself), never by the mangled
 *              identifier, which carries the synthetic instance's name and
 *              means nothing to an author. `rowsKey()` spells a path as the
 *              saved-frames file keys rows: `.` for the widget itself, else the
 *              names joined by `/`, neither of which an element name can be
 *              (§13.4). Isomorphic and pure; only expansion runs, so it is
 *              cheap enough to call per frame.
 *
 * Exports:
 * - SELF_ROWS_KEY:        The rows key of the widget's own `<data>`
 * - PreviewCollection:    One element of a preview that takes rows
 * - previewCollections(): Every such element, in document order
 * - rowsKey():            A path as the saved-frames file keys it
 */

import type { ProjectModel } from '../generator/check-project.js';
import { createScreenPipeline } from '../resolver/pipeline.js';
import { walkExpanded } from '../resolver/expand.js';
import type { WidgetNode } from '../schema/widget-node.js';
import { previewScreen } from './widget-preview.js';

/** The rows key of the widget's own `<data>`: no element name is a dot. */
export const SELF_ROWS_KEY = '.';

/** One element of a preview that takes rows: its manifest declares `<data>`. */
export interface PreviewCollection {
  /** Its names as written, from the widget down; empty for the widget's own instance. */
  readonly path: readonly string[];
  /** {@link path} as the saved-frames file keys rows (`rowsKey()`). */
  readonly key: string;
  /** Its identifier on the synthetic screen: what the editor's fill path addresses. */
  readonly identifier: string;
  /** Its tag, whose manifest's `<data>` the rows fill. */
  readonly tag: string;
  /** The element with its props substituted, as the frame binds them: what sizes its `<data>`. */
  readonly node: WidgetNode;
}

/**
 * @brief A path as the saved-frames file keys a collection's rows.
 *
 * @return `.` for the widget itself, else the names joined by `/`.
 */
export function rowsKey(path: readonly string[]): string {
  return path.length === 0 ? SELF_ROWS_KEY : path.join('/');
}

/**
 * @brief Every element of a widget's preview that takes rows, in document order.
 *
 * @param model  The project's globals and manifests.
 * @param widget The widget's tag.
 * @param values Its prop values in the frame; a prop not given takes its default.
 * @return The widget's own instance first when it declares `<data>`, then each
 *         collection in its `<view>`; an element with no name is left out,
 *         since nothing can address it.
 */
export function previewCollections(
  model: Pick<ProjectModel, 'globals' | 'manifests'>,
  widget: string,
  values: ReadonlyMap<string, string> = new Map(),
): PreviewCollection[] {
  // --- Step 1: The synthetic screen, expanded as a preview expands it ---
  // The frame's size places nothing here: no collection's <data> depends on it.
  const screen = previewScreen(widget, { width: 1, height: 1 }, values);
  const pipeline = createScreenPipeline({ globals: model.globals, screens: [screen], manifests: model.manifests });

  // --- Step 2: Each element whose manifest declares <data>, named from the widget down ---
  const found: PreviewCollection[] = [];
  walkExpanded(pipeline.expansion.screens[0]?.elements ?? [], (element) => {
    if ((model.manifests.get(element.node.tag)?.api.data ?? []).length === 0) return;
    if (element.identifier === '') return;
    // The chain starts at the synthetic instance, which is the widget itself.
    const path = element.instantiation.length === 0 ? [] : [...element.instantiation.slice(1).map((site) => site.name), element.name];
    found.push({ path, key: rowsKey(path), identifier: element.identifier, tag: element.node.tag, node: element.node });
  });
  return found;
}
