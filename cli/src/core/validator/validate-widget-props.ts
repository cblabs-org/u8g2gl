/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/validate-widget-props.ts
 * Purpose: Pass 4 — checks every element instance's attributes against the
 *          effective manifest of its tag (§13.1, §13.2). One body for plain
 *          widgets and composites alike, because [D-18] leaves one element
 *          vocabulary: two copies of this logic had already drifted apart
 *          twice (PR-3R WO5b, WO6), and unifying them is how those were found.
 * Description: For each instance with a known tag, reports attributes the
 *              effective manifest (inherited props and bindings included) does
 *              not declare, missing required props, and enum values outside the
 *              declared set, and `flag="disabled"` on a drawing element, which
 *              has no object to disable (§8.4). Layout and identity attributes in
 *              COMMON_ATTRIBUTES and `style_*` overrides are accepted, except that
 *              an anchor is inapplicable to an element that is not rectangular,
 *              and `hcenter` / `vcenter` must be `true` or `false` (§7.2, PR-04
 *              WO7b). **Every `type="bool"` prop takes that same strictness**
 *              (PR-04 WO9): only `hidden` was ever value-checked, so
 *              `filled="yes"` validated and reached emission, where §13.2's
 *              value helper has no `bool` spelling for it. Unknown tags are
 *              Pass 2's concern and are skipped here.
 *
 *              PR-04 WO11b closed three places where `validate` disagreed with
 *              `generate`: a required prop is satisfied by a geometry binding, a
 *              `style_*` override or a named style that declares it, not only by
 *              the attribute (WO10b finding 1); every `style_*` override must
 *              name a property the element sets and fit its type (WO10 finding
 *              8); and a drawing element, which has no object, may carry no
 *              style at all (§13.5) — each refused with the code emission used.
 *              PR-4R WO2 narrowed overrides to §10's ten style properties
 *              (`isStyleAttribute`, the rule the screen model applies too), so
 *              `style_text` is refused although a label has a `text` setter.
 *
 *              Once, never twice (PR-04 WO7b): every check runs on the elements
 *              as written — screens and each composite's `<view>` — so a template
 *              defect is reported once however often it is instantiated. The one
 *              exception is a value that was a `$prop` there: it is unknowable as
 *              written, so the enum and centring checks run again on the expanded
 *              tree for exactly the attributes expansion substituted, located at
 *              the element that uses the value with its instance named — unless
 *              the argument is fixed by the template (reported once, no chain) or
 *              this pass already reported the same code at the argument itself.
 *
 * Exports:
 * - COMMON_ATTRIBUTES: The attributes every element accepts, no manifest declaring them
 * - validateWidgetProps(input): Runs Pass 4 element property validation
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { compareCodeUnits } from '../order.js';
import { retiredAttribute, retiredValue } from '../schema/file-vocabulary.js';
import type { SourceLocation } from '../schema/source-location.js';
import { isElementNode, namedStyles, type WidgetNode, type WidgetNodeChild } from '../schema/widget-node.js';
import { exclusiveAttributes, inertAttributes, inertConditions } from './inert-attributes.js';
import { newerAttributes, newerDeclarations, newerScreenCallbacks } from './newer-attributes.js';
import { checkStaticChildren } from './static-child-rules.js';
import { isDrawingElement, OBJECT_ONLY_FLAGS, type EffectiveManifest, type ManifestRegistry } from '../manifest/manifest-registry.js';
import { findClosest } from '../catalogue/edit-distance.js';
import { BOOLEAN_VALUES, booleanValueError, enumValueError, numberBoundsError, pointsError } from './value-rules.js';
import { GEOMETRY_BINDINGS, INT32_MAX, INT32_MIN, isRectangular, walkExpanded } from '../resolver/index.js';
import type { PropDef } from '../schema/widget-manifest.js';
import {
  COLOR_VALUES,
  isStyleAttribute,
  STYLE_ATTRIBUTES,
  styleProperties,
  type Globals,
  type StyleDecl,
} from '../schema/globals.js';
import type { Screen } from '../schema/screen.js';
import type { ValidateInput } from './validate.js';
import { pipelineOf } from './shared-model.js';
import { propReferenceIn, reportSubstituted, unsubstitutedPlaceholder } from './substituted-values.js';

/**
 * The anchor attributes (§7.2). They name the layout contract, not elements
 * ([D-17]); which elements may carry them is read from the manifest.
 */
const ANCHOR_ATTRIBUTES: readonly string[] = ['right', 'bottom', 'hcenter', 'vcenter'];

/** The centring switches, which are strict booleans (§7.2). */
const CENTRING_ATTRIBUTES: readonly string[] = ['hcenter', 'vcenter'];

