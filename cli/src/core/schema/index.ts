/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/index.ts
 * Purpose: Central barrel export for the U8G2GL schema version 0.5 document model.
 *          Provides the complete TypeScript type system used across parser, validator,
 *          resolver, code generator, and visual designer tooling.
 * Description: Re-exports all immutable AST types, manifest contracts, display catalogue
 *              models, diagnostic representations, and source tracking structures.
 *
 * Exports:
 * - Source tracking:
 *   - SourceLocation: Line and column coordinates in a source file
 *   - SourceRange: Span between two source locations
 *   - Located: Wrapper pairing any value with its source location
 *
 * - Diagnostics (§15, [D-16]):
 *   - Severity: Diagnostic severity classification ('error' | 'warning' | 'info')
 *   - Diagnostic: Structured diagnostic carrying code, location, and suggestions
 *   - DIAGNOSTIC_CODES: Stable programmatic error code constants
 *   - DiagnosticCode: Union type of diagnostic codes
 *   - COMMAND_CODES, BUILD_CODES, SAMPLE_CODES, WIDGET_PREVIEW_CODES: The codes
 *     of problems outside the documents
 *   - PROBLEM_CODES: Every code a problem can carry
 *   - HELP_PAGE_URL, helpAnchor(), helpUrl(): Where the manual explains a code
 *
 * - Project configuration (§5.1):
 *   - U8g2glProject: Document model for u8g2gl.xml
 *   - Target: Hardware target display specification
 *   - OutputConfig: Emitted C++ directory and prefix settings
 *
 * - Global declarations (§5.3):
 *   - Globals: Document model for globals.xml
 *   - ConstDecl: Named compile-time constant
 *   - SubjectType: Scalar subject type union ('int' | 'string' | 'bool' | 'time' | 'series')
 *   - SubjectDecl: Reactive observable subject declaration
 *   - isEnumSubject(), enumValueIndex(), enumInitialIndex(): An enum subject's values (§8.1)
 *   - SERIES_READINGS, SERIES_READING_TYPES, SERIES_MIN_LENGTH, SERIES_MAX_LENGTH, seriesStorage(): What a series holds (§8.1)
 *   - SeriesReading, SeriesReadingType: One of its reading types
 *   - DrawColor: Monochrome pixel draw mode ('0' | '1' | 'xor')
 *   - TextAlign: Horizontal text alignment ('left' | 'center' | 'right')
 *   - TextValign: Vertical text alignment ('top' | 'center' | 'bottom')
 *   - FontMode: Font background mode ('solid' | 'transparent')
 *   - BitmapMode: Bitmap background mode ('solid' | 'transparent')
 *   - StyleDecl: Named style properties definition
 *   - FontDecl: Discriminated union of font declarations (BDF or builtin)
 *   - BdfFontDecl: Custom BDF font definition
 *   - BuiltinFontDecl: Built-in U8G2 font reference
 *   - ImageDecl: Discriminated union of image asset declarations
 *   - XbmImageDecl: Native XBM 1-bit monochrome bitmap
 *   - ConvertImageDecl: Image converted at build-time with threshold or dither
 *
 * - Screen views (§5.4, §12):
 *   - Screen: Document model for screens/screen_*.xml
 *   - View: Root visual container sized by the active target
 *   - FocusRing: Explicit cyclic input navigation ring
 *   - FocusEntry: Named focusable target in a focus ring
 *
 * - Widget instances & AST nodes:
 *   - CommonAttributes: Positioning, anchor, sizing, and styling attributes
 *   - WidgetNode: Instantiated visual element in a view tree
 *   - WidgetNodeChild: Child element union (widget, binding, event, style)
 *   - BindingChild: Reactive data binding or conditional flag directive
 *   - EventTrigger: Interaction trigger ('press' | 'long_press' | 'value_changed')
 *   - EventChild: Action handler attached to an element
 *   - StyleChild: Inline style reference element
 *
 * - Widget manifests (§6.4, §13.1) — also the composite model (§6.3, §6.4):
 *   - WidgetManifest: Document model for `<widget>` API declarations. Carries
 *     an optional `view` for the composite case ([D-18]). WO5b retired the
 *     separate `Component`/`ComponentProp` pair: a composite is now literally
 *     a `WidgetManifest` whose `<api>` carries a `view`, not a second type
 *     with the same shape — see widget-manifest.ts for why `extends` is
 *     optional as a result.
 *   - ApiBlock: Public API declaration block, with the Palette's label,
 *     category and description (schema 0.5)
 *   - PaletteMetadataKey: The three palette metadata attribute names
 *   - PaletteMetadataLocations: Where an `<api>`'s palette metadata was written
 *   - PropType: Widget property data type union
 *   - PropDef: Property descriptor mapping to C++ setter method
 *   - BindDef: Reactive subject binding slot descriptor
 *   - ElementDef: Child collection element descriptor
 *   - ElementArgDef: Collection element argument descriptor
 *   - WidgetData, WidgetDataField: A `<data>` block and its fields (schema 0.7)
 *   - DATA_FIELD_TYPES, DataCount, dataCountOf(): The field types, and a
 *     `capacity`, `repeat` or `max_len` resolved against the widget's props
 *
 * - Project-file vocabulary (§5.1, §5.3), for forms and coverage tests:
 *   - PROJECT_VOCABULARY: Every element and attribute of u8g2gl.xml and globals.xml
 *   - VocabularyElement, VocabularyAttribute, VocabularyValueType: Its shapes
 *   - ReferenceKind, VocabularyFile: Its parts
 *   - ROTATION_VALUES, MIRROR_ROTATIONS, ROTATION_DEGREES, MAX_STRING_LEN_DEFAULT,
 *     MAX_STRING_LEN_LIMIT: Values it offers
 *   - stringCapacity(): What a string subject holds, declared or by default
 *   - integerRangeProblem(): What is wrong with an integer outside its attribute's range
 *   - Rotation, normaliseRotation(): A rotation in U8G2's spelling, from any accepted one
 *   - vocabularyElement(), vocabularyChildren(), vocabularyRoots(): Lookups
 *
 * - Display catalogue (§5.2):
 *   - BusFamily: Normalized bus protocol family ('spi' | 'i2c' | 'parallel')
 *   - DisplayBus: Physical bus interface configuration
 *   - DisplayPin: One pin parameter of a display's U8G2 constructor
 *   - DisplayTiles: Framebuffer dimensions in 8-pixel tiles
 *   - DisplayXOffset: Horizontal column shift offsets
 *   - DisplayRecord: Catalogued display record derived from U8G2 tables
 */

