/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/screen-model.ts
 * Purpose: The decisions a screen's emission makes, made once, so the two
 *          generation targets ([UD-4], design_spec §13.1) cannot disagree about
 *          them. The firmware target spells each decision as C++ in
 *          `ui_screen_<name>.cpp` (`screen.ts`); the editor target spells the
 *          same decisions as a scene description the editor host builds from at
 *          run time (`scene.ts`, ui_spec §4.1 step 6). PROJECT.md's sharing
 *          decision is "one pipeline, two thin backends": which properties an
 *          object sets, in what order, with which rectangle, which styles and
 *          overrides it applies and which flag comparison a directive makes are
 *          answered here and nowhere else. WO11's parity test is what holds the
 *          two backends to that.
 *
 *          Nothing here is spelled as C++ or JSON. Values stay as the resolver
 *          settled them; spelling is the backend's job, through `value.ts`.
 *
 * Description: Extracted from `screen.ts` in PR-04 WO11 without changing what the
 *              firmware emits — the WO9/WO10 goldens and the committed compile
 *              fixture regenerate byte-identically. `placeScreen()` pairs every
 *              realised element with its manifest and its resolved model moved
 *              into device coordinates (`placement.ts`); the per-object helpers
 *              then answer §13.7's four init steps, and `flagComparison()` the
 *              `<bind_flag_if_*>` directives both an object's bindings and a draw
 *              call's guard use.
 *
 * Exports:
 * - Placement:            One element with its manifest and device-space model
 * - ScreenPlacements:     Every element of a screen, placed
 * - RECTANGLE:            The four axes §7.2's rectangle names, in set_coords order
 * - FLAG_ENUMERATOR_PATTERN: How a flag name becomes its `U8G2GL_FLAG_*` enumerator
 * - InitStep, INIT_STEPS: The order init configures objects in (§13.7)
 * - FlagComparison:       One directive, understood
 * - RectangleAxis, Rectangle, WrittenProperty, StyleOverrides
 * - typed():              A synthetic declaration for a fixed §13.2 type
 * - emissionError():      A located diagnostic for a defect only emission sees
 * - classOf():            An object's C++ class
 * - classInclude():       The include for the header declaring it, relative to a generated file
 * - placeScreen():        Place every element of a screen in device coordinates
 * - originContainer():    The container a position binding reads its origin from at run time
 * - rectangleSetterOf():  The setter a manifest's four rectangle axes share
 * - rectangleOf():        The one rectangle-setter call an object makes
 * - writtenProperties():  The setter props the author wrote, in manifest order
 * - usedProperties():     Those of them the object's class has a setter for
 * - rangeMemberOf():      Which part of an element's range a prop sets, if any
 * - rangeCallOf():        The one call that gives an object its range
 * - rangeComesFirst():    Whether that call is made before the other setters
 * - constantMemberOf():   Which member of an element's constant a prop sets, if any
 * - constantCallOf():     The one call that gives an object its constant
 * - styleOverridesOf():   An element's `style_*` overrides, resolved to props
 * - bindingFormatOf():    The format string a binding passes to its setter, if any
 * - flagComparison():     A directive's method, comparison, ref and flag
 * - StaticCall, staticChildCalls(): An object's static children (§6.5), as access calls
 * - argPropOf():          An `<arg>` as the PropDef its value is spelled through
 * - ElementHandle, elementHandles(): The handle `ui.hpp` declares per named object (§9.2)
 * - FocusStop, ObjectEvent, ScreenInput, screenInputOf(): A screen's ring and
 *   events (§12), as object indices both targets emit
 * - ProjectInput, projectInputOf(): Whether a project has input, and the
 *   callbacks `ui.hpp` declares (§12.3)
 * - HybridView, hybridViews(): Each layout + C++ widget on a screen and its
 *   members, in the order their views become ready (design_spec §6.5)
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../../schema/diagnostic.js';
import type { SourceLocation } from '../../schema/source-location.js';
import type { ClassVariant, ElementArgDef, PropDef } from '../../schema/widget-manifest.js';
import { isStyleAttribute } from '../../schema/globals.js';
import { FLAG_COMPARISONS, staticChildrenOf, type EventChild, type WidgetNode } from '../../schema/widget-node.js';
import { eventsOf } from '../../schema/input-model.js';
import { classHeaderPath, relativePath } from '../../schema/project-layout.js';
import {
  frameworkHeader,
  isHybrid,
  ROOT_CLASS_MANIFEST,
  unusedPropsOf,
  variantOf,
  viewMembers,
  type EffectiveManifest,
  type ManifestRegistry,
} from '../../manifest/index.js';

/**
 * The header a composite's container class (u8g2gl_obj) is declared in. A
 * composite has no manifest of its own class to read the path from, so the
 * base object's place is named once, here (core/, [D-23]).
 */
const ROOT_CLASS_HEADER = 'core/u8g2gl_obj.h';
import { geometryBindingFor, type ResolvedElement, type ResolvedScreen } from '../../resolver/index.js';
import {
  elementHandleIdentifier,
  handledElements,
  type RealisedBinding,
  type RealisedElement,
  type RealisedScreen,
  U8G2GL_NO_PARENT,
  walkRealised,
} from '../../realise/index.js';
import { objectIdentifier } from '../../resolver/mangle.js';
import { resolvedLiteralFor } from './draw-args.js';
import { cppValue } from './value.js';
import { absoluteElement, childOrigin, DISPLAY_ORIGIN, POSITION_BINDINGS, type Origin } from './placement.js';

