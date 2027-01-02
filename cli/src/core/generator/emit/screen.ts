/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/screen.ts
 * Purpose: One screen's translation unit — `ui_screen_<name>.cpp` (§13.7) — the
 *          file where realisation's decisions ([D-18], §13.5) and the flat
 *          object model (§13.3) finally become C++ a compiler reads and a human
 *          reviews ([D-11]). Nothing here decides anything: which elements are
 *          objects, their indices, their parents, their bindings and overloads,
 *          and each draw call's build-time visibility were all settled by
 *          realisation (WO8b); where each element sits, which properties,
 *          styles and overrides an object sets, the init step order and what a
 *          flag directive compares are settled by `screen-model.ts`; every value
 *          is spelled by the shared value helper and every draw call by the
 *          shared draw-argument helper (WO9). This module is the firmware
 *          target's *spelling* of those answers, in the order §13.7 and §13.12
 *          fix. The editor target (`scene.ts`, PR-04 WO11) spells the same
 *          answers as data, so a change to a decision belongs in
 *          `screen-model.ts`, where both targets see it — never here alone.
 *
 *          Three rules are load-bearing and easy to break by "simplifying":
 *          - **Every object renders through `u8g2gl_render_object()`**, never
 *            `obj.render(d)`. The wrapper is what checks effective visibility
 *            (a hidden container hides its children), sets the ancestor-
 *            intersected clip and saves draw state (§11.3). A direct call would
 *            draw a hidden object, unclipped (PR-04 WO4 F7).
 *          - **Draw order is document order** ([D-4]). Objects and draw calls
 *            interleave exactly as the author wrote them; adjacent draw calls
 *            that share a guard may share one `if`, but nothing is ever moved
 *            to create that opportunity (§13.5).
 *          - **A bound draw call inside a container is clipped like an object
 *            child**: drawn inside a `u8g2gl_clip_scope` on its nearest
 *            enclosing object, the guard `u8g2gl_render_object()` itself uses,
 *            so an overhanging bound value is clipped either way ([D-18]).
 *            Which calls is `draw-args.ts`'s drawClipObject(), read by the
 *            scene too.
 *
 * Description: The unit holds, in order: the widget headers it uses; the static
 *              objects in array order (a composite's container is a plain
 *              `u8g2gl_obj`, §13.12); the handle `ui.hpp` declares for each
 *              named object, bound to its static (§9.2); each collection's
 *              storage, a `constexpr` row layout and a `static` buffer sized
 *              for that instance (§9.2, `realise/collection-storage.ts`); each
 *              collection's facade, which `ui.hpp` declares (`facades.ts`);
 *              each instance `<buffer>`'s `static` array, sized for that
 *              instance (§9.7, `realise/buffer-storage.ts`); the
 *              object and parent tables; `init`
 *              (construct → set each look → set properties → register bindings,
 *              §13.7 — styles first so an element's own attributes win, §10;
 *              each collection's buffer is handed to its widget in the
 *              properties step, after the setters and static children, and
 *              each instance buffer after that, through attach_buffer()); `activate`/`deactivate`; `tick`, the minimum deadline
 *              across every object ([D-15]); `render`; and the screen itself:
 *              its constant `u8g2gl_screen_desc`, which stays in flash, and the
 *              `u8g2gl_screen` in RAM that `ui_handler()` drives.
 *
 *              A screen whose focus ring lists an object (§12.3) also gets,
 *              after the object tables, its ring, its event table and the
 *              `u8g2gl_screen_input` its descriptor points at, all constants:
 *              object indices, each stop's focus style, each event's trigger,
 *              action, target screen and callback. Nothing is registered at run
 *              time and nothing allocates. Any other screen ignores input (§12.2) and emits none
 *              of this, so it links no focus code.
 *
 *              Coordinates are converted from the resolver's container-relative
 *              space into the runtime's absolute one through `placement.ts`, by
 *              `screen-model.ts`'s placeScreen(). init's configuring steps come
 *              from its INIT_STEPS, so the order is stated once for both targets.
 *
 *              Binding registration ignores the `bool` each `bind_*` returns:
 *              capacities are exact ([D-21] §4), so exhaustion cannot happen in
 *              generated code, and the compile layer's fixture asserts the pool
 *              equals the counted total from inside the library build.
 *
 *              Some defects reach emission because no validator pass looks at
 *              them — a flag directive with no `ref_value`, a comparison the
 *              runtime has no overload for, a `style_*` override the element
 *              cannot take, a style on an element with no object, a drawing
 *              element whose size nothing supplies. Each becomes a
 *              diagnostic that refuses the build, never a guess in committed C++.
 *
 * Exports:
 * - ScreenEmitInput:            What emitting one screen needs
 * - screenUnitPath():           `ui_screen_<name>.cpp`
 * - emitScreenUnit():           Emit one screen's translation unit
 */

