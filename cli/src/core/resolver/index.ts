/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/resolver/index.ts
 * Purpose: Public entry point for the resolver — §13.11 step 3: composite
 *          expansion, identifier mangling, and coordinate arithmetic and anchors
 *          to literal integers (§7.2, §13.4, §13.6). One module the validator,
 *          `generate` and, later, the editor all use.
 * Description: Re-exports expression.ts (the evaluator), resolve.ts (anchors and
 *              the resolved model), expand.ts (composite expansion), mangle.ts
 *              (§13.4 identifiers) and provenance.ts (instantiation chains).
 *              Isomorphic.
 *
 * Exports:
 * - INT32_MIN, INT32_MAX, INT16_MIN, INT16_MAX, integerLiteralValue, BUILTIN_CONSTANTS,
 *   ContainerSize, EvaluationScope, ExpressionSite, Evaluation, buildConstantTable,
 *   evaluateExpression, constantTokens, ConstantToken (expression.ts)
 * - Provenance, ResolvedCoordinate, ResolvedGeometry, Container, DeferredCoordinate,
 *   AxisOutcome, ResolvedExtra, ResolvedProperty, ResolvedElement, ResolvedScreen,
 *   ResolverContext, ResolveInput,
 *   ResolveResult, DiagnosticAnnotator, isCentringOn, isRectangular, findTargetDisplay,
 *   DisplaySize, OrientedDisplay, orientedDisplay, findOrientedDisplay (the one
 *   place a rotation's size swap is computed, design_spec §5.1),
 *   createResolverContext, displayContainer,
 *   resolveElements, resolveScreens (resolve.ts)
 * - InstantiationSite, formatLocation, formatInstantiation, withInstantiation (provenance.ts)
 * - PropArgument, Substitution, ExpandedElement, ExpandedScreen, ExpansionInput, ExpansionResult,
 *   expandScreens, walkExpanded, STYLE_CHILD_VALUE (expand.ts)
 * - RaisedDiagnostic, PipelineResolution, ScreenPipeline, PipelineInput,
 *   createScreenPipeline (pipeline.ts) — one expansion and one resolution per command
 * - ExtentEdge, AxisExtent, DrawnExtent, SEGMENT_EXTENTS, drawnExtent (drawn-extent.ts) —
 *   what an element draws, for §7.2's bounds (ruling 6)
 * - ARC_SWEEP_ATTRIBUTES, ARC_ANGLE_MIN, ARC_ANGLE_MAX, U8g2ArcAngles, ArcBox,
 *   u8g2ArcAngles, arcPixelBox (arc-extent.ts) — an arc's exact pixel box, by an
 *   integer port of U8G2's u8g2_draw_arc
 * - GeometryAttribute, GeometryBinding, GEOMETRY_BINDINGS, geometryBindingNamed,
 *   geometryBindingFor, isPositionBinding, PositionBinding, boundGeometryOf (geometry-bindings.ts) — [D-20]'s one table
 * - RESERVED_IDENTIFIER_PREFIXES, RESERVED_SCREEN_NAMES, CPP_KEYWORDS, SCREEN_FUNCTIONS, SCREEN_TABLES,
 *   the fixed `ui_` names (UI_INIT_FUNCTION, UI_DISPLAY_MATCHES_FUNCTION, …),
 *   IdentifierKind, IdentifierSource, MangledIdentifier, ScreenIdentifiers,
 *   IdentifierTable, MangleInput, the per-kind spelling helpers and
 *   mangleIdentifiers (mangle.ts)
 * - identifierFromText (identifier-from-text.ts) — §13.4's fix-up for a name
 *   made from a file's or a folder's name
 */

export {
  INT32_MIN,
  INT32_MAX,
  INT16_MIN,
  INT16_MAX,
  integerLiteralValue,
  BUILTIN_CONSTANTS,
  buildConstantTable,
  evaluateExpression,
  constantTokens,
  type ConstantToken,
  type ContainerSize,
  type EvaluationScope,
  type ExpressionSite,
  type Evaluation,
} from './expression.js';
export {
  isCentringOn,
  isRectangular,
  findTargetDisplay,
  orientedDisplay,
  findOrientedDisplay,
  createResolverContext,
  displayContainer,
  resolveElements,
  resolveScreens,
  type Provenance,
  type ResolvedCoordinate,
  type ResolvedGeometry,
  type Container,
  type DisplaySize,
  type OrientedDisplay,
  type DeferredCoordinate,
  type AxisOutcome,
  type ResolvedExtra,
  type ResolvedProperty,
  type ResolvedElement,
  type ResolvedScreen,
  type ResolverContext,
  type ResolveInput,
  type ResolveResult,
  type DiagnosticAnnotator,
} from './resolve.js';
export {
  formatLocation,
  formatInstantiation,
  withInstantiation,
  type InstantiationSite,
} from './provenance.js';
export {
  expandScreens,
  walkExpanded,
  STYLE_CHILD_VALUE,
  type PropArgument,
  type Substitution,
  type ExpandedElement,
  type ExpandedScreen,
  type ExpansionInput,
  type ExpansionResult,
} from './expand.js';
export {
  createScreenPipeline,
  type RaisedDiagnostic,
  type PipelineResolution,
  type ScreenPipeline,
  type PipelineInput,
} from './pipeline.js';
export {
  SEGMENT_EXTENTS,
  drawnExtent,
  type ExtentEdge,
  type AxisExtent,
  type DrawnExtent,
} from './drawn-extent.js';
export {
  ARC_SWEEP_ATTRIBUTES,
  ARC_ANGLE_MIN,
  ARC_ANGLE_MAX,
  u8g2ArcAngles,
  arcPixelBox,
  type U8g2ArcAngles,
  type ArcBox,
} from './arc-extent.js';
export {
  GEOMETRY_BINDINGS,
  geometryBindingNamed,
  geometryBindingFor,
  boundGeometryOf,
  isPositionBinding,
  type GeometryAttribute,
  type GeometryBinding,
  type PositionBinding,
} from './geometry-bindings.js';
export {
  RESERVED_IDENTIFIER_PREFIXES,
  RESERVED_SCREEN_NAMES,
  CPP_KEYWORDS,
  SCREEN_FUNCTIONS,
  SCREEN_TABLES,
  DESC_TABLE,
  RING_TABLE,
  EVENTS_TABLE,
  INPUT_TABLE,
  inputTablesOf,
  screenFunctionIdentifier,
  screenTableIdentifier,
  screenDescriptorIdentifier,
  EDITOR_REGISTRY_FUNCTION,
  UI_INIT_FUNCTION,
  UI_DISPLAY_MATCHES_FUNCTION,
  SUBJECTS_INIT_FUNCTION,
  LOOKS_TABLE,
  RUNTIME_HANDLER_FUNCTION,
  subjectIdentifier,
  subjectGetterIdentifier,
  subjectSetterIdentifier,
  seriesAdderIdentifier,
  seriesClearerIdentifier,
  subjectEnumIdentifier,
  subjectEnumeratorIdentifier,
  fontIdentifier,
  fontDataIdentifier,
  imageIdentifier,
  styleIdentifier,
  childIdentifier,
  mangleIdentifiers,
  type IdentifierKind,
  type IdentifierSource,
  type MangledIdentifier,
  type ScreenIdentifiers,
  type IdentifierTable,
  type MangleInput,
} from './mangle.js';
export { identifierFromText } from './identifier-from-text.js';