/** One element, placed: its manifest and its resolved model in device coordinates. */
export interface Placement {
  readonly manifest: EffectiveManifest;
  /** The variant the firmware's object is, when its manifest's own class is not enough (class-variant.ts). */
  readonly variant: ClassVariant | undefined;
  /** The props it may write that its firmware class has no setter for. */
  readonly unused: ReadonlySet<string>;
  readonly absolute: ResolvedElement;
  /**
   * The absolute corner of the element's container — the display's for a
   * screen-level element. A bound position is relative to it (§7.2), so it is
   * what a `bind_x`/`bind_y` adds at run time (`placement.ts`).
   */
  readonly origin: Origin;
}

/**
 * Every element of one screen, placed. Every element has a place: one inside a
 * container whose position is bound is measured from where that container is
 * built, and the binding's move carries it (`childOrigin()`, §7.1).
 */
export interface ScreenPlacements {
  readonly placements: ReadonlyMap<RealisedElement, Placement>;
}

/**
 * The rectangle §7.2's contract names. On a class-backed manifest all four share
 * one setter, `set_coords`, so they are emitted as one call in this order rather
 * than four — the runtime has no single-axis spelling of an initial position
 * that marks dirty once.
 */
export const RECTANGLE: readonly ('x' | 'y' | 'width' | 'height')[] = ['x', 'y', 'width', 'height'];

/** One configuring step of a screen's `init`, after construction (§13.7). */
export type InitStep = 'properties' | 'styles' | 'bindings';

/**
 * The order `init` configures objects in, after construction (§13.7). Stated
 * once: the firmware screen unit lays its steps out in this order and the
 * scene description carries it for the editor host to follow, so both targets
 * obey one list.
 *
 * **Styles before properties** (Chief Architect, 2026-09-19, §10): an
 * element's own attribute is the more specific statement of intent, so it must
 * win over a named style — `font=` over the style's font. The editor host, which
 * applies them one at a time, follows this order to the same result the firmware
 * is given ready-made (`looks.ts`): its `styles` step merges the named styles,
 * then the `style_*` overrides, and its `properties` step writes the element's
 * own attributes over them. In firmware the `styles` step is one `set_look()`.
 * **Bindings stay last** so no observer fires against a partly configured
 * object, and a bound text wins over a literal one because the runtime reads
 * the binding first (PR-04 WO10b).
 */
export const INIT_STEPS: readonly InitStep[] = ['styles', 'properties', 'bindings'];

/** How a directive's `flag` becomes its enumerator, through `cppEnumerator()`. */
export const FLAG_ENUMERATOR_PATTERN = 'U8G2GL_FLAG_{VALUE^^}';

/** One `<bind_flag_if_*>` directive, understood but not yet spelled. */
export interface FlagComparison {
  /** The runtime method, e.g. `bind_flag_if_eq`. */
  readonly method: string;
  /** The C++ comparison meaning "the flag is clear" (`!=`, `==`, `<=`, `>=`). */
  readonly clearWhen: string;
  /**
   * The §13.2 type `ref` is spelled as: the subject's own. The runtime has one
   * comparison overload per subject type, and a bool subject's takes a bool;
   * an integer literal there converts to `bool` and to the platform's `int32_t`
   * at the same rank wherever `int32_t` is not `int` (it is `long` on xtensa).
   */
  readonly refType: 'bool' | 'int';
  /**
   * `ref_value` as written, except that a bool subject's `0`/`1` — which Pass 5
   * accepts beside `true`/`false` — is normalised to `false`/`true`, and an
   * enum subject's value name to its index (§8.1).
   */
  readonly ref: string;
  /** The flag name, e.g. `hidden`. */
  readonly flag: string;
}

/** One axis of an object's rectangle. */
export interface RectangleAxis {
  readonly axis: 'x' | 'y' | 'width' | 'height';
  /** The axis's own declaration, when the manifest declares it. */
  readonly prop: PropDef | undefined;
  /**
   * The device-space literal, or `undefined` when a binding supplies the axis
   * ([D-20]); it is then passed as 0, and the binding applies the subject's
   * value the moment it is registered.
   */
  readonly value: number | undefined;
}

/** The one rectangle-setter call an object makes. */
export interface Rectangle {
  /** The setter all four axes share, e.g. `set_coords`. */
  readonly setter: string;
  /** The four axes, in {@link RECTANGLE} order. */
  readonly axes: readonly RectangleAxis[];
}

/** One setter prop the author wrote, with the literal the resolver settled. */
export interface WrittenProperty {
  readonly prop: PropDef;
  /** The value as text, ready for `cppValue()`. */
  readonly literal: string;
}

/** An element's `style_*` overrides (§10), resolved against its manifest. */
export interface StyleOverrides {
  /** Overrides naming one of §10's ten that is a setter prop, in manifest declaration order. */
  readonly applied: readonly { readonly prop: PropDef; readonly value: string }[];
  /** Every other key — not one of §10's ten, or no setter prop the element declares — sorted (§13.9). */
  readonly unknown: readonly string[];
}

