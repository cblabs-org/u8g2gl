/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/samples/sample-set.ts
 * Purpose: The sample-set file format, `samples/<set>.json`, and its checks
 *          against the project (ui_spec §11). A set is data, never compiled:
 *          `generate` ignores `samples/`, and nothing in a set reaches the
 *          firmware. It gives the designer's canvas, and a test run, values
 *          for the subjects and rows for the collection widgets, so one
 *          layout can be seen with the data it will really show.
 * Description: The format:
 *
 *                  { "u8g2gl_samples": 1,
 *                    "screens": [ "<screen file>", … ],
 *                    "values": { "<subject>": <value>, … },
 *                    "rows": { "<screen file>": { "<element>": [ { "<field>": <value>, … }, … ] } } }
 *
 *              `values` is keyed by subject name; `rows` by the screen's
 *              project-relative file, then the element's name; each row is an
 *              object keyed by the manifest's `<field>` names, a repeated field
 *              an array. A subject the set leaves out keeps its initial value.
 *
 *              Which screens a set fits (`sampleSetFit()`, ui_spec §11.1): the
 *              ones its optional `screens` lists; without it, the ones its
 *              rows name; with neither, every screen. The designer offers a
 *              screen its own sets first, and Run checks a screen against
 *              its own sets only.
 *
 *              `checkSampleSet()` reads the text with positions and reports
 *              each problem with the set's file, the value's line and column,
 *              and its JSON path. A set that does not parse, or has an unknown
 *              version, is an error and applies nothing. Everything else is a
 *              warning, and only the value or row at fault is left out: the
 *              rest of the set still applies, and what applies has been
 *              checked as the bridge checks it, so the bridge's all-or-nothing
 *              `applyCollectionData` is never handed a row it would refuse.
 *
 * Exports:
 * - SAMPLE_SET_VERSION:     The format version this designer writes and reads
 * - SAMPLES_DIRECTORY:      Where sets live in a project
 * - WIDGET_PREVIEWS_PATH:   The one file in that directory that is not a set
 * - SAMPLE_CODES:           The stable codes of a set's problems
 * - SampleScalar, SampleCell, SampleRow, SampleSetDocument: The format's values
 * - AppliedSampleSet:       What of a set checks clean, ready for the bridge
 * - SampleSetCheck:         A check's problems and what applies
 *
 *     Paths:
 *     - isSampleSetPath():  Whether a project path is a set
 *     - sampleSetName():    A set's name from its path
 *     - sampleSetPath():    A set's path from its name
 *     - validSetName():     Whether a name can be a set's file name
 *
 *     Fit:
 *     - SampleSetFit:       Which screens a set fits
 *     - sampleSetFit():     A set's fit, from its text
 *     - fitsScreen():       Whether a fit includes a screen file
 *
 *     Checking:
 *     - checkSampleSet():   A set's text against the project
 *     - subjectValueProblem(): Why a value cannot be a subject's, if it cannot
 *     - seriesValueProblem(): Why readings cannot be a series's, and which one
 *     - fieldValueProblem(): Why a value cannot be a field's, if it cannot
 *     - jsonPath():         A JSON path as a problem names it
 *     - checkRows():        One collection's rows against its <data> block
 *     - cleanRows():        The rows of a plain array that check clean
 *     - RowProblemReport:   Where a row check's problems go
 *
 *     Writing:
 *     - emptySampleSet():   A set with nothing in it
 *     - readSampleSetDocument(): A set's text as a plain document, leniently
 *     - serialiseSampleSet(): A document as the file's text
 *
 *     Applying:
 *     - NO_SAMPLES:         The applied set of no set
 *     - sampleValuesJson(): The initial values with a set's over them
 *     - collectionDataJson(): A screen's rows, as `applyCollectionData` takes them
 */

import type { Diagnostic, Severity } from '../schema/diagnostic.js';
import { TIME_MAX, utf8ByteLength, type SeriesReading } from '../schema/globals.js';
import { SAMPLE_CODES } from '../schema/problem-codes.js';
import { stringCapacity } from '../schema/project-vocabulary.js';
import { lineColumnAt, plainValue, readLocatedJson, type LocatedMember, type LocatedValue } from './located-json.js';
import type { SampleBlock, SampleCollection, SampleField, SampleShape, SampleSubject } from './sample-shape.js';

