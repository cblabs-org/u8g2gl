/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/panel-layout.ts
 * Purpose: Decides which fields the property panel shows for an element, and
 *          in what order, from its effective manifest and nothing else
 *          ([UD-5]). There is no per-widget code: a custom widget gets the same
 *          panel a framework one does, because both are only manifests
 *          ([D-17]). It is the one place the panel's order is decided, so a
 *          schema `group=` or a way to hide inherited props (EDITOR-DESIGN §8)
 *          would have one thing to change.
 * Description: EDITOR-DESIGN §8's order without the schema's `group=`:
 *              geometry first, in pairs (`x`/`y`, `width`/`height`,
 *              `right`/`bottom`, whichever the manifest declares) and then
 *              `overflow`, the box's clip; then the
 *              element's own props in its manifest's declaration order, then
 *              any inherited from an ancestor between it and the root; then,
 *              in a group of their own, the props inherited from the root
 *              class, headed *From u8g2gl_obj* ([Q-10]). Bindings follow the
 *              props of the section their declaring manifest puts them in, one
 *              field per attribute however many subject types it accepts.
 *              A drawing element extends nothing ([D-18]), so it has no
 *              inherited group.
 *
 *              Events (§6.5) are read-only: the child events the manifest and
 *              its ancestors declare with `<event>`, which the element offers
 *              its C++ ancestors. They are documentation, not attributes, so
 *              they are listed, never edited.
 *
 *              Every element with an object also has a **Style** field, first
 *              in its own section: `style=`, which no manifest declares
 *              because the validator accepts it on every element
 *              (`COMMON_ATTRIBUTES`) and the generator applies it (§10). It is
 *              refused on a drawing element, which has no object to apply a
 *              style to (§13.5), so a drawing element has no Style field.
 *              Pure: no React, no Monaco.
 *
 * Exports:
 * - FieldKind:          A prop or a binding
 * - FieldSpec:          One field: the attribute and what the manifest says of it
 * - SectionId:          Which of the three sections a field is in
 * - PanelSection:       A section's title and its rows of one or two fields
 * - PanelLayout:        Every section for one element
 * - PanelEvent:         One child event the element fires, read-only
 * - GEOMETRY_PAIRS:     The geometry props, paired as the panel shows them
 * - GEOMETRY_SINGLES:   The box's other props, after the pairs (`overflow`)
 * - INHERITED_TITLE:    The inherited group's heading
 * - STYLE_FIELD:        The Style field, `style=`, which every element with an object has
 * - panelLayout():      The layout for an effective manifest
 * - sharedLayout():     The fields several layouts have in common
 */

import { isDrawingElement, ROOT_CLASS_MANIFEST, type EffectiveManifest, type ManifestOrigin } from '@u8g2gl/core/manifest/index.js';
import { COLOR_VALUES } from '@u8g2gl/core/schema/globals.js';
import { conditionHolds, exactImageProp, isNumberProp, propBoundsOf, type ChoiceDef, type PropDef, type PropType } from '@u8g2gl/core/schema/widget-manifest.js';

/** Whether a field is a `<prop>` or a `<bind>` attribute. */
export type FieldKind = 'prop' | 'binding';

/** One field: an attribute of the element, as its manifest declares it. */
export interface FieldSpec {
  /** The attribute's name, which is also the field's identity. */
  readonly key: string;
  readonly kind: FieldKind;
  /** The prop's type; a binding's field edits a `subject`. */
  readonly type: PropType;
  /** The subject types a binding accepts, in declaration order; empty for a prop. */
  readonly subjectTypes: readonly string[];
  /** An enum's members, or the draw colours; empty otherwise. */
  readonly options: readonly string[];
  /** A number's inclusive bounds, where its manifest or its type gives any. */
  readonly bounds?: { readonly min?: number; readonly max?: number };
  /**
   * On `width` and `height`: the prop naming the image whose size they must
   * be, which sets them when it is chosen (`exact_size`).
   */
  readonly sizedBy?: string;
  /** The element does nothing with it (`unused`): shown only while it is written, so it can be removed. */
  readonly unused?: true;
  /** The props that cannot be written beside this one (`excludes`, either way round). */
  readonly excludes?: readonly string[];
  /** What another prop must be for this one to do anything (`used_when`): offered only then, or while written. */
  readonly usedWhen?: string;
  /** Whether what `usedWhen` names is that by default. */
  readonly usedByDefault?: true;
  /** A font whose element lays text out in columns (`fixed_width`). */
  readonly fixedWidth?: true;
  /** The element's `<choice>`, on the props that hold its options, its value and its icons. */
  readonly choice?: ChoiceDef;
  /** The types of its props of icons, by name, where its `<choice>` has any. */
  readonly iconTypes?: ReadonlyMap<string, PropType>;
  /** The prop naming the font this one's characters are drawn in (`drawn_in`). */
  readonly drawnIn?: string;
  /** The other prop's value under which the text takes line breaks (`multiline`). */
  readonly multiline?: NonNullable<PropDef['multiline']>;
  /**
   * On the format of a binding (`<bind fmt>`): that binding's attribute. The
   * field is offered only while the binding names a subject that takes one.
   */
  readonly formats?: string;
  /** The manifest's default, shown greyed while the attribute is not written. */
  readonly default: string | undefined;
  readonly required: boolean;
  /** The manifest's help text, as its author wrote it. */
  readonly help: string | undefined;
  /** The tag of the manifest that declared it. */
  readonly source: string;
}