/** A synthetic declaration for spelling a value of a fixed §13.2 type. */
export function typed(name: string, type: PropDef['type']): PropDef {
  return { name, type };
}

/**
 * @brief A diagnostic for a defect only emission sees, located at the element.
 *
 * Emitted as an error: it refuses the build exactly as a validation error does.
 */
export function emissionError(
  code: string,
  message: string,
  loc: SourceLocation | undefined,
  offendingText: string,
): Diagnostic {
  return {
    code,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    offendingText,
  };
}

// resolvedByNode
// Every resolved element keyed by the expanded node it was resolved from.
// Realisation and resolution are two views of one expanded tree — the resolver
// is handed exactly `element.node` (pipeline.ts) — so the node is the join key,
// and a lookup that misses is a broken pipeline rather than a user error.
function resolvedByNode(elements: readonly ResolvedElement[]): Map<WidgetNode, ResolvedElement> {
  const byNode = new Map<WidgetNode, ResolvedElement>();
  const visit = (nodes: readonly ResolvedElement[]): void => {
    for (const node of nodes) {
      byNode.set(node.node, node);
      visit(node.children);
    }
  };
  visit(elements);
  return byNode;
}

// placeAll
// Pairs every realised element with its manifest and its resolved model moved
// into device coordinates, walking down so each child is placed against its
// container's absolute corner (a bound axis of it counts as 0, `childOrigin()`).
//   elements    — realised elements at one level
//   origin      — their container's absolute corner
//   byNode      — resolved elements by node
//   manifests   — the effective manifests
//   placements  — accumulation
function placeAll(
  elements: readonly RealisedElement[],
  origin: Origin,
  byNode: ReadonlyMap<WidgetNode, ResolvedElement>,
  manifests: ManifestRegistry,
  placements: Map<RealisedElement, Placement>,
): void {
  for (const element of elements) {
    const manifest = manifests.get(element.element.node.tag);
    const resolved = byNode.get(element.element.node);
    if (manifest === undefined || resolved === undefined) {
      throw new Error(
        `<${element.element.node.tag}> '${element.identifier}' reached code generation without ` +
          `${manifest === undefined ? 'a manifest' : 'its worked-out geometry'}. Every element should have both ` +
          `by then, so this is a fault in u8g2gl, not in your project.`,
      );
    }
    const absolute = absoluteElement(resolved, origin);
    // Chosen from the element as written: a `$prop` is a value the member type
    // in a widget's generated base cannot know.
    const written = element.element.source.attributes;
    placements.set(element, {
      manifest,
      variant: variantOf(manifest, written),
      unused: unusedPropsOf(manifest, manifests, written),
      absolute,
      origin,
    });
    placeAll(element.children, childOrigin(absolute), byNode, manifests, placements);
  }
}

/**
 * @brief Places every element of a screen in device coordinates.
 *
 * @param realised  Realisation's answer for the screen (WO8b).
 * @param resolved  The same screen resolved against the target's display.
 * @param manifests The effective manifests.
 * @return Every element's placement.
 * @throws Error if an element has no manifest or no resolved model — a broken
 *         pipeline, never a user error.
 */
export function placeScreen(
  realised: RealisedScreen,
  resolved: ResolvedScreen,
  manifests: ManifestRegistry,
): ScreenPlacements {
  const placements = new Map<RealisedElement, Placement>();
  placeAll(realised.elements, DISPLAY_ORIGIN, resolvedByNode(resolved.elements), manifests, placements);
  return { placements };
}

/**
 * @brief The container whose current corner a position binding's origin is
 *        read from at run time, or undefined when the origin is a build-time
 *        literal.
 *
 * A bound position is relative to its container (§7.2), and the generator
 * normally passes the container's designed corner as a literal. That is wrong
 * when an ancestor's position is bound on the same axis: init registers
 * bindings in document order (§13.7), so the ancestor's binding has already
 * moved it — and carried this object's container — before this binding
 * exists, and the move shifts only the origins of bindings already
 * registered (§7.1). Then the origin is the nearest container's corner as it
 * is at registration, `ui_obj_panel.get_x()`, which already holds every move
 * made above it, at any depth. Every other position binding keeps its
 * literal, so nothing already generated changes.
 *
 * @param object    The object that binds.
 * @param attribute The binding attribute, e.g. `bind_x`.
 * @param objects   The screen's objects, indexed by object index.
 * @return The nearest container, when an ancestor binds the same axis's
 *         position; undefined otherwise, or when the binding sets no position.
 */
export function originContainer(
  object: RealisedElement,
  attribute: string,
  objects: readonly RealisedElement[],
): RealisedElement | undefined {
  const axis = POSITION_BINDINGS[attribute];
  if (axis === undefined || object.parentIndex === U8G2GL_NO_PARENT) {
    return undefined;
  }
  const nearest = objects[object.parentIndex];
  // Walk up the object ancestors; the parent table is bounded by the screen's
  // object count, so the walk ends.
  for (let ancestor = nearest; ancestor !== undefined; ) {
    const bindsAxis = ancestor.bindings.some(
      (binding) => binding.kind === 'attribute' && POSITION_BINDINGS[binding.attribute] === axis,
    );
    if (bindsAxis) {
      return nearest;
    }
    ancestor = ancestor.parentIndex === U8G2GL_NO_PARENT ? undefined : objects[ancestor.parentIndex];
  }
  return undefined;
}

