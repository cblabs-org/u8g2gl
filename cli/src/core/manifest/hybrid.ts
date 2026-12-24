/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/manifest/hybrid.ts
 * Purpose: The one statement of what a layout + C++ widget (a hybrid,
 *          design_spec §6.5, [D-18]) is and which of its `<view>`'s elements
 *          its class reaches as members ([D-6]). Realisation (the reason an
 *          element is an object), firmware emission (the generated base class
 *          and the init that fills it), the editor target and the designer's
 *          Explorer all ask these two questions, and must get the same answer
 *          in the same order or the generated base and the init that calls it
 *          disagree. It also states which manifests have a C++ class of their
 *          own, the one test both a `<data>` and an `<element>` (§6.5) are
 *          held to, so the two rules can never disagree about a layout + C++
 *          widget. Kept here, in the manifest layer both the validator and
 *          the generator already read, so neither imports the other (§4 of the
 *          house standards: a table two layers share lives in neither).
 * Description: A hybrid is read from the **declared** manifest — a `<view>`
 *              and an `extends` both written — because the registry gives
 *              every composite `u8g2gl_obj` as its base, which would make every
 *              composite look class-backed. Its members are the named elements
 *              of the `<view>`, nested ones included, in document order, that
 *              have a class: a drawing element compiles to a free draw call and
 *              has no object to point at ([D-18]), so it has no member. An
 *              element written inside a nested instance in the `<view>` is
 *              written in this view, so it is a member too; the nested
 *              element's own `<view>` is not, being that element's.
 *              A manifest has a class of its own when it is a C++-only
 *              widget or a hybrid; a layout-only widget is a plain
 *              `u8g2gl_obj` container (§13.12) and a drawing element has free
 *              functions only ([D-18]). Isomorphic; never throws.
 *
 * Exports:
 * - isHybrid():          Whether a manifest is a layout + C++ widget
 * - hasOwnClass():       Whether a manifest has a C++ class of its own
 * - ViewMember:          One member: the element's name, tag, attributes and where it is written
 * - viewMembers():       A hybrid's members, in document order
 * - viewBaseClassName(): The generated base class a hybrid's class derives from
 */

import type { SourceLocation } from '../schema/source-location.js';
import type { WidgetManifest } from '../schema/widget-manifest.js';
import { isElementNode, type WidgetNode } from '../schema/widget-node.js';
import { ROOT_CLASS_MANIFEST, isDrawingElement, type ManifestRegistry } from './manifest-registry.js';

/**
 * @brief Whether a manifest, as declared, is a layout + C++ widget: it has a
 *        `<view>` and declares an `extends`.
 *
 * @param declared The manifest as written (an effective manifest's `declared`),
 *                 or undefined for an unknown tag.
 */
export function isHybrid(declared: WidgetManifest | undefined): boolean {
  return declared?.view !== undefined && declared.extends !== undefined;
}

/**
 * @brief Whether a manifest, as declared, has a C++ class of its own: a
 *        C++-only widget, or a layout + C++ widget, whose class derives from
 *        its generated base (§6.5).
 *
 * What a `<data>`'s and an `<element>`'s access method is called on. A drawing
 * element ([D-18]) has free functions only, and a layout-only widget (a
 * `<view>`, no class) is a plain `u8g2gl_obj` container (§13.12); neither has
 * a method to call. The root class counts, being a class with no `extends`.
 *
 * @param declared The manifest as written.
 */
export function hasOwnClass(declared: WidgetManifest): boolean {
  if (isHybrid(declared)) return true;
  if (declared.view !== undefined || isDrawingElement(declared)) return false;
  return declared.extends !== undefined || declared.name === ROOT_CLASS_MANIFEST;
}

/** One element of a hybrid's `<view>` that its class reaches as a member. */
export interface ViewMember {
  /** The element's `name` as written, which is the member's name. */
  readonly name: string;
  /** Its tag, whose class is the member's pointee. */
  readonly tag: string;
  /** Its attributes as written, which may choose the class (class-variant.ts). */
  readonly written: WidgetNode['attributes'];
  /** Where it is written, for a comment and a diagnostic. */
  readonly loc?: SourceLocation;
}

/**
 * @brief A hybrid's members: every named element of its `<view>` that has a
 *        class, nested ones included, in document order.
 *
 * @param declared  The hybrid's manifest as written.
 * @param manifests The registry, to tell a class from a drawing element. An
 *                  unknown tag is left out: Pass 2 refuses it.
 * @return The members, depth first in document order; empty for a manifest
 *         with no `<view>`.
 */
export function viewMembers(declared: WidgetManifest, manifests: ManifestRegistry): readonly ViewMember[] {
  const members: ViewMember[] = [];
  const visit = (nodes: readonly WidgetNode[]): void => {
    for (const node of nodes) {
      const name = typeof node.attributes.name === 'string' ? node.attributes.name : '';
      const manifest = manifests.get(node.tag);
      if (name !== '' && manifest !== undefined && !isDrawingElement(manifest.declared)) {
        members.push({ name, tag: node.tag, written: node.attributes, ...(node.loc !== undefined ? { loc: node.loc } : {}) });
      }
      visit(node.children.filter(isElementNode));
    }
  };
  visit(declared.view?.children ?? []);
  return members;
}

/**
 * @brief The generated base class a hybrid's own class derives from:
 *        `<name>_view`, in `<name>_view.hpp` beside the other generated units.
 */
export function viewBaseClassName(name: string): string {
  return `${name}_view`;
}