export type {
  SourceLocation,
  SourceRange,
  Located,
} from './source-location.js';

export {
  DIAGNOSTIC_CODES,
  type Severity,
  type DiagnosticCode,
  type Diagnostic,
} from './diagnostic.js';

export {
  BUILD_CODES,
  COMMAND_CODES,
  HELP_PAGE_URL,
  PROBLEM_CODES,
  SAMPLE_CODES,
  WIDGET_PREVIEW_CODES,
  helpAnchor,
  helpUrl,
} from './problem-codes.js';

export type {
  U8g2glProject,
  Target,
  OutputConfig,
} from './project.js';

export type {
  Globals,
  ConstDecl,
  SubjectType,
  SubjectDecl,
  DrawColor,
  TextAlign,
  TextValign,
  FontMode,
  BitmapMode,
  StyleDecl,
  FontDecl,
  BdfFontDecl,
  BuiltinFontDecl,
  ImageDecl,
  XbmImageDecl,
  ConvertImageDecl,
  SubjectAttributeLocations,
} from './globals.js';

export { isEnumSubject, enumValueIndex, enumInitialIndex } from './globals.js';
export {
  SERIES_READINGS,
  SERIES_READING_TYPES,
  SERIES_MIN_LENGTH,
  SERIES_MAX_LENGTH,
  seriesStorage,
  type SeriesReading,
  type SeriesReadingType,
} from './globals.js';

export {
  PROJECT_VOCABULARY,
  ROTATION_VALUES,
  MIRROR_ROTATIONS,
  ROTATION_DEGREES,
  normaliseRotation,
  MAX_STRING_LEN_DEFAULT,
  MAX_STRING_LEN_LIMIT,
  stringCapacity,
  integerRangeProblem,
  vocabularyElement,
  vocabularyChildren,
  vocabularyRoots,
  type VocabularyFile,
  type ReferenceKind,
  type VocabularyValueType,
  type VocabularyAttribute,
  type VocabularyElement,
  type Rotation,
} from './project-vocabulary.js';

export type {
  Screen,
  View,
  FocusRing,
  FocusEntry,
} from './screen.js';

export type {
  CommonAttributes,
  WidgetNode,
  WidgetNodeChild,
  BindingChild,
  EventTrigger,
  EventChild,
  StyleChild,
} from './widget-node.js';

export type {
  WidgetManifest,
  ApiBlock,
  PaletteMetadataKey,
  PaletteMetadataLocations,
  PropType,
  PropDef,
  BindDef,
  ElementDef,
  ElementArgDef,
  WidgetData,
  WidgetDataField,
  DataCount,
} from './widget-manifest.js';
export { DATA_FIELD_TYPES, dataCountOf } from './widget-manifest.js';

export type {
  BusFamily,
  DisplayBus,
  DisplayPin,
  DisplayTiles,
  DisplayXOffset,
  DisplayRecord,
} from './display-record.js';