/**
 * The attributes held to a strict boolean by the **layout and visibility
 * contract**, whatever element carries them. The centring switches are §7.2's;
 * `hidden` joins them in PR-04 WO8a, because `hidden="yes"` used to parse to
 * `false` and the element simply rendered, with nothing said (WO7b finding 3).
 * These are contract names, not element knowledge ([D-17]) — `hidden` is
 * accepted only where the manifest declares it.
 *
 * It is the floor, not the whole set: {@link booleanAttributesOf} adds every
 * `type="bool"` prop the element's own manifest declares.
 */
const BOOLEAN_ATTRIBUTES: readonly string[] = ['hcenter', 'vcenter', 'hidden'];


// booleanAttributesOf
// Every attribute on one element that must be `true` or `false`: the contract
// names above, plus every `type="bool"` prop its manifest declares — read from
// the manifest, never a tag list ([D-17]), so a custom element's own bool prop
// is checked exactly as `filled` is.
//
// Before PR-04 WO9 only `hidden` was value-checked, so `filled="yes"` validated
// and reached emission (WO8a finding 2, confirmed end to end) — where §13.2's
// value helper has no `bool` spelling for `yes` and could only have guessed. A
// bool is a two-member set, so it gets the strictness §7.2 gives `hcenter`.
//
// `hidden` is declared `type="bool"` on `u8g2gl_obj`, so it arrives from both
// sources; the list is deduplicated, or every `hidden="yes"` would be reported
// twice for one mistake.
//   manifest — effective manifest for the element's tag
function booleanAttributesOf(manifest: EffectiveManifest): readonly string[] {
  const names = [...BOOLEAN_ATTRIBUTES];
  for (const prop of manifest.api.props) {
    if (prop.type === 'bool' && !names.includes(prop.name)) {
      names.push(prop.name);
    }
  }
  return names;
}

/**
 * Identity, anchor and style attributes valid on every element, which no
 * manifest declares because none reaches a setter or a draw call: `name` is
 * identity ([U-1]); the anchors are resolved to literal coordinates at build
 * time ([D-7]); styles are applied by the generator (§10, §12.2). In the order
 * the reference documents them.
 *
 * Deliberately **not** here: `x`, `y`, `width`, `height` and `hidden`. Those
 * are real properties, accepted only where the effective manifest declares
 * them (PR-04 WO3) — so `x` on a `<u8g2gl_line>` or a literal `hidden` on a
 * drawing element is an unknown attribute, not silently ignored. A drawing
 * element is hidden through a `<bind_flag_if_*>` child (§6.2).
 *
 * Exported so the element reference (scripts/gen-reference.mjs) documents
 * exactly the list this pass accepts, rather than a copy of it (D-1 WO2a).
 * Accepted is not the same as applicable: Pass 6 refuses an anchor on an
 * element that is not rectangular, Pass 4 a style on a drawing element, and
 * Pass 11 warns of a `focus_style` that can never apply.
 */
export const COMMON_ATTRIBUTES: readonly string[] = [
  'name',
  'right',
  'bottom',
  'hcenter',
  'vcenter',
  'style',
  'focus_style',
];

// ACCEPTED_COMMON_ATTRIBUTES
// COMMON_ATTRIBUTES, plus `focusStyle`, which is not an authored attribute: the
// parser mirrors `focus_style` into it (parse-widget-tree.ts) and
// validate-references.ts reads it, so it must be admitted or every
// `focus_style` would report a phantom attribute.
const ACCEPTED_COMMON_ATTRIBUTES: ReadonlySet<string> = new Set([...COMMON_ATTRIBUTES, 'focusStyle']);

function createPropDiagnostic(
  code: string,
  message: string,
  loc: SourceLocation | undefined,
  offendingText?: string,
  suggestions?: readonly string[],
): Diagnostic {
  return {
    code,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    ...(offendingText ? { offendingText } : {}),
    ...(suggestions && suggestions.length > 0 ? { suggestions } : {}),
  };
}

function walkNodes(
  children: readonly WidgetNodeChild[],
  visitor: (node: WidgetNode) => void,
): void {
  for (const child of children) {
    if (isElementNode(child)) {
      visitor(child);
      if (child.children && child.children.length > 0) {
        walkNodes(child.children, visitor);
      }
    }
  }
}

/**
 * Each manifest's accepted attribute names, made once per manifest: they depend
 * on the manifest alone, and building them for every element on every run was
 * steady garbage in the designer's per-frame validation. Valid only while a manifest is not
 * mutated in place: the names are keyed by the manifest's identity.
 */
