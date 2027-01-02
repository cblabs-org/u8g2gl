/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/scene.ts
 * Purpose: The scene description (ui_spec §4.1 step 6): what the editor host
 *          hands the Wasm runtime so it can construct, tick and render a screen
 *          through the registry ([UD-4]) without a compiler. It is emitted from
 *          the **same resolved, flattened model** the firmware screen units are —
 *          realisation's objects, parent table and draw order (WO8b), the
 *          resolver's literals moved into device space (`placement.ts`), and the
 *          screen model's answers to which properties, styles, overrides and
 *          flag comparisons each element has (`screen-model.ts`). A scene is the
 *          firmware screen unit's content as data, so building it through the
 *          registry must draw exactly what the firmware draws; WO11's parity test
 *          checks that against the U8G2 stub.
 *
 *          Subjects are **described, not valued**: their names, types and string
 *          capacities are here, but no value is — the editor host supplies values
 *          (sample data, [UD-6], is out of scope for PR-04).
 *
 * Description: `describeScenes()` builds the description as a plain object;
 *              `emitSceneFile()` serialises it as `ui_scene.json`, two-space
 *              indented, keys in a fixed order, so an unchanged project
 *              regenerates byte-identically (§13.9). Values keep their §13.2
 *              type as JSON types: an `int` prop is a number, a `bool` a boolean,
 *              everything else the text the author wrote, which the host maps
 *              through the registry entry's declared type.
 *
 *              Format, version 9 (version 9 added a screen's `on_open` and
 *              `on_close`; version 8 let a position binding take its
 *              origin from a container's current corner, with `container` and
 *              `axis`; version 7 made a draw call's positions
 *              inside a container relative to it, with `container` and each
 *              position's `axis`; version 6 added a screen's `ring` and an
 *              object's `events`; version 5 an object's `storage`;
 *              version 4 an object's `static_children`; version 3 a draw
 *              call's `clip`; version 2 `origin`; version 1 had none of them):
 *              - `u8g2gl_generated`: the marker the **writer** recognises the file
 *                by. A host reads nothing from it, and it is not part of the
 *                format a host checks, so adding it did not bump the version —
 *                every host already ignores keys it does not read (WO12).
 *              - `generated`: the stamp fields every generated C++ file carries
 *              - `display`: the target's width and height
 *              - `init`: the order objects are configured in after construction
 *                (`styles`, `properties`, `bindings`), as the firmware init does
 *              - `subjects`: `{ name, type, max_len? }` — never a value;
 *                a series has `reading_type` and `length`
 *              - `styles`: `{ name, properties: [{ name, value }] }` in applied order
 *              - `fonts`, `images`: the names the host must resolve to data
 *              - `screens[]`: `{ name, objects, parents, elements }`, where
 *                `elements` is the draw order ([D-4]) and each element is either
 *                an **object** — `class`, `object`, `parent`, `rect`,
 *                `properties`, `static_children`, `styles`, `style_overrides`,
 *                `bindings`, `flags` —
 *                or a **draw call** — `arguments` (bound ones name a subject;
 *                absent ones take the manifest default), `visibility`, and,
 *                only when the call is clipped, `clip`: the object index whose
 *                effective clip it is drawn inside, as firmware draws it inside
 *                a `u8g2gl_clip_scope` (§13.5). Absent means unclipped.
 *                A draw call inside a container carries `container`, its
 *                nearest enclosing object's index, and each of its positions
 *                (`x`, `y`, every endpoint; written or bound) carries `axis`
 *                (`x` or `y`): its `value`, or the subject's, is then relative
 *                to that object, and the host adds the object's current corner
 *                on that axis when it draws, as firmware spells
 *                `u8g2gl_coord_bound(ui_obj_left.get_x(), 25)`, so the call
 *                follows a moved container (§7.2). Such a bound position has
 *                no `origin`.
 *              - `static_children`: `{ element, args: [{ name, value }] }` per
 *                static child (§6.5), in document order, applied in the
 *                `properties` step after the properties, through the class's
 *                registry entry for that element, as firmware calls the access
 *                method there. Every argument is present. Absent on an object
 *                with none.
 *              - `storage`: one entry per `<data>` of an object, in declaration
 *                order, so an entry's position is the index `attach_rows()`
 *                takes (§9.2): `{ data, capacity, row_bytes, bytes, fields:
 *                [{ name, type, offset, size, repeat }] }`, the layout
 *                `realise/collection-storage.ts` computed for this instance,
 *                exactly as the firmware unit's `constexpr` descriptor spells
 *                it. The host allocates `bytes` with the scene's objects, hands
 *                the widget a view over it after the `properties` step's static
 *                children, and frees it with the scene; with `bytes` 0 it
 *                attaches nothing. Absent on an object with no `<data>`.
 *              - `ring`, on a screen that declares a `<focus_ring>` (§12.2):
 *                `{ wrap, stops: [{ object, focus_style }] }`, the stops in the
 *                author's order, each the object index it focuses and its
 *                `focus_style` or null. Absent on a screen with none, which
 *                ignores input.
 *              - `events`, on an object that carries any (§12.3): `[{ trigger,
 *                action, screen?, callback? }]` in document order, where
 *                `action` is `screen_load` (with `screen`), `screen_back` or
 *                `callback` (with `callback`). The host runs them through the
 *                runtime's dispatch, as firmware does; a callback is reported
 *                to the caller, not run. Absent on an object with none.
 *              - An object's binding that sets a position (`bind_x`, `bind_y`)
 *                carries `origin`: its container's designed absolute corner on
 *                that axis, which the host adds to the subject's value as
 *                firmware does, and which moves with the container (§7.2). A
 *                draw call's bound position on the screen carries origin 0.
 *                Under an ancestor whose position is bound on the same axis,
 *                it carries `container` (an object index) and `axis` (`x` or
 *                `y`) instead of `origin`: the host reads that object's
 *                current corner on that axis when it binds, as firmware passes
 *                `ui_obj_panel.get_x()`, because the ancestor's binding has
 *                already moved it (§7.2, `originContainer()`).
 *              - `view`, on a layout + C++ widget's object (design_spec §6.5):
 *                `{ base, members, props }`, the class it extends, its
 *                members' object indices in its generated base's parameter
 *                order, and the names of its own setter props. The host hands
 *                it those objects after constructing them all and before the
 *                first init step, as firmware init does. When the canvas
 *                shows the layout only it draws it as `base` instead, and
 *                drops `props` from its properties: the base has no setter
 *                for them. `bindings`, present when the class declares any
 *                binding its base does not have (a `prop=` binding, whose
 *                method is in the generated base, or a hand-written one),
 *                names them, and Layout only drops those from its bindings
 *                for the same reason.
 *                With it, on the screen, `view_ready`: the object indices
 *                whose on_view_ready() the host calls after the last init
 *                step, in firmware's order, a nested widget first. Both were
 *                added to version 6 without a bump: the scene, the registry
 *                and the host that reads them are built by one CLI, and a
 *                screen with no such widget is described exactly as before.
 *              - Every element carries `source`: `{ file, line, column, start,
 *                end }`, where it is written, or null. `start` and `end` are the
 *                element's whole range as text offsets; they were added to
 *                version 3 without a bump, as the marker was, because only the
 *                editor's shell reads `source` and every host ignores keys it
 *                does not read.
 *
 * Exports:
 * - SCENE_FILE:            `ui_scene.json`
 * - SCENE_FORMAT_VERSION:  The format's version, bumped on any change a host sees
 * - SceneInput:            What describing the scenes needs
 * - describeScenes():      The description as an object
 * - emitSceneFile():       The description as `ui_scene.json`
 */

import { seriesStorage, styleProperties } from '../../schema/globals.js';
import { cornersOf } from '../../schema/points.js';
import type { PropDef } from '../../schema/widget-manifest.js';
import { namedStyles, type EventChild } from '../../schema/widget-node.js';
import { eventsOf } from '../../schema/input-model.js';
import type { ManifestRegistry } from '../../manifest/index.js';
import type { ResolvedScreen } from '../../resolver/index.js';
import {
  U8G2GL_NO_PARENT,
  type CollectionStorage,
  type RealisedBinding,
  type RealisedElement,
  type RealisedScreen,
} from '../../realise/index.js';
import { drawArgumentSources, drawClipObject, drawColorOf } from './draw-args.js';
import { boundPositionOrigin, POSITION_BINDINGS } from './placement.js';
import { fontDeclarations } from './fonts.js';
import { projectLooks, type FocusLook, type ProjectLooks } from './looks.js';
import { imageDeclarations } from './images.js';
import {
  classOf,
  flagComparison,
  hybridViews,
  INIT_STEPS,
  originContainer,
  placeScreen,
  rectangleOf,
  screenInputOf,
  staticChildCalls,
  styleOverridesOf,
  writtenProperties,
  type FlagComparison,
  type HybridView,
  type Placement,
} from './screen-model.js';
import { styleIdentifiers } from './styles.js';
import { GENERATED_JSON_MARKER_KEY, GENERATED_JSON_MARKER_VALUE } from '../header.js';
import type { ProjectEmitInput } from './unit.js';

/** The scene description's file name. */
export const SCENE_FILE = 'ui_scene.json';

/**
 * The format version. A host checks it before reading anything else; bump it
 * for any change a host would read differently.
 */
export const SCENE_FORMAT_VERSION = 9;

/** Everything describing the scenes needs. */
export interface SceneInput {
  /** Project, globals, screens and capacities — the project units' own input. */
  readonly project: ProjectEmitInput;
  /** Realisation's answer per screen, in load order (WO8b). */
  readonly realised: readonly RealisedScreen[];
  /** Each screen resolved against the target's display, in the same order. */
  readonly resolved: readonly ResolvedScreen[];
  readonly manifests: ManifestRegistry;
  /** The stamp's fields (§13.9). */
  readonly generated: {
    readonly source: string;
    readonly schema: string;
    readonly generator: string;
    readonly target: string;
  };
}

/** A JSON value, as the description holds it. */
type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

// jsonValue
// A resolved value as its §13.2 type in JSON: `int` a number, `bool` a boolean,
// a corner list its numbers, x then y, everything else the text the author wrote. The host reads the type from the
// registry entry it fills, so the text is never re-parsed as an expression.
//   type — the declaring prop's type
//   text — the value as the resolver or the author settled it
function jsonValue(type: PropDef['type'], text: string): Json {
  if (type === 'int' || type === 'time') {
    return Number(text);
  }
  if (type === 'bool') {
    return text === 'true';
  }
  if (type === 'points') {
    return (cornersOf(text) ?? []).flatMap(({ x, y }) => [x, y]);
  }
  return text;
}

// flagJson
// One understood directive as data: the method and subject select the registry
// entry, `ref` keeps the type firmware spells it as (screen-model.ts).
function flagJson(binding: RealisedBinding, comparison: FlagComparison): { [key: string]: Json } {
  return {
    directive: comparison.method,
    subject: binding.subject,
    subject_type: binding.subjectType ?? null,
    ref: jsonValue(comparison.refType, comparison.ref),
    flag: comparison.flag,
  };
}

// understood
// A directive's comparison. Firmware emission has already refused any directive
// that has none, and the scene is only described for a build it accepted.
function understood(binding: RealisedBinding, element: RealisedElement): FlagComparison {
  const comparison = flagComparison(binding, element.identifier, element.element.node.tag);
  if ('code' in comparison) {
    throw new Error(
      `The scene describes '${element.identifier}', whose ${binding.attribute} the firmware generator refuses ` +
        `(${comparison.message}); a scene can be described only for a project that generates.`,
    );
  }
  return comparison;
}

// source
// Where an element came from, so the editor can map a canvas hit back to the
// text (ui_spec §4.3): the file, the line and column of its opening '<', and
// `start`/`end`, the half-open offsets of the whole element in that file's text
// as the CST reports them, so the editor selects and reveals the element
// without re-deriving offsets from a line and column. A host that only places
// errors reads `line` and `column`; the offsets are additive.
function source(element: RealisedElement): Json {
  const { loc, range } = element.element.node;
  if (loc === undefined) {
    return null;
  }
  return {
    file: loc.file,
    line: loc.line,
    column: loc.column,
    ...(range === undefined ? {} : { start: range.start, end: range.end }),
  };
}

// staticChildrenJson
// `{ static_children: [...] }` for an object with static children (§6.5), in
// document order, or `{}` for one with none, so a scene with none is the
// version 3 scene but for its version.
//   placement — the object's manifest and device-space model
function staticChildrenJson(placement: Placement): { [key: string]: Json } {
  const calls = staticChildCalls(placement);
  if (calls.length === 0) return {};
  return {
    static_children: calls.map((call) => ({
      element: call.tag,
      args: call.args.map(({ arg, literal }) => ({ name: arg.name, value: jsonValue(arg.type, literal) })),
    })),
  };
}

// storageJson
// `{ storage: [...] }` for an object with `<data>`, one entry per block in
// declaration order, or `{}` for one with none, so a scene of objects without
// collections reads as version 4's did.
//   blocks — this object's sized blocks, from the capacities
function storageJson(blocks: readonly CollectionStorage[]): { [key: string]: Json } {
  if (blocks.length === 0) return {};
  return {
    storage: [...blocks]
      .sort((a, b) => a.index - b.index)
      .map((block) => ({
        data: block.data.name,
        capacity: block.capacity,
        row_bytes: block.layout.rowBytes,
        bytes: block.bytes,
        fields: block.layout.fields.map((field) => ({
          name: field.name,
          type: field.type,
          offset: field.offset,
          size: field.size,
          repeat: field.repeat,
        })),
      })),
  };
}

// objectJson
// An object as the firmware's init builds it (§13.7): its class, place in the
// flat model, rectangle, written properties and static children, its
// collections' storage, styles, overrides, then bindings.
//   element   — the realised object
//   placement — its manifest and device-space model
//   blocks    — its collections, sized
//   view      — its layout + C++ widget description, or {}
//   objects   — the screen's objects, for a binding's origin container
function objectJson(
  element: RealisedElement,
  placement: Placement,
  blocks: readonly CollectionStorage[],
  view: { readonly [key: string]: Json },
  objects: readonly RealisedElement[],
): { [key: string]: Json } {
  const rectangle = rectangleOf(element, placement);
  const bindings: Json[] = [];
  const flags: Json[] = [];
  for (const binding of element.bindings) {
    if (binding.kind === 'flag') {
      flags.push(flagJson(binding, understood(binding, element)));
      continue;
    }
    const declaration = binding.declaration;
    if (declaration === undefined) {
      throw new Error(`'${element.identifier}' binds '${binding.subject}' with no chosen overload.`);
    }
    // The format is passed exactly when firmware passes it: the overload names
    // one and the author wrote it.
    const fmt = declaration.fmt === undefined ? undefined : placement.absolute.node.attributes[declaration.fmt];
    // A position binding carries its container's origin, exactly as firmware
    // passes it to bind_x/bind_y (§7.2): the designed corner as `origin`, or,
    // under an ancestor bound on the same axis, the container's object index
    // and the axis, whose current corner the host reads when it binds.
    const origin = boundPositionOrigin(binding.attribute, placement.origin);
    const live = originContainer(element, binding.attribute, objects);
    const axis = POSITION_BINDINGS[binding.attribute];
    const where: { [key: string]: Json } =
      origin === undefined
        ? {}
        : live?.objectIndex !== undefined && axis !== undefined
          ? { container: live.objectIndex, axis }
          : { origin };
    bindings.push({
      name: declaration.name,
      subject: binding.subject,
      subject_type: binding.subjectType ?? null,
      ...(typeof fmt === 'string' ? { fmt } : {}),
      ...where,
    });
  }
  return {
    name: element.identifier,
    tag: element.element.node.tag,
    realisation: 'object',
    source: source(element),
    class: classOf(placement.manifest).name,
    object: element.objectIndex ?? null,
    parent: element.parentIndex === U8G2GL_NO_PARENT ? null : element.parentIndex,
    // A bound axis is passed as 0, exactly as firmware passes it; its binding
    // sets the real value when registered.
    rect: rectangle === undefined ? null : rectangle.axes.map((axis) => axis.value ?? 0),
    properties: writtenProperties(placement).map(({ prop, literal }) => ({
      name: prop.name,
      value: jsonValue(prop.type, literal),
    })),
    ...staticChildrenJson(placement),
    ...storageJson(blocks),
    styles: namedStyles(placement.absolute.node),
    style_overrides: styleOverridesOf(placement).applied.map(({ prop, value }) => ({
      name: prop.name,
      value: jsonValue(prop.type, value),
    })),
    bindings,
    flags,
    ...eventsJson(element),
    ...view,
  };
}

// viewJson
// A layout + C++ widget's `view` (design_spec §6.5): the class it extends,
// which the canvas's Layout only draws it as, its members' object indices in
// its generated base's parameter order, and the names of its own setter props,
// which the class declares and the base does not, so Layout only leaves them
// unset; and, when there are any, the names of its own bindings the base does
// not have, which Layout only leaves unbound for the same reason. `bindings` is
// left out when empty, so a widget with none is described as before. Nothing
// for any other object.
//   view      — the widget and its members, or undefined
//   manifests — the registry, for the class it extends
function viewJson(view: HybridView | undefined, manifests: ManifestRegistry): { [key: string]: Json } {
  if (view === undefined) return {};
  const extended = manifests.get(view.manifest.declared.extends ?? '');
  if (extended === undefined) {
    throw new Error(`'${view.object.identifier}' extends a class the registry refuses.`);
  }
  const inherited = new Set(extended.api.bindings.map((binding) => binding.name));
  const bindings = [
    ...new Set(view.manifest.declared.api.bindings.map((binding) => binding.name).filter((name) => !inherited.has(name))),
  ];
  return {
    view: {
      base: classOf(extended).name,
      members: view.members.map((member) => member.objectIndex ?? null),
      props: view.manifest.declared.api.props.filter((prop) => prop.setter !== undefined).map((prop) => prop.name),
      ...(bindings.length > 0 ? { bindings } : {}),
    },
  };
}

/** The scene's name for each event element's action. */
const SCENE_ACTIONS: Readonly<Record<EventChild['type'], string>> = {
  screen_load_event: 'screen_load',
  screen_back_event: 'screen_back',
  event_cb: 'callback',
};

// eventsJson
// `{ events: [...] }` for an object carrying events (§12.3), in document order,
// or `{}` for one with none, so a scene without input reads as version 5's did.
//   element — the realised object
function eventsJson(element: RealisedElement): { [key: string]: Json } {
  const events = eventsOf(element.element.node);
  if (events.length === 0) return {};
  return {
    events: events.map((event) => ({
      trigger: event.trigger,
      action: SCENE_ACTIONS[event.type],
      ...(event.type === 'screen_load_event' ? { screen: event.screen ?? '' } : {}),
      ...(event.type === 'event_cb' ? { callback: event.callback ?? '' } : {}),
    })),
  };
}

// focusStyleName
// The scene's name for a ring entry's focus style: the author's, or, for one
// that leaves out what its element says itself, a name saying so. The space in
// it keeps it apart from every declared style, whose name is an identifier.
//   focus — the entry's focus style (looks.ts)
function focusStyleName(focus: FocusLook): string {
  return focus.omitted.length === 0 ? focus.style : `${focus.style} without ${focus.omitted.join(', ')}`;
}

// ringJson
// `{ ring: {...} }` for a screen that declares a focus ring (§12.2), from the
// one decision firmware emission reads (screen-model.ts), or `{}`.
//   realised — the screen
//   looks    — each stop's focus style, less what its element says itself
function ringJson(realised: RealisedScreen, looks: ProjectLooks): { [key: string]: Json } {
  const { ring } = screenInputOf(realised);
  if (ring === undefined) return {};
  return {
    ring: {
      wrap: ring.wrap,
      stops: ring.stops.map((stop) => {
        const focus = looks.focusOf(stop.object);
        const style = focus === undefined ? stop.focusStyle : focusStyleName(focus);
        return { object: stop.object.objectIndex ?? 0, focus_style: style ?? null };
      }),
    },
  };
}

// drawCallJson
// A draw-call element as the firmware's render function draws it: each argument
// from the one precedence rule (draw-args.ts) — a bound one names its subject,
// read at draw time; a default is left to the registry thunk, which spells it as
// the firmware does — its build-time visibility as terms, and the object whose
// clip it is drawn inside, by the rule firmware emission reads.
//   element   — the realised draw-call element
//   placement — its manifest and device-space model
function drawCallJson(
  element: RealisedElement,
  placement: Placement,
  objects: readonly RealisedElement[],
): { [key: string]: Json } {
  const args: Json[] = [];
  // Inside a container, positions are relative to its current corner (§7.2).
  const container = element.parentIndex === U8G2GL_NO_PARENT ? undefined : objects[element.parentIndex];
  const input = {
    manifest: placement.manifest,
    resolved: placement.absolute,
    bindings: element.bindings,
    origin: placement.origin,
    container,
  };
  const sources = drawArgumentSources(input);
  for (const argument of sources) {
    if (argument.kind === 'bound') {
      args.push({
        name: argument.prop.name,
        subject: argument.binding.subject,
        subject_type: argument.binding.subjectType ?? null,
        ...(argument.origin === undefined ? {} : { origin: argument.origin }),
        ...(argument.axis === undefined ? {} : { axis: argument.axis }),
      });
    } else if (argument.kind === 'written' || (argument.kind === 'default' && argument.prop.type === 'points')) {
      // A default list is sent too: the thunk has no constant to spell it with.
      args.push({
        name: argument.prop.name,
        value: jsonValue(argument.prop.type, argument.literal),
        ...(argument.axis === undefined ? {} : { axis: argument.axis }),
      });
    }
  }
  const color = drawColorOf(input);
  if (color !== undefined) args.push({ name: color.prop.name, value: jsonValue(color.prop.type, color.literal) });
  const visibility: Json[] = (element.visibility ?? []).map((term): Json => {
    if (term.kind === 'ancestor_visible') {
      return { ancestor: term.objectIndex };
    }
    const binding = element.bindings.find((candidate) => candidate.directive === term.directive);
    if (binding === undefined) {
      throw new Error(`A visibility term of '${element.identifier}' names a directive it does not carry.`);
    }
    const comparison = understood(binding, element);
    return {
      directive: comparison.method,
      subject: binding.subject,
      subject_type: binding.subjectType ?? null,
      ref: jsonValue(comparison.refType, comparison.ref),
    };
  });
  const clip = drawClipObject(element, sources);
  return {
    name: element.identifier,
    tag: element.element.node.tag,
    realisation: 'draw_calls',
    source: source(element),
    arguments: args,
    visibility,
    ...(clip === undefined ? {} : { clip }),
    ...(container === undefined ? {} : { container: element.parentIndex }),
  };
}

// screenJson
// One screen: its object count, parent table, focus ring (from `looks`) and
// elements in draw order.
function screenJson(
  realised: RealisedScreen,
  resolved: ResolvedScreen,
  manifests: ManifestRegistry,
  collections: readonly CollectionStorage[],
  looks: ProjectLooks,
): Json {
  const { placements } = placeScreen(realised, resolved, manifests);
  const placed = (element: RealisedElement): Placement => {
    const placement = placements.get(element);
    if (placement === undefined) {
      throw new Error(`'${element.identifier}' was not placed.`);
    }
    return placement;
  };
  const views = hybridViews(realised.elements, placed, manifests);
  const viewOf = (element: RealisedElement): HybridView | undefined => views.find((view) => view.object === element);
  return {
    name: realised.screen.name,
    objects: realised.objects.length,
    parents: realised.parents.map((parent) => (parent === U8G2GL_NO_PARENT ? null : parent)),
    ...Object.fromEntries((realised.screen.callbacks ?? []).map(({ attribute, name }) => [attribute, name])),
    ...ringJson(realised, looks),
    elements: realised.drawOrder.map((step) =>
      step.kind === 'object'
        ? objectJson(
            step.element,
            placed(step.element),
            collections.filter((block) => block.element === step.element),
            viewJson(viewOf(step.element), manifests),
            realised.objects,
          )
        : drawCallJson(step.element, placed(step.element), realised.objects),
    ),
    // The order the host calls each layout + C++ widget's on_view_ready() in,
    // after the last init step: firmware init's order, a nested widget first.
    ...(views.length === 0 ? {} : { view_ready: views.map((view) => view.object.objectIndex ?? null) }),
  };
}

/**
 * @brief The scene description, as an object (ui_spec §4.1 step 6).
 *
 * @param input The project, its realisation and resolution, the manifests and
 *              the stamp's fields.
 * @return The description. Deterministic: every list is in document or
 *         declaration order (§13.9).
 * @throws Error for a model firmware emission would have refused — describe a
 *         scene only for a build that generated.
 */
export function describeScenes(input: SceneInput): { readonly [key: string]: Json } {
  const { project } = input;
  const display = input.resolved[0]?.container;

  // --- Step 1: Subjects — described, never valued ---
  const subjects: Json[] = (project.globals.subjects ?? []).map((subject) => ({
    name: subject.name,
    type: subject.type,
    ...(subject.type === 'string' && subject.maxLen !== undefined ? { max_len: subject.maxLen } : {}),
    ...(seriesStorage(subject) !== undefined ? { reading_type: subject.readingType ?? '', length: subject.length ?? 0 } : {}),
  }));

  // --- Step 2: Styles, fonts and images the host must supply ---
  const styles: Json[] = styleIdentifiers(project).map(({ name, declaration }) => ({
    name,
    properties: declaration === undefined ? [] : styleProperties(declaration).map(({ attribute, value }) => ({ name: attribute, value })),
  }));
  // A focus style less what its element says itself is one more style here, so
  // the host needs no rule of its own to show what the firmware draws.
  const looks = projectLooks({
    globals: project.globals,
    manifests: input.manifests,
    realised: input.realised,
    resolved: input.resolved,
  });
  const reduced = new Set<string>();
  for (const object of input.realised.flatMap((screen) => screen.objects)) {
    const focus = looks.focusOf(object);
    if (focus === undefined || focus.omitted.length === 0 || reduced.has(focusStyleName(focus))) continue;
    reduced.add(focusStyleName(focus));
    styles.push({
      name: focusStyleName(focus),
      properties: focus.look.properties.map(({ property, value }) => ({ name: property.attribute, value })),
    });
  }
  const fonts: Json[] = fontDeclarations(project).map((font) => font.font.name);
  const images: Json[] = imageDeclarations(project).map((image) => image.image.name);

  // --- Step 3: Every screen, in load order ---
  const screens = input.realised.map((realised, index) => {
    const resolved = input.resolved[index];
    if (resolved?.screen !== realised.screen) {
      throw new Error(`Screen '${realised.screen.name}' has no matching resolved model at position ${index}.`);
    }
    return screenJson(realised, resolved, input.manifests, project.capacities.collections, looks);
  });

  return {
    // First key, so the marker is in the first bytes of the file, as the C++
    // marker is the first line of a unit. It is the writer's, not a host's:
    // JSON carries no comment, so without it the writer cannot tell this file
    // from one a person wrote and would never delete a stale one (WO11 f2).
    [GENERATED_JSON_MARKER_KEY]: GENERATED_JSON_MARKER_VALUE,
    format: 'u8g2gl-scene',
    version: SCENE_FORMAT_VERSION,
    generated: { ...input.generated },
    display: { width: display?.width ?? null, height: display?.height ?? null },
    // The order the host configures objects in after constructing them — the
    // firmware init's own order, from the one constant both targets read.
    init: [...INIT_STEPS],
    subjects,
    styles,
    fonts,
    images,
    screens,
  };
}

/**
 * @brief The scene description as `ui_scene.json` text.
 *
 * @param input As {@link describeScenes}.
 * @return Two-space-indented JSON ending in a newline.
 */
export function emitSceneFile(input: SceneInput): string {
  return `${JSON.stringify(describeScenes(input), null, 2)}\n`;
}
