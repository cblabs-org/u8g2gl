/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/looks.ts
 * Purpose: Works out, once for a whole project, the style each element is
 *          drawn with. An element's named styles, its `style_*` overrides and
 *          its own attributes are all known when the project is generated, so
 *          they are combined here rather than on the device: the firmware gets
 *          one constant per distinct result, in flash, and an element holds a
 *          pointer to it (design_spec §10).
 * Description: A **look** is that combined style. {@link projectLooks} finds
 *              every element's, gives a named style's own constant to an
 *              element that looks exactly like it, and lists the rest once each
 *              in the `ui_looks[]` table, shared by every element whose look is
 *              equal. Equality is on the values as spelled in C++, so
 *              `align="left"` written two ways is one look.
 *
 *              Precedence is §10's: a named style, then a later one, then a
 *              `style_*` override, then the element's own attribute.
 *
 *              A **focus style** goes over the look while the element is
 *              focused, except for what the element says itself, which §10
 *              puts first. The runtime lays the whole focus style on, so where
 *              the two disagree the element's ring entry gets the focus style
 *              less those properties, from the same table.
 *
 *              Only a property whose setter is the runtime's own is part of a
 *              look ({@link stylePropertyOf}). A widget class that declares
 *              another setter for its `font` takes the value itself, as it
 *              does any property of its own.
 *
 * Exports:
 * - LOOKS_TABLE:        The table's name, `ui_looks`
 * - LookProperty:       One property of a look, as written and as C++
 * - Look:               One style the firmware holds, and who uses it
 * - ProjectLooks:       Every look of a project, and each element's
 * - stylePropertyOf():  The style property a `<prop>` sets, if it is one
 * - styleValueProp():   The declaration a style's value is spelled through
 * - declaredProperties(): A `<style>`'s properties, spelled
 * - projectLooks():     Work them out
 */

import type { Globals, StyleDecl, StyleProperty } from '../../schema/globals.js';
import { STYLE_PROPERTIES, styleProperties } from '../../schema/globals.js';
import type { PropDef } from '../../schema/widget-manifest.js';
import type { Screen } from '../../schema/screen.js';
import { namedStyles } from '../../schema/widget-node.js';
import { ROOT_CLASS_MANIFEST, type ManifestRegistry } from '../../manifest/index.js';
import { LOOKS_TABLE, styleIdentifier, type ResolvedScreen } from '../../resolver/index.js';
import type { RealisedElement, RealisedScreen } from '../../realise/index.js';
import { placeScreen, screenInputOf, styleOverridesOf, writtenProperties, type Placement } from './screen-model.js';
import { cppValue } from './value.js';

export { LOOKS_TABLE }; // Spelled once, in mangle.ts, which collision-checks it.

/** One property of a look. */
export interface LookProperty {
  readonly property: StyleProperty;
  /** The value as the author wrote it, for the scene. */
  readonly value: string | number | boolean;
  /** The value as C++, through `cppValue()`. */
  readonly cpp: string;
}

/** One constant style the firmware holds. */
export interface Look {
  /** The C++ expression naming it: `ui_style_<name>`, or `ui_looks[<n>]`. */
  readonly identifier: string;
  /** The `<style>` it is, when an element looks exactly like one. */
  readonly named?: string;
  /** What it sets, in {@link STYLE_PROPERTIES} order. */
  readonly properties: readonly LookProperty[];
  /** Who uses it, for the comment beside it, in document order. */
  readonly users: readonly string[];
}

/** Every look of a project. */
export interface ProjectLooks {
  /** The `ui_looks[]` table, in order. */
  readonly table: readonly Look[];
  /** An element's look, or undefined when nothing about it is styled. */
  readonly lookOf: (element: RealisedElement) => Look | undefined;
  /** A ring member's focus style, or undefined when it declares none. */
  readonly focusOf: (element: RealisedElement) => FocusLook | undefined;
  /** The names of the `<style>`s some element or ring entry points at. */
  readonly usedStyles: ReadonlySet<string>;
  /** Whether some element's look has this property's value from this `<style>`. */
  readonly gives: (style: string, attribute: string) => boolean;
}

/** The style a ring entry points at. */
export interface FocusLook {
  readonly look: Look;
  /** The `focus_style` as written. */
  readonly style: string;
  /** Its properties the element says for itself, so the entry leaves out. */
  readonly omitted: readonly string[];
}