const DECLARED_NAMES = new WeakMap<EffectiveManifest, ReadonlySet<string>>();

// declaredNamesOf
// Every prop, binding and binding format companion (e.g. bind_text_fmt) a
// manifest declares, in declaration order.
function declaredNamesOf(manifest: EffectiveManifest): ReadonlySet<string> {
  let names = DECLARED_NAMES.get(manifest);
  if (names !== undefined) return names;
  const declared = new Set<string>();
  for (const prop of manifest.api.props) {
    declared.add(prop.name);
  }
  for (const binding of manifest.api.bindings) {
    declared.add(binding.name);
    if (binding.fmt) {
      declared.add(binding.fmt);
    }
  }
  names = declared;
  DECLARED_NAMES.set(manifest, names);
  return names;
}

// unknownAttributeMessage
// The UNKNOWN_ATTRIBUTE message. A binding some other element declares gets a
// message saying so (D-1 WO2b): `bind_text` on a clock is not a typo but a
// binding the clock does not take, because it draws no bound text, and the
// author is better told which elements do and what this one binds instead.
//   attribute — the attribute as written
//   tag       — the element's tag
//   manifest  — its effective manifest
//   owners    — the other tags whose manifest declares @p attribute as a binding
function unknownAttributeMessage(
  attribute: string,
  tag: string,
  manifest: EffectiveManifest,
  owners: readonly string[],
): string {
  if (owners.length === 0) {
    return `Unknown attribute '${attribute}' on <${tag}>.`;
  }
  const own = [...new Set(manifest.api.bindings.map((binding) => binding.name))];
  return (
    `Unknown attribute '${attribute}' on <${tag}>: <${tag}> takes no such binding. '${attribute}' is ` +
    `declared only by ${owners.map((owner) => `<${owner}>`).join(', ')}` +
    (own.length > 0 ? `; <${tag}> binds ${own.join(', ')}` : `; <${tag}> takes no binding`) +
    '.'
  );
}

