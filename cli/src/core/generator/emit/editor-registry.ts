/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/editor-registry.ts
 * Purpose: The editor target's generated C++ ([UD-4], design_spec §13.1):
 *          `ui_editor_registry.cpp`, the class registry, property thunks and
 *          draw-by-name table the designer's Wasm runtime uses to build a scene
 *          it was never compiled for. It is generated from the **same effective
 *          manifests** the firmware setters come from, and every C++ spelling in
 *          it comes from the helpers the firmware emitter uses — `cppValue()` for
 *          each enumerator, `drawFunctionOf()` for each draw function and its
 *          argument order, the screen model's rectangle setter, flag table and
 *          class header — so the two targets differ only in where a value comes
 *          from: a literal in firmware, a run-time value here (PROJECT.md,
 *          "Firmware / editor sharing"). WO11's parity test builds the committed
 *          fixture both ways and compares the U8G2 stub's draw history.
 *
 * Description: One entry per loaded manifest, framework and project, so the
 *              palette can place any element:
 *              - a **classed** element gets a class entry: placement construction
 *                into host storage, the rectangle thunk, one set-by-name thunk
 *                per setter prop and one bind-by-name thunk per `<bind>` **per
 *                subject type** (`bind_text` for string and for int are two
 *                entries, never one); a position binding's thunk passes the
 *                container origin the host gives it, as firmware passes the
 *                literal (§7.2, `placement.ts`'s POSITION_BINDINGS); and one
 *                add-by-name thunk per `<element>` (§6.5), calling its access
 *                method with every argument, each enum spelled by `cppValue()`
 *                as the firmware's init spells it; and, per `<data>` (schema
 *                0.7, §9.2), a fill thunk — `begin()`, the access method once
 *                per row with the fields in declared order, `commit()` — with
 *                the field rules the host checks rows against, and a
 *                `static_assert` that the declared fields can call the access
 *                method, so a manifest that disagrees with its C++ fails the
 *                editor build naming the widget and the data; and, per
 *                `<buffer>` (§9.7), its factors, which the host multiplies to
 *                size the bytes it hands `attach_buffer()`;
 *              - a **drawing** element ([D-18]) gets a draw-by-name entry calling
 *                the same `u8g2gl_draw_*` function the firmware call does, its
 *                defaults spelled by `cppValue()`;
 *              - a **composite** gets nothing: it is expanded before the editor
 *                sees it, and its container is a plain `u8g2gl_obj` (§13.12);
 *              - a **layout + C++ widget** (design_spec §6.5) is expanded too,
 *                but its container is its own class, so it gets a class entry
 *                as a C++ widget does, plus the class of each member of its
 *                generated base and a thunk that hands the host's objects to
 *                `u8g2gl_attach_view()` in that base's parameter order.
 *              Plus the `bind_flag_if_*` directives per subject type and the flag
 *              bits, from the tables firmware emission uses.
 *
 *              It also emits `ui_editor_asset()`, the by-name font and image
 *              lookup the bridge links against, and in this target it finds
 *              nothing: the editor compiles in no project font or image. The
 *              designer injects each one's bytes into the bridge before it
 *              applies a scene (design_spec §9), so a font or image change
 *              never rebuilds the editor Wasm, and `ui_fonts.cpp` and
 *              `ui_images.cpp` are not part of an editor build. A widget that
 *              needs a font or an image takes it through a `type="font"` or
 *              `type="image"` prop, or owns a U8G2 one in its own C++; it never
 *              names a generated `ui_font_*` or `ui_image_*` symbol
 *              (`U8G2GL_WIDGET_ASSET_SYMBOL`), so nothing in an editor build
 *              needs those units.
 *
 *              The whole unit sits under `#ifdef U8G2GL_EDITOR`, so a firmware
 *              build that compiles it gets an empty translation unit. Every
 *              thunk is a captureless lambda in a `const` table: no heap, no
 *              names to collide, and each entry reads beside the manifest line it
 *              came from. Deterministic (§13.9): manifests in registry order,
 *              props and bindings in effective declaration order.
 *
 * Exports:
 * - EDITOR_REGISTRY_UNIT:    The unit's file name
 * - EDITOR_ASSET_FUNCTION:   The name-to-data lookup it defines, empty in this target
 * - EditorRegistryInput:     What emitting it needs
 * - editorTypeEnumerator():  A manifest type's `U8G2GL_EDITOR_*` enumerator
 * - emitEditorRegistryUnit(): Emit `ui_editor_registry.cpp`
 */

import {
  BINDING_FLAGS,
  handWrittenVariantsOf,
  isDrawingElement,
  isHybrid,
  variantOf,
  viewMembers,
  widestVariantOf,
  type EffectiveManifest,
  type ManifestRegistry,
} from '../../manifest/index.js';
import { COLOR_VALUES } from '../../schema/globals.js';
import {
  type ClassVariant,
  bufferFactorsOf,
  type ApiBlock,
  dataCountOf,
  type BindDef,
  type ElementDef,
  type PropDef,
  type PropType,
  type WidgetBuffer,
  type WidgetData,
  type WidgetDataField,
} from '../../schema/widget-manifest.js';
import { FLAG_COMPARISONS } from '../../schema/widget-node.js';
import { EDITOR_REGISTRY_FUNCTION } from '../../resolver/index.js';
import { COLOR_SCOPE, drawColorPropOf, drawFunctionOf, INVERT_SCOPE } from './draw-args.js';
import { FIELD_ARGUMENT_TYPES, REPEATED_ARGUMENT_TYPES } from './field-types.js';
import { POSITION_BINDINGS } from './placement.js';
import { stylePropertyOf } from './looks.js';
import { argPropOf, classInclude, classOf, constantMemberOf, FLAG_ENUMERATOR_PATTERN, RECTANGLE, rangeMemberOf, rectangleSetterOf } from './screen-model.js';
import { includeBlock, section, type EmittedUnit } from './unit.js';
import { cppEnumerator, cppStringLiteral, cppValue } from './value.js';

/** The editor registry unit (§13.7's file set does not name it; [UD-4] does). */
export const EDITOR_REGISTRY_UNIT = 'ui_editor_registry.cpp';

/**
 * The lookup an editor host links against to turn a scene's font or image name
 * into data: `const void* ui_editor_asset(u8g2gl_editor_type_t type, const char* name)`.
 * The editor target emits it returning nullptr for every name, because the
 * designer injects every font and image instead (`wasm/bridge.cpp`).
 */
export const EDITOR_ASSET_FUNCTION = 'ui_editor_asset';

/** Everything emitting the registry needs. */
export interface EditorRegistryInput {
  /** Every loaded manifest, framework and project, with `extends` resolved. */
  readonly manifests: ManifestRegistry;
  /** This file's header stamp, already rendered. */
  readonly stamp: string;
  /**
   * The project-relative directory this unit is written to, the editor
   * target's output directory (`editorOutputDirOf()`): a project class's
   * header is included by its path relative to it (A-1 WO3).
   */
  readonly outputDir: string;
  /**
   * Whether to emit `ui_editor_asset()`, which an editor host links against.
   * Absent or false, it is not emitted (a test of the tables alone).
   */
  readonly assetLookup?: boolean;
}