/** What {@link projectLooks} reads: the build's own model. */
export interface LooksInput {
  readonly globals: Pick<Globals, 'styles'>;
  readonly manifests: ManifestRegistry;
  readonly realised: readonly RealisedScreen[];
  /** The same screens, in the same order. */
  readonly resolved: readonly ResolvedScreen[];
}

/** A look being built: its properties by attribute. */
type Properties = Map<string, LookProperty>;

/**
 * @brief The style property a `<prop>` sets, or undefined when it is not one.
 *
 * Its name must be one of §10's ten **and** its setter the runtime's own for
 * that property. The setter is what tells a widget's inherited `font` from a
 * `font` it handles itself: the first is part of its look, the second is a
 * call on its class.
 *
 * @param prop A manifest prop.
 */
export function stylePropertyOf(prop: PropDef): StyleProperty | undefined {
  return STYLE_PROPERTIES.find((property) => property.attribute === prop.name && property.setter === prop.setter);
}

/**
 * @brief The `u8g2gl_obj` prop a `<style>`'s value is spelled through.
 *
 * Every object inherits it, so it is the declaration an element's own attribute
 * of the same name uses; a style property with no such prop has no spelling that
 * agrees with the element's, which is a framework defect, not an author's.
 *
 * @param manifests The effective manifests.
 * @param attribute The style attribute, e.g. `align`.
 */
export function styleValueProp(manifests: ManifestRegistry, attribute: string): PropDef {
  const prop = manifests.get(ROOT_CLASS_MANIFEST)?.api.props.find((candidate) => candidate.name === attribute);
  if (prop === undefined) {
    throw new Error(
      `<${ROOT_CLASS_MANIFEST}> declares no '${attribute}' prop, so a style's '${attribute}' has no spelling ` +
        `shared with an element's own attribute. Declare it in ${ROOT_CLASS_MANIFEST}.xml.`,
    );
  }
  return prop;
}

/**
 * @brief A `<style>`'s declared properties, spelled, in {@link STYLE_PROPERTIES}
 *        order.
 *
 * @param declaration The style, or undefined for one counted but not declared.
 * @param manifests   The effective manifests.
 */
export function declaredProperties(declaration: StyleDecl | undefined, manifests: ManifestRegistry): readonly LookProperty[] {
  if (declaration === undefined) return [];
  return ordered(
    new Map(
      styleProperties(declaration).map(({ attribute, value }) => {
        const property = propertyNamed(attribute);
        return [attribute, { property, value, cpp: cppValue(styleValueProp(manifests, attribute), String(value)) }];
      }),
    ),
  );
}

// propertyNamed
// The table row for an attribute styleProperties() returned, which reads the
// same table, so a miss is a programmer error.
function propertyNamed(attribute: string): StyleProperty {
  const property = STYLE_PROPERTIES.find((candidate) => candidate.attribute === attribute);
  if (property === undefined) throw new Error(`'${attribute}' is not a style property.`);
  return property;
}

// ordered
// A look's properties in the one fixed order, so equal looks compare equal
// however they were written.
function ordered(properties: Properties): readonly LookProperty[] {
  return STYLE_PROPERTIES.flatMap((property) => properties.get(property.attribute) ?? []);
}

// keyOf
// Two looks with one key are the same constant.
function keyOf(properties: readonly LookProperty[]): string {
  return properties.map(({ property, cpp }) => `${property.attribute}=${cpp}`).join('\n');
}

// ownProperties
// What an element says for itself: its `style_*` overrides, then its own
// attributes, which win over them. A value of the wrong type is left out: the
// screen unit reports it, and a build with an error is never written.
//   placement — the element's manifest and model
function ownProperties(placement: Placement): Properties {
  const own: Properties = new Map();
  const add = (prop: PropDef, value: string): void => {
    const property = stylePropertyOf(prop);
    if (property === undefined) return;
    try {
      own.set(prop.name, { property, value, cpp: cppValue(prop, value) });
    } catch {
      own.delete(prop.name);
    }
  };
  for (const { prop, value } of styleOverridesOf(placement).applied) add(prop, value);
  for (const { prop, literal } of writtenProperties(placement)) add(prop, literal);
  return own;
}