// checkInstanceProps
// Checks one element instance against its tag's effective manifest: unknown
// attributes, missing required props, out-of-range enum values — in that order.
//   node     — the instance as parsed from a screen
//   manifest — effective manifest for node.tag, inheritance already merged
//   atScreenLevel — whether the element is written in a screen rather than in a
//                   composite's `<view>`, where a `$prop` has no meaning
//   styles   — the named styles in scope, for a style that supplies a required prop
//   manifests — the registry, for a prop only another class of the element has
function checkInstanceProps(
  node: WidgetNode,
  manifest: EffectiveManifest,
  atScreenLevel: boolean,
  styles: StyleScope,
  bindingOwners: (attribute: string) => readonly string[],
  manifests: ManifestRegistry,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  // --- Step 1: Every attribute name the element accepts ---
  const declaredNames = declaredNamesOf(manifest);

  // --- Step 2: Reject attributes nothing declares ---
  for (const [attrName, attrVal] of Object.entries(node.attributes)) {
    if (attrVal === undefined) {
      continue;
    }
    if (ACCEPTED_COMMON_ATTRIBUTES.has(attrName) || attrName.startsWith('style_')) {
      continue;
    }
    if (declaredNames.has(attrName)) {
      continue;
    }
    // The element's own, or one it had from the element it extends.
    const retired = manifest.chain.map((tag) => retiredAttribute(tag, attrName)).find((word) => word !== undefined);
    diagnostics.push(
      createPropDiagnostic(
        DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
        retired === undefined
          ? unknownAttributeMessage(attrName, node.tag, manifest, bindingOwners(attrName))
          : `Unknown attribute '${attrName}' on <${node.tag}>: ${retired.remedy}.`,
        node.attributeNameLocs?.[attrName] ?? node.loc,
        attrName,
        retired?.instead === undefined ? findClosest(attrName, [...COMMON_ATTRIBUTES, ...declaredNames]) : [retired.instead],
      ),
    );
  }

  // --- Step 3: Require mandatory props ---
  // Written, bound or styled all count (PR-04 WO11b); see missingRequired. A
  // named style that is still a `$`-reference is unknowable here, so the check
  // waits for the expanded tree (checkSubstitutedValues) rather than guessing.
  if (!namedStyles(node).some((name) => name.startsWith('$'))) {
    diagnostics.push(...missingRequired(node, manifest, styles));
  }

  // --- Step 4: Check enum values against the declared set ---
  // A `$`-prefixed value is a composite template parameter, resolved at
  // expansion time; its value is not knowable here (see checkSubstitutedValues).
  for (const prop of manifest.api.props) {
    const diagnostic = checkEnumValue(node, prop.name, manifest);
    if (diagnostic !== undefined) {
      diagnostics.push(diagnostic);
    }
  }

  // --- Step 4b: Anchors only on a rectangular element; centring switches are booleans (§7.2) ---
  if (!isRectangular(manifest)) {
    for (const anchor of ANCHOR_ATTRIBUTES) {
      const value = node.attributes[anchor];
      if (typeof value !== 'string' || (CENTRING_ATTRIBUTES.includes(anchor) && value === 'false')) {
        continue;
      }
      diagnostics.push(
        createPropDiagnostic(
          DIAGNOSTIC_CODES.INAPPLICABLE_ANCHOR,
          `Anchor '${anchor}' cannot apply to ${describeNode(node)}: anchors apply only to rectangular ` +
            `elements, whose manifest declares x, y, width and height, and <${node.tag}> does not.`,
          node.attributeNameLocs?.[anchor] ?? node.loc,
          anchor,
        ),
      );
    }
  }
  for (const attribute of booleanAttributesOf(manifest)) {
    const diagnostic = checkBooleanValue(node, attribute);
    if (diagnostic !== undefined) {
      diagnostics.push(diagnostic);
    }
  }

  // --- Step 4c: A `$prop` written outside any composite can never be substituted ---
  if (atScreenLevel) {
    diagnostics.push(...screenLevelPlaceholders(node, manifest));
  }

  // --- Step 4d: Styles, and each `style_*` override, against what they override (§10) ---
  diagnostics.push(...checkStyles(node, manifest, atScreenLevel));

  // --- Step 4e: Attributes that do nothing here, and pairs that cannot both be written ---
  diagnostics.push(...inertAttributes(node, manifest, manifests), ...inertConditions(node), ...exclusiveAttributes(node, manifest));

  // --- Step 5: Flag directives must name a flag the element can carry ---
  // §8.4 fixes the flag set, so it is not declared per element; the registry
  // spells both the set and the drawing-element test once (PR-04 WO8a).
  // `hidden` applies to every element — an object flag, or a draw-time guard on
  // a drawing element (§13.5). `disabled` is interaction state on an object,
  // and a drawing element has none (PR-04 WO5a).
  if (isDrawingElement(manifest.declared)) {
    for (const child of node.children) {
      if ('kind' in child && child.kind === 'binding' && child.flag !== undefined && OBJECT_ONLY_FLAGS.includes(child.flag)) {
        diagnostics.push(
          createPropDiagnostic(
            DIAGNOSTIC_CODES.INAPPLICABLE_FLAG,
            `Flag '${child.flag}' in <${child.type}> cannot apply to <${node.tag}>: it is a drawing ` +
              `element (draw= props only) with no object to disable. Only 'hidden' applies to a ` +
              `drawing element.`,
            child.loc ?? node.loc,
            child.flag,
          ),
        );
      }
    }
  }

  return diagnostics;
}

/** The named styles in scope for an element, by name (§10). */
export type StyleScope = ReadonlyMap<string, StyleDecl>;

// styleScope
// What a named style on an element can resolve to: the global styles, and on a
// screen that screen's own, which override a global style of the same name —
// the one `ui_style_<name>` mangle.ts keys them as. A composite's `<view>` sees
// only the globals: its template is shared by every screen.
//   globals — the project's globals
//   screen  — the screen the element is written in, if it is written in one
export function styleScope(globals: Globals | undefined, screen: Screen | undefined): StyleScope {
  const scope = new Map<string, StyleDecl>();
  for (const style of [...(globals?.styles ?? []), ...(screen?.styles ?? [])]) {
    scope.set(style.name, style);
  }
  return scope;
}

// suppliedByStyle
// Whether a named style the element applies declares a property of this name.
// Which `<style>` attribute is which property is `styleProperties()`'s one
// table, the one the styles unit is emitted from, so a style counts here
// exactly when it would set the property at init (§10, §13.7).
//   node   — the element
//   name   — the property
//   styles — the named styles in scope
function suppliedByStyle(node: WidgetNode, name: string, styles: StyleScope): boolean {
  return namedStyles(node).some((style) => {
    const declaration = styles.get(style);
    return declaration !== undefined && styleProperties(declaration).some((property) => property.attribute === name);
  });
}

