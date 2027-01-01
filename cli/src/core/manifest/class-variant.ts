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
 * Description: Each `<variant>` is one thing an instance can ask for: its prop
 *              has one of the values named — or, where none are, any value but
 *              the prop's default. The instance takes the first class, in the
 *              manifest's order, that has everything it asks for, so the plain
 *              ones come first and the one with every setter last. It also asks
 *              when the prop's value is one not known when
 *              generating. **Known** is judged from the attribute as written: a
 *              `$prop` is not known, though expansion substitutes it, because
 *              the label is then written once in a widget's `<view>` and may
 *              differ per instance, while the widget's class reaches it through
 *              a member of one type. A widget with a `<view>` that extends the
 *              element has one generated base for all its instances, so it takes
 *              the class that has what all of them ask for. Isomorphic; never
 *              throws.
 *
 * Exports:
 * - WrittenAttributes: An element's attributes as written
 * - variantOf():       The variant one instance compiles to, or undefined for its own class
 * - widestVariantOf(): The variant with every setter, which the editor always builds
 * - handWrittenVariantsOf(): The variants a C++-only widget's author may have derived from
 * - VariantInstance:   One use of an element, for baseVariantOf()
 * - variantSourceOf(): The framework manifest whose variants a hybrid's base is chosen from
 * - VariantHome:       An element's variants and the manifest that declares them
 * - baseVariantOf():   The variant a hybrid's generated base derives from
 * - variantNeedsOf(), VariantNeed: What an instance asks for, and the plainest class with it
 * - unusedPropsOf():   The variant props an instance's class does not have
 */

import type { ClassVariant, VariantCondition } from '../schema/widget-manifest.js';
import { isHybrid } from './hybrid.js';
import type { EffectiveManifest, ManifestRegistry } from './manifest-registry.js';

/** An element's attributes as written, before `$prop` substitution. */
export type WrittenAttributes = Readonly<Record<string, unknown>>;

// askedFor
// What one element's written attributes ask of the variants of `source`, by the
// prop that asks.
//   source   — the framework manifest declaring the variants
//   manifest — the element's own, whose default an unwritten prop takes
//   written  — its attributes as written
function askedFor(
  source: EffectiveManifest,
  manifest: EffectiveManifest,
  written: WrittenAttributes,
): ReadonlyMap<string, VariantCondition> {
  const asked = new Map<string, VariantCondition>();
  for (const condition of (source.declared.api.variants ?? []).flatMap((variant) => variant.conditions)) {
    if (asked.has(condition.when)) continue;
    const prop = manifest.api.props.find((candidate) => candidate.name === condition.when);
    const value = String(written[condition.when] ?? prop?.default ?? '').trim();
    if (condition.values.length === 0) {
      // Against the element's own default, which a widget extending it may change.
      const own = source.api.props.find((candidate) => candidate.name === condition.when)?.default ?? '';
      if (value !== '' && value !== own) asked.set(condition.when, condition);
      continue;
    }
    const known = (prop?.values ?? '').split(',').map((name) => name.trim());
    if (condition.values.includes(value) || !known.includes(value)) asked.set(condition.when, condition);
  }
  return asked;
}

// variantWith
// The first variant that has everything asked for; undefined when nothing is.
//   source — the framework manifest declaring the variants
//   asked  — the props that ask
function variantWith(source: EffectiveManifest, asked: ReadonlySet<string>): ClassVariant | undefined {
  if (asked.size === 0) return undefined;
  const has = (variant: ClassVariant, when: string): boolean => variant.conditions.some((condition) => condition.when === when);
  return (source.declared.api.variants ?? []).find((variant) => [...asked].every((when) => has(variant, when))) ?? widestVariantOf(source);
}

// variantFor
// The variant of `source` that one element's written attributes choose.
//   source, manifest, written — as askedFor()'s
function variantFor(
  source: EffectiveManifest,
  manifest: EffectiveManifest,
  written: WrittenAttributes,
): ClassVariant | undefined {
  return variantWith(source, new Set(askedFor(source, manifest, written).keys()));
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
 * @brief The variants a widget **may** derive from, when its author chose the
 *        base by hand: the manifest says it extends the element, and only its
 *        C++ says which class. The editor build asks the compiler.
 *
 * @param manifest  The widget's effective manifest.
 * @param manifests The registry.
 * @return The variants, or undefined when none is possible or the generator
 *         chooses the base itself.
 */
export function handWrittenVariantsOf(manifest: EffectiveManifest, manifests: ManifestRegistry): VariantHome | undefined {
  if (variantSourceOf(manifest, manifests) !== undefined) return undefined;
  for (const tag of manifest.chain) {
    const source = manifests.get(tag);
    const variants = source?.declared.api.variants ?? [];
    if (source !== undefined && variants.length > 0) return { source, variants };
  }
  return undefined;
}

/** A framework element's variants, in its manifest's order, and its manifest. */
export interface VariantHome {
  readonly source: EffectiveManifest;
  readonly variants: readonly ClassVariant[];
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
 * @return The variant with all that its instances, and those of widgets
 *         extending it, ask for; undefined when the base is the extended class itself.
 */
export function baseVariantOf(
  manifest: EffectiveManifest,
  manifests: ManifestRegistry,
  instances: Iterable<VariantInstance>,
): ClassVariant | undefined {
  const source = variantSourceOf(manifest, manifests);
  if (source === undefined) return undefined;
  const asked = new Set<string>();
  for (const { tag, written } of instances) {
    const used = manifests.get(tag);
    if (used === undefined || !used.chain.includes(manifest.name) || variantSourceOf(used, manifests) !== source) continue;
    for (const when of askedFor(source, used, written).keys()) asked.add(when);
  }
  return variantWith(source, asked);
}

/**
 * @brief What an instance asks of its element's variants, and which class is
 *        the plainest to have each: what it costs, for the feature report.
 *
 * @param manifest  The element's effective manifest.
 * @param manifests The registry.
 * @param written   Its attributes as written.
 * @return Each prop that asks, with the first class in the manifest's order
 *         that answers it; empty for a C++-only widget, as its author chose.
 */
export function variantNeedsOf(
  manifest: EffectiveManifest,
  manifests: ManifestRegistry,
  written: WrittenAttributes,
): readonly VariantNeed[] {
  const source = variantSourceOf(manifest, manifests);
  if (source === undefined) return [];
  return [...askedFor(source, manifest, written).keys()].flatMap((when) => {
    const plainest = variantWith(source, new Set([when]));
    return plainest === undefined ? [] : [{ when, className: plainest.className }];
  });
}

/** One thing an instance asks for: the prop, and the plainest class that has it. */
export interface VariantNeed {
  readonly when: string;
  readonly className: string;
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
  if (source === undefined) return new Set();
  const propsOf = (variant: ClassVariant | undefined): string[] =>
    (variant?.conditions ?? []).flatMap((condition) => condition.props);
  const unused = new Set((source.declared.api.variants ?? []).flatMap(propsOf));
  for (const name of propsOf(variantFor(source, manifest, written))) unused.delete(name);
  return unused;
}