/**
 * @brief Works out every element's look, and every ring entry's focus style.
 *
 * @param input Globals, manifests, and every screen realised and resolved.
 * @return The table and each element's place in it. Deterministic: screens in
 *         load order, elements in object order (§13.9).
 */
export function projectLooks(input: LooksInput): ProjectLooks {
  // --- Step 1: The <style>s, each one a look in its own right ---
  // A screen's own style of a global one's name is that style's override, and
  // one constant (styles.ts), so the last declared is the one in force.
  const declarations = new Map<string, StyleDecl>();
  const screens: readonly Screen[] = input.realised.map((screen) => screen.screen);
  for (const style of [...(input.globals.styles ?? []), ...screens.flatMap((screen) => screen.styles ?? [])]) {
    declarations.set(style.name, style);
  }
  const named = new Map<string, Look & { users: string[] }>();
  const byKey = new Map<string, Look & { users: string[] }>();
  for (const [name, declaration] of declarations) {
    const properties = declaredProperties(declaration, input.manifests);
    const look = { identifier: styleIdentifier(name), named: name, properties, users: [] };
    named.set(name, look);
    if (!byKey.has(keyOf(properties))) byKey.set(keyOf(properties), look);
  }

  // --- Step 2: Each distinct look once, in the order it is first needed ---
  const table: (Look & { users: string[] })[] = [];
  const usedStyles = new Set<string>();
  const given = new Set<string>();
  const use = (properties: readonly LookProperty[], user: string): Look => {
    const key = keyOf(properties);
    let look = byKey.get(key);
    if (look === undefined) {
      look = { identifier: `${LOOKS_TABLE}[${table.length}]`, properties, users: [] };
      table.push(look);
      byKey.set(key, look);
    }
    look.users.push(user);
    if (look.named !== undefined) usedStyles.add(look.named);
    return look;
  };

  // --- Step 3: Every element, then every ring entry ---
  const looks = new Map<RealisedElement, Look>();
  const focus = new Map<RealisedElement, FocusLook>();
  input.realised.forEach((screen, index) => {
    const resolved = input.resolved[index];
    if (resolved === undefined) {
      throw new Error(`Screen '${screen.screen.name}' has no worked-out geometry at position ${index}: a fault in u8g2gl.`);
    }
    const { placements } = placeScreen(screen, resolved, input.manifests);
    const stops = new Map((screenInputOf(screen).ring?.stops ?? []).map((stop) => [stop.object, stop.focusStyle]));
    for (const element of screen.objects) {
      const placement = placements.get(element);
      if (placement === undefined) {
        throw new Error(`'${element.identifier}' was not placed, so its look cannot be worked out.`);
      }
      const user = `${screen.screen.name}.${element.identifier}`;
      const own = ownProperties(placement);
      const properties: Properties = new Map();
      const from = new Map<string, string>();
      for (const name of namedStyles(placement.absolute.node)) {
        for (const property of named.get(name)?.properties ?? []) {
          properties.set(property.property.attribute, property);
          from.set(property.property.attribute, name);
        }
      }
      for (const [attribute, property] of own) {
        properties.set(attribute, property);
        from.delete(attribute);
      }
      for (const [attribute, name] of from) given.add(`${name}.${attribute}`);
      if (properties.size > 0) looks.set(element, use(ordered(properties), user));

      const style = stops.get(element);
      const focused = style === undefined ? undefined : named.get(style);
      if (style === undefined || focused === undefined) continue;
      const kept = focused.properties.filter(({ property, cpp }) => {
        const mine = own.get(property.attribute);
        return mine === undefined || mine.cpp === cpp;
      });
      const omitted = focused.properties.filter((property) => !kept.includes(property)).map(({ property }) => property.attribute);
      if (omitted.length === 0) {
        focused.users.push(`${user} when focused`);
        usedStyles.add(style);
        focus.set(element, { look: focused, style, omitted });
      } else {
        focus.set(element, { look: use(kept, `${user} when focused: ${style} without ${omitted.join(', ')}`), style, omitted });
      }
    }
  });

  return {
    table,
    lookOf: (element) => looks.get(element),
    focusOf: (element) => focus.get(element),
    usedStyles,
    gives: (style, attribute) => given.has(`${style}.${attribute}`),
  };
}
