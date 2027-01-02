/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/widget-manifest.ts
 * Purpose: Defines the schema model for widget API manifests (`<widget>`, §6.4, §13.1).
 *          Per [D-17], the `<api>` manifest is the generator's build-time contract:
 *          it declares accepted properties, binding slots, and child collection elements,
 *          allowing built-in and custom widgets to be handled uniformly without generator changes.
 *          Per [D-18] a property reaches the display through exactly one of two emission
 *          targets — `setter=` (a method on the element's own class) or `draw=` (a free
 *          `u8g2gl_draw_*` function for a drawing element with no class, §13.1) — and the
 *          widget-level `animated` flag is gone: realisation is decided per instance by the
 *          generator, not declared by the manifest.
 *          [D-18] also removes the separate `components/`/`<component>` tier: there is one
 *          element vocabulary, and a composite is simply a `WidgetManifest` whose `<api>`
 *          carries a `<view>` (§6.4). WO5 folded the pre-[D-18] `Component`/`ComponentProp`
 *          pair's *prop* half into this file; WO5b finishes the merge by retiring `Component`
 *          itself — a composite is now literally a `WidgetManifest`, not a second interface
 *          with the same shape. `extends` is optional because only a class-backed widget has a
 *          C++ class to name: a composite realises as `u8g2gl_obj` and inherits it through
 *          the manifest registry, and a drawing element has no class at all ([D-18]).
 * Description: Immutable interfaces for WidgetManifest, ApiBlock, property definitions,
 *              binding slots, and collection element arguments.
 *
 * Exports:
 * - WidgetManifest: Root widget manifest model parsed from widget XML declarations
 * - ApiBlock: Public API declaration block defining properties, bindings, elements,
 *             the Palette's label, category and description (schema 0.5), and
 *             its icon (schema 0.6)
 * - PaletteMetadataKey: The three `<api>` palette metadata attribute names
 * - PALETTE_METADATA_KEYS: Those names, the one list the parser and validator share
 * - PaletteMetadataLocations: Where an `<api>`'s palette metadata was written
 * - PropType: Property data type union per design_spec §13.2
 * - PropDef: Individual property descriptor and C++ setter mapping
 * - BindDef: Reactive subject binding slot descriptor
 * - BindAttributeLocations: Where a `<bind>`'s attributes were written
 * - EventDef: An event the element fires, which a C++ ancestor's hook hears (§6.5)
 * - ElementDef: Child collection element descriptor (for declared-capacity collections, §9)
 * - ElementArgDef: Parameter definition for a collection element
 * - WidgetData: A `<data>` block — the rows a widget takes at run time (schema 0.7)
 * - WidgetDataField: One `<field>` of a `<data>` row
 * - WidgetBuffer: A `<buffer>` — bytes the framework owns for each instance (schema 0.7)
 * - ClassVariant: A second class a framework element compiles to
 * - VariantCondition: A `<variant>` — what makes an instance need that class
 * - BufferFactor: One factor of a `<buffer>`'s `bytes`, understood
 * - bufferFactorsOf(): Split and resolve a `bytes` against its widget's props
 * - PropCondition, propConditionOf(), conditionHolds(): `name=value`, read and judged
 * - exactImageProp(): The prop naming the image an element's box must match
 * - isNumberProp():   Whether a prop's value is a whole number
 * - propBoundsOf():   A number prop's `min` / `max` as numbers
 * - propBoundsText(): Those bounds in prose, for a message
 * - DATA_FIELD_TYPES: The types a `<field>` may declare
 * - DataCount: A `capacity`, `repeat` or `max_len`, understood
 * - dataCountOf(): Resolve one against its widget's props
 */

import type { AttributeLocation, SourceLocation } from './source-location.js';
import type { View } from './screen.js';
import { TIME_MAX } from './globals.js';

/**
 * Root `<widget>` descriptor model for built-in and custom C++-backed widgets (§6.4, §13.1).
 */