/** The format version: the `u8g2gl_samples` member's value. */
export const SAMPLE_SET_VERSION = 1;

/** The project directory sets live in, one file each. */
export const SAMPLES_DIRECTORY = 'samples';

/** The stable codes of a set's problems, listed with every other code. */
export { SAMPLE_CODES };

/** A subject's value, or a single field's. */
export type SampleScalar = string | number | boolean;
/** A series's readings, the oldest first; null is a missing one. */
export type SampleReadings = readonly (number | null)[];
/** What a set gives a subject: one value, or a series's readings. */
export type SampleValue = SampleScalar | SampleReadings;
/** A field's value in a row: a scalar, or a repeated field's array of strings. */
export type SampleCell = SampleScalar | readonly string[];
/** One row, keyed by field name. */
export type SampleRow = Readonly<Record<string, SampleCell>>;

/**
 * A set as a plain document: what the file holds, kept as written so the view
 * can show, and an edit preserve, even a value that does not check. Writers
 * replace a member and serialise the whole.
 */
export interface SampleSetDocument {
  u8g2gl_samples: unknown;
  values: Record<string, unknown>;
  rows: Record<string, Record<string, unknown>>;
  /** Any other member, kept so an edit does not drop it. */
  [other: string]: unknown;
}

/** What of a set checks clean: the values, and each screen file's rows as the bridge takes them. */
export interface AppliedSampleSet {
  /** Subject values, by name. */
  readonly values: Readonly<Record<string, SampleValue>>;
  /** By screen file, then element, then data name: the rows. */
  readonly rows: ReadonlyMap<string, Readonly<Record<string, Readonly<Record<string, readonly SampleRow[]>>>>>;
}

/** One check: every problem, and what still applies. */
export interface SampleSetCheck {
  readonly problems: readonly Diagnostic[];
  readonly applied: AppliedSampleSet;
}

/** The applied set when no set is active, or a set applies nothing. */
export const NO_SAMPLES: AppliedSampleSet = { values: {}, rows: new Map() };

/**
 * The saved-frames file (`widget-previews.ts`, ui_spec §7.2): it sits beside
 * the sets, never compiled like them, but it is not a set, so the set rules
 * (the list, the switcher, a test run's cases) must never take it for one.
 * Declared here, where "which files are sets" is decided.
 */
export const WIDGET_PREVIEWS_PATH = `${SAMPLES_DIRECTORY}/widget-previews.json`;

/**
 * An array of only numbers and nulls, one to a line, as JSON.stringify() writes
 * it. It cannot match inside a string, which has no line ends of its own.
 */
const READING_LINES = /\[\n(?:\s*(?:null|-?\d[\d.eE+-]*),?\n)+\s*\]/g;

/** `samples/<name>.json`, one level deep. */
const SET_PATH = /^samples\/([^/]+)\.json$/;

/** A set name: what may be its file's name, portable across file systems. */
const SET_NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/;

/** The largest and least value an int subject holds (`int32_t`). */
const INT32 = { min: -2147483648, max: 2147483647 } as const;

/**
 * @brief Whether a project path is a sample set: `samples/<name>.json`, other
 *        than the saved-frames file.
 */
export function isSampleSetPath(path: string): boolean {
  return SET_PATH.test(path) && path !== WIDGET_PREVIEWS_PATH;
}

/** @brief A set's name from its path: `samples/typical.json` is `typical`. */
export function sampleSetName(path: string): string {
  return SET_PATH.exec(path)?.[1] ?? path;
}

/** @brief A set's path from its name. */
export function sampleSetPath(name: string): string {
  return `${SAMPLES_DIRECTORY}/${name}.json`;
}

/**
 * @brief Whether a name can be a set's: letters, digits, space, `_`, `.` and
 *        `-`, starting with a letter or digit, so its file name is portable.
 */