/**
 * @brief The C++ class of an object.
 *
 * By [D-12] an element's tag *is* its class — except a composite, whose
 * container is a plain `u8g2gl_obj` (§13.12, corrected): a composite has no C++
 * of its own (§6.4). A layout + C++ widget does: its tag is its author's class,
 * which derives from the generated `<tag>_view` (§6.5). The header that
 * declares it is {@link classInclude}'s.
 *
 * A framework element with more than one class is the variant given: an
 * object's {@link Placement} has the firmware's. Without one the answer is the
 * tag, which is also how a scene names any of its classes.
 *
 * @param manifest The element's effective manifest.
 * @param variant  The variant chosen for it, if any (class-variant.ts).
 * @return The class name.
 */
export function classOf(manifest: EffectiveManifest, variant?: ClassVariant): { readonly name: string } {
  if (manifest.declared.view !== undefined && !isHybrid(manifest.declared)) {
    return { name: ROOT_CLASS_MANIFEST };
  }
  return { name: variant?.className ?? manifest.name };
}

/**
 * @brief The `#include` line for the header that declares an object's class,
 *        as a generated file in `fromDir` must write it.
 *
 * A framework class's header is wherever its manifest is in the runtime's
 * src/ (frameworkHeader(), [D-23]), found through the library's include path.
 * A project class's is `<tag>.hpp` beside its manifest, as §6.5 lays a custom
 * element out, and is named by its path **relative to the generated file**
 * (A-1 WO3): the Arduino IDE has no per-sketch `-I`, and a quoted include is
 * found beside the file that names it, so no build needs an include flag for
 * it (`../widgets/<tag>/<tag>.hpp` from the default `generated/`).
 *
 * @param manifest The element's effective manifest.
 * @param fromDir  The project-relative directory the generated file is
 *                 written to: the output directory, or the editor target's.
 * @param variant  The variant chosen for it, if any, as for {@link classOf}.
 * @return The include line.
 */
export function classInclude(manifest: EffectiveManifest, fromDir: string, variant?: ClassVariant): string {
  if (manifest.declared.view !== undefined && !isHybrid(manifest.declared)) {
    return `#include "${ROOT_CLASS_HEADER}"`;
  }
  return manifest.origin === 'framework'
    ? `#include "${frameworkHeader(manifest.declared, variant?.className)}"`
    : `#include "${relativePath(fromDir, classHeaderPath(manifest.name, manifest.declared.loc?.file))}"`;
}

/**
 * @brief The setter all four rectangle axes share, or undefined when the
 *        manifest declares no such single setter.
 *
 * Decided from the manifest alone, so the editor registry generates a
 * rectangle thunk for exactly the classes whose objects the firmware sets with
 * one call.
 *
 * @param manifest An effective manifest.
 * @return The shared setter, e.g. `set_coords`.
 */
export function rectangleSetterOf(manifest: EffectiveManifest): string | undefined {
  const props = RECTANGLE.map((axis) => manifest.api.props.find((prop) => prop.name === axis));
  const setter = props[0]?.setter;
  return setter === undefined || props.some((prop) => prop?.setter !== setter) ? undefined : setter;
}

/**
 * @brief The one rectangle-setter call an object makes, or undefined when its
 *        manifest has no single setter shared by all four axes.
 *
 * An axis a binding supplies ([D-20]) may be written without a literal; its
 * value is `undefined` and it is passed as 0, because the binding applies the
 * subject's current value the moment it is registered
 * (u8g2gl_obj::add_value_binding step 4) and bindings are registered before the
 * first frame.
 *
 * @param object    The realised object.
 * @param placement Its manifest and device-space model.
 * @return The setter and the four axes.
 * @throws Error if an axis has neither a literal nor a binding — a gap in
 *         §7.2's "every element fully positioned" rule, which validation should
 *         have refused.
 */
export function rectangleOf(object: RealisedElement, placement: Placement): Rectangle | undefined {
  const setter = rectangleSetterOf(placement.manifest);
  if (setter === undefined) {
    return undefined;
  }
  const props = RECTANGLE.map((axis) => placement.manifest.api.props.find((prop) => prop.name === axis));
  const axes = RECTANGLE.map((axis, index): RectangleAxis => {
    const value = placement.absolute.geometry[axis]?.value;
    if (value !== undefined) {
      return { axis, prop: props[index], value };
    }
    // [D-20] names exactly these four bindings, one per axis: the resolver's
    // one table says which (PR-04 WO11b).
    const supplier = geometryBindingFor(axis).binding;
    if (object.bindings.some((binding) => binding.kind === 'attribute' && binding.attribute === supplier)) {
      return { axis, prop: props[index], value: undefined };
    }
    throw new Error(
      `'${object.identifier}' has no resolved '${axis}' and no binding supplies it. Every element ` +
        `must end up fully positioned, so the checks before generating should have refused this project.`,
    );
  });
  return { setter, axes };
}