export interface WidgetManifest {
  /** Widget class tag name (e.g. "u8g2gl_label", "wd_service_list"). */
  readonly name: string;
  /**
   * C++ base class extended by this widget (e.g. "u8g2gl_obj"), exactly as
   * declared — the parser supplies no default (PR-04 WO2). Absent on three
   * kinds of manifest: the root class manifest `u8g2gl_obj`; a drawing
   * element (`draw=` props only), which has no class ([D-18]) and for which
   * declaring one is an error; and a composite (carrying a `view`), which the
   * registry gives `u8g2gl_obj` as its base. Any other manifest with `setter=`
   * props requires it — see `validate-schema.ts` (PR-04 WO3).
   */
  readonly extends?: string;
  /**
   * Where `extends` was written, present exactly when `extends` is, so a
   * diagnostic about the base reports at the attribute rather than the tag.
   */
  readonly extendsLoc?: AttributeLocation;
  /** Public API manifest defining accepted properties, bindings, and elements. */
  readonly api: ApiBlock;
  /**
   * Template subtree instantiated when this manifest is a composite (§6.4,
   * [D-18]). Present if and only if the element is a composite — a plain
   * C++-backed widget with no `<view>` leaves this undefined. This is the
   * field that used to live on the separate, now-removed `Component` type;
   * folding it in here is what makes a composite "just a `WidgetManifest`
   * with a `<view>`" rather than a second concept.
   */
  readonly view?: View;
  /** Source location where the widget manifest was declared. */
  readonly loc?: SourceLocation;
}

/**
 * A class derived from a framework element's own, which an instance compiles to
 * when it needs what the class adds ([D-19]). Its header sits beside the
 * manifest, as every framework class's does ([D-23]). Each `<variant>` of the
 * manifest is one condition; those naming one class are gathered here.
 */
export interface ClassVariant {
  /** The C++ class, e.g. `u8g2gl_scroll_label`. */
  readonly className: string;
  /** Everything an instance may ask of it; an instance needs a class that has all it asks. */
  readonly conditions: readonly VariantCondition[];
}

/** One `<variant>`: a prop that asks for the class, and what it then may set. */
export interface VariantCondition {
  /** The prop that asks, e.g. `long_mode`: an enum when `values` names some. */
  readonly when: string;
  /** The values that do, e.g. `scroll`. Empty: every value but the default, as a button's `shadow`. */
  readonly values: readonly string[];
  /** The props whose setters come with it. */
  readonly props: readonly string[];
}

/**
 * Public API definition block inside a widget manifest (§13.1).
 */
