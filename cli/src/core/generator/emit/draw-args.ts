/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/draw-args.ts
 * Purpose: The second of the two shared emission helpers: a drawing element's
 *          `u8g2gl_draw_*` call, assembled once. A drawing element has no class
 *          ([D-18]), so it reaches the display as a positional call — and a
 *          positional call is the most dangerous thing a generator emits,
 *          because an argument in the wrong place still compiles. Putting the
 *          order in one function means the firmware emitter (WO10) and the
 *          editor's draw-by-name table (WO11) cannot disagree about it, and
 *          WO11's parity test is what holds them to that.
 * Description: The argument order **is the manifest's declaration order**, which
 *              is the order WO2's cross-test proved matches each runtime free
 *              function's parameter list — so the mapping needs no translation
 *              table ([D-17], and `u8g2gl_draw.h`'s own header says the same
 *              from the runtime's side). Each argument is spelled through
 *              {@link cppValue}, so §13.2 is applied in exactly one place.
 *
 *              Three sources, in this order of precedence per prop:
 *              1. **bound** ([D-20]) — the value is read from the subject at
 *                 draw time, because a full-frame redraw ([D-4]) means a
 *                 stateless element need not store it (§13.5). A bound
 *                 *integer* is spelled through the runtime's
 *                 `u8g2gl_coord_bound()`, which adds the origin and clamps the
 *                 sum into `int16_t` exactly as the object path's bindings do:
 *                 `u8g2gl_coord_bound(40, ui_subject_x.get())`. A bound
 *                 *position* is container-relative (§7.2), so the origin is its
 *                 container's absolute corner; a position on the screen, and a
 *                 size, which has no origin, pass 0. One spelling, zero
 *                 included, so how an element is realised is not observable
 *                 ([D-18], PR-4R WO4). Which origin is `placement.ts`'s answer;
 *                 this module only spells it;
 *              2. **written** — the literal the resolver settled, taken from
 *                 whichever of the resolved geometry, endpoints/radii or `int`
 *                 properties holds it, never re-parsed from the attribute text;
 *              3. **declared default** — the manifest's.
 *
 *              **Inside a container, a position follows the container** (§7.2):
 *              an element drawn without an object has no position of its own
 *              to carry when its nearest enclosing object moves, so each of
 *              its positions (`x`, `y`, every endpoint) is spelled from that
 *              object's *current* corner: `u8g2gl_coord_bound(ui_obj_left.get_x(),
 *              25)` for a written one, and the same with the subject's read in
 *              place of `25` for a bound one. It then moves exactly as an
 *              object child does, which is what keeps realisation unobservable
 *              ([D-18]). An element on the screen keeps literal positions.
 *
 *              The leading `U8G2& display` parameter is *not* returned: it is
 *              not a prop, and the caller emitting the statement supplies it.
 *              Isomorphic; deterministic (§13.9).
 *
 * Exports:
 * - SUBJECT_READ_SUFFIX: How a bound value is read at draw time
 * - BOUND_INTEGER_HELPER: The runtime function a bound integer argument is spelled through
 * - DrawCall:            A free function and its argument list
 * - DrawCallInput:       What assembling one needs
 * - PositionAxis:        The corner axis a position is spelled from
 * - DrawFunction:        A drawing element's function and argument props
 * - DrawColor:           The colour a call is drawn in, and how it is inverted
 * - COLOR_SCOPE, INVERT_SCOPE: The runtime guards a coloured call is drawn inside
 * - drawColorPropOf():   A drawing element's colour prop
 * - drawColorOf():       A drawing element's colour, when it has one of its own
 * - DrawArgumentSource:  Where one argument comes from — bound, written, default
 * - drawFunctionOf():    The function and argument order (shared with the editor registry)
 * - drawArgumentSources(): Each argument's source, by the one precedence rule
 * - drawCallFor():       Assemble a drawing element's call
 * - drawClipObject():    The object whose effective clip a draw call is drawn inside, if any
 * - bindingFor():        The binding driving a prop, if any
 * - resolvedLiteralFor(): The settled literal for one prop (shared with object setters)
 */

import type { EffectiveManifest } from '../../manifest/manifest-registry.js';
import type { DrawColor as SchemaColor } from '../../schema/globals.js';
import type { PropDef } from '../../schema/widget-manifest.js';
import { subjectIdentifier, type ResolvedElement } from '../../resolver/index.js';
import { U8G2GL_NO_PARENT, type RealisedBinding, type RealisedElement } from '../../realise/index.js';
import { objectIdentifier } from '../../resolver/mangle.js';
import { boundPositionOrigin, DISPLAY_ORIGIN, POSITION_BINDINGS, type Origin } from './placement.js';
import { cppValue } from './value.js';

/**
 * How generated code reads a bound value at draw time.
 *
 * `get()`, the accessor every `u8g2gl_subject_*_base` declares. design_spec
 * §13.5's illustration writes `ui_subject_level.value`, but no subject class
 * exposes a public `value` member — it is private, behind `get()` — so the
 * spec's example would not compile. The runtime API is followed and the
 * disagreement is recorded rather than resolved here.
 */
export const SUBJECT_READ_SUFFIX = '.get()';

/**
 * The runtime function every bound **integer** draw argument is spelled
 * through: `u8g2gl_coord_bound(origin, ui_subject_x.get())`.
 *
 * design_spec §13.5, final paragraph: a value reaching a draw call is clamped
 * exactly as the object path clamps it — into `int16_t`, after the container
 * origin is added (§7.2) — instead of wrapping in whatever narrower parameter
 * the draw function takes. Spelling the call through the helper the object
 * path's bindings use (`src/core/u8g2gl_coord.h`) makes that one clamp
 * rather than two that agree, which is what keeps realisation unobservable
 * ([D-18], PR-4R WO4). The editor host clamps with the same helper.
 *
 * The rule, without exceptions: the origin is always spelled, `0` included —
 * for a position on the screen and for a size, which has no origin and clamps
 * as the object path's `bind_width` / `bind_height` do. A bound argument of any
 * other type (a `bool`, a colour) is not geometry and is read unwrapped; no
 * shipped drawing manifest binds one today.
 *
 * design_spec §13.5's example still writes the unclamped read; the emitted text
 * differs from it, and the difference is reported rather than resolved here.
 */
export const BOUND_INTEGER_HELPER = 'u8g2gl_coord_bound';

/** The colour that inverts. */
const INVERTING_COLOR: SchemaColor = 'xor';

/** The runtime guard that draws in one colour and puts the old one back (`u8g2gl_draw_color.h`). */
export const COLOR_SCOPE = 'u8g2gl_color_scope';

/** The runtime guard that inverts each pixel of a shape once, for one whose own drawing repeats some. */
export const INVERT_SCOPE = 'u8g2gl_invert_scope';

/**
 * The colour a drawing element's call is drawn in. No draw function takes one:
 * the call is drawn inside a guard, so an element that names no colour costs
 * nothing and its call is spelled as it was before colours existed.
 */
export interface DrawColor {
  readonly prop: PropDef;
  /** One of the schema's draw colours, as written. */
  readonly literal: string;
  /** Whether it needs {@link INVERT_SCOPE}: xor, on a shape that draws a pixel twice. */
  readonly invertsOnce: boolean;
}

/** One `u8g2gl_draw_*` call, ready for a caller to spell as a statement. */
export interface DrawCall {
  /** The free function, e.g. `u8g2gl_draw_box` (§6.2). */
  readonly fn: string;
  /**
   * Its arguments in manifest declaration order, **excluding** the leading
   * `U8G2& display`.
   */
  readonly args: readonly string[];
  /**
   * Constants the call names, each a whole statement to write before it: a
   * list of corners, kept in flash. Empty for every other call.
   */
  readonly constants: readonly string[];
}

/** A drawing element's free function and its argument props, in order. */
export interface DrawFunction {
  /** The free function, e.g. `u8g2gl_draw_box` (§6.2). */
  readonly fn: string;
  /** The `draw=` props but the colour, in declaration order — which is parameter order (WO2). */
  readonly props: readonly PropDef[];
}

/** The corner axis of the enclosing object a position is spelled from. */
export type PositionAxis = 'x' | 'y';

/**
 * Where one argument of a draw call comes from. `none` is a prop with no binding,
 * no written value and no default — a gap in validation, which the firmware
 * emitter refuses before spelling the call.
 *
 * `axis` is present on a position of an element inside a container: the value
 * (the `literal`, or the subject's) is then relative to the enclosing object,
 * and is added to that object's current corner on `axis` at draw time, so the
 * element follows the object when it moves (§7.2). Absent, a `literal` is the
 * absolute value.
 *
 * A `bound` source's `origin` is what is added to the subject's value when it
 * has no `axis`: 0 for a position on the screen, undefined for any other bound
 * prop. The firmware call spells undefined as `0`
 * ({@link BOUND_INTEGER_HELPER}); the scene leaves it out, and the editor host
 * reads its absence as 0, so the two clamp the same sum.
 */
export type DrawArgumentSource =
  | {
      readonly prop: PropDef;
      readonly kind: 'bound';
      readonly binding: RealisedBinding;
      readonly origin: number | undefined;
      readonly axis?: PositionAxis;
    }
  | {
      readonly prop: PropDef;
      readonly kind: 'written' | 'default';
      readonly literal: string;
      readonly axis?: PositionAxis;
    }
  | { readonly prop: PropDef; readonly kind: 'none' };

/** Everything {@link drawCallFor} needs about one drawing element. */
export interface DrawCallInput {
  /** The element's effective manifest — the source of the props and their order. */
  readonly manifest: EffectiveManifest;
  /** Its resolved geometry, endpoints, radii and `int` properties. */
  readonly resolved: ResolvedElement;
  /** Its bindings, with the overload realisation already chose (WO8b). */
  readonly bindings: readonly RealisedBinding[];
  /**
   * Its container's designed absolute corner (§7.2). Absent means the
   * display's corner — an element on the screen.
   */
  readonly origin?: Origin;
  /**
   * Its nearest enclosing object, whose current corner its positions are
   * spelled from (§7.2); absent for an element on the screen. When present,
   * `origin` is that object's designed corner.
   */
  readonly container?: RealisedElement;
}

// argumentError
// The programmer error for an argument that cannot be produced. Emission runs
// only on a validated document, so reaching here means validation let something
// through — not that the author made a mistake.
function argumentError(manifest: EffectiveManifest, prop: PropDef, why: string): Error {
  return new Error(
    `Cannot emit the '${prop.name}' argument of <${manifest.name}>'s draw call: ${why}. The checks before ` +
      `generating should have caught this, so it is a fault in u8g2gl, not in your project.`,
  );
}