/**
 * How a value of each manifest type is read from a `u8g2gl_editor_value` —
 * §13.2's type mapping at run time. The literal rows of §13.2 are `cppValue()`'s;
 * these are the other side of the one legitimate difference between the targets.
 *
 * `enum` and `color` have no row: their text is matched against the manifest's
 * values, each spelled by `cppValue()`, so no enumerator crosses the boundary as
 * a number. `subject` has no row: no class manifest declares a subject-typed
 * setter prop, and the setter's parameter type could not be spelled from the
 * manifest if one did — such a prop is left out of the registry with a comment.
 */
const RUNTIME_READS: Readonly<Partial<Record<PropType, { readonly type: string; readonly read: (v: string) => string }>>> =
  {
    int: { type: 'int32_t', read: (v) => `${v}.integer` },
    // Crosses as the same 32 bits: the setter's uint32_t reads them back.
    time: { type: 'uint32_t', read: (v) => `${v}.integer` },
    bool: { type: 'bool', read: (v) => `${v}.boolean` },
    string: { type: 'const char*', read: (v) => `${v}.text` },
    font: { type: 'const uint8_t*', read: (v) => `static_cast<const uint8_t*>(${v}.pointer)` },
    image: { type: 'const uint8_t*', read: (v) => `static_cast<const uint8_t*>(${v}.pointer)` },
    images: { type: 'const u8g2gl_images&', read: (v) => `*static_cast<const u8g2gl_images*>(${v}.pointer)` },
    points: { type: 'u8g2gl_points', read: (v) => `u8g2gl_points(static_cast<const u8g2gl_point*>(${v}.pointer), static_cast<uint8_t>(${v}.integer))` },
    style: { type: 'const u8g2gl_style&', read: (v) => `*static_cast<const u8g2gl_style*>(${v}.pointer)` },
  };

/** The manifest's subject types and the runtime base class each binds through (§8.1). */
const SUBJECT_TYPES = ['int', 'string', 'bool', 'time', 'series'] as const;

// subjectBase, subjectEnumerator
// The `u8g2gl_subject_<type>_base` a binding thunk casts to, and the
// `u8g2gl_subject_type_t` value its entry is keyed by. A series is no subject
// to the runtime, so it has a base and a key of its own.
function subjectBase(type: string): string {
  return type === 'series' ? 'u8g2gl_series_base' : `u8g2gl_subject_${type}_base`;
}
function subjectEnumerator(type: string): string {
  return type === 'series' ? 'U8G2GL_EDITOR_SUBJECT_SERIES' : `U8G2GL_SUBJECT_${type.toUpperCase()}`;
}

// isSubjectType
// Whether a `<bind type>` names a subject type the runtime has. Pass 1 holds a
// manifest to these; anything else here is a gap in validation.
function isSubjectType(type: string): type is (typeof SUBJECT_TYPES)[number] {
  return (SUBJECT_TYPES as readonly string[]).includes(type);
}

// editorTypeOf
// The type a value is passed to the editor as: a `time` is a number like any
// other there, so it is an `int`.
function editorTypeOf(type: PropType): PropType {
  return type === 'time' ? 'int' : type;
}

/**
 * @brief A manifest type's `u8g2gl_editor_type_t` enumerator.
 *
 * @param type A `<prop>` type.
 * @return e.g. `U8G2GL_EDITOR_FONT`.
 */
export function editorTypeEnumerator(type: PropType): string {
  return `U8G2GL_EDITOR_${editorTypeOf(type).toUpperCase()}`;
}

// valuesOf
// The spellings an enum or colour prop accepts, in declaration order: an enum's
// `values=` list, or the schema's `COLOR_VALUES`, each of which `value.ts` maps.
function valuesOf(prop: PropDef): readonly string[] {
  if (prop.type === 'color') {
    return COLOR_VALUES;
  }
  return (prop.values ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '');
}

// isMatched
// Whether a prop's value is chosen by matching text against its values rather
// than read directly.
function isMatched(prop: PropDef): boolean {
  return prop.type === 'enum' || prop.type === 'color';
}

// indent
// Lines indented by `depth` levels of four spaces.
function indent(lines: readonly string[], depth: number): string[] {
  const pad = '    '.repeat(depth);
  return lines.map((line) => (line === '' ? '' : `${pad}${line}`));
}

// styleThunk
// A style property's set-by-name lambda: the same value, written into the
// host's style for the object rather than through a setter the object does not
// have (looks.ts decides which props these are).
//   prop — the style prop
function styleThunk(prop: PropDef): string[] {
  const head = '[](u8g2gl_style& look, const u8g2gl_editor_value& value) -> bool {';
  const setter = prop.setter ?? '';
  if (isMatched(prop)) {
    const branches = valuesOf(prop).map(
      (value) => `if (u8g2gl_editor_is(value, ${cppStringLiteral(value)})) { look.${setter}(${cppValue(prop, value)}); return true; }`,
    );
    return [head, ...indent([...branches, 'return false;'], 1), '}'];
  }
  const read = RUNTIME_READS[prop.type];
  if (read === undefined) {
    throw new Error(`No run-time read for prop type '${prop.type}'; the caller must skip it.`);
  }
  return [head, ...indent([`look.${setter}(${read.read('value')});`, 'return true;'], 1), '}'];
}

// rangeThunk
// The set-by-name lambda of one part of a range (screen-model.ts decides which
// props those are): the host keeps the range firmware has as a constant, so the
// thunk copies the one in use there, changes the part and hands it back.
//   cls    — the C++ class the object is
//   setter — the range's setter
//   member — the `u8g2gl_range` member
//   perhaps — as setterThunk()'s: the class with the range, where a widget
//             written by hand may derive from the one without
function rangeThunk(cls: string, setter: string, member: string, needs?: string): string[] {
  if (needs !== undefined) {
    return [
      '[](u8g2gl_obj* obj, u8g2gl_range& range, const u8g2gl_editor_value& value) -> bool {',
      ...indent(
        [
          `return u8g2gl_editor_call_if_a<${needs}>(static_cast<${cls}*>(obj), [&range, &value](auto* self) {`,
          ...indent(['range = self->get_range();', `range.${member} = value.integer;`, `self->${setter}(range);`], 1),
          '});',
        ],
        1,
      ),
      '}',
    ];
  }
  return [
    '[](u8g2gl_obj* obj, u8g2gl_range& range, const u8g2gl_editor_value& value) -> bool {',
    ...indent(
      [
        `${cls}* self = static_cast<${cls}*>(obj);`,
        'range = self->get_range();',
        `range.${member} = value.integer;`,
        `self->${setter}(range);`,
        'return true;',
      ],
      1,
    ),
    '}',
  ];
}

