/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/index.ts
 * Purpose: Public entry point for the isomorphic U8G2GL validator API (§15.1).
 * Description: Re-exports the validate function and its input/result types, as well
 *              as individual validation pass functions for fine-grained testing.
 *
 * Exports:
 * - validate: Main multi-pass validation function
 * - compareDiagnostics: §13.9's diagnostic order, by code unit rather than locale
 * - ValidateInput: Parameter contract for validation
 * - ValidateResult: Return contract containing diagnostics and counts
 * - BOOLEAN_VALUES, booleanValueError, enumValueError: the one bool and enum value rules
 * - checkWidgetAssetSymbols, generatedAssetSymbolOf, WIDGET_SOURCE_EXTENSIONS: the
 *   widget asset rule (a widget names no generated font or image symbol)
 * - checkViewBaseIncludes: a layout + C++ widget's class includes its
 *   generated base by a path that resolves (A-1 WO3)
 * - COMMON_ATTRIBUTES: the attributes every element accepts, no manifest declaring them
 * - Individual pass functions: validateSchema, validateReferences, validateDisplay,
 *   validateWidgetProps, validateTypes, validateGeometry, validateIdentifiers,
 *   validateNotYetSupported, validateRealisation, validateGlyphRanges, validateFontWidths
 */

export { compareDiagnostics, validate, type CheckedTarget, type ValidateInput, type ValidateResult } from './validate.js';
export { validateSchema } from './validate-schema.js';
export { validateReferences } from './validate-references.js';
export { validateDisplay } from './validate-display.js';
export { COMMON_ATTRIBUTES, validateWidgetProps } from './validate-widget-props.js';
export { validateTypes } from './validate-types.js';
export { validateGeometry } from './validate-geometry.js';
export { validateIdentifiers } from './validate-identifiers.js';
export {
  validateNotYetSupported,
  DEFAULT_REFUSAL_POLICY,
  type RefusalPolicy,
} from './validate-not-yet-supported.js';
export { validateRealisation } from './validate-realisation.js';
export { validateGlyphRanges } from './validate-glyph-ranges.js';
export { isFixedWidthBuiltinName, validateFontWidths } from './validate-font-widths.js';
export { BOOLEAN_VALUES, booleanValueError, enumValueError } from './value-rules.js';
export { checkWidgetAssetSymbols, generatedAssetSymbolOf, WIDGET_SOURCE_EXTENSIONS } from './widget-asset-symbols.js';
export { checkViewBaseIncludes } from './view-base-include.js';
