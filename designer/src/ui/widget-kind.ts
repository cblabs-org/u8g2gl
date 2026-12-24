/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/widget-kind.ts
 * Purpose: Says how a widget is built — by its `<view>` alone, by a C++ class
 *          alone, or by both ([D-18], design_spec §6.4–6.5) — so the Explorer,
 *          the property panel and the canvas can tell an author which of the
 *          three they are looking at instead of leaving them to infer it from
 *          what is or is not editable (ui_spec §6, §7.2). Kept apart from the
 *          components so the rule is one pure function a unit test can call.
 * Description: The kind is read from the manifest as written: a `<view>`
 *              present, an `extends` declared, or both. The registry's
 *              effective manifest is not used, because it gives every
 *              composite `u8g2gl_obj` as its base, which would make every
 *              layout widget look class-backed.
 *
 * Exports:
 * - WidgetKind:       'layout', 'cpp' or 'hybrid'
 * - KindFacts:        The two facts the kind is read from
 * - widgetKind():     A manifest's kind, or undefined for one that is neither
 * - KIND_LABEL:       The badge's text for each kind
 * - KIND_TITLE:       The badge's one-sentence explanation for each kind
 * - memberDeclarations(): A layout + C++ widget's members, as its class declares them
 */

import { isHybrid, variantOf, viewMembers, type ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import type { WidgetManifest } from '@u8g2gl/core/schema/widget-manifest.js';
import { classOf } from '@u8g2gl/core/generator/emit/screen-model.js';

/** How a widget is built: its `<view>`, its C++ class, or both. */
export type WidgetKind = 'layout' | 'cpp' | 'hybrid';

/** The two facts the kind is read from, as a declared manifest carries them. */
export interface KindFacts {
  /** The manifest's `<view>`, when it has one. */
  readonly view?: unknown;
  /** The C++ base its class extends, exactly as declared. */
  readonly extends?: string;
}

/**
 * @brief A widget's kind, from its declared manifest.
 *
 * @param manifest The manifest as written (the registry entry's `declared`),
 *                 or undefined when it has not been read.
 * @return 'hybrid' for a `<view>` and an `extends`, 'layout' for a `<view>`
 *         alone, 'cpp' for an `extends` alone; undefined for neither (a
 *         drawing element, or a manifest not yet read), which gets no badge.
 */
export function widgetKind(manifest: KindFacts | undefined): WidgetKind | undefined {
  if (manifest === undefined) return undefined;
  const hasView = manifest.view !== undefined;
  const hasClass = manifest.extends !== undefined;
  if (hasView && hasClass) return 'hybrid';
  if (hasView) return 'layout';
  if (hasClass) return 'cpp';
  return undefined;
}

/** The badge's text for each kind. */
export const KIND_LABEL: Readonly<Record<WidgetKind, string>> = {
  layout: 'layout',
  cpp: 'C++',
  hybrid: 'layout + C++',
};

/** The badge's title: each kind explained in one sentence. */
export const KIND_TITLE: Readonly<Record<WidgetKind, string>> = {
  layout: 'A layout widget: its <view> is everything it draws, edited on the canvas, with no C++ class.',
  cpp: 'A C++ widget: its class draws it, and it has no <view> to edit on the canvas.',
  hybrid: 'A layout + C++ widget: its <view> is the initial layout, and its C++ class moves, hides and changes those elements at run time.',
};

/**
 * @brief A layout + C++ widget's members, each as its generated base class
 *        declares it (`u8g2gl_label* caption`), by the element's name: what
 *        the Explorer marks its Layout rows with (ui_spec §6), so an author
 *        sees which elements the class reaches and by what name. From the
 *        same list the generator emits the base from, so the two never differ.
 *
 * @param declared The widget's manifest as written, or undefined.
 * @param manifests The registry, for each member's class.
 * @return Name → declaration; empty for any other kind of widget.
 */
export function memberDeclarations(declared: WidgetManifest | undefined, manifests: ManifestRegistry | undefined): ReadonlyMap<string, string> {
  const declarations = new Map<string, string>();
  if (declared === undefined || manifests === undefined || !isHybrid(declared)) return declarations;
  for (const member of viewMembers(declared, manifests)) {
    const manifest = manifests.get(member.tag);
    if (manifest !== undefined) declarations.set(member.name, `${classOf(manifest, variantOf(manifest, member.written)).name}* ${member.name}`);
  }
  return declarations;
}
