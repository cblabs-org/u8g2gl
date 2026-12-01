/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-widget.ts
 * Purpose: What **New widget…** writes (ui_spec §7.2), worked out
 *          before anything is written: without it a widget could only be
 *          started outside the designer, against the owner's rule that the
 *          designer exposes everything. Kept a pure function of the name and
 *          the project so every refusal is tested on text.
 * Description: A widget is `widgets/<name>/<name>.xml`, an empty `<api>` and
 *              an empty `<view>`: the smallest manifest the validator accepts
 *              and the palette lists. It has no size to ask for: a widget has
 *              no size of its own, and it opens on the free frame at the frame
 *              cap, which grows to fit what is laid out past its edge (ui_spec
 *              §7.2). Refused, naming the reason:
 *              - a name §13.4 forbids (`checkNameRule()`, the validator's own,
 *                so reserved prefixes and C++ keywords included);
 *              - a name an element already has, framework or project, since a
 *                tag names one element ([D-18]);
 *              - a name a file under `widgets/` already has.
 *
 * Exports:
 * - NewWidgetPlan:      The file to write, or why not
 * - planNewWidget():    The plan for a name
 */

import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { checkNameRule } from '@u8g2gl/core/validator/validate-identifiers.js';

/** A new widget: its tag and its manifest's path and text; or why not. */
export type NewWidgetPlan =
  | { readonly ok: true; readonly name: string; readonly path: string; readonly text: string }
  | { readonly ok: false; readonly reason: string };

/**
 * @brief Plans a new widget.
 *
 * @param name      The name typed.
 * @param manifests Every element the project knows, framework and project.
 * @param files     Every file the project lists.
 */
export function planNewWidget(name: string, manifests: ManifestRegistry, files: readonly string[]): NewWidgetPlan {
  // --- Step 1: The name: §13.4's rule, free as a tag and as a directory ---
  const tag = name.trim();
  if (tag === '') return { ok: false, reason: 'A widget needs a name.' };
  const invalid = checkNameRule(tag, undefined, 'widget');
  if (invalid !== undefined) return { ok: false, reason: invalid.message };
  if (manifests.has(tag)) return { ok: false, reason: `<${tag}> is already an element of this project: a tag names one element.` };
  const directory = `widgets/${tag}/`;
  if (files.some((file) => file.startsWith(directory) || file === `widgets/${tag}.xml`)) {
    return { ok: false, reason: `${directory} already exists.` };
  }

  // --- Step 2: The manifest: an empty <api> and <view> ---
  const text = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<widget name="${tag}">`,
    '    <api>',
    '    </api>',
    '    <view>',
    '    </view>',
    '</widget>',
    '',
  ].join('\n');
  return { ok: true, name: tag, path: `${directory}${tag}.xml`, text };
}
