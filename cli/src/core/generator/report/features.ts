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
 *                (`variantNeedsOf()`)
 *              - rounded shapes: every style in the firmware with a radius
 *                above 0, whether declared or combined for an element
 *                (`projectLooks()`); every `u8g2gl_draw_box()` call whose
 *                radius is not a literal 0 or less; and {@link CLASS_FEATURES}
 *              - focus and input: the stops of each emitted ring
 *                (`screenInputOf()`)
 *              - printf number formats: every int text binding emitted with a
 *                format (`bindingFormatOf()`)
 *              - timers: nothing a design can say starts one
 *              - series: every binding emitted to a series, whose element
 *                reads it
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
  variantNeedsOf,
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
import { drawArgumentSources, drawColorOf } from '../emit/draw-args.js';
import {
  bindingFormatOf,
  classOf,
  placeScreen,
  screenInputOf,
  usedProperties,
  type Placement,
} from '../emit/screen-model.js';
import { projectLooks, stylePropertyOf, type ProjectLooks } from '../emit/looks.js';
import { styleIdentifiers } from '../emit/styles.js';
import type { FeatureCause, OptionalFeature, OptionalFeatureId, OptionalFeatureReport } from './model.js';

/**
 * The features a framework class links by being used at all, whatever its
 * attributes. A class not listed links none.
 *
 * **An element-class list, deliberately**, as `VALUE_INPUT_CLASSES` is
 * (input-model.ts): that the switch always draws round, and that a chart reads
 * a series even before it is given one, is C++ behaviour, which no manifest states. It is matched against an element's whole `extends` chain,
 * since a class deriving from the switch draws as it does. ctest links one
 * program per framework class and holds each to this table, so a class that
 * starts or stops linking a feature fails there until this changes with it.
 * A manifest's second classes are {@link VARIANT_FEATURES}.
 */
export const CLASS_FEATURES: Readonly<Record<string, readonly OptionalFeatureId[]>> = {
  u8g2gl_switch: ['rounded_shapes'],
  u8g2gl_chart: ['series'],
};

/** What a class does that links each feature of {@link CLASS_FEATURES}. */
const CLASS_REASONS: Readonly<Partial<Record<OptionalFeatureId, string>>> = {
  rounded_shapes: 'is drawn with rounded corners',
  series: 'draws a series',
};

/**
 * The features each second class of an element links, by the class its manifest's
 * `<variant>` names. Held to the framework's manifests and to the linked
 * programs by the same test as {@link CLASS_FEATURES}. None for a class that is
 * no feature worth reporting: a bar's range is one pointer and a few lines.
 */