export function validSetName(name: string): boolean {
  return SET_NAME.test(name) && !name.endsWith('.') && name.length <= 64 && sampleSetPath(name) !== WIDGET_PREVIEWS_PATH;
}

/** @brief A set with nothing in it. */
export function emptySampleSet(): SampleSetDocument {
  return { u8g2gl_samples: SAMPLE_SET_VERSION, values: {}, rows: {} };
}

/**
 * @brief A set's text as a plain document, for an edit to change and write back.
 *
 * Lenient: whatever parses is kept, and a `values` or `rows` that is missing
 * or not an object starts empty. Text that does not parse gives undefined,
 * since an edit must not silently replace what the author wrote.
 *
 * @param text The file's text.
 */
export function readSampleSetDocument(text: string): SampleSetDocument | undefined {
  const read = readLocatedJson(text);
  if (!read.ok) return undefined;
  const plain = plainValue(read.value);
  if (!isRecord(plain)) return undefined;
  const values = isRecord(plain.values) ? plain.values : {};
  const rows: Record<string, Record<string, unknown>> = {};
  if (isRecord(plain.rows)) {
    for (const [file, elements] of Object.entries(plain.rows)) rows[file] = isRecord(elements) ? elements : {};
  }
  return { ...plain, u8g2gl_samples: plain.u8g2gl_samples ?? SAMPLE_SET_VERSION, values, rows };
}

/**
 * @brief A document as the file's text: two-space JSON, the version first,
 *        then `values` and `rows`, and a final newline.
 *
 * Deterministic: member order is the document's, which keeps the author's,
 * so an edit to one value changes one line of the diff. A series's readings are
 * one line, since a line for each would make a day of them 96.
 */
export function serialiseSampleSet(document: SampleSetDocument): string {
  const { u8g2gl_samples: version, values, rows, ...rest } = document;
  const text = JSON.stringify({ u8g2gl_samples: version, values, rows, ...rest }, null, 2);
  return `${text.replace(READING_LINES, (list) => list.replace(/\n\s*/g, ' ').replace('[ ', '[').replace(' ]', ']'))}\n`;
}

/**
 * Which screens a set fits (ui_spec §11.1): every screen, or exactly the
 * screen files listed. A set that does not parse fits every screen, as one
 * that says nothing about screens does: it applies nothing anyway.
 */
export type SampleSetFit = { readonly kind: 'every' } | { readonly kind: 'screens'; readonly screens: ReadonlySet<string> };

/** The fit of a set that names no screen. */
const FITS_EVERY: SampleSetFit = { kind: 'every' };

/**
 * @brief Which screens a set fits, from its text: those its `screens` lists;
 *        without that (or with one that is not an array of strings, which the
 *        check reports), those its `rows` name; with neither, every screen.
 *
 * @param text The set's text; undefined fits every screen.
 */
export function sampleSetFit(text: string | undefined): SampleSetFit {
  const document = text === undefined ? undefined : readSampleSetDocument(text);
  if (document === undefined) return FITS_EVERY;
  const listed = document.screens;
  if (Array.isArray(listed) && listed.every((entry) => typeof entry === 'string')) {
    return { kind: 'screens', screens: new Set(listed as string[]) };
  }
  const named = Object.keys(document.rows);
  return named.length > 0 ? { kind: 'screens', screens: new Set(named) } : FITS_EVERY;
}

/** @brief Whether a set of this fit is one of a screen file's own sets. */
export function fitsScreen(fit: SampleSetFit, screenFile: string | undefined): boolean {
  return fit.kind === 'every' || (screenFile !== undefined && fit.screens.has(screenFile));
}

/**
 * @brief Checks a set's text against the project.
 *
 * @param file  The set's project path, which every problem names.
 * @param text  Its text.
 * @param shape The project's subjects and collection instances.
 * @return The problems, sorted by position, and what checks clean.
 */
