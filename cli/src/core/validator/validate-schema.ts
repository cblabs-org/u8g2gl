/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/validate-schema.ts
 * Purpose: Pass 1 — Validates document schema structure, required attributes,
 *          attribute types, and schema specification version (§15.4).
 * Description: Checks that all required attributes are present across project,
 *              globals, screens, components, and widget manifests. Validates that
 *              attribute values match expected primitive types and enum sets.
 *              Accepts the schema versions `schemaStanding()` does: the
 *              current major at the current minor or a lower one. A newer
 *              version is refused as newer, and one from before 1.0 with the
 *              changes it needs, rather than with a generic mismatch (§15.4).
 *
 *              The 254-object ceiling is **not** checked here. This pass used to
 *              count objects structurally, and that count predated [D-18]: it
 *              skipped composite containers and counted `draw=`-only elements,
 *              both inverted by that decision, so it could report fewer objects
 *              than a screen really has. Pass 9 enforces the ceiling against
 *              realisation's exact count instead (`validate-realisation.ts`,
 *              PR-04 WO8c).
 *
 *              Declarations are checked where they are declared (PR-04 WO7b): an
 *              `<int>` constant's value must be an integer literal within int32,
 *              the four built-in constant names are reserved (§7.2), and a prop
 *              may not be both `required` and defaulted, an int prop's `min` /
 *              `max` must be int32 literals in order with its default between
 *              them, and `fixed_width` belongs only on a font prop. A subject's initial
 *              value must fit its type, and a string's its `max_len` (PR-04
 *              WO11b). An `<enum>` subject's `values` must be two or more
 *              distinct C identifiers and its `value` one of them (§8.1). Every `<style>` property is held to the `u8g2gl_obj` prop
 *              it is applied through, on global and screen-local styles alike,
 *              through the one bool and enum rule an element's attribute uses
 *              (value-rules.ts; PR-04 WO11b finding 12).
 *
 *              Two `<globals>` checks reuse a definition owned elsewhere, so
 *              `validate` and the build cannot disagree: a `<bdf range>` is checked
 *              by `parseBdfRange()` (`MALFORMED_BDF_RANGE`), the module
 *              `compileBdf()` also translates the range with; a `<convert>`'s
 *              `mode`, `threshold` and size are checked by `convertDeclProblems()`,
 *              the same function that keeps the asset step from converting one the
 *              validator rejects.
 *
 * Exports:
 * - validateSchema(input): Runs Pass 1 schema structure validation
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { parseBdfRange } from '../fonts/bdf-range.js';
import type { SourceLocation } from '../schema/source-location.js';
import type { ValidateInput } from './validate.js';
import {
  PALETTE_METADATA_KEYS,
  propBoundsText,
  propConditionOf,
  type BindDef,
  type PaletteMetadataKey,
  type PropDef,
  type PropType,
  type WidgetManifest,
} from '../schema/widget-manifest.js';
import { ROOT_CLASS_MANIFEST, isDrawingElement } from '../manifest/manifest-registry.js';
import { isHybrid } from '../manifest/hybrid.js';
import { geometryBindingFor, geometryBindingNamed } from '../resolver/geometry-bindings.js';
import { BUILTIN_CONSTANTS, INT32_MAX, INT32_MIN, integerLiteralValue, subjectEnumeratorIdentifier } from '../resolver/index.js';
import {
  COLOR_VALUES,
  enumValueIndex,
  isEnumSubject,
  SERIES_READING_TYPES,
  TIME_MAX,
  utf8ByteLength,
  type StyleDecl,
  type SubjectDecl,
  type SubjectType,
} from '../schema/globals.js';
import { convertDeclProblems } from '../images/convert-decl.js';
import { findClosest } from '../catalogue/edit-distance.js';
import { booleanValueError, enumValueError, numberBoundsError } from './value-rules.js';
import { CURRENT_SCHEMA, schemaMigration, schemaStanding } from '../schema/schema-version.js';
import { formatSchemaVersion, type SchemaVersion } from '../version/semver.js';
import { integerRangeProblem, ROTATION_VALUES, stringCapacity, vocabularyElement } from '../schema/project-vocabulary.js';
import { iconValueProblem } from './icon-rules.js';
import { checkDataDeclarations } from './data-rules.js';
import { checkElementDeclarations } from './static-child-rules.js';
import { checkEventDeclarations } from './event-rules.js';
import { checkBufferDeclarations } from './buffer-rules.js';


/**
 * The palette metadata rules (schema 0.5): each attribute's length limit in
 * characters. Every one is also refused empty and refused over more than one
 * line — a label or heading spread over lines is no more plain text than a
 * description is.
 *
 * Characters are counted as code points, so a limit means what an author
 * counting what they typed would expect; the designer is the only reader.
 */
const PALETTE_METADATA_LIMITS: Readonly<Record<PaletteMetadataKey, number>> = {
  label: 32,
  category: 24,
  description: 120,
};

/**
 * The prefix §13.4 fixes every generated identifier at, and the only value
 * `<output prefix>` may name (see section 1b).
 *
 * Spelled here because `mangle.ts` builds it into each per-kind spelling helper
 * (`ui_screen_${screen}_${fn}`) rather than exporting it as one constant; there
 * is no single symbol to import. Recorded as a finding rather than fixed,
 * because `mangle.ts` is outside this work order's boundary.
 */
const GENERATED_IDENTIFIER_PREFIX = 'ui_';

const VALID_PROP_TYPES: ReadonlySet<PropType> = new Set([
  'int',
  'time',
  'bool',
  'string',
  'enum',
  'font',
  'image',
  'subject',
  'style',
  'color',
  'points',
]);

const VALID_SUBJECT_TYPES: ReadonlySet<SubjectType> = new Set([
  'int',
  'string',
  'bool',
  'time',
  'series',
]);

// The one list of rotations, the vocabulary's, so the form and this check
// cannot offer different sets.
const VALID_ROTATIONS: ReadonlySet<string> = new Set(ROTATION_VALUES);

function createDiagnostic(
  code: string,
  message: string,
  loc: SourceLocation | undefined,
  offendingText?: string,
  suggestions?: readonly string[],
): Diagnostic {
  return {
    code,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    ...(offendingText ? { offendingText } : {}),
    ...(suggestions && suggestions.length > 0 ? { suggestions } : {}),
  };
}

// outputDirEscapes
// Whether an `<output dir>` could name anything outside the project (§13.10).
// Lexical, because `src/core/` may not use `node:path` (typescript.md §1) — and
// lexical is the stricter reading anyway: an absolute path is refused outright
// rather than accepted because it happens to point inside the project today, and
// a Windows-style `\` or drive letter is refused for the same reason.
//
// The rule: no absolute path, no backslash, and the running depth must never go
// negative as the segments are walked. A trailing `..` that only returns to the
// project root — `a/..` — is a strange way to write `.`, and `.` itself is the
// project root, which is not a directory generation may own either, so a net
// depth of zero is refused as well.
//   dir — the declared directory, exactly as written
function outputDirEscapes(dir: string): boolean {
  const trimmed = dir.trim();
  if (trimmed === '' || trimmed.startsWith('/') || trimmed.includes('\\') || /^[A-Za-z]:/.test(trimmed)) {
    return true;
  }
  let depth = 0;
  for (const segment of trimmed.split('/')) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      depth--;
      if (depth < 0) {
        return true;
      }
      continue;
    }
    depth++;
  }
  return depth === 0;
}