import type { ScreenMoment } from '../../schema/screen.js';
import type { ImageSizes } from '../../images/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../schema/diagnostic.js';
import { isStyleAttribute, STYLE_ATTRIBUTES } from '../../schema/globals.js';
import { namedStyles } from '../../schema/widget-node.js';
import { isHybrid, type ManifestRegistry } from '../../manifest/index.js';
import { ATTACH_VIEW_METHOD } from './view-base.js';
import {
  DESC_TABLE,
  EVENTS_TABLE,
  INPUT_TABLE,
  RING_TABLE,
  screenFunctionIdentifier,
  screenTableIdentifier,
  subjectIdentifier,
  type ResolvedScreen,
} from '../../resolver/index.js';
import { ACTION_ENUMERATORS, isEventTrigger, TRIGGER_ENUMERATORS } from '../../schema/input-model.js';
import { objectIdentifier } from '../../resolver/mangle.js';
import {
  ROW_ALIGNMENT,
  bufferDerivation,
  bufferIdentifier,
  storageDerivation,
  storageIdentifiers,
  U8G2GL_NO_PARENT,
  type BufferStorage,
  type CollectionStorage,
  type RealisedElement,
  type RealisedScreen,
  type VisibilityTerm,
} from '../../realise/index.js';
import {
  COLOR_SCOPE,
  drawArgumentSources,
  drawCallFor,
  drawClipObject,
  drawColorOf,
  INVERT_SCOPE,
  SUBJECT_READ_SUFFIX,
  type DrawColor,
} from './draw-args.js';
import { boundPositionOrigin, POSITION_BINDINGS } from './placement.js';
import {
  bindingFormatOf,
  classInclude,
  classOf,
  emissionError,
  FLAG_ENUMERATOR_PATTERN,
  flagComparison,
  INIT_STEPS,
  placeScreen,
  argPropOf,
  elementHandles,
  hybridViews,
  originContainer,
  rectangleOf,
  screenInputOf,
  staticChildCalls,
  styleOverridesOf,
  typed,
  constantCallOf,
  constantMemberOf,
  rangeCallOf,
  rangeComesFirst,
  rangeMemberOf,
  usedProperties,
  type FlagComparison,
  type InitStep,
  type Placement,
  type ScreenInput,
} from './screen-model.js';
import { includeBlock, section, type EmittedUnit } from './unit.js';
import { stylePropertyOf, type ProjectLooks } from './looks.js';
import { facadeDefinition, facadeOf } from './facades.js';
import { cppEnumerator, cppImages, cppValue } from './value.js';
import { screenDescriptorIdentifier, UI_HEADER } from './ui-hpp.js';

/** Everything emitting one screen needs. */
export interface ScreenEmitInput {
  /** Realisation's answer for this screen: objects, parents, draw order (WO8b). */
  readonly realised: RealisedScreen;
  /** The same screen resolved against the target's display — the same expanded tree. */
  readonly resolved: ResolvedScreen;
  /** Effective manifests, for each element's props, setters and class. */
  readonly manifests: ManifestRegistry;
  /** Each object's look and each ring entry's focus style (§10, `looks.ts`). */
  readonly looks: Pick<ProjectLooks, 'lookOf' | 'focusOf'>;
  /**
   * This screen's collections, sized ([D-21]'s capacities, §9.2): each
   * object's `<data>` storage, in object order. Emitted, never resized here.
   */
  readonly collections: readonly CollectionStorage[];
  /**
   * This screen's instance buffers, sized (§9.7): each object's `<buffer>`s,
   * in object order. Emitted, never resized here.
   */
  readonly buffers: readonly BufferStorage[];
  /** The images' sizes, which a list of them is written with; absent for a project with none. */
  readonly images?: ImageSizes;
  /** This file's header stamp, already rendered. */
  readonly stamp: string;
  /**
   * The project's output directory, project-relative (`outputDirOf()`): a
   * project class's header is included by its path relative to it (A-1 WO3).
   */
  readonly outputDir: string;
}

/** The runtime header declaring `u8g2gl_rows`, which a unit with collection storage needs. */
const ROWS_HEADER = '#include "binding/u8g2gl_rows.h"';

// storageLines
// One collection's storage as its unit declares it: the derivation §18
// reports, the field table, the layout and the buffer. A block of no bytes has
// no buffer, because C++ has no zero-length array; its widget is handed none,
// which is a capacity of 0 either way.
//   storage — the sized block
function storageLines(storage: CollectionStorage): string[] {
  const names = storageIdentifiers(storage.element.identifier, storage.data.name);
  const { fields, rowBytes } = storage.layout;
  const lines = [
    `// ${storage.element.identifier} <data name="${storage.data.name}">: ${storageDerivation(storage)} = ${storage.bytes} bytes`,
  ];
  if (fields.length > 0) {
    lines.push(
      `static constexpr u8g2gl_rows_field ${names.fields}[] = {`,
      ...fields.map(
        (field) =>
          `    {${field.offset}, ${field.size}, ${field.repeat}, U8G2GL_FIELD_${field.type.toUpperCase()}},  // ${field.name}`,
      ),
      '};',
    );
  }
  lines.push(
    `static constexpr u8g2gl_rows_layout ${names.layout} = {${fields.length > 0 ? names.fields : 'nullptr'}, ${rowBytes}, ${fields.length}};`,
  );
  lines.push(
    storage.bytes > 0
      ? `alignas(${ROW_ALIGNMENT}) static uint8_t ${names.buffer}[${storage.bytes}];`
      : `// No buffer: ${storage.capacity === 0 ? 'a capacity of 0' : 'a row of 0 bytes'} stores nothing, and nothing is attached.`,
  );
  return lines;
}

// attachLine
// The init statement handing one collection's buffer to its widget, keyed by
// the <data>'s declaration index (u8g2gl_obj::attach_rows()), or undefined for
// a block with no buffer.
//   storage — the sized block
function attachLine(storage: CollectionStorage): string | undefined {
  if (storage.bytes === 0) {
    return undefined;
  }
  const names = storageIdentifiers(storage.element.identifier, storage.data.name);
  return (
    `    ${cpp(storage.element)}.attach_rows(${storage.index}, u8g2gl_rows(${names.buffer}, ${storage.capacity}, ` +
    `&${names.layout}));  // <data name="${storage.data.name}">`
  );
}

// bufferLines
// One instance buffer as its unit declares it: the derivation §18 reports and
// the array. Aligned to four, as a collection's rows are, so a widget may lay
// any fixed-width record over it. A buffer of no bytes has no array, because
// C++ has no zero-length array, and nothing is attached.
//   storage — the sized buffer
function bufferLines(storage: BufferStorage): string[] {
  const where = `${storage.element.identifier} <buffer name="${storage.buffer.name}">`;
  return storage.bytes > 0
    ? [
        `// ${where}: ${bufferDerivation(storage)} = ${storage.bytes} bytes`,
        `alignas(4) static uint8_t ${bufferIdentifier(storage.element.identifier, storage.buffer.name)}[${storage.bytes}];`,
      ]
    : [`// ${where}: ${bufferDerivation(storage)} = 0 bytes. No array, and nothing is attached.`];
}