// constantThunk
// The set-by-name lambda of one member of an element's `<constant>`, as
// rangeThunk() is for a range. A number outside what the member holds cannot
// come here: the manifest's `min` and `max` are the member's.
//   cls    — the C++ class the object is
//   prop   — the prop
//   member — the struct's member
function constantThunk(cls: string, prop: PropDef, member: string): string[] {
  const settled = [`self->${prop.setter ?? ''}(dial);`, 'return true;'];
  const body = isMatched(prop)
    ? [
        ...valuesOf(prop).map(
          (value) =>
            `if (u8g2gl_editor_is(value, ${cppStringLiteral(value)})) { dial.${member} = ${cppValue(prop, value)}; ${settled.join(' ')} }`,
        ),
        'return false;',
      ]
    : [`dial.${member} = ${narrowed(member, RUNTIME_READS[prop.type]?.read('value') ?? '')};`, ...settled];
  return [
    '[](u8g2gl_obj* obj, u8g2gl_dial& dial, const u8g2gl_editor_value& value) -> bool {',
    ...indent([`${cls}* self = static_cast<${cls}*>(obj);`, 'dial = self->get_dial();', ...body], 1),
    '}',
  ];
}

// narrowed
// A run-time read cast to the type of the constant's member it goes to.
function narrowed(member: string, read: string): string {
  return `static_cast<decltype(u8g2gl_dial::${member})>(${read})`;
}

// variantSetting
// The plainest class of an element that can set a prop, or one value of it, by
// name: what a class written by hand must derive from. Undefined when the
// element's own class can.
//   variants — the element's variants, in its manifest's order
//   prop     — the prop's name
//   value    — the value; without one, the prop itself must come with the class
function variantSetting(variants: readonly ClassVariant[], prop: string, value?: string): string | undefined {
  return variants.find((variant) =>
    variant.conditions.some((condition) =>
      value === undefined ? condition.props.includes(prop) : condition.when === prop && condition.values.includes(value),
    ),
  )?.className;
}

// setterThunk
// One property's set-by-name lambda: the setter call the firmware's
// `obj.<setter>(<cppValue>)` line makes, with the argument read from the host's
// value — or, for an enum or colour, one branch per value, each spelled by
// cppValue() exactly as the firmware spells that value.
//   cls     — the C++ class the object is
//   prop    — the setter prop
//   perhaps — a variant the class may or may not derive from, its author having
//             chosen the base in C++. A value or prop only that variant has is
//             set through u8g2gl_editor_call_if_a(), which refuses it for a
//             class derived from the plain one instead of failing the build.
function setterThunk(cls: string, prop: PropDef, perhaps: readonly ClassVariant[] = []): string[] {
  const setter = prop.setter ?? '';
  if (stylePropertyOf(prop) !== undefined) return styleThunk(prop);
  const own = variantSetting(perhaps, prop.name);
  const head = '[](u8g2gl_obj* obj, const u8g2gl_editor_value& value) -> bool {';
  if (isMatched(prop)) {
    const branches = valuesOf(prop).map((value) => {
      const needs = own ?? variantSetting(perhaps, prop.name, value);
      const call =
        needs !== undefined
          ? `return u8g2gl_editor_call_if_a<${needs}>(self, [](auto* s) { s->${setter}(${cppValue(prop, value)}); });`
          : `self->${setter}(${cppValue(prop, value)}); return true;`;
      return `if (u8g2gl_editor_is(value, ${cppStringLiteral(value)})) { ${call} }`;
    });
    return [head, ...indent([`${cls}* self = static_cast<${cls}*>(obj);`, ...branches, 'return false;'], 1), '}'];
  }
  const read = RUNTIME_READS[prop.type];
  if (read === undefined) {
    throw new Error(`No run-time read for prop type '${prop.type}'; the caller must skip it.`);
  }
  if (own !== undefined) {
    const call = `[&value](auto* s) { s->${setter}(${read.read('value')}); }`;
    return [head, ...indent([`return u8g2gl_editor_call_if_a<${own}>(static_cast<${cls}*>(obj), ${call});`], 1), '}'];
  }
  return [head, ...indent([`static_cast<${cls}*>(obj)->${setter}(${read.read('value')});`, 'return true;'], 1), '}'];
}

// bindingThunk
// One binding's bind-by-name lambda, for one subject type. Where the manifest
// declares a format, u8g2gl_editor_bind_call() passes it only to an overload that
// takes one; where it declares none, a format is refused. A position binding
// (bind_x, bind_y) passes the container origin to the runtime, as firmware
// passes its literal; any other binding refuses a non-zero origin rather than
// drop it, the same rule as a format.
//   cls     — the C++ class
//   binding — the `<bind>` declaration for this subject type
function bindingThunk(cls: string, binding: BindDef): string[] {
  const head = '[](u8g2gl_obj* obj, void* subject, const char* fmt, int16_t origin) -> bool {';
  const self = `static_cast<${cls}*>(obj)`;
  const typedSubject = `static_cast<${subjectBase(binding.type)}*>(subject)`;
  if (POSITION_BINDINGS[binding.name] !== undefined) {
    return [
      head,
      ...indent(['if (fmt != nullptr) { return false; }', `return ${self}->${binding.setter}(${typedSubject}, origin);`], 1),
      '}',
    ];
  }
  const refuseOrigin = 'if (origin != 0) { return false; }';
  if (binding.fmt === undefined) {
    return [
      head,
      ...indent(
        [refuseOrigin, 'if (fmt != nullptr) { return false; }', `return ${self}->${binding.setter}(${typedSubject});`],
        1,
      ),
      '}',
    ];
  }
  return [
    head,
    ...indent(
      [
        refuseOrigin,
        `return u8g2gl_editor_bind_call(${self}, ${typedSubject}, fmt,`,
        `    [](auto* s, auto* sub, const char* f) -> decltype(s->${binding.setter}(sub, f)) { return s->${binding.setter}(sub, f); },`,
        `    [](auto* s, auto* sub) { return s->${binding.setter}(sub); });`,
      ],
      1,
    ),
    '}',
  ];
}