// checkRequiredWithDefault
// A prop declaring both `required="true"` and a `default` (PR-04 WO7 F10). A
// required prop is always given, so its default can never apply, and expansion
// and Pass 4 disagreed about whether an instance omitting it is missing it. An
// error at the declaration; OVERCONSTRAINED, as for a prop declaring both
// `setter` and `draw` — one declaration saying two incompatible things.
//   prop  — the declared prop
//   owner — prose naming its manifest: "composite 'card'"
function checkRequiredWithDefault(prop: PropDef, owner: string): Diagnostic | undefined {
  if (prop.required !== true || prop.default === undefined) {
    return undefined;
  }
  return createDiagnostic(
    DIAGNOSTIC_CODES.OVERCONSTRAINED,
    `Prop '${prop.name}' in ${owner} declares both required="true" and default="${prop.default}"; ` +
      `a required prop is always given, so its default can never apply. Remove one.`,
    prop.loc,
    'required, default',
  );
}

// checkPropBounds
// An `int` prop's `min` / `max`: each an integer literal within int32,
// only on an int prop, the lower no greater than the upper, and the default,
// when there is one, inside them; `fixed_width` only on a font prop; and
// `exact_size` only on an image prop. Each
// is wrong in one way an author can fix, so each is its own diagnostic at the
// declaration.
//   prop  — the declared prop
//   owner — prose naming its manifest: "widget 'u8g2gl_log'"
function checkPropBounds(prop: PropDef, owner: string): Diagnostic[] {
  // Each of these asks something of one type of value; it means nothing on another.
  const mark = (attribute: string, set: boolean | undefined, type: PropType, asks: string): Diagnostic[] =>
    set !== undefined && prop.type !== type
      ? [
          createDiagnostic(
            DIAGNOSTIC_CODES.TYPE_MISMATCH,
            `${attribute}= ${asks}; prop '${prop.name}' in ${owner} is type="${prop.type}".`,
            prop.loc,
            attribute,
          ),
        ]
      : [];
  const marks = [
    ...mark('fixed_width', prop.fixedWidth, 'font', 'asks for a fixed-width font'),
    ...mark('exact_size', prop.exactSize, 'image', "holds the element to its image's size"),
  ];
  if (prop.min === undefined && prop.max === undefined) {
    return marks;
  }
  const where = `prop '${prop.name}' in ${owner}`;
  if (prop.type !== 'int') {
    return [
      ...marks,
      createDiagnostic(
        DIAGNOSTIC_CODES.TYPE_MISMATCH,
        `min= and max= bound an int prop's value; ${where} is type="${prop.type}".`,
        prop.loc,
        'min, max',
      ),
    ];
  }
  const out: Diagnostic[] = [...marks];
  const bound = (attr: 'min' | 'max'): number | undefined => {
    const text = prop[attr];
    if (text === undefined) return undefined;
    const value = /^-?\d+$/.test(text.trim()) ? Number(text.trim()) : NaN;
    if (!Number.isInteger(value) || value < INT32_MIN || value > INT32_MAX) {
      out.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.TYPE_MISMATCH,
          `${attr}="${text}" on ${where} is not an integer literal within int32_t.`,
          prop.loc,
          text,
        ),
      );
      return undefined;
    }
    return value;
  };
  const min = bound('min');
  const max = bound('max');
  if (min !== undefined && max !== undefined && min > max) {
    out.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.OVERCONSTRAINED,
        `${where} declares min="${prop.min}" above max="${prop.max}", so no value fits.`,
        prop.loc,
        'min, max',
      ),
    );
    return out;
  }
  const fallback = prop.default !== undefined && /^-?\d+$/.test(prop.default.trim()) ? Number(prop.default.trim()) : undefined;
  if (fallback !== undefined && ((min !== undefined && fallback < min) || (max !== undefined && fallback > max))) {
    out.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
        `default="${prop.default}" on ${where} is outside its bounds, ${propBoundsText(prop)}.`,
        prop.loc,
        prop.default!,
      ),
    );
  }
  return out;
}

// checkRange
// The OUT_OF_BOUNDS diagnostic for a number of the project files outside the
// range the vocabulary gives its attribute, which the designer's form refuses too.
//   elementId — the vocabulary element's id
//   attribute — its attribute
//   value     — the number written, if it is
//   owner     — prose naming what carries it: "subject 'station'"
//   loc       — where it is
function checkRange(
  elementId: string,
  attribute: string,
  value: number | undefined,
  owner: string,
  loc: SourceLocation | undefined,
): Diagnostic | undefined {
  const type = vocabularyElement(elementId)?.attributes.find((candidate) => candidate.name === attribute)?.type;
  const problem = type === undefined || value === undefined ? undefined : integerRangeProblem(type, value);
  return problem === undefined
    ? undefined
    : createDiagnostic(DIAGNOSTIC_CODES.OUT_OF_BOUNDS, `${attribute}="${value}" on ${owner} ${problem}.`, loc, String(value));
}

// checkStyleValues
// Every style property a `<style>` writes, against the `u8g2gl_obj` prop of the
// same name — the prop the style is applied through (§10, `emit/styles.ts`), and
// the very prop an element's own attribute of that name is checked against. So a
// style and an element accept exactly the same values, through the one rule in
// value-rules.ts, and say the same thing when they do not (PR-04 WO11b,
// finding 12).
//
// This replaces four sets Pass 1 kept for `draw_color`, `align`, `font_mode` and
// `bitmap_mode` — a second spelling of what the manifest already declares, which
// also ran on global styles only. A `font` is Pass 2's (UNKNOWN_FONT); an `int`
// that is no integer is the parser's, which reports it where it reads it, and
// one outside its prop's bounds is refused here.
//   style     — the declaration, with its properties as written
//   manifests — the registry, for the root class's props
function checkStyleValues(style: StyleDecl, manifests: ValidateInput['manifests']): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const root = manifests.get(ROOT_CLASS_MANIFEST);
  if (root === undefined) {
    return diagnostics; // No root manifest: emission cannot spell a style either.
  }
  const owner = `<style> '${style.name}'`;
  for (const { attribute, value, loc } of style.written ?? []) {
    const prop = root.api.props.find((candidate) => candidate.name === attribute);
    if (prop === undefined) {
      continue; // A property u8g2gl_obj does not declare is a framework defect, not an author's.
    }
    const at = loc ?? style.loc;
    const diagnostic =
      prop.type === 'bool'
        ? booleanValueError(value, `'${attribute}' on ${owner}`, at)
        : prop.type === 'enum'
          ? enumValueError(value, (prop.values ?? '').split(',').map((member) => member.trim()), attribute, owner, at)
          : prop.type === 'color'
            ? enumValueError(value, COLOR_VALUES, attribute, owner, at)
            : numberBoundsError(prop, value, `'${attribute}' on ${owner}`, at);
    if (diagnostic !== undefined) {
      diagnostics.push(diagnostic);
    }
  }
  return diagnostics;
}