// bufferAttachLine
// The init statement handing one buffer to its widget, keyed by the
// <buffer>'s declaration index (u8g2gl_obj::attach_buffer()), or undefined
// for a buffer of no bytes.
//   storage — the sized buffer
function bufferAttachLine(storage: BufferStorage): string | undefined {
  if (storage.bytes === 0) {
    return undefined;
  }
  const array = bufferIdentifier(storage.element.identifier, storage.buffer.name);
  return `    ${cpp(storage.element)}.attach_buffer(${storage.index}, ${array}, sizeof(${array}));  // <buffer name="${storage.buffer.name}">`;
}

/** The runtime header declaring `u8g2gl_draw_*` (§6.2). */
const DRAW_HEADER = '#include "draw/u8g2gl_draw.h"';

/** The runtime header of the guards a coloured draw call is drawn inside; only in a unit that has one. */
const DRAW_COLOR_HEADER = '#include "draw/u8g2gl_draw_color.h"';

/**
 * The runtime header declaring `u8g2gl_coord_bound()`, which every bound integer
 * draw argument is spelled through (`draw-args.ts`, PR-4R WO4). Emitted with
 * {@link DRAW_HEADER} in every unit that has draw calls, not only where one is
 * bound: deciding that here would re-derive draw-args' rule a second time, and
 * the header holds only inline functions, so an unused include costs nothing.
 * `u8g2gl_draw.h` deliberately does not include it — it forward-declares U8G2
 * rather than pull in `U8g2lib.h`, which this header needs.
 */
const COORD_HEADER = '#include "core/u8g2gl_coord.h"';

/** `ui_screen_home.cpp` (§13.7). */
export function screenUnitPath(screen: string): string {
  return `ui_screen_${screen}.cpp`;
}

/** What emitting one screen accumulates. */
interface ScreenContext {
  readonly placements: ReadonlyMap<RealisedElement, Placement>;
  /** The screen's objects in array order, so an index can be named in a comment. */
  readonly objects: readonly RealisedElement[];
  readonly looks: ScreenEmitInput['looks'];
  readonly diagnostics: Diagnostic[];
  /** The project's images, for the size of a list's. */
  readonly images: ImageSizes;
}

// cpp
// An element's C++ object, `ui_obj_<name>` (§13.4). Diagnostics keep the name
// the author wrote; everything that is C++ goes through here.
function cpp(element: { readonly identifier: string }): string {
  return objectIdentifier(element.identifier);
}

// describeObject
// The trailing comment on an object's declaration: its index, and what it is,
// so a reviewer can read the parent table against the declarations (§13.12).
function describeObject(object: RealisedElement, objects: readonly RealisedElement[], placement: Placement): string {
  const index = object.objectIndex ?? 0;
  const parts: string[] = [String(index)];
  if (isHybrid(placement.manifest.declared)) {
    parts.push('layout + C++ widget');
  } else if (placement.manifest.declared.view !== undefined) {
    parts.push('composite container');
  }
  if (object.parentIndex !== U8G2GL_NO_PARENT) {
    const parent = objects[object.parentIndex];
    parts.push(`child of ${parent === undefined ? '?' : cpp(parent)}`);
  }
  return parts.join('  ');
}

// geometryLine
// The one `set_coords` call for an object's rectangle (screen-model.ts decides
// it), or undefined when its manifest has no rectangle setter. A bound axis is
// passed as 0 and named in a comment: its binding applies the subject's value
// when it is registered, below.
function geometryLine(object: RealisedElement, placement: Placement): string | undefined {
  const rectangle = rectangleOf(object, placement);
  if (rectangle === undefined) {
    return undefined;
  }
  const bound = rectangle.axes.filter((axis) => axis.value === undefined).map((axis) => axis.axis);
  const args = rectangle.axes.map((axis) =>
    axis.value === undefined ? '0' : cppValue(axis.prop ?? typed(axis.axis, 'int'), String(axis.value)),
  );
  const note = bound.length === 0 ? '' : `  // ${bound.join(', ')}: set by its binding below`;
  return `    ${cpp(object)}.${rectangle.setter}(${args.join(', ')});${note}`;
}

// propertyLines
// Every other written property that is not part of the look, as setter calls in manifest declaration order
// (§13.7 "set properties"), then each static child as its access call; which
// props and calls those are is screen-model.ts's answer.
function propertyLines(object: RealisedElement, placement: Placement, images: ImageSizes): string[] {
  const own = usedProperties(placement).filter(
    ({ prop }) =>
      stylePropertyOf(prop) === undefined &&
      rangeMemberOf(placement.manifest, prop) === undefined &&
      constantMemberOf(placement.manifest, prop) === undefined,
  );
  const setters = own.map(
    ({ prop, literal }) =>
      `    ${cpp(object)}.${prop.setter ?? ''}(${prop.type === 'images' ? cppImages(literal, images) : cppValue(prop, literal)});`,
  );
  // The range's props are one constant between them, so one call.
  const range = rangeCallOf(placement);
  if (range !== undefined) {
    const call = `    ${cpp(object)}.${range.setter}(${range.argument});`;
    if (rangeComesFirst(placement.manifest)) setters.unshift(call);
    else setters.push(call);
  }
  // So are the settings a `<constant>` keeps in flash.
  const constant = constantCallOf(placement);
  if (constant !== undefined) setters.push(`    ${cpp(object)}.${constant.setter}(${constant.argument});`);
  // Static children (§6.5) after the setters, one access call each in
  // document order, so a capacity a setter declares is already in force.
  const calls = staticChildCalls(placement).map(
    (call) =>
      `    ${cpp(object)}.${call.access}(${call.args.map(({ arg, literal }) => cppValue(argPropOf(arg), literal)).join(', ')});  // <${call.tag}>`,
  );
  return [...setters, ...calls];
}