// missingRequired
// The MISSING_REQUIRED diagnostic for each required prop nothing supplies.
//
// A value can come from four places, and any one satisfies `required` (PR-04
// WO11b, WO10b finding 1): the attribute written; a geometry binding for it
// ([D-20] — `bind_x` supplies `x`, from the resolver's one table); a `style_*`
// override of it, if it is one of §10's ten (any other override is refused and
// never applied, PR-4R WO2); or a named style the element applies that declares
// it (§10).
// Before, only the first counted, so a label had to write `font=` beside the
// style that already set it, and the fixture wrote `x="0"` beside `bind_x`.
//
// A prop declared `required` *and* defaulted is an invalid declaration, which
// Pass 1 reports once at the declaration (OVERCONSTRAINED, WO7b). Reporting a
// missing attribute here as well would make one mistake read as several
// defects — one per instance — so the declaration is reported and the instances
// are left alone (PR-04 WO7b finding 5).
//   node     — the element, as written or as expanded
//   manifest — its effective manifest
//   styles   — the named styles in scope
function missingRequired(node: WidgetNode, manifest: EffectiveManifest, styles: StyleScope): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  // What a prop that is on asks for, by the name of what it asks.
  const neededBy = new Map(
    manifest.api.props.flatMap((prop): [string, string][] => {
      const value = node.attributes[prop.name];
      if (prop.needs !== undefined && value === 'true') return [[prop.needs, `${prop.name}="true"`]];
      return prop.drawnIn !== undefined && value !== undefined && value !== '' ? [[prop.drawnIn, prop.name]] : [];
    }),
  );
  for (const prop of manifest.api.props) {
    const asker = neededBy.get(prop.name);
    if (asker === undefined && (!prop.required || prop.default !== undefined)) {
      continue;
    }
    const written = node.attributes[prop.name];
    const binding = GEOMETRY_BINDINGS.find((entry) => entry.attribute === prop.name);
    const supplied =
      (written !== undefined && written !== '') ||
      (binding !== undefined && node.attributes[binding.binding] !== undefined) ||
      (isStyleAttribute(prop.name) && node.styleOverrides[prop.name] !== undefined) ||
      suppliedByStyle(node, prop.name, styles);
    if (!supplied) {
      diagnostics.push(
        createPropDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          asker === undefined
            ? `Missing required attribute '${prop.name}' on <${node.tag}>.`
            : `${asker} on <${node.tag}> needs ${/^[aeiou]/.test(prop.name) ? 'an' : 'a'} ${prop.name}: write ${prop.name}${isStyleAttribute(prop.name) ? ', or use a style that has one' : ''}.`,
          node.loc,
          prop.name,
        ),
      );
    }
  }
  return diagnostics;
}

// checkStyleOverride
// One `style_<name>` override's value against the property it overrides (§10).
// The element's own `<prop>` of that name is what the override is applied
// through — the screen model's `styleOverridesOf`, and so the same setter and
// §13.2 spelling as the attribute — so it is the prop's type the value must
// fit. The rule is the value helper's, stated as a diagnostic: an override is
// never resolved, so an `int` must be a literal, not an expression. A font is
// Pass 2's (UNKNOWN_FONT), a `$`-reference is not yet a value.
//   node  — the element
//   name  — the property overridden, e.g. `align`
//   value — the override's value as written
//   prop  — the element's declaration of that property
function checkStyleOverride(node: WidgetNode, name: string, value: string, prop: PropDef): Diagnostic | undefined {
  if (value.startsWith('$')) {
    return undefined;
  }
  const attribute = `style_${name}`;
  const loc = node.attributeLocs?.[attribute] ?? node.loc;
  // TYPE_MISMATCH throughout, the code emission refused these with, so a
  // document `generate` used to refuse is refused with the same code.
  const invalid = (allowed: readonly string[], kind: string): Diagnostic =>
    createPropDiagnostic(
      DIAGNOSTIC_CODES.TYPE_MISMATCH,
      `Invalid value '${value}' for '${attribute}' on ${describeNode(node)}: it overrides '${name}', ` +
        `which is ${kind}: one of ${allowed.join(', ')}.`,
      loc,
      value,
      findClosest(value, allowed),
    );
  switch (prop.type) {
    case 'bool':
      return BOOLEAN_VALUES.includes(value) ? undefined : invalid(BOOLEAN_VALUES, 'a boolean');
    case 'color':
      return (COLOR_VALUES as readonly string[]).includes(value) ? undefined : invalid(COLOR_VALUES, 'a draw colour');
    case 'enum': {
      const allowed = (prop.values ?? '').split(',').map((member) => member.trim());
      return allowed.includes(value) ? undefined : invalid(allowed, 'an enum');
    }
    case 'int': {
      const literal = /^-?\d+$/.test(value.trim()) ? Number(value.trim()) : undefined;
      if (literal !== undefined && literal >= INT32_MIN && literal <= INT32_MAX) {
        return numberBoundsError(prop, value, `'${attribute}' on ${describeNode(node)}`, loc);
      }
      const retired = retiredValue(attribute, value);
      if (retired !== undefined) {
        return createPropDiagnostic(
          DIAGNOSTIC_CODES.TYPE_MISMATCH,
          `'${attribute}' on ${describeNode(node)} ${retired.why}.`,
          loc,
          value,
          [retired.instead],
        );
      }
      return createPropDiagnostic(
        DIAGNOSTIC_CODES.TYPE_MISMATCH,
        `'${attribute}="${value}"' on ${describeNode(node)} overrides '${name}', an int, but is not an integer ` +
          `literal within int32_t: an override is applied as written, not evaluated.`,
        loc,
        value,
      );
    }
    default:
      return undefined;
  }
}