// checkSubjectValue
// A subject's initial `value` against its declared type (§8.1), and a string's
// against its `max_len` (§8.2). Until PR-04 WO11b no pass checked either (WO9
// finding 6): emission caught a non-integer int or a bool that was neither
// `true` nor `false`, as TYPE_MISMATCH — the code used here, so both journeys
// name it alike — and nothing at all caught an int outside int32_t, a time
// outside uint32_t, or a string longer than its buffer, which the runtime would
// silently truncate. The same trimming emission applies to a non-string value.
//   subject — the declaration
function checkSubjectValue(subject: SubjectDecl): Diagnostic | undefined {
  const declared = subject.default;
  if (declared === undefined || declared === '' || isEnumSubject(subject)) {
    return undefined; // An enum's value is a name: checkEnumSubject() holds it.
  }
  const mismatch = (why: string): Diagnostic =>
    createDiagnostic(
      DIAGNOSTIC_CODES.TYPE_MISMATCH,
      `Subject '${subject.name}' is ${subject.type === 'int' ? 'an' : 'a'} <${subject.type}> whose value ` +
        `'${declared}' ${why}.`,
      subject.loc,
      declared,
    );
  const value = declared.trim();

  switch (subject.type) {
    case 'bool':
      return value === 'true' || value === 'false' ? undefined : mismatch("is neither 'true' nor 'false'");
    case 'int':
    case 'time': {
      if (!/^-?\d+$/.test(value)) {
        return mismatch('is not an integer');
      }
      const number = Number(value);
      if (subject.type === 'int' && (number < INT32_MIN || number > INT32_MAX)) {
        return mismatch(`is outside int32_t (${INT32_MIN}..${INT32_MAX})`);
      }
      if (subject.type === 'time' && (number < 0 || number > TIME_MAX)) {
        return mismatch(`is outside 0..${TIME_MAX}: a time is Unix seconds, held unsigned`);
      }
      return undefined;
    }
    case 'string': {
      // `max_len` counts the bytes the buffer holds before its terminator (§8.2),
      // and the runtime copies bytes, so a non-ASCII character counts as its
      // UTF-8 length. With no `max_len` the buffer is the default's, which is
      // as fixed as a written one: raising it later would cost every project RAM.
      const bytes = utf8ByteLength(declared);
      const capacity = stringCapacity(subject.maxLen);
      if (bytes <= capacity) {
        return undefined;
      }
      const room =
        subject.maxLen === undefined ? `declares no max_len, so it holds ${capacity} bytes` : `has max_len="${capacity}"`;
      const characters = [...declared].length;
      return createDiagnostic(
        DIAGNOSTIC_CODES.STRING_TOO_LONG,
        `Subject '${subject.name}' ${room}, but its value '${declared}' is ${bytes} ` +
          `bytes${characters !== bytes ? ` (${characters} characters, UTF-8)` : ''}, so it would not fit its buffer ` +
          `and the runtime would silently cut it short. Give it max_len="${bytes}" or more, or a shorter value.`,
        subject.loc,
        declared,
      );
    }
    default:
      return undefined;
  }
}

// checkSeries
// A series's reading type and length (§8.1). One that is absent is the
// parser's to report.
//   subject — a series
function checkSeries(subject: SubjectDecl): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const { readingType = '' } = subject;
  if (readingType !== '' && !SERIES_READING_TYPES.some((type) => type === readingType)) {
    const closest = findClosest(readingType, SERIES_READING_TYPES);
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
        `Series '${subject.name}' has type="${readingType}", which is not a type a series holds. Use one of: ` +
          `${SERIES_READING_TYPES.join(', ')}.`,
        subject.attributeLocs?.type?.value ?? subject.loc,
        readingType,
        closest.length > 0 ? closest : [...SERIES_READING_TYPES],
      ),
    );
  }
  const length = checkRange(
    'subject-series',
    'length',
    subject.length,
    `series '${subject.name}'`,
    subject.attributeLocs?.length?.value ?? subject.loc,
  );
  return length === undefined ? diagnostics : [...diagnostics, length];
}

/** What an enum subject's value names must be: C identifiers (§8.1). */
const C_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

// checkEnumSubject
// An `<enum>` subject's declaration (§8.1): `values` written, each a C
// identifier, none twice, at least two of them, and none making an enumerator
// with `__` (reserved to the C++ implementation) once joined to the subject's
// name; `value`, when written, one of them. Each is reported at the attribute
// at fault. Two values whose enumerators meet once upper-cased are the
// collision table's (mangle.ts), which names both.
//   subject — an enum subject
function checkEnumSubject(subject: SubjectDecl): readonly Diagnostic[] {
  const values = subject.values ?? [];
  const valuesAt = subject.attributeLocs?.values?.value ?? subject.loc;
  const owner = `<enum> subject '${subject.name}'`;

  // --- Step 1: values= is written, and names at least two values ---
  if (subject.attributeLocs?.values === undefined) {
    return [
      createDiagnostic(
        DIAGNOSTIC_CODES.MISSING_REQUIRED,
        `Missing required attribute 'values' on ${owner}: its value names, comma-separated, e.g. ` +
          `values="none,clear,rain".`,
        subject.loc,
        'values',
      ),
    ];
  }
  const diagnostics: Diagnostic[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    // --- Step 2: Each a C identifier, written once ---
    if (!C_IDENTIFIER.test(value)) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.INVALID_NAME,
          `${owner} has the value '${value}', which is not a C identifier: a value is a name, letters, ` +
            `digits and '_', not starting with a digit.`,
          valuesAt,
          value,
        ),
      );
      continue;
    }
    if (seen.has(value)) {
      diagnostics.push(
        createDiagnostic(DIAGNOSTIC_CODES.DUPLICATE_NAME, `${owner} lists the value '${value}' twice.`, valuesAt, value),
      );
      continue;
    }
    seen.add(value);
    const enumerator = subjectEnumeratorIdentifier(subject.name, value);
    if (enumerator.includes('__')) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.INVALID_NAME,
          `${owner}'s value '${value}' is generated as '${enumerator}', which contains a double underscore ` +
            `('__'), which C++ reserves. Rename the value.`,
          valuesAt,
          value,
        ),
      );
    }
  }
  if (values.length < 2) {
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.MISSING_REQUIRED,
        `${owner} has ${values.length === 1 ? 'one value' : 'no values'}; an enum needs at least two, ` +
          `comma-separated. A subject with one value would be a constant.`,
        valuesAt,
        'values',
      ),
    );
  }

  // --- Step 3: value=, when written, is one of them ---
  const declared = subject.default?.trim();
  if (declared !== undefined && declared !== '' && enumValueIndex(subject, declared) === undefined) {
    const candidates = values.filter((value) => C_IDENTIFIER.test(value));
    const closest = findClosest(declared, candidates);
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
        `${owner} boots with value '${declared}', which is not one of its values: ${candidates.join(', ')}.`,
        subject.attributeLocs?.value?.value ?? subject.loc,
        declared,
        closest.length > 0 ? closest : candidates,
      ),
    );
  }
  return diagnostics;
}

/**
 * The subject type a prop of each type can be bound to (§13.2, §8.4). Props of
 * any other type (enum, font, image, style, color) are not bound
 * to a subject by a drawing manifest, so a `<bind>` naming one is left to the
 * author rather than guessed at.
 */