// styleLines
// §13.7's "styles" step: one `set_look()`, naming the constant `looks.ts`
// combined from the element's named styles, its `style_*` overrides and its own
// attributes; nothing for an element with none, which has the defaults. An
// override of a property the class handles itself is a call on the class.
//
// Pass 4 (checkStyles) refuses a wrong override first, and generate() stops on
// its errors, so through the CLI no diagnostic here is reached. Emission still
// reports them, rather than throwing or applying them, because its entry
// points are exported and must never apply an override the validator refuses.
function styleLines(object: RealisedElement, placement: Placement, context: ScreenContext): string[] {
  const node = placement.absolute.node;
  const look = context.looks.lookOf(object);
  const lines = look === undefined ? [] : [`    ${cpp(object)}.set_look(${look.identifier});`];
  const overrides = styleOverridesOf(placement);
  for (const { prop, value } of overrides.applied) {
    try {
      const spelled = cppValue(prop, value);
      if (stylePropertyOf(prop) === undefined) lines.push(`    ${cpp(object)}.${prop.setter ?? ''}(${spelled});`);
    } catch (error) {
      context.diagnostics.push(
        emissionError(
          DIAGNOSTIC_CODES.TYPE_MISMATCH,
          `'style_${prop.name}="${value}"' on <${node.tag}> '${object.identifier}' is not a ${prop.type} value` +
            `. ${error instanceof Error ? error.message : ''}`.trim(),
          node.attributeLocs?.[`style_${prop.name}`] ?? node.loc,
          value,
        ),
      );
    }
  }
  // What is left was not applied for one of two reasons (PR-4R WO2), and the
  // message says which: the key is not one of §10's ten, whether or not the
  // element has a setter for it; or it is, and the element has no setter to
  // apply it with. The same split, and wording, as Pass 4's checkStyles().
  for (const key of overrides.unknown) {
    const reason = isStyleAttribute(key)
      ? `overrides '${key}', which <${node.tag}> does not declare as a property it sets, so there is no ` +
        `setter to apply it with.`
      : `is not a style override: inline overrides are limited to the style properties ` +
        `(${STYLE_ATTRIBUTES.join(', ')}).`;
    context.diagnostics.push(
      emissionError(
        DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
        `'style_${key}' on <${node.tag}> '${object.identifier}' ${reason}`,
        node.attributeLocs?.[`style_${key}`] ?? node.loc,
        `style_${key}`,
      ),
    );
  }
  return lines;
}

// spelledRef, spelledFlag
// A directive's `ref_value` and flag as C++: the ref as the §13.2 type
// screen-model.ts chose for the subject, the flag through its enumerator pattern.
function spelledRef(comparison: FlagComparison): string {
  return cppValue(typed('ref_value', comparison.refType), comparison.ref);
}
function spelledFlag(comparison: FlagComparison): string {
  return cppEnumerator(FLAG_ENUMERATOR_PATTERN, comparison.flag);
}

// bindingLines
// §13.7's last init step, and §13.8's spelling. An attribute binding calls the
// method of the overload realisation chose for the subject's type (WO8b) —
// never re-selected by name, because `bind_text` is declared once per type. A
// position binding also passes its container's absolute origin as a literal,
// because a bound position is container-relative (§7.2): `bind_x(&s, 40)`;
// under an ancestor bound on the same axis, the container's current corner,
// `bind_x(&s, ui_obj_panel.get_x())` (originContainer()).
function bindingLines(object: RealisedElement, placement: Placement, context: ScreenContext): string[] {
  const node = placement.absolute.node;
  const lines: string[] = [];
  for (const binding of object.bindings) {
    const subject = cppValue(typed('subject', 'subject'), binding.subject);
    if (binding.kind === 'attribute') {
      const declaration = binding.declaration;
      if (declaration === undefined) {
        throw new Error(
          `'${object.identifier}' binds '${binding.subject}' through '${binding.attribute}', but no ` +
            `form of that binding takes its type. The checks before generating should have refused this project.`,
        );
      }
      const fmt = bindingFormatOf(binding, node);
      const fmtArg = fmt !== undefined ? `, ${cppValue(typed(declaration.fmt ?? 'fmt', 'string'), fmt)}` : '';
      // A position binding passes its container's origin: its designed corner
      // as a literal, or, under an ancestor bound on the same axis, the
      // container's corner read when the binding registers (originContainer()).
      const origin = boundPositionOrigin(binding.attribute, placement.origin);
      const live = originContainer(object, binding.attribute, context.objects);
      const axis = POSITION_BINDINGS[binding.attribute];
      const originArg =
        origin === undefined
          ? ''
          : live !== undefined && axis !== undefined
            ? `, ${cpp(live)}.get_${axis}()`
            : `, ${cppValue(typed('origin', 'int'), String(origin))}`;
      lines.push(`    ${cpp(object)}.${declaration.setter}(${subject}${fmtArg}${originArg});`);
      continue;
    }
    const comparison = flagComparison(binding, object.identifier, node.tag);
    if ('code' in comparison) {
      context.diagnostics.push(comparison);
      continue;
    }
    lines.push(
      `    ${cpp(object)}.${comparison.method}(${subject}, ${spelledRef(comparison)}, ${spelledFlag(comparison)});`,
    );
  }
  return lines;
}

// guardOf
// A draw-call element's build-time visibility (§13.5) as one C++ condition, or
// '' when it is unconditional. Ancestors first, outermost first, then its own
// bound `hidden` flags — the order realisation recorded.
function guardOf(element: RealisedElement, tag: string, context: ScreenContext): string {
  const terms: string[] = [];
  for (const term of element.visibility ?? ([] as readonly VisibilityTerm[])) {
    if (term.kind === 'ancestor_visible') {
      terms.push(`!${objectIdentifier(term.identifier)}.is_hidden()`);
      continue;
    }
    const binding = element.bindings.find((candidate) => candidate.directive === term.directive);
    if (binding === undefined) {
      throw new Error(`A visibility term of '${element.identifier}' names a directive it does not carry.`);
    }
    const comparison = flagComparison(binding, element.identifier, tag);
    if ('code' in comparison) {
      context.diagnostics.push(comparison);
      continue;
    }
    terms.push(`${subjectIdentifier(term.subject)}${SUBJECT_READ_SUFFIX} ${comparison.clearWhen} ${spelledRef(comparison)}`);
  }
  return terms.join(' && ');
}