export interface ApiBlock {
  /** Configurable widget properties and attributes. */
  readonly props: readonly PropDef[];
  /** Reactive subject binding slots. */
  readonly bindings: readonly BindDef[];
  /** Child collection elements (e.g. `<column>`, §9). */
  readonly elements: readonly ElementDef[];
  /**
   * The events the element fires (`<event>`, §6.5), each offered to its
   * C++ ancestors' `on_child_event()` hook. Inherited through `extends` like
   * props: an effective manifest lists its ancestors' first, then its own.
   * Documentation and the designer read it; nothing generated does (D-1 WO2b).
   *
   * Optional on the type so a hand-built `ApiBlock` need not spell an empty
   * list; the parser always sets it. Read it as `api.events ?? []`.
   */
  readonly events?: readonly EventDef[];
  /**
   * The rows the widget takes at run time through its own ingestion API
   * (`<data>`, schema 0.7, §9.2), in declaration order. Like `elements`, the
   * element's own list only: a `<data>` describes one class's access method and
   * is not inherited through `extends`.
   *
   * Optional on the type so a hand-built `ApiBlock` need not spell an empty
   * list; the parser always sets it. Read it as `api.data ?? []`.
   */
  readonly data?: readonly WidgetData[];
  /**
   * The bytes the framework owns for each instance (`<buffer>`, schema 0.7,
   * §9.7), in declaration order: the index `attach_buffer()` is keyed by. Like
   * `data`, the element's own list only, not inherited through `extends`.
   *
   * Optional on the type so a hand-built `ApiBlock` need not spell an empty
   * list; the parser always sets it. Read it as `api.buffers ?? []`.
   */
  readonly buffers?: readonly WidgetBuffer[];
  /**
   * The other classes the element compiles to (`<variant>`), each for some
   * values of one prop, so a design links only the code it uses. A framework
   * manifest's only: a project's is refused `<variant>` by the parser, so it is
   * no part of the schema. The element's own list, not inherited through
   * `extends`: an extending widget has a class of its own.
   * Read through `manifest/class-variant.ts`, never directly.
   */
  readonly variants?: readonly ClassVariant[];
  /**
   * The props that make up the element's range (`<range>`): one constant in
   * flash, set by one call. A framework manifest's only, as `<variant>` is, but
   * inherited through `extends`, because an extending widget has the setter too.
   */
  readonly range?: RangeDef;
  /**
   * The props that are settled in the design and make up one constant in flash
   * (`<constant>`), set by one call. A framework manifest's only, and inherited
   * through `extends`, both as `range` is.
   */
  readonly constant?: ConstantDef;
  /**
   * What makes the element a choice between several things (`<choice>`): the
   * prop whose value may be an enum subject's name, and where its options come
   * from. A framework manifest's only, and inherited through `extends`, both as
   * `range` is.
   */
  readonly choice?: ChoiceDef;
  /**
   * The schema version that added the element, e.g. "1.1", as PropDef's `since`
   * is for one prop. Absent for an element schema 1.0 has. A framework
   * manifest's only, and the element's own: read it along the `extends` chain.
   */
  readonly since?: string;
  /**
   * The element's display name in the designer's Palette, e.g. "Label"
   * (schema 0.5). Trimmed as parsed; at most 32 characters.
   *
   * None of the three palette fields is inherited through `extends`: they
   * describe the element that declares them, and a project widget extending
   * `u8g2gl_obj` is not an "Object". The manifest registry keeps the
   * element's own `api`, so an effective manifest carries only what its own
   * file wrote. None reaches generated code.
   */
  readonly label?: string;
  /**
   * The heading the Palette files the element under within its group, e.g.
   * "Text" (schema 0.5). Trimmed; at most 24 characters; compared exactly,
   * case included, so "Text" and "text" are two headings.
   */
  readonly category?: string;
  /** One line describing the element in the Palette (schema 0.5). Trimmed; at most 120 characters. */
  readonly description?: string;
  /**
   * Where each palette field was written, for those that were, so a refused
   * value is reported at the attribute rather than at `<api>`.
   */
  readonly metadataLocs?: PaletteMetadataLocations;
  /**
   * The icon the Palette draws for the element, e.g. "train-front" (schema
   * 0.6): a name, or an alias, from the vendored Lucide set
   * (`data/icons.json`). Trimmed as parsed; the schema pass holds it to
   * lowercase kebab-case, at most 48 characters, and a name the set has.
   *
   * Like the palette fields above it is not inherited through `extends`,
   * and it reaches no generated code. It is kept apart from them because its
   * rule is different: it names something that must exist, where they are
   * free text.
   */
  readonly icon?: string;
  /**
   * The size, in pixels, the designer gives the element when it is dropped on
   * the canvas: big enough to recognise and use (`start_width="40"`). Framework
   * manifests only, as `since` is; a project widget starts at its content's
   * size. Each is absent when the element has none of its own, and `startHeight`
   * wins over the height of the element's font. Neither is inherited through `extends`, and
   * neither reaches generated code.
   */
  readonly startWidth?: number;
  readonly startHeight?: number;
  /** Where `icon` was written, present exactly when `icon` is. */
  readonly iconLoc?: AttributeLocation;
  /**
   * The properties the element takes but does nothing with, most often
   * inherited ones (`unused="padding,bitmap_mode"` on a label). One written on
   * an instance is `U8G2GL_INERT_ATTRIBUTE`, a warning, and the designer does
   * not offer it. The element's own list, not inherited through `extends`: an
   * extending widget's own drawing may use what its parent ignores.
   */
  readonly unused?: readonly string[];
  /** Where `unused` was written, present exactly when `unused` is. */
  readonly unusedLoc?: AttributeLocation;
  /** Source location where the API block was declared. */
  readonly loc?: SourceLocation;
}

/** The three palette metadata attributes an `<api>` may carry (schema 0.5). */
export type PaletteMetadataKey = 'label' | 'category' | 'description';

/**
 * The palette metadata attribute names, as one list so the parser that reads
 * them and the schema pass that checks them cannot disagree on which exist.
 */
export const PALETTE_METADATA_KEYS: readonly PaletteMetadataKey[] = ['label', 'category', 'description'];

/** The written locations of an `<api>`'s palette metadata, by attribute name. */
export type PaletteMetadataLocations = { readonly [K in PaletteMetadataKey]?: AttributeLocation };

/**
 * Supported widget property types from design_spec §13.2.
 */
export type PropType =
  | 'int'
  | 'time'
  | 'bool'
  | 'string'
  | 'enum'
  | 'font'
  | 'image'
  /** Names of images of one size, with a bar between them (`splitImages()`). A framework manifest's only. */
  | 'images'
  | 'subject'
  | 'style'
  | 'color'
  | 'points';

/**
 * Widget property definition mapping an XML attribute to its emission target (§13.1).
 *
 * Exactly one of `setter` and `draw` applies to a given property ([D-18]):
 * `setter` names a method on the element's own class; `draw` names a free
 * `u8g2gl_draw_*` function for a drawing element that has no class at all
 * (§6.2). A manifest that specifies neither defaults to `set_<name>`, so
 * both fields are optional on the type even though every real property
 * resolves to one of them.
 */