const SUBJECT_TYPE_OF_PROP: Readonly<Partial<Record<PropType, SubjectType>>> = {
  int: 'int',
  time: 'time',
  bool: 'bool',
  string: 'string',
};

// checkBindDeclarations
// Checks each `<bind>` a widget manifest declares against the setter it targets
// (§13.1, §13.2: a subject must match the type its target accepts; a setter the
// `extends` chain already binds keeps its inherited name, and a drawing manifest's
// own geometry prop keeps its [D-20] name; a `prop=` binding is held to
// checkPropBinding()'s rules instead). Pass 5
// checks a subject against the *declared* `<bind>`; this checks the declaration
// itself, which is the only path a mistyped subject could otherwise take.
//   manifest  — a widget manifest as declared
//   registry  — supplies the effective manifest of `extends`, never an element name ([D-17])
function checkBindDeclarations(
  manifest: WidgetManifest,
  registry: ValidateInput['manifests'],
): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const bindings = manifest.api?.bindings ?? [];
  if (bindings.length === 0) {
    return diagnostics;
  }

  // --- Step 1: Gather what the targets are ---
  // A class manifest's `setter=` is a method its `extends` chain may already
  // bind; a drawing manifest's is one of its own props ([Q-9]).
  // A composite declares no `extends`; the registry supplies `u8g2gl_obj`
  // as its base (§13.12), so the base is read from the effective chain.
  const baseTag = manifest.extends ?? registry.get(manifest.name)?.chain[1];
  const inherited: readonly BindDef[] =
    baseTag !== undefined ? (registry.get(baseTag)?.api.bindings ?? []) : [];
  const drawingProps: readonly PropDef[] = isDrawingElement(manifest) ? (manifest.api?.props ?? []) : [];

  for (const bind of bindings) {
    // --- Step 2: A `prop=` binding is generated, so it has rules of its own ---
    if (bind.prop !== undefined) {
      diagnostics.push(...checkPropBinding(manifest, bind, inherited));
      continue;
    }
    // --- Step 3: A binding the inherited chain already has fixes the name and types ---
    // The binding is one already declared under this setter.
    const sharing = inherited.filter((candidate) => candidate.setter === bind.setter);
    if (sharing.length > 0 && !sharing.some((candidate) => candidate.name === bind.name)) {
      diagnostics.push(
        bindingAliasDiagnostic(
          manifest,
          bind,
          Array.from(new Set(sharing.map((candidate) => candidate.name))),
          'inherited',
        ),
      );
    }
    if (sharing.length > 0) {
      const accepted = Array.from(new Set(sharing.map((candidate) => candidate.type)));
      if (!accepted.includes(bind.type)) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.TYPE_MISMATCH,
            `Widget '${manifest.name}' declares <bind name="${bind.name}" type="${bind.type}" ` +
              `setter="${bind.setter}">, but the setter '${bind.setter}' it inherits accepts only ` +
              `${accepted.map((type) => `'${type}'`).join(', ')}. Declare type="${accepted[0]}", ` +
              `or point setter= at a new method on your own class.`,
            bind.attributeLocs?.type?.value ?? bind.loc,
            bind.type,
            accepted,
          ),
        );
      }
      continue;
    }

    // --- Step 4: Otherwise a drawing manifest's setter= names one of its props ---
    const prop = drawingProps.find((candidate) => candidate.name === bind.setter);
    if (prop === undefined) {
      continue; // A new method on the author's own class: the C++ compiler checks it.
    }
    if (prop.name === 'x' || prop.name === 'y' || prop.name === 'width' || prop.name === 'height') {
      const geometry = geometryBindingFor(prop.name);
      if (geometry.binding !== bind.name) {
        diagnostics.push(bindingAliasDiagnostic(manifest, bind, [geometry.binding], 'own'));
      }
    }
    const subjectType = SUBJECT_TYPE_OF_PROP[prop.type];
    if (subjectType !== undefined && subjectType !== bind.type) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.TYPE_MISMATCH,
          `Widget '${manifest.name}' declares <bind name="${bind.name}" type="${bind.type}" ` +
            `setter="${bind.setter}">, but prop '${prop.name}' is of type '${prop.type}' and takes a ` +
            `'${subjectType}' subject. Declare type="${subjectType}".`,
          bind.attributeLocs?.type?.value ?? bind.loc,
          bind.type,
          [subjectType],
        ),
      );
    }
  }
  return diagnostics;
}

// checkPropBinding
// A `<bind prop="x">` (§13.1): the generator writes its bind method into a
// layout + C++ widget's generated base, and that method's observer calls prop
// x's setter. So the manifest must be a hybrid, `setter=` must not also be
// written (the method is generated under the binding's name), the prop must be
// the widget's own and declare a setter, the subject type must be the one the
// prop takes, and the name must not hide a binding the base class already has.
// Each diagnostic points at the attribute to change.
//   manifest  — the declaring manifest, as declared
//   bind      — a binding carrying `prop`
//   inherited — the bindings of the class it extends
function checkPropBinding(manifest: WidgetManifest, bind: BindDef, inherited: readonly BindDef[]): readonly Diagnostic[] {
  const propName = bind.prop ?? '';
  const propLoc = bind.attributeLocs?.prop?.value ?? bind.loc;
  const where = `Widget '${manifest.name}' declares <bind name="${bind.name}" prop="${propName}">`;

  // --- Step 1: Only a hybrid has a generated base to write the method into ---
  if (!isHybrid(manifest)) {
    const instead = isDrawingElement(manifest)
      ? `A drawing element binds its own prop with setter="${propName}".`
      : manifest.view !== undefined
        ? `A layout-only widget has no class to call a setter on: bind an element inside its <view> instead, ` +
          `or give the widget a C++ class (extends=) to make it a layout + C++ widget.`
        : `Write setter= naming a bind method your class declares, or give the widget a <view> to make it a ` +
          `layout + C++ widget.`;
    return [
      createDiagnostic(
        DIAGNOSTIC_CODES.INAPPLICABLE_BIND_PROP,
        `${where}, but prop= is generated only for a layout + C++ widget (a <view> and extends=). ${instead}`,
        propLoc,
        propName,
      ),
    ];
  }

  // --- Step 2: The method is generated under the binding's own name ---
  const diagnostics: Diagnostic[] = [];
  const setterLoc = bind.attributeLocs?.setter;
  if (setterLoc !== undefined) {
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.OVERCONSTRAINED,
        `${where} and setter="${bind.setter}". With prop= the generated base writes the bind method ` +
          `'${bind.name}' itself, so there is no setter to name: remove setter=.`,
        setterLoc.name,
        'setter',
      ),
    );
  }
  if (inherited.some((candidate) => candidate.name === bind.name)) {
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.DUPLICATE_NAME,
        `${where}, but '${manifest.extends ?? ''}' already has a binding named '${bind.name}', which the ` +
          `generated method would hide. Name the binding after its prop, e.g. name="bind_${propName}".`,
        bind.attributeLocs?.name?.value ?? bind.loc,
        bind.name,
      ),
    );
  }

  // --- Step 3: The prop is the widget's own, with a setter to call ---
  const own = manifest.api?.props ?? [];
  const prop = own.find((candidate) => candidate.name === propName);
  if (prop === undefined) {
    const settable = own.filter((candidate) => candidate.setter !== undefined).map((candidate) => candidate.name);
    const closest = findClosest(propName, settable);
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.UNKNOWN_PROP,
        `${where}, but '${manifest.name}' declares no prop '${propName}' in its <api>` +
          `${settable.length > 0 ? `; its props with a setter are ${settable.map((name) => `'${name}'`).join(', ')}` : ''}.`,
        propLoc,
        propName,
        closest.length > 0 ? closest : settable,
      ),
    );
    return diagnostics;
  }
  if (prop.setter === undefined) {
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.MISSING_REQUIRED,
        `${where}, but prop '${prop.name}' declares no setter=, so there is no method for the binding to ` +
          `call. Add setter="set_${prop.name}" to the <prop> and declare it on the class.`,
        propLoc,
        propName,
      ),
    );
    return diagnostics;
  }

  // --- Step 4: The subject type is the one the prop takes ---
  const subjectType = SUBJECT_TYPE_OF_PROP[prop.type];
  if (subjectType === undefined) {
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.TYPE_MISMATCH,
        `${where}, but prop '${prop.name}' is of type '${prop.type}', which no subject carries. A bound prop ` +
          `is an int, a bool or a string.`,
        propLoc,
        propName,
      ),
    );
  } else if (subjectType !== bind.type) {
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.TYPE_MISMATCH,
        `${where} type="${bind.type}", but prop '${prop.name}' is of type '${prop.type}' and takes a ` +
          `'${subjectType}' subject. Declare type="${subjectType}".`,
        bind.attributeLocs?.type?.value ?? bind.loc,
        bind.type,
        [subjectType],
      ),
    );
  }
  return diagnostics;
}

