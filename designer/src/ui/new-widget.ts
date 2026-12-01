/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-widget.ts
 * Purpose: What **New widget…** writes (ui_spec §7.2, E-4 Q3a), worked out
 *          before anything is written: without it a widget could only be
 *          started outside the designer, against the owner's rule that the
 *          designer exposes everything. Kept a pure function of the name and
 *          the project so every refusal is tested on text.
 * Description: A widget is `widgets/<name>/<name>.xml`, an empty `<api>` and
 *              an empty `<view>`: the smallest manifest the validator accepts
 *              and the palette lists. Its starting size is not written: a
 *              widget has no size of its own (ruling 2), so the size becomes
 *              its free frame, view state of this browser. Refused, naming the
 *              reason:
 *              - a name §13.4 forbids (`checkNameRule()`, the validator's own,
 *                so reserved prefixes and C++ keywords included);
 *              - a name an element already has, framework or project, since a
 *                tag names one element ([D-18]);
 *              - a name a file under `widgets/` already has;
 *              - a size outside 1 and the cap the project's targets allow.
 *
 * Exports:
 * - NewWidgetPlan:      The file to write and the free frame to open it in, or why not
 * - planNewWidget():    The plan for a name and a starting size
 */

import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import type { WidgetFrame } from '@u8g2gl/core/preview/index.js';
import { checkNameRule } from '@u8g2gl/core/validator/validate-identifiers.js';

/** A new widget: its manifest's path and text, and its starting free frame; or why not. */
export type NewWidgetPlan =
  | { readonly ok: true; readonly name: string; readonly path: string; readonly text: string; readonly frame: WidgetFrame }
  | { readonly ok: false; readonly reason: string };

/**
 * @brief Plans a new widget.
 *
 * @param name      The name typed.
 * @param size      The starting size typed.
 * @param manifests Every element the project knows, framework and project.
 * @param files     Every file the project lists.
 * @param cap       The largest frame the project's targets allow.
 */
export function planNewWidget(
  name: string,
  size: WidgetFrame,
  manifests: ManifestRegistry,
  files: readonly string[],
  cap: WidgetFrame,
): NewWidgetPlan {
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

  // --- Step 2: The starting size, which becomes the free frame ---
  for (const [axis, value, max] of [
    ['width', size.width, cap.width],
    ['height', size.height, cap.height],
  ] as const) {
    if (!Number.isInteger(value) || value < 1 || value > max) {
      return { ok: false, reason: `The ${axis} is a whole number from 1 to ${max}, the largest display the project's targets declare.` };
    }
  }

  // --- Step 3: The manifest: an empty <api> and <view> ---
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
  return { ok: true, name: tag, path: `${directory}${tag}.xml`, text, frame: { width: size.width, height: size.height } };
}
