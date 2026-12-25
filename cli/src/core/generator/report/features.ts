/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/report/features.ts
 * Purpose: Says which optional parts of the runtime a design links into
 *          firmware, and what in the design does. Each part is linked by being
 *          used, with no build flag, so an author who sees firmware grow has
 *          nothing to look up. This names the element, style or binding.
 * Description: `optionalFeatures()` asks of each emitted thing the questions
 *              emission asked, through the same functions, so the answer is
 *              about the C++ just written and not a second reading of the XML:
 *
 *              - scrolling labels: the class of each object
 *                (`Placement.variant`), and for a layout + C++ widget that
 *                extends a label, the class its generated base derives from
 *                (`baseVariantOf()`)
 *              - rounded shapes: every emitted `set_radius()` call, from a
 *                style (`styleProperties()`), a written or bound property or a
 *                `style_radius` override; every `u8g2gl_draw_box()` call whose
 *                radius is not a literal 0 or less; and {@link CLASS_FEATURES}
 *              - focus and input: the stops of each emitted ring
 *                (`screenInputOf()`)
 *              - printf number formats: every int text binding emitted with a
 *                format (`bindingFormatOf()`)
 *              - timers: nothing a design can say starts one
 *
 *              test/feature_link/ holds the answer to linked programs: its
 *              expected list is compared with this report by
 *              feature-report.test.ts, and with the programs' symbols by ctest.
 *
 * Exports:
 * - CLASS_FEATURES:     The features a framework class links by being used
 * - FeatureInput:       What the answer is read from
 * - optionalFeatures(): The features a build links, and their causes
 */

import { styleProperties, type Globals } from '../../schema/globals.js';
import type { SourceLocation } from '../../schema/source-location.js';
import {
  baseVariantOf,
  isHybrid,
  ROOT_CLASS_MANIFEST,
  type ManifestRegistry,
} from '../../manifest/index.js';
import {
  walkRealised,
  type Capacities,
  type RealisedElement,
  type RealisedScreen,
} from '../../realise/index.js';
import type { ResolvedScreen } from '../../resolver/index.js';
import { drawArgumentSources } from '../emit/draw-args.js';
import {
  bindingFormatOf,
  classOf,
  placeScreen,
  screenInputOf,
  styleOverridesOf,
  usedProperties,
  type Placement,
} from '../emit/screen-model.js';
import { styleIdentifiers } from '../emit/styles.js';
import type { FeatureCause, OptionalFeature, OptionalFeatureId, OptionalFeatureReport } from './model.js';

/**
 * The features a framework class links by being used at all, whatever its
 * attributes. A class not listed links none.
 *
 * **An element-class list, deliberately**, as `VALUE_INPUT_CLASSES` is
 * (input-model.ts): that the switch always draws round is C++ behaviour, which
 * no manifest states. It is matched against an element's whole `extends` chain,
 * since a class deriving from the switch draws as it does. ctest links one
 * program per framework class and holds each to this table, so a class that
 * starts or stops linking a feature fails there until this changes with it.
 * The scrolling label is not here: its manifest declares that choice.
 */
export const CLASS_FEATURES: Readonly<Record<string, readonly OptionalFeatureId[]>> = {
  u8g2gl_switch: ['rounded_shapes'],
};

/** The setter whose call links the rounded drawing, whatever value it is given (u8g2gl_style.cpp). */
const RADIUS_SETTER = 'set_radius';

/** The draw function that rounds, and its radius parameter (u8g2gl_draw.h). */
const BOX_FUNCTION = 'u8g2gl_draw_box';
const RADIUS_ATTRIBUTE = 'radius';

/** The setter whose int overload with a format prints through `snprintf()` (u8g2gl_obj.h). */
const TEXT_BINDING_SETTER = 'bind_text';

/** What the report covers, in one place so the text and `--json` agree. */
const SCOPE =
  'This covers the design only. C++ in your firmware, including the class of a custom widget, can link ' +
  'more of these, and this report cannot see it.';

/** Where the measured costs are. */
const REFERENCE = 'docs/reference/optional-features.md';

/** Every optional feature, in reporting order. */
const FEATURES: readonly Pick<OptionalFeature, 'id' | 'name' | 'note'>[] = [
  { id: 'scrolling_labels', name: 'scrolling labels' },
  { id: 'rounded_shapes', name: 'rounded shapes' },
  { id: 'input', name: 'focus and input' },
  {
    id: 'timers',
    name: 'timers',
    note: 'no design links them: C++ does, by starting a u8g2gl_timer or a wall clock',
  },
  { id: 'printf_formats', name: 'printf number formats' },
];