// checkStyles
// Named styles and `style_*` overrides against what they can apply to (§10) —
// until PR-04 WO11b only `style_font` was ever checked (WO10 finding 8), and
// emission refused the rest:
// - a drawing element compiles to a draw call with no object, so it has
//   nothing to apply a style to (§13.5); a named style on one is refused here,
//   with the code emission used;
// - an override must name one of §10's ten style properties
//   (isStyleAttribute, PR-4R WO2) — even a prop the element has a setter for is
//   refused otherwise, because §10 restricts inline overrides to styling;
// - it must name a property the element sets through a setter — the one it is
//   applied through — or there is no setter to call ([D-17]);
// - its value must fit that property's type (checkStyleOverride).
//   node          — the element as written
//   manifest      — its effective manifest
//   atScreenLevel — whether it is written in a screen, where a `$prop` means nothing
function checkStyles(node: WidgetNode, manifest: EffectiveManifest, atScreenLevel: boolean): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  // --- Step 1: A drawing element has no object to style ---
  if (isDrawingElement(manifest.declared) && namedStyles(node).length > 0) {
    diagnostics.push(
      createPropDiagnostic(
        DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
        `${describeNode(node)} has a style, but it compiles to a draw call with no object to apply ` +
          `one to. Remove the style.`,
        node.attributeNameLocs?.style ?? node.loc,
        'style',
      ),
    );
  }

  // --- Step 2: Each override names one of §10's ten, which the element sets, and fits its type ---
  // Unless the plain attribute is the remedy (below), the ten this element can
  // take are the only useful suggestions: offering a setter prop outside them
  // would suggest another refusal.
  const settable = manifest.api.props
    .filter((candidate) => candidate.setter !== undefined && isStyleAttribute(candidate.name))
    .map((candidate) => candidate.name);
  for (const [name, value] of Object.entries(node.styleOverrides)) {
    const attribute = `style_${name}`;
    if (!isStyleAttribute(name)) {
      // Refused even when the element has a setter for it (§10, PR-4R WO2): the
      // one rule the screen model also applies, so no target applies it. When
      // the element declares the prop, the attribute is what the author meant,
      // and it is then the only suggestion: suggestions are machine-applicable
      // ([D-16]), and the closest of the ten by spelling would rewrite the
      // override into a different property (style_text into style_font).
      const declared = manifest.api.props.some((candidate) => candidate.name === name);
      const remedy = declared ? ` Write it as the attribute '${name}' instead.` : '';
      const suggestions = declared
        ? [name]
        : findClosest(name, settable).map((candidate) => `style_${candidate}`);
      diagnostics.push(
        createPropDiagnostic(
          DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
          `'${attribute}' on ${describeNode(node)} is not a style override: inline overrides are limited to ` +
            `the style properties (${STYLE_ATTRIBUTES.join(', ')}).${remedy}`,
          node.attributeNameLocs?.[attribute] ?? node.loc,
          attribute,
          suggestions,
        ),
      );
      continue;
    }
    const prop = manifest.api.props.find((candidate) => candidate.name === name && candidate.setter !== undefined);
    if (prop === undefined) {
      diagnostics.push(
        createPropDiagnostic(
          DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
          `'${attribute}' on ${describeNode(node)} overrides '${name}', which <${node.tag}> does not declare as a ` +
            `property it sets, so there is no setter to apply it with.`,
          node.attributeNameLocs?.[attribute] ?? node.loc,
          attribute,
          findClosest(name, settable).map((candidate) => `style_${candidate}`),
        ),
      );
      continue;
    }
    if (atScreenLevel) {
      const reference = propReferenceIn(value);
      if (reference !== undefined && prop.type !== 'font') {
        // A font's `$` is Pass 2's, through the same helper.
        diagnostics.push(
          unsubstitutedPlaceholder(reference, `'${attribute}' on ${describeNode(node)}`, node.attributeLocs?.[attribute] ?? node.loc),
        );
        continue;
      }
    }
    const diagnostic = checkStyleOverride(node, name, value, prop);
    if (diagnostic !== undefined) {
      diagnostics.push(diagnostic);
    }
  }
  return diagnostics;
}

