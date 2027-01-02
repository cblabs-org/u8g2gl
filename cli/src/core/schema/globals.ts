/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/globals.ts
 * Purpose: Defines the document model for globals.xml (§5.3). Globals encompass
 *          reusable layout constants (§7.2), reactive data subjects (§8),
 *          monochrome styling descriptors (§10), font declarations (§14.1),
 *          and monochrome image assets (§14.2).
 * Description: Immutable interfaces and union types covering global declarations,
 *              supporting static memory calculation and cross-reference validation.
 *
 * Exports:
 * - Globals: Container for all declarations in globals.xml
 * - ConstDecl: Named compile-time constant integer or string
 * - SubjectType: Subject data type ('int' | 'string' | 'bool' | 'time' | 'series')
 * - SeriesReading, SeriesReadingType, SERIES_READINGS, SERIES_READING_TYPES: What a series may store, the one table
 * - SERIES_MIN_LENGTH, SERIES_MAX_LENGTH: How many readings it may hold
 * - seriesStorage(): How a series stores its readings, and how many
 * - SubjectDecl: Reactive observable subject declaration
 * - SubjectAttributeLocations: Where an enum subject's `values` and `value` were written
 * - TIME_MAX: The latest time a `<time>` subject or a `time` prop holds
 * - utf8ByteLength(): A text's length as `max_len` counts it
 * - isEnumSubject(): Whether a subject is an enum subject (an `<enum>`, §8.1)
 * - enumValueIndex(): A value name's index in an enum subject, if it has the name
 * - enumInitialIndex(): The index an enum subject boots with
 * - COLOR_VALUES, DrawColor: §10's draw colours, the one list, and the type derived from it
 * - TEXT_ALIGN_VALUES, TextAlign: §10's alignments, the list and the type derived from it
 * - TEXT_VALIGN_VALUES, TextValign: §10's vertical alignments, likewise
 * - FONT_MODE_VALUES, FontMode: §10's font background modes, the list and its type
 * - BITMAP_MODE_VALUES, BitmapMode: §10's bitmap background modes, the list and its type
 * - StyleDecl: Named style properties definition
 * - StylePropertyKey, StyleProperty, STYLE_PROPERTIES: §10's style properties, the one list
 * - STYLE_ATTRIBUTES: The canonical attributes, derived from STYLE_PROPERTIES
 * - isStyleAttribute(): Whether a `style_<name>` override names one of them (§10)
 * - styleProperties(): A style's declared properties by attribute, in applied order
 * - FontDecl: Discriminated union of font definitions (BDF or U8G2 built-in)
 * - BdfFontDecl: Custom BDF font definition with optional glyph range
 * - BuiltinFontDecl: Direct U8G2 C font identifier definition
 * - ImageDecl: Discriminated union of image asset declarations (XBM or auto-converted)
 * - XbmImageDecl: Native XBM 1-bit monochrome bitmap asset
 * - ConvertImageDecl: Image converted at build-time with threshold or dither
 */

import type { AttributeLocation, SourceLocation } from './source-location.js';

/**
 * Top-level container representing parsed contents of `globals.xml`.
 */
export interface Globals {
  /** Compile-time layout and text constants (§7.2). */
  readonly consts: readonly ConstDecl[];
  /** Reactive observable subjects (§8). */
  readonly subjects: readonly SubjectDecl[];
  /** Shared style definitions (§10). */
  readonly styles: readonly StyleDecl[];
  /** Font definitions (BDF and built-in U8G2 fonts, §14.1). */
  readonly fonts: readonly FontDecl[];
  /** Image asset declarations (XBM and converted graphics, §14.2). */
  readonly images: readonly ImageDecl[];
  /** Source location where the globals root element was declared. */
  readonly loc?: SourceLocation;
}

/**
 * Compile-time constant integer or string declaration (§7.2).
 * Resolved at build time; used in layout arithmetic and text templates.
 */
export interface ConstDecl {
  /** Constant name referenced via `#name`. */
  readonly name: string;
  /** Primitive constant type. */
  readonly type: 'int' | 'string';
  /** Literal string representation of the constant value. */
  readonly value: string;
  /** Source location where the constant was declared. */
  readonly loc?: SourceLocation;
}

/**
 * @brief A text's length as `max_len` counts it: UTF-8 bytes, because the
 *        runtime copies bytes into a buffer of `max_len + 1` (§8.2).
 *
 * @param text The text.
 * @return Its bytes, without a terminator.
 */