/**
 * @brief Every other written property, in manifest declaration order (§13.7
 *        "set properties").
 *
 * Only what the author wrote: a prop left at its default is already that value
 * in a default-constructed object (§13.7), and restating it would make every
 * file restate the manifest.
 *
 * A composite's own `<api>` props are **template parameters** (§6.4, §13.6):
 * expansion has already substituted them into the `<view>`, and the container is
 * a plain `u8g2gl_obj` with no such setter, so without this filter
 * `title_subject="…"` would emit `bar.set_title_subject(…)`, which does not
 * compile. Only the props the container inherits are its own.
 *
 * A layout + C++ widget is both kinds at once (design_spec §6.5): its own props
 * are substituted into its `<view>` too, and one that declares `setter=` is
 * also called on its class, as a C++ widget's is. The parser invents no
 * `set_<name>` for a prop of a manifest with a `<view>`, so a setter here is
 * always one its author wrote. This step runs after the attach and before
 * on_view_ready(), so the class sees the value when the hook runs.
 *
 * One prop is always among them: the `draw` of a `<constant>`, at its default
 * when it is not written, because the object draws nothing without one.
 *
 * @param placement The object's manifest and device-space model.
 * @return Each written setter prop with the literal the resolver settled.
 */
export function writtenProperties(placement: Placement): readonly WrittenProperty[] {
  const written: WrittenProperty[] = [];
  const declared = placement.manifest.declared;
  const templateParameters = new Set(
    declared.view === undefined || isHybrid(declared) ? [] : declared.api.props.map((prop) => prop.name),
  );
  for (const prop of placement.manifest.api.props) {
    if (
      prop.setter === undefined ||
      (RECTANGLE as readonly string[]).includes(prop.name) ||
      templateParameters.has(prop.name)
    ) {
      continue;
    }
    const fallback = constantMemberOf(placement.manifest, prop) === 'draw' ? prop.default : undefined;
    const literal = resolvedLiteralFor(prop, placement.absolute) ?? fallback;
    if (literal !== undefined) {
      written.push({ prop, literal });
    }
  }
  return written;
}

/**
 * @brief The written properties the firmware sets: {@link writtenProperties}
 *        less those the object's class has no setter for, such as a scroll
 *        speed on a label that does not scroll. The scene keeps them all, so
 *        turning scrolling on in the designer finds the speed already set.
 *
 * @param placement The object's manifest and device-space model.
 * @return Each property to set, in manifest order.
 */
export function usedProperties(placement: Placement): readonly WrittenProperty[] {
  return writtenProperties(placement).filter(({ prop }) => !placement.unused.has(prop.name));
}

/**
 * @brief The part of an element's range a prop sets, or undefined when it is
 *        no part of one. A widget that gives a prop of the same name a setter
 *        of its own has taken it out of the range.
 *
 * @param manifest An effective manifest.
 * @param prop     One of its props.
 * @return The `u8g2gl_range` member the prop's value goes to.
 */
export function rangeMemberOf(
  manifest: EffectiveManifest,
  prop: PropDef,
): 'min_value' | 'max_value' | 'step' | undefined {
  const range = manifest.api.range;
  if (range === undefined || prop.setter !== range.setter) return undefined;
  if (prop.name === range.min) return 'min_value';
  if (prop.name === range.max) return 'max_value';
  return prop.name === range.step ? 'step' : undefined;
}

/**
 * @brief The one call that gives an object its range, or undefined when the
 *        author wrote no part of it and the class's own stands.
 *
 * The argument names a constant by its numbers (`u8g2gl_range_of<0, 10>::value`), so
 * the linker keeps one for every object with that range, in flash. A part left
 * out has its declared default, and a step of 1 is the template's own.
 *
 * @param placement The object's manifest and device-space model.
 * @return The setter and its argument, as C++.
 */
export function rangeCallOf(placement: Placement): { readonly setter: string; readonly argument: string } | undefined {
  const { manifest } = placement;
  const range = manifest.api.range;
  const written = new Map(
    usedProperties(placement)
      .filter(({ prop }) => rangeMemberOf(manifest, prop) !== undefined)
      .map(({ prop, literal }) => [prop.name, literal]),
  );
  if (range === undefined || written.size === 0) return undefined;
  const part = (name: string | undefined, fallback: string): string => {
    const prop = manifest.api.props.find((candidate) => candidate.name === name && candidate.setter === range.setter);
    return prop === undefined ? fallback : cppValue(prop, written.get(prop.name) ?? prop.default ?? fallback);
  };
  const step = part(range.step, '1');
  const numbers = [part(range.min, '0'), part(range.max, '100'), ...(step === '1' ? [] : [step])];
  return { setter: range.setter, argument: `u8g2gl_range_of<${numbers.join(', ')}>::value` };
}

/**
 * @brief Whether an object's range is set before its other properties: for an
 *        element whose manifest declares the range's ends before its value,
 *        because it keeps what the value makes of the range and not the value.
 *
 * @param manifest An effective manifest.
 */
export function rangeComesFirst(manifest: EffectiveManifest): boolean {
  const at = (name: string | undefined): number => manifest.api.props.findIndex((prop) => prop.name === name);
  const range = manifest.api.range;
  return range !== undefined && at(range.min) >= 0 && at(range.min) < at(range.value);
}

/**
 * @brief The member of an element's constant a prop sets, or undefined when it
 *        is no part of one, as {@link rangeMemberOf} is for a range.
 *
 * @param manifest An effective manifest.
 * @param prop     One of its props.
 * @return The struct's member: `draw`, or the prop's own name.
 */