export function checkSampleSet(file: string, text: string, shape: SampleShape): SampleSetCheck {
  const problems: Diagnostic[] = [];
  const report = (severity: Severity, code: string, offset: number, path: readonly (string | number)[], what: string): void => {
    const { line, column } = lineColumnAt(text, offset);
    problems.push({ code, severity, file, line, column, message: path.length === 0 ? what : `${jsonPath(path)}: ${what}` });
  };

  // --- Step 1: JSON, an object, and a version this designer reads ---
  const read = readLocatedJson(text);
  if (!read.ok) {
    report('error', SAMPLE_CODES.JSON, read.offset, [], `not valid JSON: ${read.message}`);
    return { problems, applied: NO_SAMPLES };
  }
  if (read.value.kind !== 'object') {
    report('error', SAMPLE_CODES.SHAPE, read.value.offset, [], 'a sample set must be a JSON object');
    return { problems, applied: NO_SAMPLES };
  }
  const root = read.value;
  const version = member(root, 'u8g2gl_samples');
  if (version === undefined || version.value.kind !== 'number' || version.value.value !== SAMPLE_SET_VERSION) {
    report(
      'error',
      SAMPLE_CODES.VERSION,
      version?.value.offset ?? root.offset,
      ['u8g2gl_samples'],
      version === undefined
        ? `missing: a sample set starts "u8g2gl_samples": ${SAMPLE_SET_VERSION}`
        : `this designer reads version ${SAMPLE_SET_VERSION} of the sample-set format, not ${JSON.stringify(plainValue(version.value))}`,
    );
    return { problems, applied: NO_SAMPLES };
  }
  for (const other of root.members) {
    if (other.key !== 'u8g2gl_samples' && other.key !== 'screens' && other.key !== 'values' && other.key !== 'rows') {
      report('warning', SAMPLE_CODES.SHAPE, other.keyOffset, [other.key], 'not part of the sample-set format; expected "screens", "values" or "rows"');
    }
  }

  // --- Step 1b: The screens the set names, if it names them ---
  // Unknown screens are reported, as an unknown screen's rows are; a list of
  // the wrong shape is reported and ignored, so the set fits by its rows.
  let listed: Set<string> | undefined;
  const screensMember = member(root, 'screens');
  if (screensMember !== undefined) {
    const value = screensMember.value;
    if (value.kind !== 'array' || !value.items.every((item) => item.kind === 'string')) {
      report('warning', SAMPLE_CODES.SHAPE, value.offset, ['screens'], 'must be an array of screen files, as "rows" names them');
    } else {
      listed = new Set();
      value.items.forEach((item, index) => {
        if (item.kind !== 'string') return;
        listed?.add(item.value);
        if (!shape.screenFiles.has(item.value)) {
          report('warning', SAMPLE_CODES.UNKNOWN_SCREEN, item.offset, ['screens', index], 'the project has no screen in that file');
        }
      });
    }
  }

  // --- Step 2: The subject values ---
  const values: Record<string, SampleValue> = {};
  const valuesMember = member(root, 'values');
  if (valuesMember !== undefined) {
    if (valuesMember.value.kind !== 'object') {
      report('warning', SAMPLE_CODES.SHAPE, valuesMember.value.offset, ['values'], 'must be an object of subject values');
    } else {
      for (const entry of valuesMember.value.members) {
        const subject = shape.subjects.find((s) => s.name === entry.key);
        if (subject === undefined) {
          report('warning', SAMPLE_CODES.UNKNOWN_SUBJECT, entry.keyOffset, ['values', entry.key], 'globals.xml declares no subject of that name');
          continue;
        }
        const value = plainValue(entry.value);
        if (subject.type === 'series') {
          const wrong = seriesValueProblem(subject, value);
          if (wrong === undefined) {
            values[entry.key] = value as SampleReadings;
          } else {
            const item = wrong.index !== undefined && entry.value.kind === 'array' ? entry.value.items[wrong.index] : undefined;
            const path = ['values', entry.key, ...(wrong.index === undefined ? [] : [wrong.index])];
            report('warning', SAMPLE_CODES.VALUE, item?.offset ?? entry.value.offset, path, `${wrong.reason}; ignored, so the series is drawn empty`);
          }
          continue;
        }
        const problem = subjectValueProblem(subject, value);
        if (problem !== undefined) {
          report('warning', SAMPLE_CODES.VALUE, entry.value.offset, ['values', entry.key], `${problem}; ignored, so the value declared in globals.xml is drawn`);
          continue;
        }
        values[entry.key] = value as SampleScalar;
      }
    }
  }

  // --- Step 3: The rows, screen by screen and element by element ---
  const rows = new Map<string, Record<string, Record<string, SampleRow[]>>>();
  const rowsMember = member(root, 'rows');
  if (rowsMember !== undefined) {
    if (rowsMember.value.kind !== 'object') {
      report('warning', SAMPLE_CODES.SHAPE, rowsMember.value.offset, ['rows'], 'must be an object keyed by screen file');
    } else {
      for (const screen of rowsMember.value.members) {
        const path = ['rows', screen.key];
        if (!shape.screenFiles.has(screen.key)) {
          report('warning', SAMPLE_CODES.UNKNOWN_SCREEN, screen.keyOffset, path, 'the project has no screen in that file');
          continue;
        }
        // Still applied when chosen on that screen: the set is offered there
        // under Other sets, and a left-out list is more likely than unwanted rows.
        if (listed !== undefined && !listed.has(screen.key)) {
          report('warning', SAMPLE_CODES.SCREEN_NOT_LISTED, screen.keyOffset, path, '"screens" leaves this screen out, so the set is not one of its own sets');
        }
        if (screen.value.kind !== 'object') {
          report('warning', SAMPLE_CODES.SHAPE, screen.value.offset, path, 'must be an object keyed by element name');
          continue;
        }
        const byElement: Record<string, Record<string, SampleRow[]>> = {};
        for (const element of screen.value.members) {
          const accepted = checkCollection(screen.key, element, shape, path, report);
          if (accepted !== undefined) byElement[element.key] = accepted;
        }
        if (Object.keys(byElement).length > 0) rows.set(screen.key, byElement);
      }
    }
  }

  problems.sort((a, b) => a.line - b.line || a.column - b.column);
  return { problems, applied: { values, rows } };
}