export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Primitive scalar data type supported by reactive subjects (§8.1).
 */
export type SubjectType = 'int' | 'string' | 'bool' | 'time' | 'series';

/** What one of a series's reading types holds, and what it costs. */
export interface SeriesReading {
  /** RAM for each reading. */
  readonly bytes: number;
  /** The C++ type of the array `ui_set_<name>()` takes. */
  readonly cppType: string;
  /** The lowest reading it stores. */
  readonly min: number;
  /** The highest. */
  readonly max: number;
  /** Whether it can hold a missing one: the runtime keeps a signed type's lowest value for that. */
  readonly canMiss: boolean;
}

/** How a series may store each reading (§8.1), as `type` spells it. */
export type SeriesReadingType = 'int8' | 'uint8' | 'int16' | 'int32';

/** Each reading type, in the order a form offers them. Matches u8g2gl_series.h. */
export const SERIES_READINGS: Readonly<Record<SeriesReadingType, SeriesReading>> = {
  int8: { bytes: 1, cppType: 'int8_t', min: -127, max: 127, canMiss: true },
  uint8: { bytes: 1, cppType: 'uint8_t', min: 0, max: 255, canMiss: false },
  int16: { bytes: 2, cppType: 'int16_t', min: -32767, max: 32767, canMiss: true },
  int32: { bytes: 4, cppType: 'int32_t', min: -2147483647, max: 2147483647, canMiss: true },
};

/** The reading types' names, for an attribute's values. */
export const SERIES_READING_TYPES = Object.keys(SERIES_READINGS) as readonly SeriesReadingType[];

/** The shortest a series may be: one reading is an int subject. */
export const SERIES_MIN_LENGTH = 2;

/** The longest: the runtime's `U8G2GL_SERIES_MAX_LENGTH`. */
export const SERIES_MAX_LENGTH = 16383;

/**
 * @brief How a series stores its readings, and how many.
 * @param subject Any subject.
 * @return Undefined for one that is not a series, or whose type or length is
 *         missing or wrong, which Pass 1 reports.
 */
export function seriesStorage(subject: SubjectDecl): (SeriesReading & { readonly length: number }) | undefined {
  if (subject.type !== 'series' || subject.length === undefined) return undefined;
  const reading = SERIES_READING_TYPES.find((type) => type === subject.readingType);
  return reading === undefined ? undefined : { ...SERIES_READINGS[reading], length: subject.length };
}

/** The latest time, in Unix seconds, that a `<time>` subject or a `time` prop holds: `uint32_t`'s largest. */
export const TIME_MAX = 4294967295;

/**
 * Reactive data subject declaration (§8).
 * Subjects hold framework-allocated static storage and notify bound observers when modified.
 */
export interface SubjectDecl {
  /** Subject identifier referenced by widgets and bound setters. */
  readonly name: string;
  /** Data type of the subject value. */
  readonly type: SubjectType;
  /** Optional initial default value. */
  readonly default?: string;
  /**
   * Maximum bytes of UTF-8 text for 'string' subjects (excluding null terminator):
   * compare with {@link utf8ByteLength}.
   * Per §8.2, framework allocates `maxLen + 1` bytes of static storage.
   */
  readonly maxLen?: number;
  /**
   * An enum subject's values, in declaration order, as written (§8.1):
   * `<enum name="weather" values="none,clear,rain" value="none"/>`. Present
   * exactly for an `<enum>`, whose `type` is `int`: at run time it is an int
   * subject holding the index of its value, so everything an int subject binds
   * to, it binds to, and it costs what an int subject costs. Its `default` is
   * the value's *name* as written; {@link enumInitialIndex} reads it.
   */
  readonly values?: readonly string[];
  /**
   * How a series stores each reading, as written (§8.1):
   * `<series name="outside" type="int16" length="96"/>`. A string and not
   * {@link SeriesReadingType}, so a wrong one reaches the validator. Present
   * only for a series; empty when it writes none, which the parser reports.
   */
  readonly readingType?: string;
  /** How many readings a series holds; absent when it writes none. */
  readonly length?: number;
  /** Where each attribute checked by its text was written, for those that were. */
  readonly attributeLocs?: SubjectAttributeLocations;
  /** Source location where the subject was declared. */
  readonly loc?: SourceLocation;
}