/** One statement of a render function, with the condition that guards it. */
interface RenderStep {
  /** '' when unconditional. */
  readonly guard: string;
  /** The statement, one entry per line, each indented for the function body. */
  readonly lines: readonly string[];
  /**
   * The step declares a local (a clip scope), so it takes a block of its own
   * and never shares its guard's block with a neighbour.
   */
  readonly ownBlock: boolean;
}

/** The runtime guard a clipped draw call is drawn inside (`u8g2gl_core.h`). */
const CLIP_SCOPE = 'u8g2gl_clip_scope';

// coloured
// A draw call inside the guard its colour needs, or as it is without one. The
// guard is a local, so the caller gives the lines a block of their own.
//   statement — the call
//   color     — the element's colour, if it names one
function coloured(statement: string, color: DrawColor | undefined): string[] {
  if (color === undefined) return [statement];
  return color.invertsOnce
    ? [`for (${INVERT_SCOPE} invert(display); invert.next();) {`, `    ${statement}`, '}']
    : [`const ${COLOR_SCOPE} color(display, ${cppValue(color.prop, color.literal)});`, statement];
}

// drawCallStep
// A draw-call element's statement and its guard. (A literal `hidden` never
// reaches here: a drawing manifest declares no `hidden` prop, so Pass 4 refuses
// it; a drawing element is hidden only through a bound flag, which is a guard.)
// A call drawArgs' drawClipObject() clips is drawn inside a u8g2gl_clip_scope
// on its enclosing object, so a bound overhang is clipped where an object
// child's would be (§13.5, [D-18]).
//   element   — the realised draw-call element
//   placement — its manifest and device-space model
//   context   — the screen's placements, and where diagnostics are collected
//   tables    — the screen's object and parent array identifiers
function drawCallStep(
  element: RealisedElement,
  placement: Placement,
  context: ScreenContext,
  tables: { readonly objs: string; readonly parents: string },
): RenderStep {
  const node = placement.absolute.node;
  // A draw-call element has nothing to apply a style to (§13.5): no object, and
  // the `u8g2gl_draw_*` functions take no style. Dropping it would silently
  // change what the author wrote, so it is refused.
  if (namedStyles(node).length > 0 || Object.keys(node.styleOverrides).length > 0) {
    context.diagnostics.push(
      emissionError(
        DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
        `<${node.tag}> '${element.identifier}' has a style, but it compiles to a draw call with no object to ` +
          `apply one to. Remove the style.`,
        node.loc,
        element.identifier,
      ),
    );
  }
  // Every argument needs a source: bound, written, or a declared default. The
  // drawing manifests stopped marking geometry `required` so that a binding or an
  // anchor could supply it (PR-04 WO10, §8.4), but no validator pass checks that
  // *something* then does — WO7b's positioning rule covers an under-determined
  // start, not a size that is simply absent. So a box with no width and no
  // bind_width reaches here, and is refused rather than thrown on.
  // Inside a container, positions are spelled from its current corner (§7.2).
  const container = element.parentIndex === U8G2GL_NO_PARENT ? undefined : context.objects[element.parentIndex];
  const sources = drawArgumentSources({
    manifest: placement.manifest,
    resolved: placement.absolute,
    bindings: element.bindings,
    origin: placement.origin,
    container,
  });
  const missing = sources.filter((source) => source.kind === 'none').map((source) => source.prop);
  if (missing.length > 0) {
    for (const prop of missing) {
      context.diagnostics.push(
        emissionError(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          `<${node.tag}> '${element.identifier}' has no '${prop.name}': it is not written, no anchor ` +
            `settles it, and no binding supplies it (bind_${prop.name}), so its draw call has no ` +
            `argument to pass.`,
          node.loc,
          prop.name,
        ),
      );
    }
    return { guard: '', lines: [], ownBlock: false };
  }
  const input = {
    manifest: placement.manifest,
    resolved: placement.absolute,
    bindings: element.bindings,
    origin: placement.origin,
    container,
  };
  const call = drawCallFor(input);
  const color = drawColorOf(input);
  const statements = [
    ...call.constants,
    ...coloured(`${call.fn}(display, ${call.args.join(', ')});  // ${element.identifier}: no object`, color),
  ];
  const ownBlock = color !== undefined || call.constants.length > 0;
  const guard = guardOf(element, node.tag, context);
  const clipObject = drawClipObject(element, sources);
  if (clipObject === undefined) {
    return { guard, lines: statements.map((line) => `    ${line}`), ownBlock };
  }
  const clipContainer = context.objects[clipObject];
  const containerName = clipContainer === undefined ? String(clipObject) : cpp(clipContainer);
  return {
    guard,
    lines: [
      `    ${CLIP_SCOPE} clip(display, ${tables.objs}, ${tables.parents}, ${clipObject});  // ${containerName}'s effective clip`,
      '    if (clip.drawable()) {',
      ...statements.map((line) => `        ${line}`),
      '    }',
    ],
    ownBlock: true,
  };
}

// renderBody
// The render function's statements in document order ([D-4]), with adjacent
// draw calls sharing an identical guard hoisted into one block — never reordered
// to create one (§13.5). A step that declares a local takes a block of its own,
// so two clip scopes never share one: each must reset before the next is set.
function renderBody(steps: readonly RenderStep[]): string[] {
  const lines: string[] = [];
  const indented = (step: RenderStep): string[] => step.lines.map((line) => `    ${line}`);
  let index = 0;
  while (index < steps.length) {
    const step = steps[index];
    if (step === undefined) {
      break;
    }
    if (step.ownBlock) {
      lines.push(step.guard === '' ? '    {' : `    if (${step.guard}) {`, ...indented(step), '    }');
      index += 1;
      continue;
    }
    if (step.guard === '') {
      lines.push(...step.lines);
      index += 1;
      continue;
    }
    lines.push(`    if (${step.guard}) {`);
    while (index < steps.length && steps[index]?.guard === step.guard && steps[index]?.ownBlock === false) {
      const shared = steps[index];
      if (shared !== undefined) {
        lines.push(...indented(shared));
      }
      index += 1;
    }
    lines.push('    }');
  }
  return lines;
}