/**
 * @brief Why a value cannot be a subject's, or undefined when it can.
 *
 * int: an integer in `int32_t`; time: 0 to `TIME_MAX`; bool: true or false;
 * series: an array of readings (seriesValueProblem());
 * string: a string no longer than the subject's `max_len`, or the default
 * without one, counted in UTF-8 bytes; enum: the name of one of its values, never a number (§8.1).
 */
export function subjectValueProblem(subject: SampleSubject, value: unknown): string | undefined {
  if (subject.values !== undefined) {
    // An enum subject takes a value's name, never its index (§8.1).
    const allowed = subject.values.join(', ');
    if (typeof value !== 'string') return `must be one of ${allowed}: ${subject.name} is an enum subject, set by a value's name`;
    return subject.values.includes(value) ? undefined : `'${value}' is not a value of ${subject.name}: one of ${allowed}`;
  }
  switch (subject.type) {
    case 'int':
      if (typeof value !== 'number' || !Number.isInteger(value)) return `must be an integer: ${subject.name} is an int subject`;
      if (value < INT32.min || value > INT32.max) return `${value} does not fit an int subject`;
      return undefined;
    case 'time':
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return `must be a whole number of seconds: ${subject.name} is a time subject`;
      return value > TIME_MAX ? `${value} does not fit a time subject, which holds up to ${TIME_MAX}` : undefined;
    case 'bool':
      return typeof value === 'boolean' ? undefined : `must be true or false: ${subject.name} is a bool subject`;
    case 'series': {
      const problem = seriesValueProblem(subject, value);
      return problem?.index === undefined ? problem?.reason : `reading ${problem.index + 1}: ${problem.reason}`;
    }
    case 'string': {
      if (typeof value !== 'string') return `must be a string: ${subject.name} is a string subject`;
      const length = utf8ByteLength(value);
      const capacity = stringCapacity(subject.maxLen);
      if (length <= capacity) return undefined;
      return subject.maxLen === undefined
        ? `${length} bytes, over the ${capacity} a string subject holds without a max_len`
        : `${length} bytes, over the subject's max_len of ${capacity}`;
    }
  }
}