/** The written locations of an enum subject's `values` and `value`, and a series's `type` and `length`. */
export interface SubjectAttributeLocations {
  readonly type?: AttributeLocation;
  readonly length?: AttributeLocation;
  readonly values?: AttributeLocation;
  readonly value?: AttributeLocation;
}

/**
 * @brief Whether a subject is an enum subject (`<enum>`, §8.1).
 *
 * @param subject The declaration.
 */
export function isEnumSubject(subject: SubjectDecl): subject is SubjectDecl & { readonly values: readonly string[] } {
  return subject.values !== undefined;
}

/**
 * @brief A value name's index in an enum subject: what the int subject holds
 *        for it.
 *
 * @param subject The declaration.
 * @param name    A value's name, compared exactly.
 * @return The index, or undefined when the subject is no enum or has no such value.
 */
export function enumValueIndex(subject: SubjectDecl, name: string): number | undefined {
  const index = subject.values?.indexOf(name) ?? -1;
  return index < 0 ? undefined : index;
}

/**
 * @brief The index an enum subject boots with: its `value`'s, or the first
 *        value's (0) when it writes none.
 *
 * @param subject An enum subject.
 * @return The index, or undefined when `value` names no value (Pass 1's
 *         `U8G2GL_INVALID_ENUM_VALUE`).
 */
export function enumInitialIndex(subject: SubjectDecl): number | undefined {
  const written = subject.default?.trim();
  return written === undefined || written === '' ? 0 : enumValueIndex(subject, written);
}

/**
 * The monochrome draw colours (§10) — **the one list** of what a `draw_color`
 * style property or a `type="color"` prop accepts, in order:
 * - '0': Clear pixels (black on standard OLED)
 * - '1': Set pixels (white on standard OLED)
 * - 'xor': Invert underlying framebuffer pixels
 *
 * Pass 1 checks a written colour against it, and the generator spells each one
 * through `emit/value.ts`, whose enumerator table is keyed by {@link DrawColor}
 * so the compiler holds it to one enumerator per value. It lives here, beside
 * the type, because both layers read it: owned by either, the other would have
 * to import across the validator/generator boundary (PR-4R WO1).
 */
export const COLOR_VALUES = ['0', '1', 'xor'] as const;

/**
 * Monochrome pixel draw colour mode (§10), derived from {@link COLOR_VALUES} so
 * the type and the list cannot drift apart.
 */
export type DrawColor = (typeof COLOR_VALUES)[number];

/**
 * The text alignments (§10), in order, as `align` and `u8g2gl_obj`'s `align`
 * prop accept them. A list beside the type, as {@link COLOR_VALUES} is, so the
 * project-file vocabulary can offer them without restating them.
 */
export const TEXT_ALIGN_VALUES = ['left', 'center', 'right'] as const;

/** Text alignment options (§10), derived from {@link TEXT_ALIGN_VALUES}. */
export type TextAlign = (typeof TEXT_ALIGN_VALUES)[number];

/**
 * The vertical text alignments (§10), in order, as `valign` and `u8g2gl_obj`'s
 * `valign` prop accept them. `u8g2gl_label` and `u8g2gl_glyph` draw by
 * it, as only text-drawing elements draw by `align`.
 */
export const TEXT_VALIGN_VALUES = ['top', 'center', 'bottom'] as const;

/** Vertical text alignment options (§10), derived from {@link TEXT_VALIGN_VALUES}. */
export type TextValign = (typeof TEXT_VALIGN_VALUES)[number];

/**
 * The font background modes (§10), in order:
 * - 'solid': Overwrites background pixels with complementary colour
 * - 'transparent': Leaves underlying framebuffer pixels intact
 */
export const FONT_MODE_VALUES = ['solid', 'transparent'] as const;

/** Font background rendering mode (§10), derived from {@link FONT_MODE_VALUES}. */
export type FontMode = (typeof FONT_MODE_VALUES)[number];

/** The bitmap background modes (§10), in order. */
export const BITMAP_MODE_VALUES = ['solid', 'transparent'] as const;

/** Bitmap background rendering mode (§10), derived from {@link BITMAP_MODE_VALUES}. */
export type BitmapMode = (typeof BITMAP_MODE_VALUES)[number];

/**
 * Named style declaration for monochrome UI elements (§10).
 */