// elementThunk
// One static child kind's add-by-name lambda: the access call the firmware's
// `obj.<access>(<cppValue>, …)` line makes, each argument read from the host's
// value — or, for an enum, matched against its values and spelled by
// cppValue() exactly as the firmware spells that value. Every argument is
// present: u8g2gl_editor_add_element() has checked each type already.
//   cls     — the C++ class
//   element — the `<element>` declaration
function elementThunk(cls: string, element: ElementDef): string[] {
  const body: string[] = [];
  element.args.forEach((arg, index) => {
    const value = `args[${index}]`;
    const local = `a${index}`;
    const prop = argPropOf(arg);
    body.push(`// ${arg.name} (${arg.type})`);
    if (arg.type === 'enum') {
      const values = valuesOf(prop);
      const first = values[0];
      if (first === undefined) {
        throw new Error(`<element name="${element.name}"> arg '${arg.name}' is an enum with no values; Pass 1 refuses it.`);
      }
      body.push(`decltype(${cppValue(prop, first)}) ${local} = ${cppValue(prop, first)};`);
      values.forEach((text, i) => {
        body.push(`${i === 0 ? '' : '} else '}if (u8g2gl_editor_is(${value}, ${cppStringLiteral(text)})) {`, `    ${local} = ${cppValue(prop, text)};`);
      });
      body.push('} else {', '    return false;', '}');
      return;
    }
    const read = RUNTIME_READS[arg.type];
    if (read === undefined) {
      throw new Error(`<element name="${element.name}"> arg '${arg.name}' has type '${arg.type}'; Pass 1 refuses it.`);
    }
    body.push(`const ${read.type} ${local} = ${read.read(value)};`);
  });
  body.push(`static_cast<${cls}*>(obj)->${element.access}(${element.args.map((_, index) => `a${index}`).join(', ')});`, 'return true;');
  return ['[](u8g2gl_obj* obj, const u8g2gl_editor_value* args) -> bool {', ...indent(body, 1), '}'];
}

// elementTables
// A class's static child kinds (§6.5): an argument table per `<element>`, and
// the element table its class entry points at. Empty for a class with none.
//   tag      — the class's tag, for table names
//   cls      — the C++ class
//   elements — its own `<element>`s, never inherited
function elementTables(tag: string, cls: string, elements: readonly ElementDef[]): string[] {
  if (elements.length === 0) return [];
  const lines: string[] = [];
  const entries: string[] = [];
  for (const element of elements) {
    const argTable = `ui_editor_${tag}_${element.name}_args`;
    if (element.args.length > 0) {
      lines.push(
        `static const u8g2gl_editor_param ${argTable}[] = {`,
        ...element.args.map((arg) => `    {${cppStringLiteral(arg.name)}, ${editorTypeEnumerator(arg.type)}},`),
        '};',
      );
    }
    entries.push(`// <${element.name}> → ${element.access}()`, `{${cppStringLiteral(element.name)},`);
    entries.push(...indent(elementThunk(cls, element).map((line, i, all) => (i === all.length - 1 ? `${line},` : line)), 1));
    entries.push(`    ${element.args.length > 0 ? argTable : 'nullptr'}, ${element.args.length}},`);
  }
  lines.push(`static const u8g2gl_editor_element ui_editor_${tag}_elements[] = {`, ...indent(entries, 1), '};');
  return lines;
}

/** How a single cell's value is read for each field type. */
const FIELD_READS: Readonly<Partial<Record<PropType, string>>> = {
  int: 'value.integer',
  bool: 'value.boolean',
  string: 'value.text',
  enum: 'value.text',
};

// countInitialiser
// A `capacity`, `repeat` or `max_len` as a `u8g2gl_editor_count` initialiser:
// `{"max_rows", 16}` for a prop (its default, or -1 when it has none), or
// `{nullptr, 12}` for a literal; `absent` when the manifest writes none.
//   text   — the attribute as written, or undefined
//   props  — the widget's own props
//   absent — the initialiser for an unwritten count
function countInitialiser(text: string | undefined, props: readonly PropDef[], absent: string): string {
  if (text === undefined) return absent;
  const count = dataCountOf(text, props);
  if (count === undefined) {
    throw new Error(`'${text}' is neither an int literal nor an int prop; Pass 1 refuses it.`);
  }
  return count.kind === 'literal' ? `{nullptr, ${count.value}}` : `{${cppStringLiteral(count.prop.name)}, ${count.value ?? -1}}`;
}

// fieldInitialiser
// One field's `u8g2gl_editor_field` initialiser, and its enum values table.
//   prefix — the identifier stem for the field's tables
//   field  — the `<field>`
//   props  — the widget's own props, for counts
function fieldInitialiser(prefix: string, field: WidgetDataField, props: readonly PropDef[]): { tables: string[]; line: string } {
  const values = field.type === 'enum' ? (field.values ?? '').split(',').map((v) => v.trim()).filter((v) => v !== '') : [];
  const valuesTable = `${prefix}_${field.name}_values`;
  const tables = values.length === 0 ? [] : [`static const char* const ${valuesTable}[] = {${values.map(cppStringLiteral).join(', ')}};`];
  const bound = (text: string | undefined, fallback: string): string => (text === undefined ? fallback : String(Number(text.trim())));
  const parts = [
    cppStringLiteral(field.name),
    values.length === 0 ? 'nullptr' : valuesTable,
    countInitialiser(field.repeat, props, '{nullptr, 0}'),
    countInitialiser(field.maxLen, props, '{nullptr, -1}'),
    bound(field.min, 'INT32_MIN'),
    bound(field.max, 'INT32_MAX'),
    editorTypeEnumerator(field.type),
    String(values.length),
    field.repeat === undefined ? 'false' : 'true',
  ];
  return { tables, line: `{${parts.join(', ')}},` };
}

// fieldArguments
// A row's arguments to the access method, in field order: a single field's
// value, or a repeated field's texts and count.
//   field — the `<field>`
//   index — its position in the row
function fieldArguments(field: WidgetDataField, index: number): string[] {
  if (field.repeat !== undefined) {
    return [`c[${index}].texts`, `static_cast<size_t>(c[${index}].count)`];
  }
  const read = FIELD_READS[field.type];
  if (read === undefined) {
    throw new Error(`<field name="${field.name}"> has type '${field.type}'; Pass 1 refuses it.`);
  }
  return [`c[${index}].${read}`];
}

// signatureTypes
// The C++ types the editor passes for a data's fields, in order, for the
// compile-time signature check and its message.
function signatureTypes(data: WidgetData): { types: string[]; spelled: string } {
  const types: string[] = [];
  const spelled: string[] = [];
  for (const field of data.fields) {
    if (field.repeat !== undefined) {
      types.push(...REPEATED_ARGUMENT_TYPES);
      spelled.push(`${field.name}: string[] as const char* const*, size_t`);
      continue;
    }
    const type = FIELD_ARGUMENT_TYPES[field.type];
    if (type === undefined) {
      throw new Error(`<field name="${field.name}"> has type '${field.type}'; Pass 1 refuses it.`);
    }
    types.push(type);
    spelled.push(`${field.name}: ${field.type} as ${type}`);
  }
  return { types, spelled: spelled.join(', ') };
}