export interface PropDef {
  /** Attribute name used in XML. */
  readonly name: string;
  /** Data type of the property. */
  readonly type: PropType;
  /**
   * C++ setter method name called during initialization (e.g. "set_font").
   * Mutually exclusive with `draw` — see design_spec §13.1.
   */
  readonly setter?: string;
  /**
   * Free function name handling this property via a direct draw call rather
   * than a class setter (e.g. "u8g2gl_draw_box", §6.2). Mutually exclusive
   * with `setter` — design_spec §13.1, [D-18].
   */
  readonly draw?: string;
  /** Optional default value when the attribute is omitted. */
  readonly default?: string;
  /** If true, the attribute is mandatory on every instance. */
  readonly required?: boolean;
  /** Enumerator macro pattern for enum types (e.g. "U8G2GL_ALIGN_{VALUE^^}"). */
  readonly emit?: string;
  /** Comma-separated list of valid values for 'enum' type. */
  readonly values?: string;
  /** Human-readable explanation of the property's role or RAM cost. */
  readonly help?: string;
  /**
   * An `int` prop's inclusive bounds, as written (`min="1" max="255"`): every
   * instance's resolved value, and the default, must fall within them, or it
   * is `U8G2GL_OUT_OF_BOUNDS`. Either may be written alone.
   */
  readonly min?: string;
  /** @see min */
  readonly max?: string;
  /**
   * On a `font` prop: the element lays text out in columns, so the font
   * should be fixed-width (`fixed_width="true"`). An instance given a U8G2
   * built-in whose characters differ in width is
   * `U8G2GL_PROPORTIONAL_FONT`, a warning.
   */
  readonly fixedWidth?: boolean;
  /**
   * On an `image` prop: the element draws the image over its whole box
   * (`exact_size="true"`), so its width and height must be the image's, and
   * neither may be bound: `U8G2GL_IMAGE_SIZE_MISMATCH`. Left out by an element
   * that places an image within its box itself.
   */
  readonly exactSize?: boolean;
  /**
   * Another prop of the element that cannot be written beside this one
   * (`excludes="glyphs"`), because only one of the two could be drawn. Both
   * written is `U8G2GL_OVERCONSTRAINED`. Declared on one of the pair.
   */
  readonly excludes?: string;
  /**
   * On a drawing element's `color` prop: when its draw function draws a pixel
   * more than once, so that inverting it needs `u8g2gl_invert_scope`. `always`;
   * the name of a prop, when that prop is on or above 0; or a prop's name after
   * `!`, when it is off. Absent, it never does. A framework manifest's only.
   */
  readonly overlaps?: string;
  /**
   * The schema version that added the prop, e.g. "1.1". A project on an older
   * one that writes it is `U8G2GL_NEWER_SCHEMA_REQUIRED`. Absent for a prop
   * schema 1.0 has. A framework manifest's only.
   */
  readonly since?: string;
  /**
   * On an enum prop: the values a later schema version added, each with that
   * version (`values_since="wrap:1.1"`), held to the project as `since` is. A
   * framework manifest's only.
   */
  readonly valuesSince?: Readonly<Record<string, string>>;
  /**
   * On a string prop: the other prop, and its value, under which the text may
   * have more than one line (`multiline="long_mode:wrap"`), so the designer's
   * field takes line breaks. A framework manifest's only.
   */
  readonly multiline?: { readonly when: string; readonly value: string };
  /**
   * On a string prop: the value is a format with one `%d`, for the element's
   * own number, and this names the prop that says how many digits follow its
   * point (`number_format="decimals"`). A framework manifest's only.
   */
  readonly numberFormat?: string;
  /**
   * The prop does something only while another has a value
   * (`used_when="type=bar"`, a {@link PropCondition}). Written otherwise it is
   * `U8G2GL_INERT_ATTRIBUTE`, a warning, and the designer does not offer it. A
   * framework manifest's only.
   */
  readonly usedWhen?: string;
  /**
   * On a bool prop: `true` needs this other prop to have a value, its own or a
   * style's (`needs="font"`), or it is `U8G2GL_MISSING_REQUIRED`. A framework
   * manifest's only.
   */
  readonly needs?: string;
  /**
   * On a string prop: its characters are drawn in the font this other prop
   * names, and not in the element's `font` (`drawn_in="icon_font"`). The two
   * are written together: the first alone is `U8G2GL_MISSING_REQUIRED`, and the
   * font alone `U8G2GL_INERT_ATTRIBUTE`. A framework manifest's only.
   */
  readonly drawnIn?: string;
  /** Source location where this property was declared. */
  readonly loc?: SourceLocation;
}