export function constantMemberOf(manifest: EffectiveManifest, prop: PropDef): string | undefined {
  const constant = manifest.api.constant;
  if (constant === undefined || prop.setter !== constant.setter) return undefined;
  if (prop.name === constant.draw) return 'draw';
  return constant.props.includes(prop.name) ? prop.name : undefined;
}

/**
 * @brief The one call that gives an object its constant, or undefined for an
 *        element without one.
 *
 * Names it by its values (`u8g2gl_dial_of<u8g2gl_gauge_arc, 180, 0>::value`), so
 * the linker keeps one for every object that looks the same, in flash. Values
 * after the last that is not its default are the template's own.
 *
 * @param placement The object's manifest and device-space model.
 * @return The setter and its argument, as C++.
 */
export function constantCallOf(placement: Placement): { readonly setter: string; readonly argument: string } | undefined {
  const { manifest } = placement;
  const constant = manifest.api.constant;
  if (constant === undefined) return undefined;
  const written = new Map(usedProperties(placement).map(({ prop, literal }) => [prop.name, literal]));
  const args: string[] = [];
  let needed = 1;
  for (const name of [constant.draw, ...constant.props]) {
    const prop = manifest.api.props.find((candidate) => candidate.name === name && candidate.setter === constant.setter);
    if (prop?.default === undefined) {
      throw new Error(`<constant> of <${manifest.name}> names '${name}', which is no prop of its setter with a default.`);
    }
    const usual = cppValue(prop, prop.default);
    const value = cppValue(prop, written.get(name) ?? prop.default);
    args.push(value);
    if (value !== usual) needed = args.length;
  }
  return { setter: constant.setter, argument: `${constant.type}_of<${args.slice(0, needed).join(', ')}>::value` };
}

/**
 * @brief An element's `style_*` inline overrides, resolved to its own props.
 *
 * An override is applied through the element's own `<prop>` of the same name —
 * the setter and type come from the manifest ([D-17]) — and only if it names
 * one of §10's ten style properties (`isStyleAttribute`, PR-4R WO2): the same
 * rule Pass 4 refuses by, so neither the firmware nor the editor target can
 * apply an override the validator refused. Any other key, including a setter
 * prop outside the ten such as `text`, is returned in `unknown` for the caller
 * to report rather than dropped.
 *
 * @param placement The element's manifest and model.
 * @return The applied overrides in manifest order, and the unknown keys, sorted.
 */
export function styleOverridesOf(placement: Placement): StyleOverrides {
  const overrides = new Map(Object.entries(placement.absolute.node.styleOverrides));
  const applied: { prop: PropDef; value: string }[] = [];
  for (const prop of placement.manifest.api.props) {
    const value = overrides.get(prop.name);
    if (value === undefined || prop.setter === undefined || !isStyleAttribute(prop.name)) {
      continue;
    }
    overrides.delete(prop.name);
    applied.push({ prop, value });
  }
  return { applied, unknown: [...overrides.keys()].sort() };
}

/**
 * @brief The format string an attribute binding passes to its setter, or
 *        undefined for a binding that passes none.
 *
 * The runtime formats with `snprintf()` only for a binding that has one
 * (u8g2gl_obj.h), so the budget report asks the same question emission does.
 *
 * @param binding The binding, with the overload realisation chose.
 * @param node    The element it is written on, after substitution.
 */
export function bindingFormatOf(binding: RealisedBinding, node: WidgetNode): string | undefined {
  const attribute = binding.declaration?.fmt;
  const format = attribute === undefined ? undefined : node.attributes[attribute];
  return typeof format === 'string' ? format : undefined;
}

/**
 * @brief The runtime comparison a flag directive names, and its `ref_value`
 *        typed for the subject — or a diagnostic saying why neither exists.
 *
 * @param binding The directive, realised (`kind: 'flag'`).
 * @param owner   The element's identifier, for the message.
 * @param tag     The element's tag, for the message.
 * @return The directive understood, or the diagnostic refusing it.
 */
export function flagComparison(binding: RealisedBinding, owner: string, tag: string): FlagComparison | Diagnostic {
  const directive = binding.directive;
  const loc = binding.loc;
  const comparison = FLAG_COMPARISONS[binding.attribute];
  if (comparison === undefined) {
    return emissionError(
      DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
      `<${binding.attribute}> on <${tag}> '${owner}' is not a binding the runtime provides; ` +
        `it has ${Object.keys(FLAG_COMPARISONS).join(', ')}.`,
      loc,
      binding.attribute,
    );
  }
  if (binding.subjectType === undefined || !comparison.subjectTypes.includes(binding.subjectType)) {
    return emissionError(
      DIAGNOSTIC_CODES.TYPE_MISMATCH,
      `<${binding.attribute}> on <${tag}> '${owner}' compares subject '${binding.subject}' ` +
        `(${binding.subjectType ?? 'undeclared'}), but the runtime compares ${binding.attribute} only for ` +
        `${comparison.subjectTypes.join(' and ')} subjects.`,
      loc,
      binding.subject,
    );
  }
  const ref = directive?.refValue ?? directive?.value;
  if (ref === undefined || ref === '') {
    return emissionError(
      DIAGNOSTIC_CODES.MISSING_REQUIRED,
      `<${binding.attribute}> on <${tag}> '${owner}' has no 'ref_value', so there is nothing to compare ` +
        `subject '${binding.subject}' against.`,
      loc,
      'ref_value',
    );
  }
  // A bool subject's ref is a bool, which Pass 5 holds to `true` or `false`
  // (see FlagComparison.refType).
  const isBool = binding.subjectType === 'bool';
  // An enum subject's ref may name a value (§8.1): the subject holds its index.
  // Pass 5 refuses a name the enum lacks; one reaching here passes through for
  // cppValue() to refuse, as a bool's does.
  const index = binding.subjectValues?.indexOf(ref) ?? -1;
  return {
    method: binding.attribute,
    clearWhen: comparison.clearWhen,
    refType: isBool ? 'bool' : 'int',
    ref: !isBool && index >= 0 ? String(index) : ref,
    flag: binding.flag ?? '',
  };
}