/** Which section a field is in. */
export type SectionId = 'geometry' | 'element' | 'inherited';

/** A section of the panel: rows of one field, or of a geometry pair. */
export interface PanelSection {
  readonly id: SectionId;
  readonly title: string;
  /** Rows in display order; a geometry row may hold two fields side by side. */
  readonly rows: readonly (readonly FieldSpec[])[];
}

/** One child event an element fires (§6.5), as its manifest declares it. */
export interface PanelEvent {
  /** The event's name: a `u8g2gl_trigger_t` value without `U8G2GL_TRIGGER_`. */
  readonly name: string;
  readonly help: string | undefined;
  /** The tag of the manifest that declared it. */
  readonly source: string;
}

/** The panel for one element, or the fields several have in common. */
export interface PanelLayout {
  /** The element's tag; for several, the first one's. */
  readonly tag: string;
  /** Where its manifest was declared; undefined for an unknown tag. */
  readonly origin: ManifestOrigin | undefined;
  /** A drawing element: no class, no inherited group ([D-18]). */
  readonly drawing: boolean;
  /** Non-empty sections, in display order. */
  readonly sections: readonly PanelSection[];
  /** The child events it fires, inherited first; empty for a drawing element. */
  readonly events: readonly PanelEvent[];
}

/**
 * The geometry props, paired (ui_spec §9.1: "coordinates grouped as x/y and
 * w/h pairs"). Generic names every element's placement uses (§7.2), never a
 * widget's: an element that declares none of them has no geometry section.
 */
export const GEOMETRY_PAIRS: readonly (readonly [string, string])[] = [
  ['x', 'y'],
  ['width', 'height'],
  ['right', 'bottom'],
];

/**
 * Props about the box that are not a coordinate, shown on a row of their own
 * after the pairs: `overflow` (design_spec §11.3), what the box clips the
 * element's drawing to, which reads with the box it is about. Generic, as the
 * pairs are: every element with a box inherits it from the root class.
 */
export const GEOMETRY_SINGLES: readonly string[] = ['overflow'];

/** The inherited group's heading ([Q-10]). */
export const INHERITED_TITLE = `From ${ROOT_CLASS_MANIFEST}`;

/**
 * The Style field: the named style an element applies (§10). No manifest
 * declares it, so it is the panel's own spec, typed `style` so the styles in
 * scope are its choices, as a widget prop typed `style` has (ui_spec §9.1).
 */
export const STYLE_FIELD: FieldSpec = {
  key: 'style',
  kind: 'prop',
  type: 'style',
  subjectTypes: [],
  options: [],
  default: undefined,
  required: false,
  help: "The named style this element applies: one declared in globals.xml's <styles>, or in this screen's. It sets the properties it declares; an attribute written on the element overrides it.",
  source: ROOT_CLASS_MANIFEST,
};

/** Every geometry prop name, for membership tests. */
const GEOMETRY_NAMES: ReadonlySet<string> = new Set([...GEOMETRY_PAIRS.flat(), ...GEOMETRY_SINGLES]);

/**
 * @brief The panel layout for an element's effective manifest.
 *
 * @param manifest The effective manifest (`ManifestRegistry.get()`).
 * @return Its sections: geometry, the element's own fields, and the root
 *         class's inherited fields. Empty sections are left out.
 */