/**
 * @brief Why a value cannot be a series's readings, or undefined when it can.
 *
 * An array of whole numbers the series's type holds, no more than its length;
 * null is a missing reading, which `uint8` cannot hold.
 *
 * @return The reason, and the index of the reading at fault when it is one's.
 */
export function seriesValueProblem(subject: SampleSubject, value: unknown): { readonly index?: number; readonly reason: string } | undefined {
  const { name, series } = subject;
  if (!Array.isArray(value)) return { reason: `must be an array of readings, such as [201, 204, 215]: ${name} is a series` };
  // One whose own type or length is wrong is an error in globals.xml already.
  if (series === undefined) return { reason: `${name} has no type or length yet` };
  if (value.length > series.length) {
    return { index: series.length, reason: `${value.length} readings, more than the ${series.length} ${name} holds` };
  }
  const index = value.findIndex((reading) => readingProblem(series, reading) !== undefined);
  return index < 0 ? undefined : { index, reason: readingProblem(series, value[index]) ?? '' };
}

// readingProblem
// Why a value cannot be one reading of a series.
//   series  — how the series stores its readings
//   reading — the value
function readingProblem(series: SeriesReading, reading: unknown): string | undefined {
  const holds = `whole numbers from ${series.min} to ${series.max}`;
  if (reading === null) return series.canMiss ? undefined : `null is a missing reading, which this series cannot hold: it holds ${holds}`;
  if (typeof reading === 'number' && Number.isInteger(reading) && reading >= series.min && reading <= series.max) return undefined;
  return `${JSON.stringify(reading)} cannot be a reading: this series holds ${holds}`;
}

/**
 * @brief Why a value cannot be a field's, or undefined when it can.
 *
 * A repeated field is an array of strings no longer than its `repeat`, each no
 * longer than `max_len`; an int field an integer within `min`..`max`; a bool
 * true or false; an enum one of its values; a string no longer than its
 * `max_len`, counted in UTF-8 bytes. A message names the offending item of a
 * repeated field with `[i]` first, so a caller can extend the path.
 *
 * @return The reason, and for a repeated field the index of the item at fault.
 */
export function fieldValueProblem(field: SampleField, value: unknown): { readonly index?: number; readonly reason: string } | undefined {
  if (field.repeated) {
    if (!Array.isArray(value)) return { reason: 'must be an array of strings: the field repeats' };
    if (field.repeat !== undefined && value.length > field.repeat) {
      return { index: field.repeat, reason: `${value.length} values, more than its repeat of ${field.repeat}` };
    }
    for (let i = 0; i < value.length; i++) {
      const reason = scalarFieldProblem(field, value[i]);
      if (reason !== undefined) return { index: i, reason };
    }
    return undefined;
  }
  const reason = scalarFieldProblem(field, value);
  return reason === undefined ? undefined : { reason };
}

/**
 * @brief A JSON path as a problem names it:
 *        `rows["screens/screen_departures.xml"].services[3].cells[1]`.
 *
 * A key that is an identifier is written `.key`, anything else `["key"]`; an
 * index `[i]`.
 */
export function jsonPath(path: readonly (string | number)[]): string {
  return path
    .map((segment, i) => {
      if (typeof segment === 'number') return `[${segment}]`;
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(segment)) return i === 0 ? segment : `.${segment}`;
      return `[${JSON.stringify(segment)}]`;
    })
    .join('');
}

/**
 * @brief The subjects' values for `applySampleData`: the initial values, with
 *        the set's over them. A subject the set leaves out keeps its initial
 *        value.
 *
 * @param initialJson The initial values' JSON, as the live pipeline makes it.
 * @param applied     What of the active set checks clean.
 * @param subjects    The project's subjects: an enum subject's value name is
 *                    given to the canvas as its index.
 */