// positionAxisOf
// The axis a prop positions the element along, or undefined for a length or
// any non-coordinate prop: `x` and `y` themselves, and each endpoint the
// resolver settled as a point.
//   prop     — the prop
//   resolved — the element, for its endpoints' axes
function positionAxisOf(prop: PropDef, resolved: ResolvedElement): PositionAxis | undefined {
  if (prop.name === 'x' || prop.name === 'y') {
    return prop.name;
  }
  const extra = resolved.extras.find((candidate) => candidate.attribute === prop.name);
  if (extra?.kind !== 'point' || extra.axis === undefined) {
    return undefined;
  }
  return extra.axis === 'horizontal' ? 'x' : 'y';
}

/**
 * @brief The binding that drives a drawing element's prop, or undefined when
 *        none does.
 *
 * On a drawing manifest a `<bind>`'s `setter=` names a **prop**, not a method —
 * `<bind name="bind_width" setter="width" />` — which is the two-meanings
 * ambiguity §13.1 criticises, kept for PR-04 by the Chief Architect's ruling and
 * recorded as Q-9 for the next schema bump. It is read that way here because
 * that is what the shipped manifests mean. Shared (PR-04 WO11) so the editor's
 * scene description names the same binding the firmware call reads.
 *
 * @param prop     The prop being emitted.
 * @param bindings The element's realised bindings.
 * @return The attribute binding whose declaration drives `prop`.
 */