/**
 * How an element chooses one of several things (`<choice>`). Its value is an
 * int, bound to an int subject; when that is an enum subject, the value may be
 * written as one of the enum's names.
 */
export interface ChoiceDef {
  /** The prop with the value: the one it stands for, or starts at. */
  readonly value: string;
  /** The binding that writes the choice back. */
  readonly bind: string;
  /**
   * The prop with the options, with a bar between them (choice-options.ts); the
   * value is then the position of one. Absent for an element that is itself one
   * of the choices. Left out on an element bound to an enum subject, its
   * options are the enum's names.
   */
  readonly options?: string;
  /** The prop that reserves rows for the sketch to fill, instead of options. */
  readonly rows?: string;
  /**
   * The props that may hold an icon for each option, of which one is written:
   * an `images` prop's names, or a string prop's characters.
   */
  readonly icons?: readonly string[];
}

/**
 * A range of whole numbers an element moves in (`<range>`): which props hold
 * its ends and its step. They share one setter, which takes the constant
 * `u8g2gl_range_of<min, max, step>::value`, so equal ranges are one constant.
 */
export interface RangeDef {
  /** The setter, e.g. `set_range`, which each of the props names too. */
  readonly setter: string;
  /** The prop with the lowest value. */
  readonly min: string;
  /** The prop with the highest value. */
  readonly max: string;
  /** The prop with the step, for an element that is adjusted. */
  readonly step?: string;
  /** The prop that says where in the range the element starts. */
  readonly value?: string;
}

/**
 * Settings that do not change while the sketch runs (`<constant>`), kept in
 * flash as one struct and not in the object. They share one setter, which takes
 * the constant `<type>_of<draw, …>::value`, so equal ones are one constant.
 */
export interface ConstantDef {
  /** The setter, e.g. `set_dial`, which each of the props names too. */
  readonly setter: string;
  /** The C++ struct, e.g. `u8g2gl_dial`. */
  readonly type: string;
  /**
   * The enum prop whose value is spelled as the function that draws it, the
   * struct's `draw`. The object draws nothing without one, and naming it in the
   * constant is what links it, so the call is made even when nothing is written.
   */
  readonly draw: string;
  /** The other props, in the template's order. Each is the member it is named for. */
  readonly props: readonly string[];
}

/**
 * Binding slot definition for connecting reactive subjects to widget state (§13.1).
 */
export interface BindDef {
  /** Attribute name used in XML (e.g. "bind_text", "bind_value"). */
  readonly name: string;
  /** Accepted subject type (e.g. "string", "int", "bool", "time"). */
  readonly type: string;
  /**
   * C++ method name registering the binding (e.g. "bind_text"). For a binding
   * declared with `prop=`, it is the binding's own name: the generated base
   * of a layout + C++ widget declares a method of that name (§6.5, §13.1).
   */
  readonly setter: string;
  /**
   * The `<prop>` of the same widget a layout + C++ widget's binding feeds
   * (`<bind name="bind_rssi" type="int" prop="rssi"/>`, §13.1). The generator
   * then writes the bind method and its observer into the widget's generated
   * base, and the observer calls the prop's `setter`; the class declares
   * neither. Absent for a binding whose method is written by hand (`setter=`).
   */
  readonly prop?: string;
  /**
   * On a series binding: while this {@link PropCondition} holds, each place in
   * the series needs a column of pixels of its own
   * (`column_each="type=bar"`). A framework manifest's only.
   */
  readonly columnEach?: string;
  /** Optional format string setter method name (e.g. "bind_text_fmt"). */
  readonly fmt?: string;
  /**
   * What the binding does, for an author: "the text shown", "moves the
   * element horizontally" (D-1 WO2b). The element reference and the designer
   * show it; nothing generated reads it.
   */
  readonly help?: string;
  /** Source location where this binding definition was declared. */
  readonly loc?: SourceLocation;
  /**
   * Where each of `name`, `type` and `setter` was written, for those that
   * were. A refused `<bind>` reports at the attribute at fault; one that is
   * absent (a defaulted `setter`, a missing `type`) falls back to `loc`.
   */
  readonly attributeLocs?: BindAttributeLocations;
}