export function panelLayout(manifest: EffectiveManifest): PanelLayout {
  // --- Step 1: One spec per prop, and one per binding attribute ---
  // An image's box is the image's size, so nothing binds or types it.
  const image = exactImageProp(manifest.api.props);
  const isSize = (name: string): boolean => name === 'width' || name === 'height';
  const unused = new Set(manifest.declared.api.unused ?? []);
  const excludesOf = (name: string): readonly string[] =>
    manifest.api.props.flatMap((prop) =>
      prop.excludes === undefined ? [] : prop.name === name ? [prop.excludes] : prop.excludes === name ? [prop.name] : [],
    );
  const choice = manifest.api.choice;
  const props = manifest.api.props.map((prop, i): FieldSpec => ({
    key: prop.name,
    kind: 'prop',
    type: prop.type,
    subjectTypes: [],
    options: optionsOf(prop.type, prop.values),
    ...(isNumberProp(prop) ? { bounds: propBoundsOf(prop) } : {}),
    ...(image !== undefined && isSize(prop.name) ? { sizedBy: image.name } : {}),
    ...(unused.has(prop.name) ? { unused: true as const } : {}),
    ...(excludesOf(prop.name).length > 0 ? { excludes: excludesOf(prop.name) } : {}),
    ...(choice !== undefined && [choice.options, choice.value, ...(choice.icons ?? [])].includes(prop.name) ? { choice } : {}),
    ...(choice?.icons !== undefined && choice.options === prop.name ? { iconTypes: new Map(manifest.api.props.flatMap(({ name, type }) => (choice.icons?.includes(name) === true ? [[name, type]] : []))) } : {}),
    ...(prop.drawnIn === undefined ? {} : { drawnIn: prop.drawnIn }),
    default: prop.default,
    required: prop.required === true,
    help: prop.help,
    ...(prop.usedWhen === undefined
      ? {}
      : { usedWhen: prop.usedWhen, ...(conditionHolds(prop.usedWhen, () => undefined, manifest.api.props) ? { usedByDefault: true as const } : {}) }),
    ...(prop.fixedWidth === true ? { fixedWidth: true as const } : {}),
    ...(prop.multiline === undefined ? {} : { multiline: prop.multiline }),
    source: manifest.propSources[i] ?? manifest.name,
  }));
  const bindings = bindingSpecs(manifest).filter((spec) => image === undefined || !isSize(spec.key.replace(/^bind_/, '')));

  // --- Step 2: Geometry first, in pairs, whoever declared it ---
  const byKey = new Map(props.map((spec) => [spec.key, spec]));
  const geometry = [...GEOMETRY_PAIRS, ...GEOMETRY_SINGLES.map((name) => [name])]
    .map((row) => row.flatMap((name) => byKey.get(name) ?? []))
    .filter((row) => row.length > 0);

  // --- Step 3: The element's own, in its declaration order, then intermediate ancestors' ---
  // Effective order puts an override in its parent's slot; the panel shows the
  // element's own props as its author ordered them, which says more about
  // what matters to it (EDITOR-DESIGN §8).
  const rest = props.filter((spec) => !GEOMETRY_NAMES.has(spec.key));
  const declaredOrder = new Map(manifest.declared.api.props.map((prop, i) => [prop.name, i]));
  const own = rest
    .filter((spec) => spec.source === manifest.name)
    .sort((a, b) => (declaredOrder.get(a.key) ?? 0) - (declaredOrder.get(b.key) ?? 0));
  // The root class's own panel has nothing inherited to set apart.
  const isRootField = (spec: FieldSpec): boolean => spec.source === ROOT_CLASS_MANIFEST && manifest.name !== ROOT_CLASS_MANIFEST;
  const between = rest.filter((spec) => spec.source !== manifest.name && !isRootField(spec));
  const fromRoot = rest.filter(isRootField);

  // --- Step 4: The Style field, for an element with an object to style ---
  // A drawing element's style is refused (§13.5); a manifest that declares a
  // prop of that name already has its field.
  const drawing = isDrawingElement(manifest.declared);
  const style = drawing || byKey.has(STYLE_FIELD.key) ? [] : [STYLE_FIELD];

  // --- Step 5: The sections, each binding after its section's props ---
  const sections: PanelSection[] = [
    { id: 'geometry', title: 'Geometry', rows: geometry },
    { id: 'element', title: 'Properties', rows: [...style, ...own, ...between, ...bindings.filter((spec) => !isRootField(spec))].map((spec) => [spec]) },
    { id: 'inherited', title: INHERITED_TITLE, rows: [...fromRoot, ...bindings.filter(isRootField)].map((spec) => [spec]) },
  ];
  return {
    tag: manifest.name,
    origin: manifest.origin,
    drawing,
    sections: sections.filter((section) => section.rows.length > 0),
    events: (manifest.api.events ?? []).map((event, i) => ({
      name: event.name,
      help: event.help,
      source: manifest.eventSources[i] ?? manifest.name,
    })),
  };
}

/**
 * @brief The fields every one of several layouts has, for a multi-selection
 *        (ui_spec §9.4): the first layout's sections and order, keeping each
 *        field the others also have with the same kind and type.
 *
 * @param layouts One layout per selected element; at least one.
 * @return The shared layout; with one layout, that layout.
 */