export function bindingFor(prop: PropDef, bindings: readonly RealisedBinding[]): RealisedBinding | undefined {
  return bindings.find((binding) => binding.kind === 'attribute' && binding.declaration?.setter === prop.name);
}

/**
 * @brief The literal the resolver settled for a prop, as text, or undefined when
 *        the author wrote nothing.
 *
 * Read from the resolved model rather than from the attribute, always: the
 * attribute may have been an expression or an anchor, and the resolver is the
 * one thing that knows what it came to ([D-7]). A prop is in exactly one of the
 * three places, by what kind of value it is.
 *
 * Exported (PR-04 WO10) because an object's setter arguments are read exactly
 * the same way as a draw call's, and a second copy of this lookup in the screen
 * emitter would be a second place for the two to disagree — the duplication
 * PROJECT.md's sharing decision exists to prevent. Behaviour is unchanged.
 *
 * @param prop     The prop being emitted.
 * @param resolved The resolved element.
 * @return The value as text, ready for {@link cppValue}.
 */
export function resolvedLiteralFor(prop: PropDef, resolved: ResolvedElement): string | undefined {
  // --- Step 1: The rectangle (§7.2) ---
  if (prop.name === 'x' || prop.name === 'y' || prop.name === 'width' || prop.name === 'height') {
    return resolved.geometry[prop.name]?.value?.toString();
  }

  // --- Step 2: An endpoint or radius outside it (§6.2) ---
  const extra = resolved.extras.find((candidate) => candidate.attribute === prop.name);
  if (extra !== undefined) {
    return extra.coordinate?.value.toString();
  }

  // --- Step 3: A non-coordinate `int` property (§13.2, PR-04 WO9) ---
  const property = resolved.properties.find((candidate) => candidate.attribute === prop.name);
  if (property !== undefined) {
    return property.value?.value.toString();
  }

  // --- Step 4: Anything else is text the author wrote, checked as written ---
  // A bool, enum, colour, font, image or string needs no resolution; Pass 4 and
  // Pass 2 have already held it to its declared type and to what exists.
  const written = resolved.node.attributes[prop.name];
  if (typeof written === 'boolean') {
    // The parser turns `hidden` into a real boolean (parse-widget-tree.ts).
    return written ? 'true' : 'false';
  }
  return typeof written === 'string' ? written : undefined;
}