/**
 * An event the element fires (`<event name help>`, §6.5): one of the
 * runtime's `u8g2gl_trigger_t` values, spelled lowercase without its prefix
 * (`scroll_cycle` for `U8G2GL_TRIGGER_SCROLL_CYCLE`). The manifest says which
 * the element's C++ offers to its ancestors' `on_child_event()`; a custom
 * element declares the ones its own C++ offers.
 */
export interface EventDef {
  /** The event's name, e.g. "scroll_cycle". */
  readonly name: string;
  /** When it fires, for an author. */
  readonly help?: string;
  /** Source location where the event was declared. */
  readonly loc?: SourceLocation;
  /** Where `name` was written, for a refused name. */
  readonly nameLoc?: AttributeLocation;
}

/** The written locations of a `<bind>`'s attributes, by attribute name. */
export interface BindAttributeLocations {
  readonly name?: AttributeLocation;
  readonly type?: AttributeLocation;
  readonly setter?: AttributeLocation;
  readonly prop?: AttributeLocation;
}

/**
 * Child element definition for declared-capacity collection widgets (§9, §13.1).
 */
export interface ElementDef {
  /** Child element XML tag name (e.g. "column"). */
  readonly name: string;
  /** Access method pattern for appending items (e.g. "add"). */
  readonly access: string;
  /** Ordered list of arguments accepted by this element. */
  readonly args: readonly ElementArgDef[];
  /** Optional documentation string. */
  readonly help?: string;
  /** Source location where this element was declared. */
  readonly loc?: SourceLocation;
}

/**
 * Argument definition for a collection child element.
 */
export interface ElementArgDef {
  /** Argument attribute name. */
  readonly name: string;
  /** Data type of the argument. */
  readonly type: PropType;
  /** Maximum character capacity for string arguments. */
  readonly maxLen?: number;
  /** An `enum` argument's values, comma-separated, as a `<prop>`'s `values` is. */
  readonly values?: string;
  /**
   * An `enum` argument's enumerator pattern, as a `<prop>`'s `emit` is (e.g.
   * "U8G2GL_ALIGN_{VALUE^^}"), so a static child's argument is spelled exactly
   * as the same value set through a setter would be.
   */
  readonly emit?: string;
  /** Plain-words description for the designer. */
  readonly help?: string;
  /** Source location where this argument was declared. */
  readonly loc?: SourceLocation;
}

/**
 * The types a `<field>` may declare: the `PropType`s a row's value is written
 * as, the four a live feed carries. `font`, `image`, `subject` and `style`
 * name something the project declares, which a row of data cannot carry, and
 * `color` is a drawing mode rather than data, so the validator refuses them by
 * name rather than as unknown.
 */
export const DATA_FIELD_TYPES: readonly PropType[] = ['int', 'bool', 'string', 'enum'];

/**
 * A `<data>` block (schema 0.7, design_spec §6.5, §9.2): the shape of the rows a
 * collection widget takes at run time, declared beside the props that size it.
 *
 * It describes the widget's own hand-written ingestion API — `begin()`, the
 * `access` method once per row, `commit()` — which §9.2 fixes, so `begin` and
 * `commit` are not declared. Nothing here reaches firmware: the editor target
 * fills a widget by name from it, and the designer shows its rows as a typed
 * grid.
 *
 * `capacity` is kept as written, so the validator can say what is wrong with
 * it; {@link dataCountOf} reads it.
 */
export interface WidgetData {
  /** The data name, e.g. "carriages". Unique within the widget. */
  readonly name: string;
  /** The method called once per row, e.g. "add_carriage". A C++ identifier. */
  readonly access: string;
  /**
   * How many rows fit: an int literal, or the name of an int `<prop>` of the
   * same widget (`max_carriages`), so the capacity is the one the instance
   * declares. Absent means the widget states none, and only the access method's
   * own refusal limits the rows.
   */
  readonly capacity?: string;
  /** Plain-words description for the designer. */
  readonly help?: string;
  /** The row's fields, in the access method's parameter order. */
  readonly fields: readonly WidgetDataField[];
  /** Where `<data>` was written. */
  readonly loc?: SourceLocation;
  /** Where each attribute was written, for those that were, by attribute name. */
  readonly attributeLocs?: Readonly<Record<string, AttributeLocation>>;
}

/**
 * One `<field>` of a `<data>` row: one argument of the access method.
 *
 * The bounds are kept as written, as `WidgetData.capacity` is; the validator
 * holds them to their rules.
 */