// dataTables
// A class's fill entries (`<data>`, schema 0.7, §9.2): per block, its field
// table, its access call with the compile-time check that the declared fields
// can call it, and its thunk; then the table the class entry points at.
//   tag      — the class's tag, for table names
//   cls      — the C++ class
//   blocks   — its own `<data>`s, never inherited
//   props    — its own props, which counts may name
function dataTables(tag: string, cls: string, blocks: readonly WidgetData[], props: readonly PropDef[]): string[] {
  if (blocks.length === 0) return [];
  const lines: string[] = [];
  const entries: string[] = [];
  for (const data of blocks) {
    const prefix = `ui_editor_${tag}_${data.name}`;

    // --- The fields, as the host checks rows against them ---
    const fields = data.fields.map((field) => fieldInitialiser(prefix, field, props));
    lines.push(...fields.flatMap((field) => field.tables));
    if (fields.length > 0) {
      lines.push(`static const u8g2gl_editor_field ${prefix}_fields[] = {`, ...fields.map((field) => `    ${field.line}`), '};');
    }

    // --- The access call, checked against the manifest at compile time ---
    // A generic lambda, SFINAE-friendly as u8g2gl_editor_bind_call's are, so
    // an overloaded method resolves as the call would.
    const { types, spelled } = signatureTypes(data);
    const message = `${tag} <data name="${data.name}">: ${data.access}() cannot be called with the fields the manifest declares (${spelled}); make the <field>s match the method's parameters`;
    lines.push(
      `static const auto ${prefix}_call = [](auto* s, auto... a) -> decltype(s->${data.access}(a...)) { return s->${data.access}(a...); };`,
      `static_assert(std::is_invocable_v<decltype(${prefix}_call), ${[`${cls}*`, ...types].join(', ')}>,`,
      `              ${cppStringLiteral(message)});`,
    );

    // --- The thunk: begin, the access call per row, commit ---
    const args = data.fields.flatMap((field, index) => fieldArguments(field, index));
    entries.push(
      `// <data name="${data.name}"> → begin(), ${data.access}() per row, commit()`,
      `{${cppStringLiteral(data.name)}, ${cppStringLiteral(data.access)},`,
      ...indent(
        [
          '[](u8g2gl_obj* obj, const u8g2gl_editor_cell* const* rows, size_t row_count, size_t* accepted) -> bool {',
          ...indent(
            [
              `${cls}* self = static_cast<${cls}*>(obj);`,
              'self->begin();',
              'size_t taken = 0;',
              'bool ok = true;',
              'for (size_t r = 0; r < row_count && ok; ++r) {',
              ...indent(
                [
                  'const u8g2gl_editor_cell* c = rows[r];',
                  `ok = u8g2gl_editor_row_call(self, [c](${cls}* s) { return ${prefix}_call(s${args.map((arg) => `, ${arg}`).join('')}); });`,
                  'taken += ok ? 1 : 0;',
                ],
                1,
              ),
              '}',
              '// The rows taken are published even after a refusal, as on the device.',
              'self->commit();',
              '*accepted = taken;',
              'return ok;',
            ],
            1,
          ),
          '},',
          `${fields.length > 0 ? `${prefix}_fields` : 'nullptr'}, ${countInitialiser(data.capacity, props, '{nullptr, -1}')}, ${data.fields.length}},`,
        ],
        1,
      ),
    );
  }
  lines.push(`static const u8g2gl_editor_data ui_editor_${tag}_data[] = {`, ...indent(entries, 1), '};');
  return lines;
}

/** One class entry's generated parts. */
interface ClassEntry {
  readonly lines: string[];
  readonly initialiser: string[];
  readonly includes: readonly string[];
}

// classEntry
// A classed element's tables and its entry in `ui_editor_classes[]`.
//   manifest  — its effective manifest
//   manifests — the registry, for its members' classes
//   outputDir — the directory the unit is written to, for its include
function classEntry(manifest: EffectiveManifest, manifests: ManifestRegistry, outputDir: string): ClassEntry {
  // An element with more than one class is always built as the one with every
  // setter, so the designer can set any value without a rebuild; its entry
  // keeps the tag, which is what a scene names.
  const variant = widestVariantOf(manifest);
  const cls = classOf(manifest, variant).name;
  const include = classInclude(manifest, outputDir, variant);
  const perhaps = handWrittenVariantsOf(manifest, manifests);
  const includes = [include, ...(perhaps?.variants ?? []).map((each) => classInclude(perhaps?.source ?? manifest, outputDir, each))];
  const tag = manifest.name;
  const lines: string[] = [section(`${tag}: class (${manifest.origin}${manifest.chain.length > 1 ? `, extends ${manifest.chain.slice(1).join(' → ')}` : ''})`)];

  // --- Step 1: One set-by-name thunk per setter prop, rectangle excepted ---
  // The rectangle is one call through its own thunk, as the firmware emits one
  // set_coords() call rather than four (screen-model.ts).
  const rectangleSetter = rectangleSetterOf(manifest);
  const properties: string[] = [];
  const skipped: string[] = [];
  for (const prop of manifest.api.props) {
    if (prop.setter === undefined || (rectangleSetter !== undefined && (RECTANGLE as readonly string[]).includes(prop.name))) {
      continue;
    }
    if (!isMatched(prop) && RUNTIME_READS[prop.type] === undefined) {
      skipped.push(`// '${prop.name}' (type="${prop.type}") has no run-time read, so it is not settable by name.`);
      continue;
    }
    properties.push(`// ${prop.name} (${editorTypeOf(prop.type)})`, `{${cppStringLiteral(prop.name)},`);
    const member = rangeMemberOf(manifest, prop);
    if (member !== undefined) {
      properties.push(`    nullptr, ${editorTypeEnumerator(prop.type)}, nullptr,`);
      properties.push(...indent(rangeThunk(cls, prop.setter, member, variantSetting(perhaps?.variants ?? [], prop.name)).map((line, i, all) => (i === all.length - 1 ? `${line}},` : line)), 1));
      continue;
    }
    const part = constantMemberOf(manifest, prop);
    if (part !== undefined) {
      properties.push(`    nullptr, ${editorTypeEnumerator(prop.type)}, nullptr, nullptr,`);
      properties.push(...indent(constantThunk(cls, prop, part).map((line, i, all) => (i === all.length - 1 ? `${line}},` : line)), 1));
      continue;
    }
    const thunk = setterThunk(cls, prop, perhaps?.variants);
    if (stylePropertyOf(prop) === undefined) {
      properties.push(...indent(thunk.map((line, i, all) => (i === all.length - 1 ? `${line},` : line)), 1));
      properties.push(`    ${editorTypeEnumerator(prop.type)}},`);
    } else {
      properties.push(`    nullptr, ${editorTypeEnumerator(prop.type)},`);
      properties.push(...indent(thunk.map((line, i, all) => (i === all.length - 1 ? `${line}},` : line)), 1));
    }
  }
  const propertyTable = `ui_editor_${tag}_properties`;
  if (properties.length > 0) {
    lines.push(`static const u8g2gl_editor_property ${propertyTable}[] = {`, ...indent(properties, 1), '};');
  }
  lines.push(...skipped);

  // --- Step 2: One bind-by-name thunk per <bind>, per subject type ---
  // Effective bindings are already one per (name, type), so bind_text for a
  // string and for an int arrive here as two declarations and stay two entries.
  const bindings: string[] = [];
  for (const binding of manifest.api.bindings) {
    if (!isSubjectType(binding.type)) {
      throw new Error(
        `<${tag}>'s <bind name="${binding.name}"> takes type '${binding.type}', which is no subject type ` +
          `(${SUBJECT_TYPES.join(', ')}). Pass 1 refuses such a manifest, so validation let it through.`,
      );
    }
    bindings.push(`// ${binding.name} (${binding.type} subject)`, `{${cppStringLiteral(binding.name)},`);
    bindings.push(...indent(bindingThunk(cls, binding).map((line, i, all) => (i === all.length - 1 ? `${line},` : line)), 1));
    bindings.push(`    ${subjectEnumerator(binding.type)}},`);
  }
  const bindingTable = `ui_editor_${tag}_bindings`;
  if (bindings.length > 0) {
    lines.push(`static const u8g2gl_editor_binding ${bindingTable}[] = {`, ...indent(bindings, 1), '};');
  }

  // --- Step 3: One add-by-name thunk per static child kind (§6.5) ---
  const elements = manifest.api.elements;
  lines.push(...elementTables(tag, cls, elements));

  // --- Step 4: One fill thunk per <data> (schema 0.7, §9.2) ---
  const data = manifest.api.data ?? [];
  lines.push(...dataTables(tag, cls, data, manifest.declared.api.props));

  // --- Step 5: A layout + C++ widget's members, and the thunk that hands them over ---
  const view = isHybrid(manifest.declared) ? viewEntry(manifest, cls, manifests) : undefined;
  if (view !== undefined) lines.push(...view.lines);

  // --- Step 6: Each <buffer>'s factors, which the host sizes it by (§9.7) ---
  const buffers = manifest.api.buffers ?? [];
  lines.push(...bufferTables(tag, buffers, manifest.declared.api));

  // --- Step 7: The class entry: construct, rectangle, tables, storage needs ---
  const propertyCount = properties.filter((line) => line.startsWith('// ')).length;
  const bindingCount = manifest.api.bindings.length;
  const counts = `sizeof(${cls}), alignof(${cls}), ${propertyCount}, ${bindingCount}, ${elements.length}, ${data.length}`;
  const initialiser = [
    `// ${tag}`,
    `{${cppStringLiteral(tag)},`,
    `    [](void* storage) -> u8g2gl_obj* { return ::new (storage) ${cls}(); },`,
    rectangleSetter === undefined
      ? '    nullptr,'
      : `    [](u8g2gl_obj* obj, int16_t x, int16_t y, int16_t w, int16_t h) { static_cast<${cls}*>(obj)->${rectangleSetter}(x, y, w, h); },`,
    `    ${propertyCount > 0 ? propertyTable : 'nullptr'},`,
    `    ${bindingCount > 0 ? bindingTable : 'nullptr'},`,
    `    ${elements.length > 0 ? `ui_editor_${tag}_elements` : 'nullptr'},`,
    `    ${data.length > 0 ? `ui_editor_${tag}_data` : 'nullptr'},`,
    ...classTail(counts, view?.initialiser, buffers.length > 0 ? `ui_editor_${tag}_buffers` : undefined, buffers.length),
  ];
  return { lines, initialiser, includes };
}