/**
 * @brief A drawing element's free function and the props that are its
 *        arguments, in parameter order (§6.2, §13.1).
 *
 * Declaration order, which is parameter order (WO2). A drawing element declares
 * no `extends`, so its effective props are its own and nothing is inherited into
 * the middle of the argument list.
 *
 * Separated from {@link drawCallFor} in PR-04 WO11, behaviour unchanged, so the
 * editor's draw-by-name table takes its function and argument order from the
 * same place the firmware call does.
 *
 * @param manifest The element's effective manifest.
 * @return The function and its argument props, in order.
 * @throws Error if the manifest declares no `draw=` prop (the element is not a
 *         drawing element), or if its `draw=` props name more than one function.
 */
export function drawFunctionOf(manifest: EffectiveManifest): DrawFunction {
  // --- Step 1: The props that reach the display as call arguments ---
  const drawProps = manifest.api.props.filter((prop) => prop.draw !== undefined);
  const first = drawProps[0];
  if (first?.draw === undefined) {
    throw new Error(
      `<${manifest.name}> has no 'draw=' props, so it is not a drawing element and has no ` +
        `u8g2gl_draw_* call to emit.`,
    );
  }

  // --- Step 2: One element, one free function ---
  // A manifest whose props named two different functions would have no single
  // call to emit. Pass 1 does not check this, so it is checked where it matters.
  const fn = first.draw;
  const disagreeing = drawProps.find((prop) => prop.draw !== fn);
  if (disagreeing !== undefined) {
    throw new Error(
      `<${manifest.name}> declares two draw functions — '${fn}' on '${first.name}' and ` +
        `'${disagreeing.draw}' on '${disagreeing.name}'. A drawing element compiles to one call.`,
    );
  }
  // The colour is drawn in, not passed: see DrawColor.
  return { fn, props: drawProps.filter((prop) => prop.type !== 'color') };
}