export interface StyleDecl {
  /** Unique style identifier referenced via `style="name"`. */
  readonly name: string;
  /** Font name declared in `<fonts>`. */
  readonly font?: string;
  /** Pixel draw mode. */
  readonly drawColor?: DrawColor;
  /** If true, inverts the element's bounding box region. */
  readonly invert?: boolean;
  /** Internal padding in pixels. */
  readonly padding?: number;
  /** Width in pixels of a frame on the element's box; 0 is none. */
  readonly border?: number;
  /** Corner radius in pixels; 2 × radius may not exceed the smaller of the element's width and height (§10). */
  readonly radius?: number;
  /** Text alignment within element width. */
  readonly align?: TextAlign;
  /** Vertical text alignment within element height; a label draws by it. */
  readonly valign?: TextValign;
  /** Font drawing mode. */
  readonly fontMode?: FontMode;
  /** Bitmap drawing mode. */
  readonly bitmapMode?: BitmapMode;
  /**
   * Every style property the `<style>` writes, **as written**, with where
   * it is: the text a value check needs, which the typed members
   * above have already lost. Pass 1 holds each to its `u8g2gl_obj` prop, exactly
   * as it holds an element's attribute (PR-04 WO11b, finding 12) — `invert="yes"`
   * used to become `false` with nothing said.
   */
  readonly written?: readonly {
    /** The style property's attribute, as {@link STYLE_PROPERTIES} spells it. */
    readonly attribute: string;
    readonly value: string;
    readonly loc?: SourceLocation;
  }[];
  /** Source location where this style was declared. */
  readonly loc?: SourceLocation;
}

/** The `StyleDecl` members that are style properties (§10). */
export type StylePropertyKey =
  | 'font'
  | 'drawColor'
  | 'invert'
  | 'padding'
  | 'border'
  | 'radius'
  | 'align'
  | 'valign'
  | 'fontMode'
  | 'bitmapMode';

/** One style property of §10's table. */
export interface StyleProperty {
  /** The `StyleDecl` member. */
  readonly key: StylePropertyKey;
  /**
   * The attribute as `<style>` spells it, which is also the element `<prop>` of
   * the same name (§10). The editor applies a style through those props, and
   * the value is spelled through that prop's declaration.
   */
  readonly attribute: string;
  /** The `u8g2gl_style` setter that applies it. */
  readonly setter: string;
  /** How the parser reads it: text, a `true`/`false` switch, or an integer. */
  readonly kind: 'text' | 'bool' | 'int';
  /** An `int`'s range, as the `u8g2gl_obj` prop of the same name declares it. */
  readonly range?: { readonly min: number; readonly max: number };
}

/**
 * §10's style properties — **the one list** of what a `<style>` may set. The
 * parser reads a style through it and refuses any other attribute, and the styles unit emits each property through it (PR-04 WO11b; moved
 * here from `emit/styles.ts`, where it was the emitter's alone and the parser
 * kept a second, implicit list). `truncate` is not here: [D-19] deleted it.
 */
export const STYLE_PROPERTIES: readonly StyleProperty[] = [
  { key: 'font', attribute: 'font', setter: 'set_font', kind: 'text' },
  { key: 'drawColor', attribute: 'draw_color', setter: 'set_draw_color', kind: 'text' },
  { key: 'invert', attribute: 'invert', setter: 'set_invert', kind: 'bool' },
  { key: 'padding', attribute: 'padding', setter: 'set_padding', kind: 'int', range: { min: 0, max: 32767 } },
  { key: 'border', attribute: 'border', setter: 'set_border', kind: 'int', range: { min: 0, max: 255 } },
  { key: 'radius', attribute: 'radius', setter: 'set_radius', kind: 'int', range: { min: 0, max: 255 } },
  { key: 'align', attribute: 'align', setter: 'set_align', kind: 'text' },
  { key: 'valign', attribute: 'valign', setter: 'set_valign', kind: 'text' },
  { key: 'fontMode', attribute: 'font_mode', setter: 'set_font_mode', kind: 'text' },
  { key: 'bitmapMode', attribute: 'bitmap_mode', setter: 'set_bitmap_mode', kind: 'text' },
];

/**
 * §10's style attributes in {@link STYLE_PROPERTIES}
 * order — derived from that table, never written out a second time. The order
 * is the table's so a message listing them is the same on every run (§13.9).
 */
export const STYLE_ATTRIBUTES: readonly string[] = STYLE_PROPERTIES.map((property) => property.attribute);