export const VARIANT_FEATURES: Readonly<Record<string, readonly OptionalFeatureId[]>> = {
  u8g2gl_scroll_label: ['scrolling_labels'],
  u8g2gl_wrap_label: ['wrapped_text'],
  u8g2gl_turned_label: ['turned_text'],
  u8g2gl_turned_scroll_label: ['scrolling_labels', 'turned_text'],
  u8g2gl_turned_glyph: ['turned_text'],
  u8g2gl_shadow_button: ['button_shadows'],
  u8g2gl_row_list: ['filled_lists'],
  u8g2gl_range_bar: [],
  u8g2gl_peak_chart: ['peak_marks'],
};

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
  { id: 'wrapped_text', name: 'text on several lines' },
  { id: 'turned_text', name: 'turned and double-size text' },
  { id: 'rounded_shapes', name: 'rounded shapes' },
  { id: 'button_shadows', name: 'button shadows' },
  { id: 'filled_lists', name: 'filled lists' },
  { id: 'peak_marks', name: 'peak marks' },
  { id: 'inverted_curves', name: 'inverted curves' },
  { id: 'input', name: 'focus and input' },
  {
    id: 'timers',
    name: 'timers',
    note: 'no design links them: C++ does, by starting a u8g2gl_timer or a wall clock',
  },
  { id: 'printf_formats', name: 'printf number formats' },
  { id: 'series', name: 'series' },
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
// Every declared style whose radius some element is drawn with, or that some
// element or ring entry points at: the rounded drawing travels with the radius,
// so a style nothing uses links neither. Globals first, then each screen's own, as declared; a
// declaration a later one overrides is not emitted.
//   input — the report input
//   looks — the project's looks
//   from  — the declarations to look among, in document order
function styleCauses(input: FeatureInput, looks: ProjectLooks, from: Globals['styles']): Found[] {
  const screens = input.realised.map((screen) => screen.screen);
  const emitted = new Set(
    styleIdentifiers({ globals: input.globals, screens, capacities: input.capacities }).map((style) => style.declaration),
  );
  return from.flatMap((style) => {
    const radius = styleProperties(style).find((property) => property.attribute === RADIUS_ATTRIBUTE);
    return radius === undefined || !(Number(radius.value) > 0) || !emitted.has(style) ||
      !(looks.usedStyles.has(style.name) || looks.gives(style.name, RADIUS_ATTRIBUTE))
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

  // --- Step 1: A second class, chosen by attributes its manifest names ---
  // Every instance of a layout + C++ widget shares one base class, which has
  // what any of them asks for, so each that asks for it is a cause.
  for (const { when, className } of variantNeedsOf(manifest, manifests, written)) {
    const value = written[when] ?? manifest.api.props.find((prop) => prop.name === when)?.default;
    const features = VARIANT_FEATURES[className];
    if (features === undefined) {
      throw new Error(`No optional feature is named for '${className}', which '${when}' chooses.`);
    }
    for (const feature of features) add(feature, `${when}="${String(value)}"`);
  }

  // --- Step 2: What the class itself always links ---
  // A composite's container is a plain u8g2gl_obj, whatever its tag extends.
  if (classOf(manifest).name === ROOT_CLASS_MANIFEST) {
    return;
  }
  for (const tag of manifest.chain) {
    for (const feature of CLASS_FEATURES[tag] ?? []) {
      // The binding says it better, and is a cause of its own (bindingCauses()).
      if (feature === 'series' && element.bindings.some((binding) => binding.declaration?.type === 'series')) continue;
      add(feature, `a ${tag} ${CLASS_REASONS[feature] ?? 'always links it'}`);
    }
  }
}

// radiusCauses
// What an object links by the radius of its look, which links the rounded
// drawing when it is above 0. A radius a style gives it is the style's cause,
// reported once where that is declared (styleCauses()); one the element says
// itself is the element's. A radius a class takes through a setter of
// its own is not the runtime's, and links nothing here.
//   element   — the realised object
//   placement — its placement
//   looks     — the project's looks
//   add       — records a cause
function radiusCauses(element: RealisedElement, placement: Placement, looks: ProjectLooks, add: AddCause): void {
  if (looks.lookOf(element) !== undefined) {
    // The strongest of the two that say a radius (§10).
    const written = usedProperties(placement).find(({ prop }) => prop.name === RADIUS_ATTRIBUTE && stylePropertyOf(prop) !== undefined);
    const override = written === undefined ? element.element.source.styleOverrides[RADIUS_ATTRIBUTE] : undefined;
    if (written !== undefined && Number(written.literal) > 0) {
      add('rounded_shapes', `${RADIUS_ATTRIBUTE}="${written.literal}"`);
    } else if (override !== undefined && Number(override) > 0) {
      add('rounded_shapes', `style_${RADIUS_ATTRIBUTE}="${override}"`);
    }
  }
  // Its focus style less what the element says itself is a constant of its own.
  const focus = looks.focusOf(element);
  const radius = focus?.look.properties.find(({ property }) => property.attribute === RADIUS_ATTRIBUTE)?.value;
  if (focus !== undefined && focus.omitted.length > 0 && Number(radius) > 0) {
    add('rounded_shapes', `focus_style="${focus.style}" has ${RADIUS_ATTRIBUTE}="${radius}"`);
  }
}

// bindingCauses
// What an object links by a binding: a format string printed with snprintf(),
// or a series, which it reads.
//   element   — the realised object
//   placement — its placement
//   add       — records a cause
function bindingCauses(element: RealisedElement, placement: Placement, add: AddCause): void {
  for (const binding of element.bindings) {
    const declaration = binding.declaration;
    if (declaration === undefined) {
      continue; // a flag directive, which links nothing optional
    }
    if (declaration.type === 'series') {
      add('series', `${binding.attribute}="${binding.subject}"`, 'binding', binding.loc);
    }
    const format = bindingFormatOf(binding, placement.absolute.node);
    if (declaration.setter === TEXT_BINDING_SETTER && declaration.type === 'int' && format !== undefined) {
      add('printf_formats', `${declaration.fmt ?? ''}="${format}"`, 'binding', binding.loc);
    }
  }
}

// drawCauses
// What an element compiled to a draw call links: the rounded drawing, unless
// its radius is a literal the compiler can drop that branch for; and the
// inverting that draws each pixel once, for a shape that needs it.
//   element   — the realised element
//   placement — its placement
//   add       — records a cause
function drawCauses(element: RealisedElement, placement: Placement, add: AddCause): void {
  // The container only decides how a position is spelled, never the radius.
  const input = {
    manifest: placement.manifest,
    resolved: placement.absolute,
    bindings: element.bindings,
    origin: placement.origin,
  };
  const color = drawColorOf(input);
  if (color?.invertsOnce === true) {
    add('inverted_curves', `${color.prop.name}="${color.literal}"`);
  }
  const radius = drawArgumentSources(input).find((source) => source.prop.name === RADIUS_ATTRIBUTE && source.prop.draw === BOX_FUNCTION);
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
//   looks      — the project's looks
function screenCauses(
  screen: RealisedScreen,
  placements: ReadonlyMap<RealisedElement, Placement>,
  manifests: ManifestRegistry,
  looks: ProjectLooks,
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
    radiusCauses(element, placement, looks, add);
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
  const looks = projectLooks(input);
  const causes = styleCauses(input, looks, input.globals.styles ?? []);
  input.realised.forEach((screen, index) => {
    const resolved = input.resolved[index];
    if (resolved === undefined) {
      throw new Error(`Screen '${screen.screen.name}' reached the report without its worked-out geometry: a fault in u8g2gl, not in your project.`);
    }
    causes.push(...styleCauses(input, looks, screen.screen.styles ?? []));
    causes.push(...screenCauses(screen, placeScreen(screen, resolved, input.manifests).placements, input.manifests, looks));
  });

  // --- Step 2: Grouped by feature, every feature listed ---
  const features = FEATURES.map((feature): OptionalFeature => {
    const own = causes.filter((entry) => entry.feature === feature.id).map((entry) => entry.cause);
    const { id, name, note } = feature;
    return { id, name, linked: own.length > 0, causes: own, ...(note !== undefined ? { note } : {}) };
  });
  return { scope: SCOPE, reference: REFERENCE, features };
}