export interface WidgetDataField {
  /** The field name, e.g. "loading_pct". Unique within its `<data>`. */
  readonly name: string;
  /** The value's type, one of {@link DATA_FIELD_TYPES}, as written. */
  readonly type: PropType;
  /** An `int` field's least value, as written. */
  readonly min?: string;
  /** An `int` field's greatest value, as written. */
  readonly max?: string;
  /** An `enum` field's values, comma-separated, as a `<prop>`'s `values` is. */
  readonly values?: string;
  /**
   * A `string` field's capacity in characters: an int literal or an int
   * `<prop>`'s name, as `capacity` is.
   */
  readonly maxLen?: string;
  /**
   * How many times the field repeats in one row: an int literal or an int
   * `<prop>`'s name. A repeated field is passed to the access method as an
   * array and its count (`add_row(const char* const* cells, size_t n)`).
   */
  readonly repeat?: string;
  /** Plain-words description for the designer. */
  readonly help?: string;
  /** Where `<field>` was written. */
  readonly loc?: SourceLocation;
  /** Where each attribute was written, for those that were, by attribute name. */
  readonly attributeLocs?: Readonly<Record<string, AttributeLocation>>;
}

/**
 * A `capacity`, `repeat` or `max_len`, understood: a literal, or a prop whose
 * value it takes (with that prop's default, if it declares one).
 */
export type DataCount =
  | { readonly kind: 'literal'; readonly value: number }
  | { readonly kind: 'prop'; readonly prop: PropDef; readonly value?: number };

/**
 * @brief Resolves a `capacity`, `repeat` or `max_len` against its widget's props.
 *
 * A non-negative int literal is itself. Anything else must name an `int`
 * `<prop>` the widget declares; its default, when an int literal, is the value
 * an instance that does not set it gets.
 *
 * @param text  The attribute as written.
 * @param props The widget's effective props.
 * @return The count, or undefined when the text is neither — the validator's
 *         `U8G2GL_INVALID_DATA_DECLARATION`.
 */
export function dataCountOf(text: string, props: readonly PropDef[]): DataCount | undefined {
  const trimmed = text.trim();
  if (/^\d+$/.test(trimmed)) {
    return { kind: 'literal', value: Number(trimmed) };
  }
  const prop = props.find((candidate) => candidate.name === trimmed);
  if (prop === undefined || prop.type !== 'int') {
    return undefined;
  }
  const fallback = prop.default?.trim();
  return fallback !== undefined && /^\d+$/.test(fallback)
    ? { kind: 'prop', prop, value: Number(fallback) }
    : { kind: 'prop', prop };
}

/**
 * A `<buffer>` (schema 0.7, design_spec §9.7): a block of bytes the framework
 * allocates for each instance and hands to the widget's class through
 * `u8g2gl_obj::attach_buffer()`, sized from that instance's own props. It is
 * how a widget gets working memory whose size its XML declares — a console's
 * character grid — with no heap and an honest §18 figure.
 *
 * `bytes` is kept as written, so the validator can say what is wrong with it;
 * {@link bufferFactorsOf} reads it.
 */
export interface WidgetBuffer {
  /** The buffer name, e.g. "cells". Unique within the widget. */
  readonly name: string;
  /**
   * Its size: one or more `*`-separated factors, each a non-negative int
   * literal or the name of an int `<prop>` of the same widget
   * (`columns*rows`). Empty when the manifest does not write it. A framework
   * manifest may also name a bool prop, which is 1 or 0, or a series binding,
   * which is how many readings the series it is given holds.
   */
  readonly bytes: string;
  /** Plain-words description, for the element reference. */
  readonly help?: string;
  /** Where `<buffer>` was written. */
  readonly loc?: SourceLocation;
  /** Where each attribute was written, for those that were, by attribute name. */
  readonly attributeLocs?: Readonly<Record<string, AttributeLocation>>;
}

/**
 * One factor of a `<buffer>`'s `bytes`: a literal, or a prop as a
 * {@link DataCount} names one. In a framework manifest also a bool prop
 * (`switch`: 1 or 0, `value` being the default's), or a series binding
 * (`series`: the length of the series the instance binds, 0 when it binds none).
 */
export type BufferFactor = (
  | DataCount
  | { readonly kind: 'switch'; readonly prop: PropDef; readonly value: number }
  | { readonly kind: 'series'; readonly binding: BindDef; readonly value: 0 }
) & { readonly text: string };

/**
 * @brief Splits a `<buffer>`'s `bytes` into its factors and resolves each
 *        against the widget's props, as {@link dataCountOf} resolves a count.
 *
 * @param bytes    The attribute as written, e.g. "columns*rows".
 * @param props    The widget's own props.
 * @param bindings Its own bindings, where a bool prop and a series binding may
 *                 be factors. Left out, neither may.
 * @return Every factor, in order, or the first factor's text that is none of
 *         those (`''` for an empty factor, as in `columns**rows`).
 */