/**
 * @brief Whether `name` is one of §10's style properties, and so may be
 *        overridden inline as `style_<name>`.
 *
 * **The one rule for inline overrides** (PR-4R WO2). §10 restricts `style_*` to
 * them: `style_` tells a reader "this is styling", and a general per-element
 * override of any prop that happens to have a setter is a different feature,
 * which §1.5 says waits for a demonstrated need. The validator refuses what
 * fails it and the screen model applies only what passes it, so the firmware
 * and editor targets can never apply an override the validator refused.
 *
 * Passing is necessary, not sufficient: the element must also have a setter
 * prop of that name to apply it through ([D-17]).
 *
 * @param name The overridden property, without the `style_` prefix.
 * @return true for exactly the {@link STYLE_ATTRIBUTES}.
 */
export function isStyleAttribute(name: string): boolean {
  return STYLE_ATTRIBUTES.includes(name);
}

/**
 * @brief A style's declared properties, by attribute, in the order the styles
 *        unit applies them — {@link STYLE_PROPERTIES} order.
 *
 * The editor's scene description lists a style this way (PR-04 WO11), from the
 * same table the firmware unit is written from, so the two cannot apply a
 * different set or a different order; Pass 1 reads it to tell which attributes
 * a named style sets. It lives beside the table rather than in the emitter so
 * the validator need not import from the generator (PR-4R WO1).
 *
 * @param declaration The style as declared.
 * @return Each declared property's attribute and value.
 */
export function styleProperties(
  declaration: StyleDecl,
): readonly { readonly attribute: string; readonly value: string | number | boolean }[] {
  const properties: { attribute: string; value: string | number | boolean }[] = [];
  for (const property of STYLE_PROPERTIES) {
    const value = declaration[property.key];
    if (value === undefined || typeof value === 'object') {
      continue;
    }
    properties.push({ attribute: property.attribute, value });
  }
  return properties;
}

/**
 * Discriminated union of font declarations supported in `<fonts>`.
 */
export type FontDecl = BdfFontDecl | BuiltinFontDecl;

/**
 * Custom BDF font source declaration compiled via u8g2 font tooling (§14.1).
 */
export interface BdfFontDecl {
  /** Discriminated font kind. */
  readonly kind: 'bdf';
  /** Font symbol name used in styles and widgets. */
  readonly name: string;
  /** Relative path to the `.bdf` font file. */
  readonly src: string;
  /** Optional Unicode codepoint filter range (e.g. "0x20-0x7F"). */
  readonly range?: string;
  /** Source location where this font was declared. */
  readonly loc?: SourceLocation;
}

/**
 * Built-in U8G2 font declaration referencing U8G2 PROGMEM font arrays (§14.1).
 */
export interface BuiltinFontDecl {
  /** Discriminated font kind. */
  readonly kind: 'builtin';
  /** U8G2 font array identifier (e.g. "u8g2_font_6x10_mr"). */
  readonly name: string;
  /** Source location where this font was declared. */
  readonly loc?: SourceLocation;
}

/**
 * Discriminated union of image asset declarations in `<images>`.
 */
export type ImageDecl = XbmImageDecl | ConvertImageDecl;

/**
 * Native XBM monochrome 1-bit bitmap declaration (§14.2).
 */
export interface XbmImageDecl {
  /** Discriminated image kind. */
  readonly kind: 'xbm';
  /** Image identifier used in widgets and components. */
  readonly name: string;
  /** Relative path to the `.xbm` source file. */
  readonly src: string;
  /** Source location where this image was declared. */
  readonly loc?: SourceLocation;
}

/**
 * Graphic asset automatically converted to 1-bit bitmap at build time (§14.2).
 */
export interface ConvertImageDecl {
  /** Discriminated image kind. */
  readonly kind: 'convert';
  /** Image identifier used in widgets. */
  readonly name: string;
  /** Path to source image file (e.g. PNG). */
  readonly src: string;
  /** Target width in pixels. */
  readonly width: number;
  /** Target height in pixels. */
  readonly height: number;
  /**
   * Conversion algorithm as written: `'threshold'` or `'dither'` when valid.
   * A string rather than the union, so a wrong value reaches the validator
   * (`U8G2GL_INVALID_ENUM_VALUE`) instead of being cast to a type it is not.
   */
  readonly mode?: string;
  /** Luminance cutoff value (0..255) when mode is 'threshold'. */
  readonly threshold?: number;
  /** Source location where this image was declared. */
  readonly loc?: SourceLocation;
}
