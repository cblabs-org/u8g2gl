/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/manifest/class-variant.ts
 * Purpose: Which class an instance of a framework element compiles to, when its
 *          manifest declares more than one (`<variant>`): a label that never
 *          scrolls is a u8g2gl_label, and its firmware links no scrolling code
 *          ([D-19]). Screen units, handles, hybrid bases, the budget and the
 *          designer's Explorer all name the class, so all ask here: two answers
 *          for one object would not compile.
 * Description: An instance takes a variant when the prop the variant names has
 *              one of the variant's values — or, for a variant that names none,
 *              any value but the prop's default — or a value not known when
 *              generating. **Known** is judged from the attribute as written: a
 *              `$prop` is not known, though expansion substitutes it, because
 *              the label is then written once in a widget's `<view>` and may
 *              differ per instance, while the widget's class reaches it through
 *              a member of one type. A widget with a `<view>` that extends the
 *              element has one generated base for all its instances, so it takes
 *              the variant when any of them does. Isomorphic; never throws.
 *
 * Exports:
 * - WrittenAttributes: An element's attributes as written
 * - variantOf():       The variant one instance compiles to, or undefined for its own class
 * - widestVariantOf(): The variant with every setter, which the editor always builds
 * - handWrittenVariantOf(): The variant a C++-only widget's author may have derived from
 * - VariantInstance:   One use of an element, for baseVariantOf()
 * - variantSourceOf(): The framework manifest whose variants a hybrid's base is chosen from
 * - VariantHome:       A variant and the manifest that declares it
 * - baseVariantOf():   The variant a hybrid's generated base derives from
 * - unusedPropsOf():   The variant props an instance's class does not have
 */

import type { ClassVariant } from '../schema/widget-manifest.js';
import { isHybrid } from './hybrid.js';
import type { EffectiveManifest, ManifestRegistry } from './manifest-registry.js';

/** An element's attributes as written, before `$prop` substitution. */
export type WrittenAttributes = Readonly<Record<string, unknown>>;

// variantFor
// The variant of `source` that one element's written attributes choose.
//   source   — the framework manifest declaring the variants
//   manifest — the element's own, whose default an unwritten prop takes
//   written  — its attributes as written
function variantFor(
  source: EffectiveManifest,
  manifest: EffectiveManifest,
  written: WrittenAttributes,
): ClassVariant | undefined {
  for (const variant of source.declared.api.variants ?? []) {
    const prop = manifest.api.props.find((candidate) => candidate.name === variant.when);
    const value = String(written[variant.when] ?? prop?.default ?? '').trim();
    if (variant.values.length === 0) {
      // Against the element's own default, which a widget extending it may change.
      const own = source.api.props.find((candidate) => candidate.name === variant.when)?.default ?? '';
      if (value !== '' && value !== own) return variant;
      continue;
    }
    if (variant.values.includes(value)) return variant;
    const known = (prop?.values ?? '').split(',').map((name) => name.trim());
    if (!known.includes(value)) return widestVariantOf(source);
  }
  return undefined;
}

/**
 * @brief The variant one instance of an element compiles to.
 *
 * @param manifest The element's effective manifest.
 * @param written  Its attributes as written.
 * @return The variant, or undefined when it is the element's own class: no
 *         variant applies, or the manifest declares none.
 */
export function variantOf(manifest: EffectiveManifest, written: WrittenAttributes): ClassVariant | undefined {
  return variantFor(manifest, manifest, written);
}

/**
 * @brief The variant with every setter the manifest names, which the editor
 *        build always uses, so any value can be set while it runs.
 *
 * @param manifest An effective manifest.
 * @return The last variant declared, or undefined when there is none.
 */
export function widestVariantOf(manifest: EffectiveManifest | undefined): ClassVariant | undefined {
  return manifest?.declared.api.variants?.at(-1);
}

/**
 * @brief The framework manifest whose variants a widget's generated base is
 *        chosen from: the one at the end of its `extends` chain, reached
 *        through widgets with a generated base only. A C++-only widget between
 *        them is derived by hand, from whichever class its author wrote.
 *
 * @param manifest  The widget's effective manifest.
 * @param manifests The registry.
 * @return The manifest, or undefined when no variant is in question.
 */
export function variantSourceOf(manifest: EffectiveManifest, manifests: ManifestRegistry): EffectiveManifest | undefined {
  for (const tag of manifest.chain) {
    const link = manifests.get(tag);
    if (link === undefined) return undefined;
    if ((link.declared.api.variants ?? []).length > 0) return link;
    if (!isHybrid(link.declared)) return undefined;
  }
  return undefined;
}

/**
 * @brief The variant a widget **may** derive from, when its author chose the
 *        base by hand: the manifest says it extends the element, and only its
 *        C++ says which class. The editor build asks the compiler.
 *
 * @param manifest  The widget's effective manifest.
 * @param manifests The registry.
 * @return The variant, or undefined when none is possible or the generator
 *         chooses the base itself.
 */
export function handWrittenVariantOf(manifest: EffectiveManifest, manifests: ManifestRegistry): VariantHome | undefined {
  if (variantSourceOf(manifest, manifests) !== undefined) return undefined;
  for (const tag of manifest.chain) {
    const source = manifests.get(tag);
    const variant = widestVariantOf(source);
    if (source !== undefined && variant !== undefined) return { source, variant };
  }
  return undefined;
}

/** A variant and the framework manifest that declares it. */
export interface VariantHome {
  readonly source: EffectiveManifest;
  readonly variant: ClassVariant;
}

/** One use of an element in the project's screens. */
export interface VariantInstance {
  readonly tag: string;
  readonly written: WrittenAttributes;
}

/**
 * @brief The variant a layout + C++ widget's generated base derives from.
 *
 * @param manifest  The widget's effective manifest.
 * @param manifests The registry.
 * @param instances Every element the screens use, this widget's or not.
 * @return The variant, when it or a widget extending it has an instance that
 *         needs one; undefined when the base is the extended class itself.
 */
export function baseVariantOf(
  manifest: EffectiveManifest,
  manifests: ManifestRegistry,
  instances: Iterable<VariantInstance>,
): ClassVariant | undefined {
  const source = variantSourceOf(manifest, manifests);
  if (source === undefined) return undefined;
  for (const { tag, written } of instances) {
    const used = manifests.get(tag);
    if (used === undefined || !used.chain.includes(manifest.name) || variantSourceOf(used, manifests) !== source) continue;
    const variant = variantFor(source, used, written);
    if (variant !== undefined) return variant;
  }
  return undefined;
}

/**
 * @brief The props an instance writes to no effect, because the class it
 *        compiles to has no setter for them.
 *
 * @param manifest  The element's effective manifest.
 * @param manifests The registry.
 * @param written   Its attributes as written.
 * @return The names; empty for a C++-only widget, whose hand-written base may
 *         have the setters, so a call is emitted rather than dropped.
 */
export function unusedPropsOf(
  manifest: EffectiveManifest,
  manifests: ManifestRegistry,
  written: WrittenAttributes,
): ReadonlySet<string> {
  const source = variantSourceOf(manifest, manifests);
  if (source === undefined || variantFor(source, manifest, written) !== undefined) return new Set();
  return new Set((source.declared.api.variants ?? []).flatMap((variant) => variant.props));
}