export function sampleValuesJson(initialJson: string, applied: AppliedSampleSet, subjects: readonly SampleSubject[]): string {
  if (Object.keys(applied.values).length === 0) return initialJson;
  // The canvas sets an enum subject by index, as the int subject it is (§8.1).
  const indexed = Object.fromEntries(
    Object.entries(applied.values).map(([name, value]) => {
      const index = subjects.find((subject) => subject.name === name)?.values?.indexOf(String(value)) ?? -1;
      return [name, index >= 0 ? index : value];
    }),
  );
  return JSON.stringify({ ...(JSON.parse(initialJson) as Record<string, unknown>), ...indexed });
}

/**
 * @brief One screen's rows as `applyCollectionData` takes them,
 *        `{ "<element>": { "<data>": [rows] } }`; undefined when the set has
 *        none for that screen, so a screen without rows is drawn as today.
 *
 * @param applied What of the active set checks clean.
 * @param file    The screen's file.
 */
export function collectionDataJson(applied: AppliedSampleSet, file: string | undefined): string | undefined {
  const rows = file === undefined ? undefined : applied.rows.get(file);
  return rows === undefined ? undefined : JSON.stringify(rows);
}

// checkCollection
// One element's rows: the element must be a collection instance with one
// `<data>`, its rows an array no longer than the capacity, each row an object
// of declared fields with checked values. Returns the rows that check clean,
// keyed by the data name, or undefined when none can apply.
//   file    — the screen file
//   element — the member under the file, keyed by element name
//   shape   — the project's
//   parent  — the path to the file's member
//   report  — where problems go
function checkCollection(
  file: string,
  element: LocatedMember,
  shape: SampleShape,
  parent: readonly (string | number)[],
  report: (severity: Severity, code: string, offset: number, path: readonly (string | number)[], what: string) => void,
): Record<string, SampleRow[]> | undefined {
  // --- Step 1: A collection instance with exactly one <data> ---
  const path = [...parent, element.key];
  const collection: SampleCollection | undefined = shape.collections.find((c) => c.file === file && c.element === element.key);
  if (collection === undefined) {
    const known = shape.elements.get(file)?.get(element.key);
    if (known === undefined) {
      report('warning', SAMPLE_CODES.UNKNOWN_ELEMENT, element.keyOffset, path, 'the screen has no element of that name');
    } else {
      report('warning', SAMPLE_CODES.NO_DATA, element.keyOffset, path, `<${known}> declares no <data>, so it takes no rows`);
    }
    return undefined;
  }
  const block = collection.blocks[0];
  if (block === undefined || collection.blocks.length > 1) {
    report('warning', SAMPLE_CODES.NO_DATA, element.keyOffset, path, `<${collection.tag}> declares ${collection.blocks.length} <data> blocks; a sample set fills only an element with one`);
    return undefined;
  }
  // --- Step 2: The rows, checked as a saved frame's are (`checkRows()`) ---
  const accepted = checkRows(element.value, block, collection, path, report);
  if (accepted === undefined) return undefined;
  return accepted.length === 0 && element.value.kind === 'array' && element.value.items.length > 0 ? undefined : { [block.name]: accepted };
}

/** Where a row check's problems go: a severity, a code, an offset in the text, a JSON path and the reason. */
export type RowProblemReport = (severity: Severity, code: string, offset: number, path: readonly (string | number)[], what: string) => void;

/**
 * @brief One collection's rows checked against its `<data>` block: an array
 *        no longer than the capacity, each row an object of declared fields
 *        with checked values. Shared by the sample sets and the saved frames'
 *        rows (ui_spec §7.2), so both are held to the bridge's own rules.
 *
 * @param value  The rows' value, with positions.
 * @param block  The `<data>` block, sized for the instance.
 * @param owner  The instance, as a problem names it: its element name and tag.
 * @param path   The rows' JSON path.
 * @param report Where problems go.
 * @return The rows that check clean, in order; undefined when the value is
 *         not an array at all.
 */