// inputTableLines
// The ring, the event table and the constant that joins them (§12.3), each row
// commented with the object it names so a reviewer can read it against the
// declarations. A screen with no events emits no event array, because a C++
// array cannot be empty. A screen whose ring lists nothing ignores input
// (§12.2), so it emits a comment saying so and no table at all.
//   input       — the screen's ring and events
//   looks       — each stop's focus style (`looks.ts`)
//   ringTable   — the ring's identifier
//   eventsTable — the event table's identifier
//   inputTable  — the `u8g2gl_screen_input`'s identifier
function inputTableLines(
  input: ScreenInput,
  looks: ScreenEmitInput['looks'],
  ringTable: string,
  eventsTable: string,
  inputTable: string,
): string[] {
  const lines: string[] = [section('Focus ring and events: constants the descriptor points at')];
  const stops = input.ring?.stops ?? [];
  if (stops.length === 0) {
    lines.push('// No focus ring lists an object, so the screen ignores input.');
    return lines;
  }
  lines.push(
    "// The ring in the author's order: each stop's object index and focus style.",
    `static const u8g2gl_focus_stop ${ringTable}[] = {`,
    ...stops.map((stop) => {
      const focus = looks.focusOf(stop.object);
      // A focus style the element's own attributes partly overrule is a table
      // entry, so the comment names the style it came from.
      const note = focus === undefined || focus.omitted.length === 0 ? '' : `: ${focus.style}, but its own ${focus.omitted.join(', ')}`;
      return (
        `    {${focus === undefined ? 'nullptr' : `&${focus.look.identifier}`}, ` +
        `${stop.object.objectIndex ?? 0}},  // ${cpp(stop.object)}${note}`
      );
    }),
    '};',
  );
  if (input.events.length > 0) {
    lines.push(
      '',
      '// Each element event: { target screen, callback, object, trigger, action }.',
      `static const u8g2gl_obj_event ${eventsTable}[] = {`,
      ...input.events.map(({ object, event }) => {
        const target = event.type === 'screen_load_event' && event.screen !== undefined
          ? `&${screenDescriptorIdentifier(event.screen)}`
          : 'nullptr';
        const callback = event.type === 'event_cb' && event.callback !== undefined ? event.callback : 'nullptr';
        const trigger = isEventTrigger(event.trigger) ? TRIGGER_ENUMERATORS[event.trigger] : 'U8G2GL_TRIGGER_PRESS';
        return (
          `    {${target}, ${callback}, ${object.objectIndex ?? 0}, ${trigger}, ${ACTION_ENUMERATORS[event.type]}},` +
          `  // ${cpp(object)}`
        );
      }),
      '};',
    );
  }
  const events = input.events.length > 0 ? `${eventsTable}, ${input.events.length}` : 'nullptr, 0';
  lines.push(
    '',
    '// { ring, its entries, wrap, events, their entries }.',
    `static constexpr u8g2gl_screen_input ${inputTable}(${ringTable}, ${stops.length}, ${input.ring?.wrap === true}, ${events});`,
  );
  return lines;
}

// stepsOrNone
// A step's lines, or a comment saying the step has nothing to do, so every
// init reads with the same four steps whatever the screen holds.
function stepsOrNone(lines: readonly string[], none: string): string[] {
  return lines.length === 0 ? [`    // ${none}`] : [...lines];
}

/**
 * @brief Emits one screen's translation unit (§13.7, §13.12).
 *
 * @param input The screen's realisation and resolution, the manifests, and the
 *              file's stamp.
 * @return The unit, or empty content with the diagnostics that refused it.
 * @throws Error only for a document validation should have refused — a missing
 *         manifest or resolved model, an unpositioned element, or a binding
 *         with no chosen overload.
 */