/** @brief The prop that says what colour a drawing element is drawn in, or undefined when it has none. */
export function drawColorPropOf(manifest: EffectiveManifest): PropDef | undefined {
  return manifest.api.props.find((candidate) => candidate.draw !== undefined && candidate.type === 'color');
}

/**
 * @brief The colour a drawing element's call is drawn in.
 *
 * @param input The element's manifest, resolved model and realised bindings.
 * @return The colour, or undefined when the element names none and is drawn in
 *         whatever colour the display is set to.
 */
export function drawColorOf(input: DrawCallInput): DrawColor | undefined {
  const prop = drawColorPropOf(input.manifest);
  const literal = prop === undefined ? undefined : resolvedLiteralFor(prop, input.resolved);
  if (prop === undefined || literal === undefined) return undefined;
  return { prop, literal, invertsOnce: literal === INVERTING_COLOR && overlaps(prop, input) };
}

// overlaps
// Whether this instance's draw function draws some pixel more than once, as its
// manifest's `overlaps` says. A bound value may be anything when it is drawn.
//   prop  — the colour prop, which carries the condition
//   input — the element
function overlaps(prop: PropDef, input: DrawCallInput): boolean {
  const condition = prop.overlaps;
  if (condition === undefined || condition === 'always') return condition !== undefined;
  const negated = condition.startsWith('!');
  const name = negated ? condition.slice(1) : condition;
  const source = drawArgumentSources(input).find((candidate) => candidate.prop.name === name);
  if (source === undefined) {
    throw new Error(`<${input.manifest.name}> says its drawing overlaps by '${name}', which is not one of its draw props.`);
  }
  if (source.kind === 'bound') return true;
  const on = source.kind !== 'none' && (source.literal === 'true' || Number(source.literal) > 0);
  return on !== negated;
}

/**
 * @brief Where each argument of a drawing element's call comes from: bound,
 *        then written, then the declared default (§13.5, [D-20]).
 *
 * The precedence rule, stated once. {@link drawCallFor} spells each source as
 * C++; the editor's scene description names each as data (PR-04 WO11), so the
 * two targets cannot choose different sources for one argument.
 *
 * @param input The element's manifest, resolved model and realised bindings.
 * @return One source per argument prop, in parameter order.
 * @throws Error as {@link drawFunctionOf} does.
 */
export function drawArgumentSources(input: DrawCallInput): readonly DrawArgumentSource[] {
  const { manifest, resolved, bindings, container } = input;
  const origin = input.origin ?? DISPLAY_ORIGIN;
  return drawFunctionOf(manifest).props.map((prop): DrawArgumentSource => {
    // --- Step 1: Bound — inside a container, from its current corner ---
    const bound = bindingFor(prop, bindings);
    if (bound !== undefined) {
      const axis = container === undefined ? undefined : POSITION_BINDINGS[bound.attribute];
      return axis === undefined
        ? { prop, kind: 'bound', binding: bound, origin: boundPositionOrigin(bound.attribute, origin) }
        : { prop, kind: 'bound', binding: bound, origin: undefined, axis };
    }

    // --- Step 2: Written — a position inside a container, relative to it ---
    // The resolver settled it absolute, from the container's designed corner,
    // so that corner comes off again: what remains is the place the author gave
    // it inside the container, which the current corner is added to.
    const literal = resolvedLiteralFor(prop, resolved);
    if (literal !== undefined) {
      const axis = container === undefined ? undefined : positionAxisOf(prop, resolved);
      return axis === undefined
        ? { prop, kind: 'written', literal }
        : { prop, kind: 'written', literal: String(Number(literal) - origin[axis]), axis };
    }

    // --- Step 3: The declared default ---
    return prop.default !== undefined ? { prop, kind: 'default', literal: prop.default } : { prop, kind: 'none' };
  });
}