// classTail
// The class entry's last lines: its counts, then the defaulted trailing
// fields only as far as this class needs them. A class with neither a view
// nor a buffer ends at its counts, as every entry did before either existed;
// one with buffers but no view spells the view fields as their defaults.
//   counts       — the size, alignment and table counts, spelled
//   view         — viewEntry()'s initialiser lines, or undefined
//   bufferTable  — the class's buffer table, or undefined when it has none
//   bufferCount  — how many buffers it declares
function classTail(
  counts: string,
  view: readonly string[] | undefined,
  bufferTable: string | undefined,
  bufferCount: number,
): string[] {
  if (bufferTable === undefined) {
    return view === undefined ? [`    ${counts}},`] : [`    ${counts},`, ...view];
  }
  const buffers = `    ${bufferTable}, ${bufferCount}},`;
  if (view === undefined) {
    return [`    ${counts},`, '    nullptr, nullptr, 0,', buffers];
  }
  // viewEntry()'s last line closes the entry; reopen it for the buffer fields.
  const last = view[view.length - 1]!;
  return [`    ${counts},`, ...view.slice(0, -1), `${last.slice(0, -'},'.length)},`, buffers];
}

// bufferTables
// Each <buffer>'s factor table and the class's buffer table (§9.7): the
// editor host multiplies the factors, each resolved against the instance as a
// `<data>`'s capacity is, and allocates that many bytes for attach_buffer().
//   tag     — the element's tag
//   buffers — its own <buffer>s, in declaration order
//   api     — its own props and bindings, for factors that name one
function bufferTables(tag: string, buffers: readonly WidgetBuffer[], { props, bindings }: Pick<ApiBlock, 'props' | 'bindings'>): string[] {
  if (buffers.length === 0) return [];
  const lines: string[] = [];
  const entries: string[] = [];
  for (const buffer of buffers) {
    const parsed = bufferFactorsOf(buffer.bytes, props, bindings);
    if (!('factors' in parsed)) {
      throw new Error(`<${tag}> <buffer name="${buffer.name}"> has a bad factor '${parsed.bad}'; Pass 1 refuses it.`);
    }
    const factorTable = `ui_editor_${tag}_${buffer.name}_factors`;
    lines.push(
      `// <buffer name="${buffer.name}" bytes="${buffer.bytes}">: its factors, multiplied.`,
      `static const u8g2gl_editor_count ${factorTable}[] = {${parsed.factors
        .map((factor) =>
          factor.kind === 'switch' || factor.kind === 'series'
            ? `{${cppStringLiteral(factor.text)}, ${factor.value}}`
            : countInitialiser(factor.text, props, '{nullptr, -1}'),
        )
        .join(', ')}};`,
    );
    entries.push(`    {${cppStringLiteral(buffer.name)}, ${factorTable}, ${parsed.factors.length}},`);
  }
  lines.push(`static const u8g2gl_editor_buffer ui_editor_${tag}_buffers[] = {`, ...entries, '};');
  return lines;
}