/** What {@link optionalFeatures} reads: the part of the report's input that emission also read. */
export interface FeatureInput {
  readonly globals: Globals;
  readonly manifests: ManifestRegistry;
  readonly realised: readonly RealisedScreen[];
  /** The same screens, in the same order. */
  readonly resolved: readonly ResolvedScreen[];
  readonly capacities: Capacities;
}

/** A cause, with the feature it links. */
interface Found {
  readonly feature: OptionalFeatureId;
  readonly cause: FeatureCause;
}

// found
// One cause, located where the author wrote it.
//   feature — the feature it links
//   kind    — what the author wrote it as
//   name    — the author's name for it
//   reason  — what about it links the feature
//   loc     — where it was written
function found(
  feature: OptionalFeatureId,
  kind: FeatureCause['kind'],
  name: string,
  reason: string,
  loc: SourceLocation | undefined,
): Found {
  return {
    feature,
    cause: { kind, name, reason, file: loc?.file ?? '', line: loc?.line ?? 1, column: loc?.column ?? 1 },
  };
}

// styleCauses
// Every emitted style that sets a radius: ui_styles.cpp calls its set_radius()
// whether or not an element uses the style. Globals first, then each screen's
// own, as declared; a declaration a later one overrides is not emitted.
//   input — the report input
//   from  — the declarations to look among, in document order
function styleCauses(input: FeatureInput, from: Globals['styles']): Found[] {
  const screens = input.realised.map((screen) => screen.screen);
  const emitted = new Set(
    styleIdentifiers({ globals: input.globals, screens, capacities: input.capacities }).map((style) => style.declaration),
  );
  return from.flatMap((style) => {
    const radius = styleProperties(style).find((property) => property.attribute === RADIUS_ATTRIBUTE);
    return radius === undefined || !emitted.has(style)
      ? []
      : [found('rounded_shapes', 'style', style.name, `${RADIUS_ATTRIBUTE}="${radius.value}"`, style.loc)];
  });
}

/** Records one feature an element links, and what about the element does. */
type AddCause = (feature: OptionalFeatureId, reason: string, kind?: FeatureCause['kind'], loc?: SourceLocation) => void;

// classCauses
// What an object links by the class it is, or, for a layout + C++ widget, by
// the class its generated base derives from.
//   element   — the realised object
//   placement — its placement
//   manifests — the effective manifests
//   add       — records a cause
function classCauses(
  element: RealisedElement,
  placement: Placement,
  manifests: ManifestRegistry,
  add: AddCause,
): void {
  const { manifest } = placement;
  const written = element.element.source.attributes;

  // --- Step 1: The scrolling label, chosen by an attribute its manifest names ---
  // Every instance of a layout + C++ widget shares one base class, which
  // scrolls if any of them does, so each that asks for it is a cause.
  const variant =
    placement.variant ??
    (isHybrid(manifest.declared)
      ? baseVariantOf(manifest, manifests, [{ tag: element.element.node.tag, written }])
      : undefined);
  if (variant !== undefined) {
    const value = written[variant.when] ?? manifest.api.props.find((prop) => prop.name === variant.when)?.default;
    add('scrolling_labels', `${variant.when}="${String(value)}"`);
  }

  // --- Step 2: What the class itself always links ---
  // A composite's container is a plain u8g2gl_obj, whatever its tag extends.
  if (classOf(manifest).name === ROOT_CLASS_MANIFEST) {
    return;
  }
  for (const tag of manifest.chain) {
    for (const feature of CLASS_FEATURES[tag] ?? []) {
      add(feature, `a ${tag} is drawn with rounded corners`);
    }
  }
}

// radiusCauses
// What an object links by calling set_radius(), which links the rounded
// drawing whatever value it passes, 0 included.
//   placement — the object's placement
//   add       — records a cause
function radiusCauses(placement: Placement, add: AddCause): void {
  for (const { prop, literal } of usedProperties(placement)) {
    if (prop.setter === RADIUS_SETTER) add('rounded_shapes', `${prop.name}="${literal}"`);
  }
  for (const { prop, value } of styleOverridesOf(placement).applied) {
    if (prop.setter === RADIUS_SETTER) add('rounded_shapes', `style_${prop.name}="${value}"`);
  }
}