/**
 * @brief Assembles a drawing element's `u8g2gl_draw_*` call (§6.2, §13.1).
 *
 * @param input The element's manifest, resolved model and realised bindings.
 * @return The free function and its arguments, in manifest declaration order.
 * @throws Error if the manifest declares no `draw=` prop (the element is not a
 *         drawing element), if its `draw=` props name more than one function, or
 *         if a prop yields no value at all. All three are programmer errors —
 *         see {@link argumentError}.
 */
export function drawCallFor(input: DrawCallInput): DrawCall {
  const { manifest, container } = input;
  const { fn } = drawFunctionOf(manifest);
  // The enclosing object's current corner on an axis, which a position inside
  // it is added to; read at draw time, so a moved container is followed.
  const corner = (axis: PositionAxis): string => {
    if (container === undefined) {
      throw new Error(`A position of <${manifest.name}> is container-relative but no container was given.`);
    }
    return `${objectIdentifier(container.identifier)}.get_${axis}()`;
  };

  const constants: string[] = [];
  // A literal as the call spells it: a list of corners as the constant that holds it.
  const literal = (prop: PropDef, value: string): string => {
    if (prop.type !== 'points') return cppValue(prop, value);
    constants.push(`static constexpr u8g2gl_point ${prop.name}[] = ${cppValue(prop, value)};`);
    return prop.name;
  };

  // Each argument from its source: bound, then written, then the declared default.
  const args = drawArgumentSources(input).map((source) => {
    switch (source.kind) {
      case 'bound': {
        // A bound integer is clamped with its origin by the object path's own
        // helper; see BOUND_INTEGER_HELPER for the rule and why zero is spelled.
        const read = `${subjectIdentifier(source.binding.subject)}${SUBJECT_READ_SUFFIX}`;
        if (source.prop.type !== 'int') {
          return read;
        }
        if (source.axis !== undefined) {
          return `${BOUND_INTEGER_HELPER}(${corner(source.axis)}, ${read})`;
        }
        const origin = cppValue({ name: 'origin', type: 'int' }, String(source.origin ?? 0));
        return `${BOUND_INTEGER_HELPER}(${origin}, ${read})`;
      }
      case 'written':
      case 'default':
        // A position inside a container goes through the same clamp a bound
        // one does, so the two realisations agree at the edge of int16_t.
        return source.axis === undefined
          ? literal(source.prop, source.literal)
          : `${BOUND_INTEGER_HELPER}(${corner(source.axis)}, ${cppValue(source.prop, source.literal)})`;
      case 'none':
        throw argumentError(
          manifest,
          source.prop,
          'nothing is bound to it, the author wrote no value the resolver settled, and its manifest ' +
            'declares no default',
        );
    }
  });

  return { fn, args, constants };
}

/**
 * @brief The object whose effective clip a drawing element's call is drawn
 *        inside, or undefined when the call is drawn unclipped.
 *
 * A draw call is clipped exactly when it has an enclosing object **and** at
 * least one of its arguments is bound. A bound value can overhang the
 * container where a literal cannot — §7.2 refuses a literal overhang at build
 * time — and an object child is clipped to its container by
 * `u8g2gl_render_object()` (§11.3), so the draw call is drawn inside the same
 * clip or realisation would be observable (§13.5, [D-18]). An element directly
 * on the screen has no container to be clipped to.
 *
 * The one statement of the rule: the firmware emitter spells the clip from it
 * and the scene description records it for the editor host from it, so the
 * two targets cannot disagree about which calls are clipped.
 *
 * @param element The realised draw-call element; its `parentIndex` is its
 *                nearest enclosing object.
 * @param sources Its arguments' sources, from {@link drawArgumentSources}.
 * @return The enclosing object's index, or undefined.
 */
export function drawClipObject(
  element: RealisedElement,
  sources: readonly DrawArgumentSource[],
): number | undefined {
  if (element.parentIndex === U8G2GL_NO_PARENT) {
    return undefined;
  }
  return sources.some((source) => source.kind === 'bound') ? element.parentIndex : undefined;
}