// bindingAliasDiagnostic
// The one diagnostic for a `<bind>` that reaches a setter under another name (§13.1).
// A geometry setter gets [D-20]'s consequence, since origin, clamp and anchor are
// keyed by name; any other gets [UD-5]'s, since the editor would show a name the
// runtime does not use.
//   manifest — the declaring manifest
//   bind     — the offending `<bind>`
//   expected — the inherited binding name(s) to write instead
//   origin   — whose setter it is: 'inherited' from an ancestor, or the drawing
//              element's 'own' prop, which words the cause accordingly
function bindingAliasDiagnostic(
  manifest: WidgetManifest,
  bind: BindDef,
  expected: readonly string[],
  origin: 'inherited' | 'own',
): Diagnostic {
  const geometry = expected.some((name) => geometryBindingNamed(name) !== undefined);
  const names = expected.map((name) => `name="${name}"`).join(' or ');
  const consequence = geometry
    ? `geometry bindings keep their names so origin and clamping apply, and under another name the ` +
      `generated call does not compile`
    : `the editor's property panel and diagnostics would show '${bind.name}', a name the runtime ` +
      `does not use`;
  const cause =
    origin === 'own'
      ? `binds its own prop '${bind.setter}' under another name`
      : `reaches a setter that is bound under another name`;
  return createDiagnostic(
    DIAGNOSTIC_CODES.BINDING_ALIAS,
    `Widget '${manifest.name}' declares <bind name="${bind.name}" setter="${bind.setter}">, which ` +
      `${cause}. Write ${names}: ${consequence}.`,
    // The name is what must change, so the diagnostic points at it.
    bind.attributeLocs?.name?.value ?? bind.loc,
    bind.name,
    expected,
  );
}

// schemaVersionProblem
// What is wrong with the schema version a project declares, if anything
// (§15.4). A superseded version is known, not merely unknown, so the message
// names what changed rather than what an unrecognised string gets
// (rules/03-versioning.md: a break must be diagnosable, never silent). A newer
// one offers no suggestion: declaring an older version would only move the
// errors to the words it does not have.
//   project — the project, with its `schema` as written
//   current — the schema to judge by
function schemaVersionProblem(project: ValidateInput['project'], current: SchemaVersion): Diagnostic | undefined {
  const expected = formatSchemaVersion(current);
  const refuse = (code: string, message: string, suggestions?: readonly string[]): Diagnostic =>
    createDiagnostic(code, message, project.loc, project.schema || undefined, suggestions);
  switch (schemaStanding(project.schema, current)) {
    case 'accepted':
      return undefined;
    case 'newer':
      return refuse(
        DIAGNOSTIC_CODES.UNKNOWN_SCHEMA_VERSION,
        `Schema version '${project.schema}' is newer than this u8g2gl knows ('${expected}'). Update u8g2gl to use this project.`,
      );
    case 'superseded':
      return refuse(
        DIAGNOSTIC_CODES.DEPRECATED_SCHEMA_VERSION,
        `Schema version '${project.schema}' is no longer supported (now '${expected}'). ` +
          `Declare schema="${expected}". That is all a project needs if it uses none of these; change each one it does use:\n` +
          (schemaMigration(project.schema) ?? []).map((change, i) => `  ${i + 1}. ${change}`).join('\n'),
        [expected],
      );
    case 'unknown':
      return refuse(
        DIAGNOSTIC_CODES.UNKNOWN_SCHEMA_VERSION,
        `Unknown schema version '${project.schema || ''}'. Expected '${expected}'.`,
        [expected],
      );
  }
}

/**
 * Validates document schema structure, version, and required attributes.
 *
 * @param input   The parsed project.
 * @param current The schema its version is judged by; the tests pass one that
 *                does not exist yet.
 */