// describeNode
// "<u8g2gl_circle> 'dot'", or "<u8g2gl_circle>" when unnamed.
function describeNode(node: WidgetNode): string {
  const name = node.attributes.name;
  return typeof name === 'string' && name !== '' ? `<${node.tag}> '${name}'` : `<${node.tag}>`;
}

// checkEnumValue
// The INVALID_ENUM_VALUE diagnostic for one attribute, if the manifest declares
// it as an enum or a colour and its value is known and outside the set; or, for
// a list of corners, what stops it being drawn.
//   node      — the element
//   attribute — the attribute to check
//   manifest  — effective manifest for node.tag
function checkEnumValue(node: WidgetNode, attribute: string, manifest: EffectiveManifest): Diagnostic | undefined {
  const prop = manifest.api.props.find((p) => p.name === attribute);
  if (prop?.type === 'points') {
    const written = node.attributes[attribute];
    return typeof written === 'string' ? pointsError(written, `'${attribute}' on ${describeNode(node)}`, node.attributeLocs?.[attribute] ?? node.loc) : undefined;
  }
  const allowed = prop?.type === 'color' ? COLOR_VALUES : prop?.type === 'enum' ? prop.values?.split(',').map((member) => member.trim()) : undefined;
  if (prop === undefined || allowed === undefined) {
    return undefined;
  }
  const rawVal = node.attributes[attribute];
  if (typeof rawVal !== 'string' || rawVal === '' || rawVal.startsWith('$')) {
    return undefined;
  }
  // The one rule (value-rules.ts), shared with a `<style>`'s own property.
  return enumValueError(
    rawVal,
    allowed,
    prop.name,
    `<${node.tag}>`,
    node.attributeLocs?.[prop.name] ?? node.loc,
  );
}

// screenLevelPlaceholders
// A `$prop` in an enum or boolean attribute written outside any composite's
// `<view>`. The enum and boolean checks skip such a value as "not yet knowable",
// which is true inside a template and false in a screen, where nothing will ever
// substitute it (PR-04 WO7b findings 3 and 4). Fonts, images and styles are
// Pass 2's, through the same helper; geometry is Pass 6's UNRESOLVED_VALUE.
//   node     — the element as written in a screen
//   manifest — effective manifest for node.tag
function screenLevelPlaceholders(node: WidgetNode, manifest: EffectiveManifest): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const checked = new Set<string>();
  const check = (attribute: string): void => {
    if (checked.has(attribute)) {
      return;
    }
    checked.add(attribute);
    const reference = propReferenceIn(node.attributes[attribute]);
    if (reference !== undefined) {
      diagnostics.push(
        unsubstitutedPlaceholder(
          reference,
          `'${attribute}' on ${describeNode(node)}`,
          node.attributeLocs?.[attribute] ?? node.loc,
        ),
      );
    }
  };

  for (const prop of manifest.api.props) {
    if (prop.type === 'enum') {
      check(prop.name);
    }
  }
  for (const attribute of booleanAttributesOf(manifest)) {
    check(attribute);
  }
  return diagnostics;
}

// checkBooleanValue
// The INVALID_ENUM_VALUE diagnostic for a boolean attribute — `hcenter`,
// `vcenter` or `hidden` — whose value is neither `true` nor `false` (§7.2). The
// same code as an enum: a boolean is a two-member set, and the suggestions carry
// both members. A value the parser already turned into a real boolean is not a
// string and needs no check; a `$`-reference is not yet a value, and outside a
// composite it is screenLevelPlaceholders' to report.
//   node      — the element
//   attribute — `hcenter`, `vcenter` or `hidden`
function checkBooleanValue(node: WidgetNode, attribute: string): Diagnostic | undefined {
  const value = node.attributes[attribute];
  if (typeof value !== 'string') {
    return undefined;
  }
  // The one rule (value-rules.ts), shared with a `<style>`'s own property.
  return booleanValueError(value, `'${attribute}' on ${describeNode(node)}`, node.attributeLocs?.[attribute] ?? node.loc);
}