// bindingCauses
// What an object links by a binding: a format string printed with snprintf(),
// or a layout + C++ widget's binding that feeds a radius.
//   element   — the realised object
//   placement — its placement
//   add       — records a cause
function bindingCauses(element: RealisedElement, placement: Placement, add: AddCause): void {
  for (const binding of element.bindings) {
    const declaration = binding.declaration;
    if (declaration === undefined) {
      continue; // a flag directive, which links nothing optional
    }
    const format = bindingFormatOf(binding, placement.absolute.node);
    if (declaration.setter === TEXT_BINDING_SETTER && declaration.type === 'int' && format !== undefined) {
      add('printf_formats', `${declaration.fmt ?? ''}="${format}"`, 'binding', binding.loc);
    }
    const fed = placement.manifest.api.props.find((prop) => prop.name === declaration.prop);
    if (fed?.setter === RADIUS_SETTER) {
      add('rounded_shapes', `${binding.attribute}="${binding.subject}"`, 'binding', binding.loc);
    }
  }
}

// drawCauses
// What an element compiled to a draw call links: the rounded drawing, unless
// its radius is a literal the compiler can drop that branch for.
//   element   — the realised element
//   placement — its placement
//   add       — records a cause
function drawCauses(element: RealisedElement, placement: Placement, add: AddCause): void {
  // The container only decides how a position is spelled, never the radius.
  const radius = drawArgumentSources({
    manifest: placement.manifest,
    resolved: placement.absolute,
    bindings: element.bindings,
    origin: placement.origin,
  }).find((source) => source.prop.name === RADIUS_ATTRIBUTE && source.prop.draw === BOX_FUNCTION);
  if (radius?.kind === 'bound') {
    add('rounded_shapes', `${radius.binding.attribute}="${radius.binding.subject}"`, 'binding', radius.binding.loc);
  } else if ((radius?.kind === 'written' || radius?.kind === 'default') && Number(radius.literal) > 0) {
    add('rounded_shapes', `${RADIUS_ATTRIBUTE}="${radius.literal}"`);
  }
}

// screenCauses
// Everything on one screen that links a feature, depth-first in document order.
//   screen     — the realised screen
//   placements — each element's placement
//   manifests  — the effective manifests
function screenCauses(
  screen: RealisedScreen,
  placements: ReadonlyMap<RealisedElement, Placement>,
  manifests: ManifestRegistry,
): Found[] {
  const causes: Found[] = [];
  const stops = new Set((screenInputOf(screen).ring?.stops ?? []).map((stop) => stop.object));
  walkRealised(screen.elements, (element) => {
    const placement = placements.get(element);
    if (placement === undefined) {
      throw new Error(`'${element.identifier}' was not placed, so its features cannot be read.`);
    }
    const name = `${screen.screen.name}.${element.identifier}`;
    const add: AddCause = (feature, reason, kind = 'element', loc = element.element.source.loc) => {
      causes.push(found(feature, kind, name, reason, loc));
    };
    if (element.realisation === 'draw_calls') {
      drawCauses(element, placement, add);
      return;
    }
    classCauses(element, placement, manifests, add);
    radiusCauses(placement, add);
    bindingCauses(element, placement, add);
    if (stops.has(element)) {
      add('input', "in the screen's focus ring");
    }
  });
  return causes;
}

/**
 * @brief Which optional runtime features a build links, and what in the design
 *        links each.
 *
 * @param input The model the build was emitted from.
 * @return Every feature, linked or not, in a fixed order, with its causes in
 *         document order: the project's styles, then each screen's styles and
 *         elements. Deterministic for a given document (§13.9).
 */
export function optionalFeatures(input: FeatureInput): OptionalFeatureReport {
  // --- Step 1: Every cause, in document order ---
  const causes = styleCauses(input, input.globals.styles ?? []);
  input.realised.forEach((screen, index) => {
    const resolved = input.resolved[index];
    if (resolved === undefined) {
      throw new Error(`Screen '${screen.screen.name}' reached the report without its worked-out geometry: a fault in u8g2gl, not in your project.`);
    }
    causes.push(...styleCauses(input, screen.screen.styles ?? []));
    causes.push(...screenCauses(screen, placeScreen(screen, resolved, input.manifests).placements, input.manifests));
  });

  // --- Step 2: Grouped by feature, every feature listed ---
  const features = FEATURES.map((feature): OptionalFeature => {
    const own = causes.filter((entry) => entry.feature === feature.id).map((entry) => entry.cause);
    const { id, name, note } = feature;
    return { id, name, linked: own.length > 0, causes: own, ...(note !== undefined ? { note } : {}) };
  });
  return { scope: SCOPE, reference: REFERENCE, features };
}