export function validateSchema(input: ValidateInput, current: SchemaVersion = CURRENT_SCHEMA): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const { project, globals, screens, manifests } = input;

  // --- 1. Project-level schema validation ---
  if (project) {
    const problem = schemaVersionProblem(project, current);
    if (problem !== undefined) {
      diagnostics.push(problem);
    }

    if (!project.name) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          "Missing required attribute 'name' on <u8g2gl>.",
          project.loc,
          'name',
        ),
      );
    }

    if (!project.version) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          "Missing required attribute 'version' on <u8g2gl>.",
          project.loc,
          'version',
        ),
      );
    }

    if (project.targets) {
      for (const target of project.targets) {
        if (!target.name) {
          diagnostics.push(
            createDiagnostic(
              DIAGNOSTIC_CODES.MISSING_REQUIRED,
              "Missing required attribute 'name' on <target>.",
              target.loc,
              'name',
            ),
          );
        }

        // A target with no display yet is unfinished, not broken (§5.1): a
        // warning here, at the target's tag; `generate` raises the same code
        // to an error for the target it builds.
        if (!target.setup) {
          diagnostics.push({
            ...createDiagnostic(
              DIAGNOSTIC_CODES.TARGET_NO_DISPLAY,
              `Target '${target.name}' has no display yet: choose one in the designer's display picker, or write <display setup="U8G2_…" /> inside the <target>.`,
              target.loc,
              // The tag is what the location points at, so the caret spans it.
              '<target',
            ),
            severity: 'warning',
          });
        }

        const budgetDiagnostic = checkRange('target', 'ram_budget', target.ramBudget, `target '${target.name}'`, target.loc);
        if (budgetDiagnostic) {
          diagnostics.push(budgetDiagnostic);
        }

        if (target.rotation && !VALID_ROTATIONS.has(target.rotation)) {
          diagnostics.push(
            createDiagnostic(
              DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
              `Invalid rotation '${target.rotation}' on target '${target.name}'. Expected one of: ${Array.from(VALID_ROTATIONS).join(', ')}.`,
              target.loc,
              target.rotation,
              Array.from(VALID_ROTATIONS),
            ),
          );
        }
      }
    }

    // --- 1b. <output prefix> cannot be honoured (§13.4, PR-04 WO9) ---
    // `<output prefix>` has been parsed since PR-02 and read by nothing, so an
    // author could set it and quietly get `ui_` anyway (PR-04 WO5b finding 4).
    // It cannot be made to mean anything: §13.4 fixes every generated identifier
    // at `ui_` — `ui_screen_home_init`, `ui_subject_temperature`,
    // `ui_style_header` — and §13.7's file names are that same stem, so a prefix
    // could only rename the files while the identifiers inside them kept `ui_`.
    // That is precisely the mismatch §13.4's "never silently renamed" rule
    // exists to prevent: generated code must read against the author's XML.
    //
    // So it is diagnosed rather than accepted silently. `prefix="ui_"` is
    // allowed: it asks for exactly what the generator already does, so it is a
    // redundant restatement rather than a request that cannot be met, and
    // erroring on it would reject a harmless document.
    // --- 1c. <output dir> must stay inside the project (§13.10, PR-04 WO12) ---
    // §13.10 draws the boundary and the writer enforces it *relative to the
    // directory it is handed* — so `dir="../src"` validated cleanly and the
    // writer, pointed at the application's own sources, would happily delete any
    // file there carrying the GENERATED marker. Checked lexically rather than by
    // resolving a real path, because this module is isomorphic and `src/core/`
    // may not touch the filesystem or `node:path` (typescript.md §1); a lexical
    // check is also the stricter one, since it refuses an absolute path outright
    // instead of asking whether it happens to land inside the project today.
    const dir = project.output?.dir;
    if (dir !== undefined && outputDirEscapes(dir)) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.OUTPUT_DIR_OUTSIDE_PROJECT,
          `'dir="${dir}"' on <output> resolves outside the project. U8G2GL generates only into the ` +
            `configured output directory and never into the application's own sources, and the writer ` +
            `deletes stale generated files anywhere beneath the directory it is given. Name a ` +
            `directory inside the project, such as dir="generated".`,
          project.output?.loc ?? project.loc,
          dir,
          ['generated'],
        ),
      );
    }

    const prefix = project.output?.prefix;
    if (prefix !== undefined && prefix !== GENERATED_IDENTIFIER_PREFIX) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
          `'prefix="${prefix}"' on <output> cannot be honoured: every generated identifier ` +
            `starts with '${GENERATED_IDENTIFIER_PREFIX}', and the generated file names are that ` +
            `same stem, so a prefix would leave the file names disagreeing with the identifiers ` +
            `inside them. Remove it, or write prefix="${GENERATED_IDENTIFIER_PREFIX}".`,
          project.output?.loc ?? project.loc,
          prefix,
          [GENERATED_IDENTIFIER_PREFIX],
        ),
      );
    }
  }

  // --- 2. Globals schema validation ---
  if (globals) {
    for (const c of globals.consts ?? []) {
      if (!c.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            "Missing required attribute 'name' on <const>.",
            c.loc,
            'name',
          ),
        );
      }
      if (!c.type) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'type' on const '${c.name}'.`,
            c.loc,
            'type',
          ),
        );
      } else if (c.type !== 'int' && c.type !== 'string') {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
            `Invalid type '${c.type}' on const '${c.name}'. Expected 'int' or 'string'.`,
            c.loc,
            c.type,
            ['int', 'string'],
          ),
        );
      }
      if (c.value === undefined || c.value === '') {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'value' on const '${c.name}'.`,
            c.loc,
            'value',
          ),
        );
      } else if (c.type === 'int') {
        // §7.2: constants are validated where they are declared, not only where
        // used — an unused bad constant was otherwise never reported. The literal
        // rule is the resolver's own, so declaration and use cannot disagree.
        const literal = integerLiteralValue(c.value);
        if (literal === undefined) {
          diagnostics.push(
            createDiagnostic(
              DIAGNOSTIC_CODES.NON_INTEGER_CONSTANT,
              `Constant '${c.name}' is an <int> whose value '${c.value}' is not an integer literal.`,
              c.loc,
              c.value,
            ),
          );
        } else if (literal < INT32_MIN || literal > INT32_MAX) {
          diagnostics.push(
            createDiagnostic(
              DIAGNOSTIC_CODES.INTEGER_OVERFLOW,
              `Constant '${c.name}' has value ${c.value}, outside the int32_t range ` +
                `(${INT32_MIN}..${INT32_MAX}) an <int> holds.`,
              c.loc,
              c.value,
            ),
          );
        }
      }
      // §7.2: the built-in constant names are reserved. A <const> of that name
      // could never be used — the built-in always wins — so it is an error at the
      // declaration rather than a silent shadow.
      if (c.name && BUILTIN_CONSTANTS.includes(c.name)) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.INVALID_NAME,
            `Constant name '${c.name}' is reserved: '#${c.name}' is a built-in the resolver supplies, ` +
              `so this declaration could never be used. Rename it.`,
            c.loc,
            c.name,
          ),
        );
      }
    }

    for (const s of globals.subjects ?? []) {
      if (!s.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            "Missing required attribute 'name' on <subject>.",
            s.loc,
            'name',
          ),
        );
      }
      if (!s.type) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'type' on subject '${s.name}'.`,
            s.loc,
            'type',
          ),
        );
      } else if (!VALID_SUBJECT_TYPES.has(s.type)) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
            `Invalid type '${s.type}' on subject '${s.name}'. Expected one of: ${Array.from(VALID_SUBJECT_TYPES).join(', ')}.`,
            s.loc,
            s.type,
            Array.from(VALID_SUBJECT_TYPES),
          ),
        );
      }
      const rangeDiagnostic = checkRange('subject-string', 'max_len', s.maxLen, `subject '${s.name}'`, s.loc);
      if (rangeDiagnostic) {
        diagnostics.push(rangeDiagnostic);
      }
      if (s.type === 'series') {
        diagnostics.push(...checkSeries(s));
      }
      const valueDiagnostic = checkSubjectValue(s);
      if (valueDiagnostic) {
        diagnostics.push(valueDiagnostic);
      }
      if (isEnumSubject(s)) {
        diagnostics.push(...checkEnumSubject(s));
      }
    }

    for (const style of globals.styles ?? []) {
      diagnostics.push(...checkStyleValues(style, manifests));
      if (!style.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            "Missing required attribute 'name' on <style>.",
            style.loc,
            'name',
          ),
        );
      }
    }

    for (const font of globals.fonts ?? []) {
      if (!font.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            "Missing required attribute 'name' on font declaration.",
            font.loc,
            'name',
          ),
        );
      }
      if (font.kind === 'bdf' && !font.src) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'src' on BDF font '${font.name}'.`,
            font.loc,
            'src',
          ),
        );
      }
      if (font.kind === 'bdf' && font.range !== undefined) {
        // Same grammar module compileBdf() uses to translate `range` for bdfconv, so
        // `validate` and codegen cannot disagree about what a range means.
        const parsedRange = parseBdfRange(font.range);
        if (!parsedRange.ok) {
          diagnostics.push(
            createDiagnostic(
              DIAGNOSTIC_CODES.MALFORMED_BDF_RANGE,
              `Malformed 'range' on BDF font '${font.name}': ${parsedRange.reason}`,
              font.loc,
              'range',
            ),
          );
        }
      }
    }

    for (const img of globals.images ?? []) {
      if (!img.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            "Missing required attribute 'name' on image declaration.",
            img.loc,
            'name',
          ),
        );
      }
      if (!img.src) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'src' on image '${img.name}'.`,
            img.loc,
            'src',
          ),
        );
      }
      if (img.kind === 'convert') {
        // §14.2: the attributes `<convert>` already has, judged from the one
        // definition the asset step also consults.
        for (const problem of convertDeclProblems(img.name, img)) {
          diagnostics.push(
            createDiagnostic(
              problem.attribute === 'mode' ? DIAGNOSTIC_CODES.INVALID_ENUM_VALUE : DIAGNOSTIC_CODES.TYPE_MISMATCH,
              problem.message,
              img.loc,
              problem.offendingText,
              problem.suggestions,
            ),
          );
        }
      }
    }
  }

  // --- 3. Screen schema validation ---
  for (const screen of screens ?? []) {
    for (const style of screen.styles ?? []) {
      diagnostics.push(...checkStyleValues(style, manifests));
    }
    if (!screen.name) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          "Missing required attribute 'name' on <screen>.",
          screen.loc,
          'name',
        ),
      );
    }
    if (!screen.view) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          `Missing required <view> container in screen '${screen.name}'.`,
          screen.loc,
          'view',
        ),
      );
    }
    if (screen.view?.focusRing) {
      for (const entry of screen.view.focusRing.entries) {
        if (!entry.name) {
          diagnostics.push(
            createDiagnostic(
              DIAGNOSTIC_CODES.MISSING_REQUIRED,
              `Missing required attribute 'name' on <focus> entry in screen '${screen.name}'.`,
              entry.loc,
              'name',
            ),
          );
        }
      }
    }

  }

  // --- 4. Composite schema validation ---
  // Declared, not effective, manifests: these checks are about what a file
  // itself declares, so an inherited prop is reported once, against its owner.
  for (const component of manifests.declaredComposites) {
    if (!component.name) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          "Missing required attribute 'name' on composite <widget>.",
          component.loc,
          'name',
        ),
      );
    }

    for (const prop of component.api?.props ?? []) {
      if (!prop.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'name' on <prop> in composite '${component.name}'.`,
            prop.loc,
            'name',
          ),
        );
      }
      if (!prop.type) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'type' on prop '${prop.name}' in composite '${component.name}'.`,
            prop.loc,
            'type',
          ),
        );
      } else if (!VALID_PROP_TYPES.has(prop.type)) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
            `Invalid type '${prop.type}' on prop '${prop.name}' in composite '${component.name}'. Expected one of: ${Array.from(VALID_PROP_TYPES).join(', ')}.`,
            prop.loc,
            prop.type,
            Array.from(VALID_PROP_TYPES),
          ),
        );
      }
      const contradiction = checkRequiredWithDefault(prop, `composite '${component.name}'`);
      if (contradiction) {
        diagnostics.push(contradiction);
      }
      diagnostics.push(...checkPropBounds(prop, `composite '${component.name}'`));
    }
  }

  // --- 5. Widget manifest schema validation ---
  for (const manifest of manifests.declaredWidgets) {
    if (!manifest.name) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          "Missing required attribute 'name' on <widget>.",
          manifest.loc,
          'name',
        ),
      );
    }
    // The `extends` rule (PR-04 WO3). `extends` names real C++ inheritance
    // (§6.5), so whether it is required follows from whether there is a class:
    //   - `setter=` props mean a class, which must name its base — except the
    //     root class manifest, which is the base;
    //   - `draw=` props only mean a drawing element with no class ([D-18]),
    //     which therefore has nothing to extend;
    //   - a composite (declaredComposites, not this loop) needs none, because
    //     the registry supplies u8g2gl_obj.
    // A manifest with neither kind of prop is left alone: an `<api>` with no
    // new props is how §6.5 says to give an existing class a manifest.
    //
    // A manifest mixing the two kinds (PR-04 WO5a) is reported instead of either
    // `extends` diagnostic: [D-18] gives an element one emission target or the
    // other, so neither `extends` answer would be right until it picks one. A
    // single prop carrying both is the per-prop OVERCONSTRAINED error below,
    // not a mixed manifest, so each kind is found among props declaring only it.
    const props = manifest.api?.props ?? [];
    const hasSetterProp = props.some((p) => p.setter !== undefined);
    const setterOnlyProp = props.find((p) => p.setter !== undefined && p.draw === undefined);
    const drawOnlyProp = props.find((p) => p.draw !== undefined && p.setter === undefined);
    if (setterOnlyProp && drawOnlyProp) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MIXED_EMISSION_TARGETS,
          `Widget '${manifest.name}' mixes two kinds of prop: prop '${setterOnlyProp.name}' declares ` +
            `setter="${setterOnlyProp.setter}" and prop '${drawOnlyProp.name}' declares ` +
            `draw="${drawOnlyProp.draw}". A manifest declares setter= props (an element with a ` +
            `class) or draw= props (a drawing element), never both.`,
          manifest.loc,
          `${setterOnlyProp.name}, ${drawOnlyProp.name}`,
        ),
      );
    } else if (hasSetterProp && !manifest.extends && manifest.name !== ROOT_CLASS_MANIFEST) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          `Missing required attribute 'extends' on widget '${manifest.name}'.`,
          manifest.loc,
          'extends',
        ),
      );
    } else if (isDrawingElement(manifest) && manifest.extends !== undefined) {
      diagnostics.push(
        createDiagnostic(
          DIAGNOSTIC_CODES.DRAWING_ELEMENT_EXTENDS,
          `Drawing element '${manifest.name}' declares extends="${manifest.extends}", but a ` +
            `drawing element (draw= props only) has no class to inherit from; remove 'extends'.`,
          // The fix is to delete the attribute, not to change its value, so
          // this points at the attribute's name.
          manifest.extendsLoc?.name ?? manifest.loc,
          'extends',
        ),
      );
    }
    for (const prop of manifest.api?.props ?? []) {
      if (!prop.name) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'name' on prop in widget '${manifest.name}'.`,
            prop.loc,
            'name',
          ),
        );
      }
      if (!prop.type) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Missing required attribute 'type' on prop '${prop.name}' in widget '${manifest.name}'.`,
            prop.loc,
            'type',
          ),
        );
      } else if (!VALID_PROP_TYPES.has(prop.type) && !(prop.type === 'images' && manifests.get(manifest.name)?.origin === 'framework')) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
            `Invalid type '${prop.type}' on prop '${prop.name}' in widget '${manifest.name}'. Expected one of: ${Array.from(VALID_PROP_TYPES).join(', ')}.`,
            prop.loc,
            prop.type,
            Array.from(VALID_PROP_TYPES),
          ),
        );
      } else if (prop.type === 'points' && prop.setter !== undefined && prop.draw === undefined) {
        // Its corners are a constant beside the draw call; a setter has nowhere to keep them.
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.TYPE_MISMATCH,
            `Prop '${prop.name}' in widget '${manifest.name}' is type="points", which only a drawing takes: ` +
              `give it draw= in place of setter=.`,
            prop.loc,
            'points',
          ),
        );
      }
      const contradiction = checkRequiredWithDefault(prop, `widget '${manifest.name}'`);
      if (contradiction) {
        diagnostics.push(contradiction);
      }
      diagnostics.push(...checkPropBounds(prop, `widget '${manifest.name}'`));
      // A property reaches the display through exactly one of two emission
      // targets ([D-18], §13.1): `setter` for a method on the element's own
      // class, or `draw` for a free `u8g2gl_draw_*` function on a drawing
      // element with no class. WO4 made `setter` optional and added `draw`
      // as its alternative; requiring `setter` unconditionally here (as
      // before WO4) meant every `draw=` prop drew a spurious diagnostic.
      if (!prop.setter && !prop.draw) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.MISSING_REQUIRED,
            `Prop '${prop.name}' in widget '${manifest.name}' must declare exactly one of 'setter' or 'draw'; neither is present.`,
            prop.loc,
            'setter',
          ),
        );
      } else if (prop.setter && prop.draw) {
        diagnostics.push(
          createDiagnostic(
            DIAGNOSTIC_CODES.OVERCONSTRAINED,
            `Prop '${prop.name}' in widget '${manifest.name}' must declare exactly one of 'setter' or 'draw'; both are present.`,
            prop.loc,
            'setter, draw',
          ),
        );
      }
    }
    diagnostics.push(...checkBindDeclarations(manifest, manifests));
  }

  // --- 6. Composite `<bind>` declarations: the same rule as a class's ---
  for (const composite of manifests.declaredComposites) {
    diagnostics.push(...checkBindDeclarations(composite, manifests));
  }

  // --- 7. What each `<api>` says about itself and its class ---
  // Every declaration, framework and project, plain and composite: the
  // framework's own manifests are held to the same rules as an author's.
  const declared = [...manifests.declaredWidgets, ...manifests.declaredComposites];
  const perManifest = (check: (manifest: WidgetManifest) => readonly Diagnostic[]): void => {
    for (const manifest of declared) diagnostics.push(...check(manifest));
  };
  perManifest(checkPaletteMetadata);
  perManifest(checkIcon);
  perManifest((manifest) => checkPropReferences(manifest, manifests));
  perManifest(checkDataDeclarations);
  perManifest(checkElementDeclarations);
  perManifest(checkEventDeclarations);
  perManifest((manifest) => checkBufferDeclarations(manifest, manifests.get(manifest.name)?.origin === 'framework'));

  return diagnostics;
}

// checkIcon
// The rule for one manifest's `<api icon>`: a name in the vendored set.
//   manifest — a declared manifest
function checkIcon(manifest: WidgetManifest): Diagnostic[] {
  const { icon, iconLoc } = manifest.api;
  const found = icon === undefined ? undefined : iconValueProblem(icon);
  if (icon === undefined || found === undefined) return [];
  return [
    createDiagnostic(
      DIAGNOSTIC_CODES.INVALID_ICON,
      `Widget '${manifest.name}' <api icon> ${found.problem} (an icon is a Lucide name from the vendored set).`,
      iconLoc?.value ?? manifest.api.loc ?? manifest.loc,
      icon === '' ? 'icon' : icon,
      found.suggestions,
    ),
  ];
}

// checkPropReferences
// The props a manifest names by `unused` on `<api>`, by `excludes`, `used_when`,
// `needs` and `drawn_in` on a `<prop>`, by `icons` on a `<choice>`, and by `column_each` on a `<bind>`: each must be one
// the element takes, or the mark does nothing.
//   manifest  — a declared manifest
//   manifests — the registry, for what it inherits
function checkPropReferences(manifest: WidgetManifest, manifests: ValidateInput['manifests']): Diagnostic[] {
  const props = (manifests.get(manifest.name)?.api ?? manifest.api).props.map((prop) => prop.name);
  const problem = (name: string, where: string, loc: SourceLocation | undefined): Diagnostic[] =>
    props.includes(name)
      ? []
      : [
          createDiagnostic(
            DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
            `${where} in widget '${manifest.name}' names '${name}', which is not a property it takes.`,
            loc,
            name,
            findClosest(name, props),
          ),
        ];
  return [
    ...(manifest.api.unused ?? []).flatMap((name) => problem(name, '<api unused>', manifest.api.unusedLoc?.value)),
    ...manifest.api.props.flatMap((prop) =>
      prop.excludes === undefined ? [] : problem(prop.excludes, `excludes= on prop '${prop.name}'`, prop.loc),
    ),
    ...manifest.api.props.flatMap((prop) => [
      ...(prop.usedWhen === undefined
        ? []
        : problem(propConditionOf(prop.usedWhen)?.prop ?? prop.usedWhen, `used_when= on prop '${prop.name}'`, prop.loc)),
      ...(prop.needs === undefined ? [] : problem(prop.needs, `needs= on prop '${prop.name}'`, prop.loc)),
      ...(prop.drawnIn === undefined ? [] : problem(prop.drawnIn, `drawn_in= on prop '${prop.name}'`, prop.loc)),
    ]),
    ...(manifest.api.choice?.icons ?? []).flatMap((name) => problem(name, '<choice icons>', undefined)),
    ...manifest.api.bindings.flatMap((binding) =>
      binding.columnEach === undefined
        ? []
        : problem(propConditionOf(binding.columnEach)?.prop ?? binding.columnEach, `column_each= on '${binding.name}'`, binding.loc),
    ),
  ];
}

// checkPaletteMetadata
// The rule for one manifest's `<api>`, attribute by attribute in
// PALETTE_METADATA_KEYS order.
//   manifest — a declared manifest
function checkPaletteMetadata(manifest: WidgetManifest): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const { api } = manifest;
  for (const key of PALETTE_METADATA_KEYS) {
    const value = api[key];
    const loc = api.metadataLocs?.[key];
    if (value === undefined) continue;

    const limit = PALETTE_METADATA_LIMITS[key];
    const length = Array.from(value).length;
    const problem =
      value === ''
        ? `is empty; write what it should say, or remove the attribute`
        : /[\r\n]/.test(value)
          ? `runs over more than one line; it must be a single line`
          : length > limit
            ? `is ${length} characters, over the limit of ${limit}`
            : undefined;
    if (problem === undefined) continue;
    diagnostics.push(
      createDiagnostic(
        DIAGNOSTIC_CODES.INVALID_PALETTE_METADATA,
        `Widget '${manifest.name}' <api ${key}> ${problem} (palette metadata: at most ${limit} ` +
          `characters on one line).`,
        loc?.value ?? api.loc ?? manifest.loc,
        value === '' ? key : value,
      ),
    );
  }
  return diagnostics;
}