// viewEntry
// A layout + C++ widget's member table and the attach-view fields of its class
// entry (design_spec §6.5): each member's class, which the host's objects are
// checked against, and the thunk that casts each to that class and calls the
// generated base's `u8g2gl_attach_view()` with them in its parameter order,
// as firmware init does.
//   manifest  — the hybrid's effective manifest
//   cls       — its class
//   manifests — the registry, for each member's class
function viewEntry(manifest: EffectiveManifest, cls: string, manifests: ManifestRegistry): { lines: string[]; initialiser: string[] } {
  const tag = manifest.name;
  const members = viewMembers(manifest.declared, manifests).map((member) => {
    const memberManifest = manifests.get(member.tag);
    if (memberManifest === undefined) {
      throw new Error(`<${member.tag}> '${member.name}' has no manifest; viewMembers() lists only known tags.`);
    }
    // The entry's name for the class, and the generated base's parameter type.
    return {
      name: member.name,
      entry: classOf(memberManifest).name,
      cls: classOf(memberManifest, variantOf(memberManifest, member.written)).name,
    };
  });
  const table = `ui_editor_${tag}_view_members`;
  const lines =
    members.length === 0
      ? []
      : [
          `// <${tag}>'s <view>, as members: the class of each, in u8g2gl_attach_view()'s order.`,
          `static const char* const ${table}[] = {`,
          ...members.map((member) => `    ${cppStringLiteral(member.entry)},  // ${member.name}`),
          '};',
        ];
  const args = members.map((member, index) => `static_cast<${member.cls}*>(members[${index}])`);
  const call = `static_cast<${cls}*>(obj)->u8g2gl_attach_view(${args.join(', ')});`;
  const initialiser = [
    '    [](u8g2gl_obj* obj, u8g2gl_obj* const* members) {',
    ...(members.length === 0 ? ['        (void)members;'] : []),
    `        ${call}`,
    '    },',
    `    ${members.length === 0 ? 'nullptr' : table}, ${members.length}},`,
  ];
  return { lines, initialiser };
}

// drawArgument
// One argument of a draw thunk as a local `a<i>`, read from the host's value or,
// when absent, from the manifest default spelled by cppValue() — the value the
// firmware call would have been spelled with. A prop with no default makes the
// thunk refuse when it is absent, as the firmware emitter refuses the element.
//   prop  — the draw prop
//   index — its parameter position
function drawArgument(prop: PropDef, index: number): string[] {
  const arg = `args[${index}]`;
  const local = `a${index}`;
  const absent = `${arg}.type == U8G2GL_EDITOR_NONE`;
  // A default naming a generated symbol (a font, image or style) would reach for
  // a project's `ui_*` identifier the editor build does not link, so such a prop
  // is treated as required instead. So is a corner list, which the scene always sends.
  const spelledDefault =
    prop.default !== undefined && !['font', 'image', 'style', 'subject', 'points'].includes(prop.type)
      ? cppValue(prop, prop.default)
      : undefined;
  const required = spelledDefault === undefined ? [`if (${absent}) { return false; }`] : [];

  if (isMatched(prop)) {
    const values = valuesOf(prop);
    const first = values[0];
    if (first === undefined) {
      throw new Error(`Prop '${prop.name}' is an enum with no values; Pass 1 refuses such a manifest.`);
    }
    const initial = spelledDefault ?? cppValue(prop, first);
    const branches = values.flatMap((value, i) => [
      `${i === 0 ? '' : '} else '}if (u8g2gl_editor_is(${arg}, ${cppStringLiteral(value)})) {`,
      `    ${local} = ${cppValue(prop, value)};`,
    ]);
    return [
      `// ${prop.name} (${prop.type})`,
      ...required,
      `decltype(${cppValue(prop, first)}) ${local} = ${initial};`,
      `if (${arg}.type != U8G2GL_EDITOR_NONE) {`,
      ...indent([...branches, '} else {', '    return false;', '}'], 1),
      '}',
    ];
  }
  const read = RUNTIME_READS[prop.type];
  if (read === undefined) {
    throw new Error(`Draw prop '${prop.name}' has type '${prop.type}', which no draw function takes.`);
  }
  const value = spelledDefault === undefined ? read.read(arg) : `${absent} ? ${spelledDefault} : ${read.read(arg)}`;
  return [`// ${prop.name} (${prop.type})`, ...required, `const ${read.type} ${local} = ${value};`];
}

// drawnInColour
// The draw call in the colour the host gives, or as it is when it gives none,
// as the firmware does when the element names none. Inverting always takes the
// guard that flips each pixel once: the firmware leaves it out for a shape that
// never needs it, to save flash, and the pixels are the same.
//   call  — the draw call
//   color — the element's colour prop
//   index — its parameter position, after the call's own arguments
function drawnInColour(call: string, color: PropDef, index: number): string[] {
  const local = `a${index}`;
  return [
    `if (args[${index}].type == U8G2GL_EDITOR_NONE) {`,
    `    ${call}`,
    '    return true;',
    '}',
    ...drawArgument({ ...color, default: '1' }, index), // absent is answered above
    `if (${local} == ${cppValue(color, 'xor')}) {`,
    `    for (${INVERT_SCOPE} invert(display); invert.next();) {`,
    `        ${call}`,
    '    }',
    '} else {',
    `    const ${COLOR_SCOPE} color(display, ${local});`,
    `    ${call}`,
    '}',
  ];
}

// drawingEntry
// A drawing element's parameter table and its entry in `ui_editor_drawings[]`:
// the same free function the firmware's drawCallFor() names, its arguments in
// the same order (draw-args.ts), each from the host or its default.
//   manifest — the drawing element's effective manifest
function drawingEntry(manifest: EffectiveManifest): { lines: string[]; initialiser: string[] } {
  const tag = manifest.name;
  const { fn, props } = drawFunctionOf(manifest);
  const color = drawColorPropOf(manifest);
  const params = color === undefined ? props : [...props, color];
  const paramTable = `ui_editor_${tag}_params`;
  const lines = [
    section(`${tag}: drawing element, ${fn}()`),
    `static const u8g2gl_editor_param ${paramTable}[] = {`,
    ...params.map((prop) => `    {${cppStringLiteral(prop.name)}, ${editorTypeEnumerator(prop.type)}},`),
    '};',
  ];
  const call = `${fn}(display, ${props.map((_, index) => `a${index}`).join(', ')});`;
  const body = [
    ...props.flatMap((prop, index) => drawArgument(prop, index)),
    ...(color === undefined ? [call] : drawnInColour(call, color, props.length)),
    'return true;',
  ];
  const initialiser = [
    `// ${tag}`,
    `{${cppStringLiteral(tag)},`,
    '    [](U8G2& display, const u8g2gl_editor_value* args) -> bool {',
    ...indent(body, 2),
    '    },',
    `    ${paramTable}, ${params.length}},`,
  ];
  return { lines, initialiser };
}