/** One static child (§6.5), understood but not yet spelled: one access-method call. */
export interface StaticCall {
  /** The child's tag, e.g. "column". */
  readonly tag: string;
  /** The method the manifest's `<element access>` names, e.g. "add_column". */
  readonly access: string;
  /** One value per `<arg>`, in declaration order — the method's parameter order. */
  readonly args: readonly { readonly arg: ElementArgDef; readonly literal: string }[];
}

/**
 * @brief An `<arg>` as the PropDef its value is spelled through, so an enum
 *        argument is spelled by the same `emit=` pattern a setter's would be.
 */
export function argPropOf(arg: ElementArgDef): PropDef {
  return {
    name: arg.name,
    type: arg.type,
    ...(arg.values !== undefined ? { values: arg.values } : {}),
    ...(arg.emit !== undefined ? { emit: arg.emit } : {}),
  };
}

/**
 * @brief An object's static children as the access calls construction makes,
 *        in document order (§6.5).
 *
 * The calls belong to the "properties" step, after the setters, so a capacity
 * a setter declares (`max_cols`) is in force before the first `add_column()`.
 * Pass 4 has checked every child against its `<element>`, so a child or
 * argument the manifest does not declare is a programmer error, thrown.
 *
 * @param placement The object's placement; its node carries the static children.
 * @return The calls, empty for an element with none.
 */
export function staticChildCalls(placement: Placement): StaticCall[] {
  return staticChildrenOf(placement.absolute.node).map((child) => {
    const element = placement.manifest.api.elements.find((candidate) => candidate.name === child.tag);
    if (element === undefined) {
      throw new Error(`<${placement.absolute.node.tag}> declares no <element name="${child.tag}">; Pass 4 refuses it.`);
    }
    return {
      tag: child.tag,
      access: element.access,
      args: element.args.map((arg) => {
        const literal = child.attributes[arg.name];
        if (literal === undefined) {
          throw new Error(`<${child.tag}> has no '${arg.name}'; Pass 4 refuses it.`);
        }
        return { arg, literal: literal.trim() };
      }),
    };
  });
}

/** One named object's handle (§9.2): what `ui.hpp` declares and the screen unit defines. */
export interface ElementHandle {
  /** The handle, `ui_<screen>_<element>`. */
  readonly identifier: string;
  /** The object's C++ class, as {@link classOf} names it. */
  readonly className: string;
  /** The `static` object it refers to, `ui_obj_<element>`. */
  readonly object: string;
  /** The realised element, for its tag and name in a comment. */
  readonly element: RealisedElement;
}

/**
 * @brief The handles of one screen's named objects, in object order (§9.2).
 *
 * Which objects get one is `realise/handles.ts`'s answer, so the names Pass 9
 * checks for collisions are exactly the names emitted. The object stays
 * `static`; only the reference to it has external linkage.
 *
 * @param screen    A realised screen.
 * @param manifests The effective manifests, for each object's class.
 * @return One handle per named object written in the screen.
 * @throws Error if an object has no manifest — a broken pipeline.
 */
export function elementHandles(screen: RealisedScreen, manifests: ManifestRegistry): readonly ElementHandle[] {
  return handledElements(screen).map((element) => {
    const manifest = manifests.get(element.element.node.tag);
    if (manifest === undefined) {
      throw new Error(`'${element.identifier}' <${element.element.node.tag}> has no manifest, so its handle has no class.`);
    }
    return {
      identifier: elementHandleIdentifier(screen.screen.name, element.identifier),
      className: classOf(manifest, variantOf(manifest, element.element.source.attributes)).name,
      object: objectIdentifier(element.identifier),
      element,
    };
  });
}

/** One focus-ring stop (§12.2): the object it focuses and its focus style. */
export interface FocusStop {
  readonly object: RealisedElement;
  /** The element's `focus_style` as written, or undefined for none. */
  readonly focusStyle: string | undefined;
}

/** One element event (§12.3), on the object it belongs to. */
export interface ObjectEvent {
  readonly object: RealisedElement;
  readonly event: EventChild;
}

/** A screen's input (§12): its ring, when it declares one, and its events. */
export interface ScreenInput {
  readonly ring: { readonly wrap: boolean; readonly stops: readonly FocusStop[] } | undefined;
  /** Grouped by object, in object order; each object's in document order. */
  readonly events: readonly ObjectEvent[];
}