export function emitScreenUnit(input: ScreenEmitInput): EmittedUnit {
  const { realised, resolved, manifests } = input;
  const name = realised.screen.name;
  const objs = screenTableIdentifier(name, 'objs');
  const parents = screenTableIdentifier(name, 'parents');
  const desc = screenTableIdentifier(name, DESC_TABLE);
  const fn = (which: string): string => screenFunctionIdentifier(name, which);

  // --- Step 1: Place every element in device coordinates ---
  const screenPlacements = placeScreen(realised, resolved, manifests);
  const screenInput = screenInputOf(realised);
  const context: ScreenContext = {
    placements: screenPlacements.placements,
    objects: realised.objects,
    looks: input.looks,
    diagnostics: [],
    images: input.images ?? new Map(),
  };
  const placed = (element: RealisedElement): Placement => {
    const placement = context.placements.get(element);
    if (placement === undefined) {
      throw new Error(`'${element.identifier}' was not placed.`);
    }
    return placement;
  };

  const objects = realised.objects;
  const hasObjects = objects.length > 0;

  // --- Step 2: The includes this unit needs, sorted (§13.9) ---
  const includes = objects.map((object) => classInclude(placed(object).manifest, input.outputDir, placed(object).variant));
  if (realised.drawOrder.some((step) => step.kind === 'draw_calls')) {
    includes.push(DRAW_HEADER, COORD_HEADER);
  }
  const hasColour = realised.drawOrder.some((step) => {
    if (step.kind !== 'draw_calls') return false;
    const { manifest, absolute } = placed(step.element);
    return drawColorOf({ manifest, resolved: absolute, bindings: step.element.bindings }) !== undefined;
  });
  if (hasColour) {
    includes.push(DRAW_COLOR_HEADER);
  }
  const collections = input.collections;
  if (collections.length > 0) {
    includes.push(ROWS_HEADER);
  }

  // --- Step 3: Each part of the unit, in §13.12's order ---
  const declarations = objects.map((object) => {
    const placement = placed(object);
    return `static ${classOf(placement.manifest, placement.variant).name} ${cpp(object)};  // ${describeObject(object, objects, placement)}`;
  });
  const drawnOnly = realised.drawOrder
    .filter((step) => step.kind === 'draw_calls')
    .map((step) => `// "${step.element.identifier}" is not here: no object required`);

  const properties: string[] = [];
  const styles: string[] = [];
  const bindings: string[] = [];
  for (const object of objects) {
    const placement = placed(object);
    // The storage after the setters and the static children, so the widget
    // is configured before it is handed its rows (§9.2).
    // Each buffer after that, so the widget sees its final props, the ones
    // its size was computed from, when it is handed the bytes (§9.7).
    const attached = collections.filter((storage) => storage.element === object).map(attachLine);
    const buffered = input.buffers.filter((storage) => storage.element === object).map(bufferAttachLine);
    const own = [geometryLine(object, placement), ...propertyLines(object, placement, context.images), ...attached, ...buffered].filter(
      (line): line is string => line !== undefined,
    );
    if (own.length > 0) {
      properties.push(...(properties.length > 0 ? [''] : []), ...own);
    }
    styles.push(...styleLines(object, placement, context));
    bindings.push(...bindingLines(object, placement, context));
  }

  const renderSteps: RenderStep[] = realised.drawOrder.map((step) =>
    step.kind === 'object'
      ? {
          guard: '',
          lines: [`    u8g2gl_render_object(display, ${objs}, ${parents}, ${step.objectIndex});  // ${cpp(step.element)}`],
          ownBlock: false,
        }
      : drawCallStep(step.element, placed(step.element), context, { objs, parents }),
  );
  if (context.diagnostics.length > 0) {
    return { content: '', diagnostics: context.diagnostics };
  }

  // --- Step 4: Lay the unit out ---
  const lines: string[] = [input.stamp.trimEnd(), '', `#include "${UI_HEADER}"`];
  const sortedIncludes = includeBlock(includes);
  if (sortedIncludes !== '') {
    lines.push('', sortedIncludes);
  }

  lines.push('', section('Objects, in document order: index is draw order'));
  if (!hasObjects) {
    lines.push('// This screen has no objects; everything on it is a draw call.');
  }
  lines.push(...declarations, ...drawnOnly);

  // The handles ui.hpp declares (§9.2): external references to the statics
  // above, so the objects keep internal linkage and only these are exported.
  const handles = elementHandles(realised, manifests);
  if (handles.length > 0) {
    lines.push(
      '',
      section('Handles: the named objects ui.hpp declares'),
      ...handles.map((handle) => `${handle.className}& ${handle.identifier} = ${handle.object};`),
    );
  }

  // Each collection's rows, in storage sized for this instance ([Q-19]): the
  // widget owns none, and is handed this at init.
  if (collections.length > 0) {
    lines.push(
      '',
      section('Collection storage: one buffer per instance per <data>'),
      '// Each sized from its own instance\'s props, capacity x row bytes; the row',
      "// layout follows from the manifest's <field>s, so this is the buffer's size,",
      "// never an assumption about the widget's.",
      ...collections.flatMap(storageLines),
    );
  }

  // Each instance buffer, sized for this instance (§9.7): the widget owns
  // none, and is handed this at init.
  if (input.buffers.length > 0) {
    lines.push(
      '',
      section('Instance buffers: one array per instance per <buffer>'),
      "// Each sized from its own instance's props, the product of its <buffer>'s",
      "// factors; this is the buffer's size, never an assumption about the widget's.",
      ...input.buffers.flatMap(bufferLines),
    );
  }

  if (hasObjects) {
    lines.push(
      '',
      section('Object and parent tables'),
      '// Parallel arrays: parents[i] is the index of the object containing objs[i],',
      '// or U8G2GL_NO_PARENT directly under <view>. Visibility and clipping walk',
      '// up this table at render time.',
      `static u8g2gl_obj* const ${objs}[] = {`,
      ...objects.map((object) => `    &${cpp(object)},`),
      '};',
      `static const uint8_t ${parents}[] = {`,
      ...objects.map(
        (object) =>
          `    ${object.parentIndex === U8G2GL_NO_PARENT ? 'U8G2GL_NO_PARENT' : String(object.parentIndex)},  // ${cpp(object)}`,
      ),
      '};',
    );
  }

  // The facades follow the tables: each call opens this screen's tree, so
  // whatever the widget moves while taking rows carries its contents even
  // when this screen is not the one shown (§7.1).
  if (collections.length > 0) {
    lines.push(
      '',
      section('Collection facades: the typed fill API ui.hpp declares'),
      "// Each forwards to the widget's own begin(), access method and commit(),",
      "// inside this screen's tree, so a container the widget moves while taking",
      '// rows carries its contents whether or not this screen is shown.',
      ...collections.flatMap((storage) => facadeDefinition(facadeOf(storage), `${objs}, ${parents}, ${objects.length}`)),
    );
  }

  // The ring and the event table (§12.3): constants the descriptor
  // points at, so nothing is registered at run time and nothing allocates.
  const ringTable = screenTableIdentifier(name, RING_TABLE);
  const eventsTable = screenTableIdentifier(name, EVENTS_TABLE);
  const inputTable = screenTableIdentifier(name, INPUT_TABLE);
  const hasInput = screenInput.ring !== undefined || screenInput.events.length > 0;
  if (hasInput) {
    lines.push('', ...inputTableLines(screenInput, input.looks, ringTable, eventsTable, inputTable));
  }

  // The configuring steps in the one order screen-model.ts states (§13.7).
  const stepBlocks: Record<InitStep, { readonly title: string; readonly heading: string[]; readonly body: string[] }> = {
    properties: {
      title: 'set properties',
      heading: ['Set properties ---'],
      body: stepsOrNone(properties, 'No properties to set.'),
    },
    styles: {
      title: 'set looks',
      heading: ['Set how each element looks: constants in flash (ui_styles.cpp) ---'],
      body: stepsOrNone(styles, 'Every element has the default look.'),
    },
    bindings: {
      title: 'register bindings',
      heading: [
        'Register bindings, last, so no observer fires against a',
        '    // partly configured object ---',
      ],
      body:
        bindings.length === 0
          ? ['    // No bindings to register.']
          : [
              '    // Each bind_*() returns false only when a pool is full. The pools are',
              '    // sized from exactly these bindings, so the result is not checked.',
              ...bindings,
            ],
    },
  };
  const initSteps = INIT_STEPS.flatMap((step, index) => {
    const block = stepBlocks[step];
    const [first, ...rest] = block.heading;
    return ['', `    // --- Step ${index + 2}: ${first ?? ''}`, ...rest, ...block.body];
  });
  // A layout + C++ widget is handed its elements as soon as they exist, before
  // anything is configured, and told its view is ready after everything is
  // (§6.5). A screen with none emits exactly what it always did.
  const views = hybridViews(realised.elements, placed, manifests);
  const construct =
    views.length === 0
      ? ['    // Every object above is a default-constructed static; nothing to do.']
      : [
          '    // Every object above is a default-constructed static. Each layout +',
          "    // C++ widget is then handed its <view>'s elements, before anything is",
          "    // configured, so its own setters can reach them.",
          ...[...views]
            .sort((a, b) => (a.object.objectIndex ?? 0) - (b.object.objectIndex ?? 0))
            .map(({ object, members }) => `    ${cpp(object)}.${ATTACH_VIEW_METHOD}(${members.map((member) => `&${cpp(member)}`).join(', ')});`),
        ];
  const ready =
    views.length === 0
      ? []
      : [
          '',
          `    // --- Step ${INIT_STEPS.length + 2}: Each layout + C++ widget's view is ready ---`,
          '    // Last, once every object is configured and bound; a nested widget before',
          '    // the one containing it. Called through u8g2gl_obj, where the hook is',
          '    // declared, so an element of the same name cannot hide it.',
          ...views.map(({ object }) => `    static_cast<u8g2gl_obj&>(${cpp(object)}).on_view_ready();`),
        ];
  // What runs when the screen opens or closes: its function. Where an object
  // holds another, the screen's tree is put in scope first, so that one it moves
  // carries its contents: no screen is active while one closes, and a press that
  // changes screen has the other screen's tree in scope.
  const hasContained = objects.some(({ parentIndex }) => parentIndex !== U8G2GL_NO_PARENT);
  const callbacks = realised.screen.callbacks ?? [];
  const momentLines = (step: 'activate' | 'deactivate', when: ScreenMoment): string[] => {
    const callback = callbacks.find((candidate) => candidate.when === when);
    if (callback === undefined) return [`void ${fn(step)}() {}`];
    return [
      `void ${fn(step)}() {`,
      ...(hasContained ? [`    const u8g2gl_event_scope tree_scope(${objs}, ${parents}, ${objects.length});`] : []),
      `    ${callback.name}(${screenDescriptorIdentifier(name)});`,
      '}',
    ];
  };
  lines.push(
    '',
    section(`init: construct, ${INIT_STEPS.map((step) => stepBlocks[step].title).join(', ')}${views.length === 0 ? '' : ', view ready'}`),
    `void ${fn('init')}() {`,
    ...(hasObjects
      ? [
          "    // This screen's tree is in scope for the whole of init, which runs before",
          '    // any screen is active, so a container moved during init (by a setter, a',
          "    // binding or a widget's view-ready hook) carries its contents.",
          `    const u8g2gl_event_scope tree_scope(${objs}, ${parents}, ${objects.length});`,
          '',
        ]
      : []),
    '    // --- Step 1: Construct ---',
    ...construct,
    ...initSteps,
    ...ready,
    '}',
    '',
    section('activate / deactivate'),
    ...(callbacks.length > 0
      ? ['// Each calls the function the screen names for it, which the application defines.']
      : hasInput
      ? [
          '// Nothing to do: u8g2gl_set_active_screen() marks the new screen dirty and',
          "// gives focus to its ring's first visible, enabled member.",
        ]
      : [
          '// Nothing to do: this build generates no event or focus handling, and',
          '// u8g2gl_set_active_screen() already marks the new screen dirty.',
        ]),
    ...momentLines('activate', 'open'),
    '',
    ...momentLines('deactivate', 'close'),
    '',
    section('tick: the soonest deadline across every object'),
    `uint32_t ${fn('tick')}(uint32_t now_ms) {`,
    ...(hasObjects
      ? [
          '    // This screen\'s tree, so a container an object moves from its tick()',
          '    // carries its contents even when the application ticks a screen that',
          '    // is not shown; inside ui_handler() it is the tree already open.',
          `    const u8g2gl_event_scope tree_scope(${objs}, ${parents}, ${objects.length});`,
          '    uint32_t next = U8G2GL_IDLE;',
          ...objects.map((object) => `    next = u8g2gl_min(next, ${cpp(object)}.tick(now_ms));`),
          '    return next;',
        ]
      : ['    (void)now_ms;', '    return U8G2GL_IDLE;']),
    '}',
    '',
    section('render: document order, objects and draw calls interleaved'),
    `void ${fn('render')}(U8G2& display) {`,
    '    // Every object goes through u8g2gl_render_object(), never obj.render():',
    '    // the wrapper checks effective visibility, sets the effective clip window',
    '    // and saves and restores draw state, so nothing paints outside its',
    '    // container and a hidden container hides its children. A draw',
    '    // call has no object, so its visibility is the build-time guard.',
    "    // A bound draw call inside a container is drawn inside that container's clip, as an object would be.",
    "    // A draw call inside a container is placed from the container's current corner, so it follows a move.",
    ...(renderSteps.length === 0 ? ['    (void)display;'] : renderBody(renderSteps)),
    '}',
    '',
    section('The screen ui_handler() drives: its constant part, in flash, then its state'),
    `static constexpr u8g2gl_screen_desc ${desc} = {`,
    `    ${hasObjects ? objs : 'nullptr'},`,
    `    ${hasObjects ? parents : 'nullptr'},`,
    `    ${objects.length},`,
    `    ${fn('init')},`,
    `    ${fn('activate')},`,
    `    ${fn('deactivate')},`,
    `    ${fn('tick')},`,
    `    ${fn('render')},`,
    ...((screenInput.ring?.stops.length ?? 0) > 0 ? [`    &${inputTable},`] : []),
    '};',
    `u8g2gl_screen ${screenDescriptorIdentifier(name)}(${desc});`,
    '',
  );

  return { content: lines.join('\n'), diagnostics: [] };
}