export function sharedLayout(layouts: readonly PanelLayout[]): PanelLayout {
  const [first, ...others] = layouts;
  if (first === undefined) throw new RangeError('sharedLayout needs at least one layout');
  if (others.length === 0) return first;
  const fieldsOf = (layout: PanelLayout): Map<string, FieldSpec> =>
    new Map(layout.sections.flatMap((section) => section.rows.flat()).map((spec) => [spec.key, spec]));
  const otherFields = others.map(fieldsOf);
  const shared = (spec: FieldSpec): boolean =>
    otherFields.every((fields) => {
      const other = fields.get(spec.key);
      return other !== undefined && other.kind === spec.kind && other.type === spec.type;
    });
  // A field one of them uses is offered; those that do not use it get the warning.
  const used = (spec: FieldSpec): FieldSpec => {
    if (spec.unused === undefined || otherFields.every((fields) => fields.get(spec.key)?.unused === true)) return spec;
    const { unused: _unused, ...rest } = spec;
    return rest;
  };
  const sections = first.sections
    .map((section) => ({ ...section, rows: section.rows.map((row) => row.filter(shared).map(used)).filter((row) => row.length > 0) }))
    .filter((section) => section.rows.length > 0);
  const events = first.events.filter((event) => others.every((layout) => layout.events.some((other) => other.name === event.name)));
  return { ...first, drawing: layouts.every((layout) => layout.drawing), sections, events };
}

// optionsOf
// The fixed choices a type offers: an enum's declared members, or the draw
// colours for `color` (the one list, core/schema/globals.ts).
//   type   — the prop's type
//   values — its `values=`, comma-separated, for an enum
function optionsOf(type: PropType, values: string | undefined): readonly string[] {
  if (type === 'enum') {
    return (values ?? '')
      .split(',')
      .map((member) => member.trim())
      .filter((member) => member !== '');
  }
  return type === 'color' ? COLOR_VALUES : [];
}

// bindingSpecs
// One field per binding attribute. `bind_text` is declared once per subject
// type it accepts (§8.4); the panel offers one dropdown for it, filtered to
// any of those types. The field's source is the nearest manifest in the
// `extends` chain that declared any of its overloads, so a widget that
// redeclares one owns it. The format a binding declares follows it, as a
// field of its own.
//   manifest — the effective manifest
function bindingSpecs(manifest: EffectiveManifest): FieldSpec[] {
  const specs = new Map<string, { types: string[]; sources: string[]; helps: string[]; formats: string[] }>();
  manifest.api.bindings.forEach((binding, i) => {
    const entry = specs.get(binding.name) ?? { types: [], sources: [], helps: [], formats: [] };
    if (!entry.types.includes(binding.type)) entry.types.push(binding.type);
    if (binding.help !== undefined && !entry.helps.includes(binding.help)) entry.helps.push(binding.help);
    if (binding.fmt !== undefined && !entry.formats.includes(binding.fmt)) entry.formats.push(binding.fmt);
    entry.sources.push(manifest.bindingSources[i] ?? manifest.name);
    specs.set(binding.name, entry);
  });
  return [...specs].flatMap(([name, { types, sources, helps, formats }]): FieldSpec[] => {
    const source = nearest(manifest.chain, sources) ?? manifest.name;
    const binding: FieldSpec = {
      key: name,
      kind: 'binding',
      type: 'subject',
      subjectTypes: types,
      options: [],
      default: undefined,
      required: false,
      // What the binding does, from each `<bind help>`, then what binding means.
      help: [...helps, `Binds to ${/^[aeiou]/.test(types[0] ?? '') ? 'an' : 'a'} ${types.join(' or ')} subject; its value replaces the literal while bound.`].join(' '),
      source,
    };
    return [binding, ...formats.map((format) => formatSpec(format, name, source))];
  });
}

// formatSpec
// The field for the format a binding's number is written with (§8.4).
//   format  — the attribute that holds it
//   binding — the binding's attribute
//   source  — the tag that declared the binding
function formatSpec(format: string, binding: string, source: string): FieldSpec {
  return {
    key: format,
    kind: 'prop',
    type: 'string',
    subjectTypes: [],
    options: [],
    formats: binding,
    // What an int is drawn as with none written.
    default: '%d',
    required: false,
    help: `How the number in ${binding} is written: text with one %d where the number goes, such as "%d C". %03d pads it with zeros to three digits, %x writes it in hexadecimal, and %% is a percent sign.`,
    source,
  };
}

// nearest
// Of some declaring tags, the one nearest the element in its `extends` chain.
//   chain   — the element's tag, then each ancestor's, nearest first
//   sources — tags that declared one of a field's overloads
function nearest(chain: readonly string[], sources: readonly string[]): string | undefined {
  return chain.find((tag) => sources.includes(tag)) ?? sources[0];
}