// focusStyleOf
// An element's `focus_style` as written, or undefined. The parser mirrors the
// attribute as `focusStyle`, so either spelling is read.
function focusStyleOf(node: WidgetNode): string | undefined {
  const value = node.attributes.focus_style ?? node.attributes.focusStyle;
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * @brief A screen's ring and events as both targets emit them (§12).
 *
 * A ring entry names an element written in the screen, which realisation
 * made an object (§13.5); one with no such object — an unknown name,
 * which Pass 2 refuses — is left out rather than guessed. The ring keeps the
 * author's order and adds nothing: membership is never inferred (§12.2).
 *
 * @param screen The realised screen.
 */
export function screenInputOf(screen: RealisedScreen): ScreenInput {
  const ring = screen.screen.view?.focusRing;
  const stops: FocusStop[] = [];
  for (const entry of ring?.entries ?? []) {
    const object = screen.objects.find(
      (candidate) => candidate.element.instantiation.length === 0 && candidate.element.name === entry.name,
    );
    if (object !== undefined && entry.name !== '') {
      stops.push({ object, focusStyle: focusStyleOf(object.element.node) });
    }
  }
  const events: ObjectEvent[] = [];
  for (const object of screen.objects) {
    for (const event of eventsOf(object.element.node)) {
      events.push({ object, event });
    }
  }
  return { ring: ring === undefined ? undefined : { wrap: ring.wrap, stops }, events };
}

/** What a project's input needs from its umbrella units (§12). */
export interface ProjectInput {
  /**
   * Whether any screen has a ring or any element an event: `ui_dispatch()` is
   * emitted only then, and `U8G2GL_UI_HAS_INPUT` is 1.
   */
  readonly hasInput: boolean;
  /** Every `<event_cb>` callback, once each, in first-use order. */
  readonly callbacks: readonly string[];
  /** Every function a screen's `on_open` or `on_close` names, once each, in first-use order. */
  readonly screenCallbacks: readonly string[];
}

/**
 * @brief Whether a project has input, and the callbacks `ui.hpp` declares.
 *
 * `ui_dispatch()` is emitted only for a project with a ring or an event, so a
 * project without either has no such function to call.
 *
 * @param realised Every realised screen, in load order; none for the editor
 *                 target's project units, which declare no callback.
 */
export function projectInputOf(realised: readonly RealisedScreen[] | undefined): ProjectInput {
  let hasInput = false;
  const callbacks: string[] = [];
  for (const screen of realised ?? []) {
    const input = screenInputOf(screen);
    hasInput = hasInput || input.ring !== undefined || input.events.length > 0;
    for (const { event } of input.events) {
      if (event.type === 'event_cb' && event.callback !== undefined && !callbacks.includes(event.callback)) {
        callbacks.push(event.callback);
      }
    }
  }
  const named = (realised ?? []).flatMap(({ screen }) => (screen.callbacks ?? []).map(({ name }) => name));
  return { hasInput, callbacks, screenCallbacks: [...new Set(named)] };
}

/** One layout + C++ widget on the screen, and the objects its base class points at. */
export interface HybridView {
  readonly object: RealisedElement;
  /** Its effective manifest. */
  readonly manifest: EffectiveManifest;
  /** Its members' objects, in its base class's parameter order. */
  readonly members: readonly RealisedElement[];
}

/**
 * @brief Every layout + C++ widget among a screen's objects, with its members
 *        (design_spec §6.5), in post-order: a widget nested in another comes
 *        before the one containing it, which is the order their
 *        on_view_ready() hooks run in. Both targets read it, so firmware init
 *        and the editor host hand over the same objects in the same order.
 *
 * @param elements  The screen's realised top-level elements.
 * @param placed    Each object's placement, for its manifest.
 * @param manifests The registry, to hold the members to viewMembers()' list.
 * @throws Error when the members realisation marked differ from the generated
 *         base's parameters: two lists from one document, so a broken
 *         pipeline, never a user error.
 */
export function hybridViews(
  elements: readonly RealisedElement[],
  placed: (element: RealisedElement) => Placement,
  manifests: ManifestRegistry,
): HybridView[] {
  const found: HybridView[] = [];
  const visit = (nodes: readonly RealisedElement[]): void => {
    for (const node of nodes) {
      visit(node.children);
      if (node.objectIndex === undefined || !isHybrid(placed(node).manifest.declared)) continue;
      // Its members are the objects written in its own <view>: expanded
      // through this instance last, and marked by realisation.
      const members: RealisedElement[] = [];
      walkRealised(node.children, (child) => {
        const site = child.element.instantiation[child.element.instantiation.length - 1];
        if (site?.identifier === node.identifier && child.reasons.includes('typed_child_pointer')) members.push(child);
      });
      // The base class's parameters are viewMembers(), from the manifest; the
      // two lists are built from one document, so a difference is a broken
      // pipeline, never a user error.
      const expected = viewMembers(placed(node).manifest.declared, manifests).map((member) => member.name);
      const actual = members.map((member) => member.element.name);
      if (expected.join(',') !== actual.join(',')) {
        throw new Error(`'${node.identifier}' has members [${actual.join(', ')}], but its base class takes [${expected.join(', ')}].`);
      }
      found.push({ object: node, manifest: placed(node).manifest, members });
    }
  };
  visit(elements);
  return found;
}