export function checkRows(
  value: LocatedValue,
  block: SampleBlock,
  owner: { readonly element: string; readonly tag: string },
  path: readonly (string | number)[],
  report: RowProblemReport,
): SampleRow[] | undefined {
  if (value.kind !== 'array') {
    report('warning', SAMPLE_CODES.SHAPE, value.offset, path, 'must be an array of rows');
    return undefined;
  }
  const accepted: SampleRow[] = [];
  value.items.forEach((row, index) => {
    const at = [...path, index];
    // --- Step 1: The capacity: rows beyond it are left out, said once ---
    if (block.capacity !== undefined && index >= block.capacity) {
      if (index === block.capacity) {
        report('warning', SAMPLE_CODES.CAPACITY, row.offset, at, `${value.items.length} rows, over ${owner.element}'s capacity of ${block.capacity}; the rows beyond it are left out`);
      }
      return;
    }
    if (row.kind !== 'object') {
      report('warning', SAMPLE_CODES.SHAPE, row.offset, at, 'a row must be an object keyed by field name');
      return;
    }
    // --- Step 2: The row's shape: an object of declared fields ---
    let clean = true;
    for (const cell of row.members) {
      if (!block.fields.some((f) => f.name === cell.key)) {
        report('warning', SAMPLE_CODES.UNKNOWN_FIELD, cell.keyOffset, [...at, cell.key], `<${owner.tag}> ${block.name} has no field of that name`);
        clean = false;
      }
    }
    // --- Step 3: Each field's value, as the bridge checks it ---
    for (const field of block.fields) {
      const cell = member(row, field.name);
      if (cell === undefined) {
        // A repeated field left out is every cell blank, as the bridge takes it.
        if (field.repeated) continue;
        report('warning', SAMPLE_CODES.VALUE, row.offset, [...at, field.name], 'missing');
        clean = false;
        continue;
      }
      const problem = fieldValueProblem(field, plainValue(cell.value));
      if (problem !== undefined) {
        const item = problem.index !== undefined && cell.value.kind === 'array' ? cell.value.items[problem.index] : undefined;
        report('warning', SAMPLE_CODES.VALUE, item?.offset ?? cell.value.offset, problem.index === undefined ? [...at, field.name] : [...at, field.name, problem.index], problem.reason);
        clean = false;
      }
    }
    if (clean) accepted.push(plainValue(row) as SampleRow);
  });
  return accepted;
}

/**
 * @brief The rows of a plain array that would check clean against a block:
 *        what the bridge is handed for rows held outside any file (a free
 *        frame's, a saved frame's unwritten edits), so it never refuses one.
 */
export function cleanRows(rows: readonly unknown[], block: SampleBlock): SampleRow[] {
  const read = readLocatedJson(JSON.stringify(rows));
  return read.ok ? (checkRows(read.value, block, { element: '', tag: '' }, [], () => undefined) ?? []) : [];
}

// scalarFieldProblem
// Why one value cannot be a single field's (or one item of a repeated one).
function scalarFieldProblem(field: SampleField, value: unknown): string | undefined {
  switch (field.type) {
    case 'int':
      if (typeof value !== 'number' || !Number.isInteger(value)) return 'must be an integer';
      if (field.min !== undefined && value < field.min) return `${value} is below the field's min of ${field.min}`;
      if (field.max !== undefined && value > field.max) return `${value} is above the field's max of ${field.max}`;
      return undefined;
    case 'bool':
      return typeof value === 'boolean' ? undefined : 'must be true or false';
    case 'enum':
      if (typeof value !== 'string') return `must be one of ${field.values.join(', ')}`;
      return field.values.includes(value) ? undefined : `'${value}' is not one of ${field.values.join(', ')}`;
    default: {
      if (typeof value !== 'string') return 'must be a string';
      const length = utf8ByteLength(value);
      return field.maxLen !== undefined && length > field.maxLen ? `${length} bytes, over the field's max_len of ${field.maxLen}` : undefined;
    }
  }
}

// member
// An object's member by key.
function member(object: Extract<LocatedValue, { kind: 'object' }>, key: string): LocatedMember | undefined {
  return object.members.find((m) => m.key === key);
}

// isRecord
// Whether a parsed value is a plain JSON object.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