// directiveEntries
// Every `bind_flag_if_*` method for every subject type it accepts, from the one
// table firmware emission checks directives against. `bind` is the call the
// firmware's init makes; `clear` is the firmware guard's comparison, so a draw
// call's visibility is decided the same way on both targets. A bool subject
// takes a `bool` ref, or an `int32_t` ref a host may still hand it (the public
// u8g2gl_editor_int() can build one); the integer is reduced to `!= 0` so it
// resolves to the `bool` overload explicitly, as `0`/`1` convert in firmware.
function directiveEntries(): string[] {
  const entries: string[] = [];
  for (const [method, comparison] of Object.entries(FLAG_COMPARISONS)) {
    for (const type of comparison.subjectTypes) {
      const base = subjectBase(type);
      const cast = `static_cast<${base}*>(subject)`;
      const constCast = `static_cast<const ${base}*>(subject)`;
      const bind =
        type === 'bool'
          ? `return ref.type == U8G2GL_EDITOR_BOOL ? obj->${method}(${cast}, ref.boolean, flag) : obj->${method}(${cast}, ref.integer != 0, flag);`
          : `return obj->${method}(${cast}, ref.integer, flag);`;
      const clear =
        type === 'bool'
          ? `return ref.type == U8G2GL_EDITOR_BOOL ? ${constCast}->get() ${comparison.clearWhen} ref.boolean : ${constCast}->get() ${comparison.clearWhen} (ref.integer != 0);`
          : `return ${constCast}->get() ${comparison.clearWhen} ref.integer;`;
      entries.push(
        `// ${method} (${type} subject): the flag is clear when get() ${comparison.clearWhen} ref`,
        `{${cppStringLiteral(method)},`,
        '    [](u8g2gl_obj* obj, void* subject, const u8g2gl_editor_value& ref, uint8_t flag) -> bool {',
        `        ${bind}`,
        '    },',
        '    [](const void* subject, const u8g2gl_editor_value& ref) -> bool {',
        `        ${clear}`,
        '    },',
        `    ${subjectEnumerator(type)}},`,
      );
    }
  }
  return entries;
}

// assetLookup
// The `ui_editor_asset()` definition: the bridge's by-name lookup behind its
// injected table, empty in this target. The editor compiles in no project font
// or image, so a font or image edit never rebuilds the editor Wasm; the
// designer injects their bytes instead. Neither parameter is read, and an
// unused parameter is a warning under -Wextra (zero warnings, §4).
function assetLookup(): string[] {
  return [
    section('Fonts and images, by name'),
    '// None: the designer injects every font and image into the bridge before it',
    '// applies a scene, so this target compiles in none and the lookup finds nothing.',
    `const void* ${EDITOR_ASSET_FUNCTION}(u8g2gl_editor_type_t type, const char* name) {`,
    '    (void)type;',
    '    (void)name;',
    '    return nullptr;',
    '}',
    '',
  ];
}

// table
// A `static const` table and its element count, or `nullptr`/0 when empty —
// a zero-length array is ill-formed.
function table(type: string, name: string, entries: readonly string[], count: number): { lines: string[]; ref: string; count: number } {
  if (count === 0) {
    return { lines: [], ref: 'nullptr', count: 0 };
  }
  return { lines: [`static const ${type} ${name}[] = {`, ...indent(entries, 1), '};', ''], ref: name, count };
}

/**
 * @brief Emits the editor registry unit (PR-04 WO11, [UD-4]).
 *
 * @param input Every loaded manifest and this file's stamp.
 * @return The unit. Raises no diagnostics: every manifest was validated, and a
 *         declaration this cannot spell is a programmer error, thrown.
 * @throws Error for a `<bind>` of no subject type or an enum with no values —
 *         both refused by Pass 1, so reaching here is a gap in validation.
 */
export function emitEditorRegistryUnit(input: EditorRegistryInput): EmittedUnit {
  const { manifests } = input;

  // --- Step 1: Sort every manifest into class, drawing or composite ---
  // Registry order — framework first, then project, each in load order — so the
  // tables never depend on map order (§13.9).
  const classes: ClassEntry[] = [];
  const drawings: { lines: string[]; initialiser: string[] }[] = [];
  const composites: string[] = [];
  for (const tag of manifests.tags) {
    const manifest = manifests.get(tag);
    if (manifest === undefined) {
      continue;
    }
    if (isDrawingElement(manifest.declared)) {
      drawings.push(drawingEntry(manifest));
    } else if (manifest.declared.view !== undefined && !isHybrid(manifest.declared)) {
      composites.push(tag);
    } else {
      // A layout + C++ widget is a class like any other, with its view's
      // members besides (design_spec §6.5).
      classes.push(classEntry(manifest, manifests, input.outputDir));
    }
  }

  // --- Step 2: The four registry tables ---
  const classTable = table(
    'u8g2gl_editor_class',
    'ui_editor_classes',
    classes.flatMap((entry) => entry.initialiser),
    classes.length,
  );
  const drawingTable = table(
    'u8g2gl_editor_drawing',
    'ui_editor_drawings',
    drawings.flatMap((entry) => entry.initialiser),
    drawings.length,
  );
  const directives = directiveEntries();
  const directiveTable = table(
    'u8g2gl_editor_directive',
    'ui_editor_directives',
    directives,
    directives.filter((line) => line.startsWith('{')).length,
  );
  const flagTable = table(
    'u8g2gl_editor_flag',
    'ui_editor_flags',
    BINDING_FLAGS.map((flag) => `{${cppStringLiteral(flag)}, ${cppEnumerator(FLAG_ENUMERATOR_PATTERN, flag)}},`),
    BINDING_FLAGS.length,
  );

  // --- Step 3: Lay the unit out ---
  const includes = [
    '#include "editor/u8g2gl_editor.h"',
    ...classes.flatMap((entry) => entry.includes),
    ...(drawings.length > 0 ? ['#include "draw/u8g2gl_draw.h"', '#include "draw/u8g2gl_draw_color.h"'] : []),
  ];
  const lines: string[] = [
    input.stamp.trimEnd(),
    '',
    '// The editor target: construct-by-name, set-by-name',
    '// and draw-by-name, generated from the same manifests as the firmware setters.',
    '// Compiled only with U8G2GL_EDITOR defined; a firmware build that compiles this',
    '// file gets an empty translation unit and pays nothing.',
    '#ifdef U8G2GL_EDITOR',
    '',
    '#include <new>',
    '',
    includeBlock(includes),
    '',
  ];
  if (composites.length > 0) {
    lines.push(
      section('Composites'),
      `// ${composites.join(', ')}: expanded before the editor sees them; each`,
      '// container is a plain u8g2gl_obj, constructed through that entry.',
      '',
    );
  }
  for (const entry of classes) {
    if (entry.lines.length > 1) {
      lines.push(...entry.lines, '');
    }
  }
  for (const entry of drawings) {
    lines.push(...entry.lines, '');
  }
  if (input.assetLookup === true) {
    lines.push(...assetLookup());
  }
  lines.push(section('Registry'));
  lines.push(...classTable.lines, ...drawingTable.lines, ...directiveTable.lines, ...flagTable.lines);
  lines.push(
    `const u8g2gl_editor_registry& ${EDITOR_REGISTRY_FUNCTION}() {`,
    '    static const u8g2gl_editor_registry registry = {',
    `        ${classTable.ref},`,
    `        ${drawingTable.ref},`,
    `        ${directiveTable.ref},`,
    `        ${flagTable.ref},`,
    `        ${classTable.count},`,
    `        ${drawingTable.count},`,
    `        ${directiveTable.count},`,
    `        ${flagTable.count},`,
    '    };',
    '    return registry;',
    '}',
    '',
    '#endif  // U8G2GL_EDITOR',
    '',
  );
  return { content: lines.join('\n'), diagnostics: [] };
}