export function bufferFactorsOf(
  bytes: string,
  props: readonly PropDef[],
  bindings?: readonly BindDef[],
): { readonly factors: readonly BufferFactor[] } | { readonly bad: string } {
  const factors: BufferFactor[] = [];
  for (const part of bytes.split('*')) {
    const text = part.trim();
    const count = text === '' ? undefined : (dataCountOf(text, props) ?? frameworkFactor(text, props, bindings));
    if (count === undefined) {
      return { bad: text };
    }
    factors.push({ ...count, text });
  }
  return { factors };
}

// frameworkFactor
// A factor only a framework manifest may write: a bool prop or a series binding.
//   text     — the factor
//   props    — the widget's own props
//   bindings — its own bindings; undefined for a project's widget
function frameworkFactor(text: string, props: readonly PropDef[], bindings: readonly BindDef[] | undefined) {
  if (bindings === undefined) return undefined;
  const prop = props.find((candidate) => candidate.name === text && candidate.type === 'bool');
  if (prop !== undefined) return { kind: 'switch' as const, prop, value: prop.default === 'true' ? 1 : 0 };
  const binding = bindings.find((candidate) => candidate.name === text && candidate.type === 'series');
  return binding === undefined ? undefined : { kind: 'series' as const, binding, value: 0 as const };
}

/** `name=value`: a prop of the element, and the value it must have. */
export interface PropCondition {
  readonly prop: string;
  readonly value: string;
}

/**
 * @brief Reads a condition such as `type=bar`.
 * @return Undefined when it is not one.
 */
export function propConditionOf(text: string): PropCondition | undefined {
  const match = /^(\w+)=(\w+)$/.exec(text.trim());
  return match === null ? undefined : { prop: match[1]!, value: match[2]! };
}

/**
 * @brief Whether an element meets a condition its manifest states.
 *
 * @param condition As the manifest writes it, e.g. `type=bar`.
 * @param written   The element's value for an attribute, or undefined.
 * @param props     Its props, for the default of one left out.
 * @return False only when it is known not to: a `$prop` or a `#constant` may
 *         turn out to be any value.
 */
export function conditionHolds(
  condition: string,
  written: (attribute: string) => unknown,
  props: readonly Pick<PropDef, 'name' | 'default'>[],
): boolean {
  const wanted = propConditionOf(condition);
  if (wanted === undefined) return true;
  const value = written(wanted.prop) ?? props.find((prop) => prop.name === wanted.prop)?.default;
  return value === undefined || String(value) === wanted.value || /^[$#]/.test(String(value));
}

/**
 * @brief Whether a prop's value is a whole number: an `int`, or a `time`, which
 *        is Unix seconds and so reaches past `int32_t`.
 */
export function isNumberProp(prop: Pick<PropDef, 'type'>): boolean {
  return prop.type === 'int' || prop.type === 'time';
}

/**
 * @brief A number prop's bounds, each absent when not written or not an
 *        integer literal (Pass 1 refuses the latter). A `time` has its type's.
 * @param prop The prop.
 * @return Its inclusive lower and upper bounds.
 */
export function propBoundsOf(prop: Pick<PropDef, 'type' | 'min' | 'max'>): { readonly min?: number; readonly max?: number } {
  if (prop.type === 'time') return { min: 0, max: TIME_MAX };
  const read = (text: string | undefined): number | undefined =>
    text !== undefined && /^-?\d+$/.test(text.trim()) ? Number(text.trim()) : undefined;
  const min = read(prop.min);
  const max = read(prop.max);
  return { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
}

/**
 * @brief A number prop's bounds in prose: "1 to 255", "at least 1", "at most 9".
 * @param prop A prop with `min`, `max` or both.
 * @return The text.
 */
export function propBoundsText(prop: Pick<PropDef, 'type' | 'min' | 'max'>): string {
  const { min, max } = propBoundsOf(prop);
  if (min !== undefined && max !== undefined) return `${min} to ${max}`;
  return min !== undefined ? `at least ${min}` : `at most ${max}`;
}

/**
 * @brief The prop naming the image an element's box must match (`exact_size`),
 *        if it has one.
 */
export function exactImageProp(props: readonly PropDef[]): PropDef | undefined {
  return props.find((prop) => prop.type === 'image' && prop.exactSize === true);
}