// checkSubstitutedValues
// The enum and centring checks for the values composite expansion substituted —
// the ones Step 4 skipped as `$`-references (PR-04 WO7 F5). Nothing else is
// checked again: every other value was checked as written.
//   input       — validator input
//   diagnostics — output; also read, so a fact already reported at the argument is not repeated
function checkSubstitutedValues(input: ValidateInput, diagnostics: Diagnostic[]): void {
  const { manifests } = input;
  const expansion = pipelineOf(input).expansion;
  const report = reportSubstituted(diagnostics);
  for (const screen of expansion.screens) {
    const styles = styleScope(input.globals, screen.screen);
    walkExpanded(screen.elements, (element) => {
      const manifest = manifests.get(element.node.tag);
      if (manifest === undefined) {
        return;
      }
      // A required prop a `$`-named style may supply was left for here (Step 3
      // of checkInstanceProps): the style's name is known now.
      const styleSubstitution = (element.substitutions ?? []).find(
        (substitution) => substitution.attribute === 'style' || substitution.styleChild !== undefined,
      );
      if (styleSubstitution !== undefined) {
        for (const diagnostic of missingRequired(element.node, manifest, styles)) {
          report(diagnostic, styleSubstitution, element);
        }
      }
      for (const substitution of element.substitutions ?? []) {
        const { attribute } = substitution;
        if (substitution.styleChild !== undefined) {
          continue; // A `<style name="$s">` value is not an attribute: Pass 2's.
        }
        const overridden = attribute.startsWith('style_') ? attribute.slice('style_'.length) : undefined;
        // A non-§10 override was refused as written (checkStyles); its value is
        // not a style value, so it is not checked as one here.
        const overriddenProp =
          overridden === undefined || !isStyleAttribute(overridden)
            ? undefined
            : manifest.api.props.find((prop) => prop.name === overridden && prop.setter !== undefined);
        const overrideValue = overridden === undefined ? undefined : element.node.styleOverrides[overridden];
        const diagnostic =
          overridden !== undefined
            ? overriddenProp === undefined || overrideValue === undefined
              ? undefined
              : checkStyleOverride(element.node, overridden, overrideValue, overriddenProp)
            : booleanAttributesOf(manifest).includes(attribute)
              ? checkBooleanValue(element.node, attribute)
              : checkEnumValue(element.node, attribute, manifest);
        if (diagnostic !== undefined) {
          report(diagnostic, substitution, element);
        }
      }
    });
  }
}

/**
 * Validates element instance attributes in every screen, and inside every
 * composite's `<view>`, against the effective manifests in `input.manifests`.
 *
 * Composite interiors are checked on the same path as screens because §13.11
 * validates composite instantiation "inside composites as well as screens";
 * before PR-04 WO3 an element inside a `<view>` was never prop-checked.
 * `$prop` placeholder values are unknowable here and are skipped by the enum
 * check already; attribute *names* inside a template are literal and checked.
 *
 * @param input Validator input; `project`, `globals`, `screens` and `manifests` are read.
 * @return Diagnostics in screen order, then declared-composite order, each in
 *         document order.
 */
export function validateWidgetProps(input: ValidateInput): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const { screens, manifests, project } = input;
  if (project !== undefined) {
    const own = [...manifests.declaredWidgets, ...manifests.declaredComposites].filter(
      (manifest) => manifests.get(manifest.name)?.origin !== 'framework',
    );
    diagnostics.push(...newerDeclarations(input.globals, own, project.schema), ...newerScreenCallbacks(input.screens ?? [], project.schema));
  }

  // Which elements declare a binding attribute, or its format companion, for
  // the message about one written where it is not declared.
  const owners = new Map<string, string[]>();
  for (const tag of manifests.tags) {
    for (const binding of manifests.get(tag)?.api.bindings ?? []) {
      for (const attribute of [binding.name, ...(binding.fmt ? [binding.fmt] : [])]) {
        const list = owners.get(attribute) ?? [];
        if (!list.includes(tag)) list.push(tag);
        owners.set(attribute, list);
      }
    }
  }
  const bindingOwners = (attribute: string): readonly string[] => [...(owners.get(attribute) ?? [])].sort(compareCodeUnits);

  const visit = (atScreenLevel: boolean, styles: StyleScope) => (node: WidgetNode): void => {
    const manifest = manifests.get(node.tag);
    if (manifest) {
      diagnostics.push(...checkInstanceProps(node, manifest, atScreenLevel, styles, bindingOwners, manifests));
      if (project !== undefined) diagnostics.push(...newerAttributes(node, manifest, manifests, project.schema));
      diagnostics.push(...checkStaticChildren(node, manifest));
    }
  };

  for (const screen of screens ?? []) {
    walkNodes(screen.view?.children ?? [], visit(true, styleScope(input.globals, screen)));
  }
  const globalStyles = styleScope(input.globals, undefined);
  for (const composite of manifests.declaredComposites) {
    walkNodes(composite.view?.children ?? [], visit(false, globalStyles));
  }
  checkSubstitutedValues(input, diagnostics);

  return diagnostics;
}
