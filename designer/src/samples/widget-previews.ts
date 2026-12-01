/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/samples/widget-previews.ts
 * Purpose: The saved-frames file, `samples/widget-previews.json`, and its
 *          checks against the project (ui_spec §7.2, §11). A widget's frame is
 *          not the widget's: the sizes and prop values an author wants to
 *          check a widget at are design-time data, shared through source
 *          control like the sample sets beside them, and never compiled.
 *          `generate` and `validate` ignore `samples/`, so nothing here can
 *          reach the firmware or the schema.
 * Description: The format:
 *
 *                  { "u8g2gl_widget_previews": 1,
 *                    "widgets": {
 *                      "<widget tag>": [
 *                        { "name": "<frame>", "width": W, "height": H,
 *                          "props": { "<prop>": <value>, … } }, … ] } }
 *
 *              Frames are an ordered list per widget, the order the frame
 *              picker and the gallery show. A prop value is written as JSON's
 *              own type: an `int` prop a number (or a `#const` string naming an
 *              int const), a `bool` prop `true` or `false`, every other type a
 *              string, as an instance attribute writes it. A prop the frame
 *              leaves out takes its default, as an instance that omits it.
 *
 *              `checkWidgetPreviews()` reads the text with positions and
 *              reports each problem at the value's line and column, with its
 *              JSON path, as the sample sets' checks do. Text that does not
 *              parse, or an unknown version, is one error and gives no frames:
 *              the designer carries on without them. Anything else is a
 *              warning, and only what is at fault is left out: an unknown
 *              widget's frames, a frame whose size or name is unusable, a
 *              prop the widget does not declare or a value of the wrong type
 *              (that prop then takes its default).
 *
 *              The writers keep a stable shape: the version first, widgets in
 *              tag order, each frame's members in a fixed order and its props
 *              in name order, two-space indented, so a save that changes one
 *              frame is a small diff.
 *
 * Exports:
 * - WIDGET_PREVIEWS_PATH:    Where the file lives in a project
 * - WIDGET_PREVIEWS_VERSION: The format version this designer writes and reads
 * - WIDGET_PREVIEW_CODES:    The stable codes of the file's problems
 * - PreviewValue:            A prop value as the file writes it
 * - SavedFrame:              One saved frame, as it checks
 * - WidgetPreviewsDocument:  The file as a plain document
 * - PreviewWidgetShape, PreviewShape, previewShapeOf(): What the file is checked against
 * - WidgetPreviewsCheck:     A check's problems and the frames that apply
 *
 *     Paths and names:
 *     - isWidgetPreviewsPath(): Whether a project path is the file
 *     - validFrameName():   Whether a name can be a frame's
 *
 *     Reading and checking:
 *     - checkWidgetPreviews(): The file's text against the project
 *     - readWidgetPreviewsDocument(): The text as a plain document, leniently
 *     - framesOf():         A widget's frames as a document writes them
 *
 *     Writing:
 *     - emptyWidgetPreviews(): A file with no frames
 *     - serialiseWidgetPreviews(): A document as the file's text
 *     - withFrames():       A widget's frames replaced
 *
 *     Prop values:
 *     - attributeOf():      A file value as an instance attribute writes it
 *     - previewValueOf():   An attribute's text as the file writes it
 */

import type { ProjectModel } from '@u8g2gl/core/generator/check-project.js';
import { previewFrameCap, type WidgetFrame } from '@u8g2gl/core/preview/index.js';
import type { Diagnostic, Severity } from '@u8g2gl/core/schema/diagnostic.js';
import type { PropType } from '@u8g2gl/core/schema/widget-manifest.js';
import { lineColumnAt, plainValue, readLocatedJson, type LocatedMember, type LocatedValue } from './located-json';
import { enumValues } from './sample-shape';
import { jsonPath, WIDGET_PREVIEWS_PATH } from './sample-set';

export { WIDGET_PREVIEWS_PATH };

/** The format version: the `u8g2gl_widget_previews` member's value. */
export const WIDGET_PREVIEWS_VERSION = 1;

/** The stable codes of the file's problems. A consumer may branch on them; the prose may change. */
export const WIDGET_PREVIEW_CODES = {
  /** The text is not JSON. */
  JSON: 'U8G2GL_PREVIEW_JSON',
  /** `u8g2gl_widget_previews` is missing or not a version this designer reads. */
  VERSION: 'U8G2GL_PREVIEW_VERSION',
  /** A member the format does not have, or one of the wrong JSON shape. */
  SHAPE: 'U8G2GL_PREVIEW_SHAPE',
  /** A widget the project does not declare. */
  UNKNOWN_WIDGET: 'U8G2GL_PREVIEW_UNKNOWN_WIDGET',
  /** A prop the widget's `<api>` does not declare. */
  UNKNOWN_PROP: 'U8G2GL_PREVIEW_UNKNOWN_PROP',
  /** A prop value of the wrong type, or not among an enum's values. */
  VALUE: 'U8G2GL_PREVIEW_VALUE',
  /** A size that is not a whole number from 1 to the frame cap. */
  SIZE: 'U8G2GL_PREVIEW_SIZE',
  /** A frame name that is missing, unusable, or another frame's of the same widget. */
  NAME: 'U8G2GL_PREVIEW_NAME',
} as const;

/** A prop value as the file writes it: JSON's own type for an int or a bool, else text. */
export type PreviewValue = string | number | boolean;

/** One saved frame of one widget, as it checks clean. */
export interface SavedFrame {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /**
   * The prop values that check clean, by prop name, as an instance attribute
   * writes them; a prop not here takes its default.
   */
  readonly values: Readonly<Record<string, string>>;
}

/**
 * The file as a plain document: what it holds, kept as written so an edit to
 * one frame preserves the rest. Writers replace a widget's list and serialise
 * the whole.
 */
export interface WidgetPreviewsDocument {
  u8g2gl_widget_previews: unknown;
  widgets: Record<string, unknown>;
  /** Any other member, kept so an edit does not drop it. */
  [other: string]: unknown;
}

/** One widget the file may hold frames for: its declared props. */
export interface PreviewWidgetShape {
  readonly props: readonly { readonly name: string; readonly type: PropType; readonly values?: string | undefined }[];
}

/** What the file is checked against. */
export interface PreviewShape {
  /** The project's own widgets, by tag. */
  readonly widgets: ReadonlyMap<string, PreviewWidgetShape>;
  /** The largest frame the project's targets allow. */
  readonly cap: WidgetFrame;
  /** The declared subjects, which a `subject` prop names. */
  readonly subjects: ReadonlySet<string>;
  /** The declared int consts, which an `int` prop may name as `#const`. */
  readonly intConsts: ReadonlySet<string>;
}

/** One check: every problem, and the frames that apply, by widget. */
export interface WidgetPreviewsCheck {
  readonly problems: readonly Diagnostic[];
  readonly frames: ReadonlyMap<string, readonly SavedFrame[]>;
}

/** No frames: the check of a missing or unreadable file. */
const NO_FRAMES: ReadonlyMap<string, readonly SavedFrame[]> = new Map();

/** The longest frame name, so a label stays readable in the picker. */
const MAX_NAME = 64;

/** @brief Whether a project path is the saved-frames file. */
export function isWidgetPreviewsPath(path: string): boolean {
  return path === WIDGET_PREVIEWS_PATH;
}

/**
 * @brief Whether a name can be a frame's: 1 to 64 characters, with no control
 *        characters and no space at either end, so a label reads as typed.
 */
export function validFrameName(name: string): boolean {
  // Control characters are refused by code point: a regex class for them
  // would trip the lint rule against control characters in expressions.
  const plain = [...name].every((c) => (c.codePointAt(0) ?? 0) >= 0x20 && c.codePointAt(0) !== 0x7f);
  return name.length > 0 && name.length <= MAX_NAME && name.trim() === name && plain;
}

/**
 * @brief What the file is checked against, from the project model.
 *
 * @param model The project model the live pipeline built.
 */
export function previewShapeOf(model: ProjectModel): PreviewShape {
  const widgets = new Map<string, PreviewWidgetShape>();
  for (const tag of model.manifests.tags) {
    const manifest = model.manifests.get(tag);
    // Only the project's own widgets have a widget context to preview in.
    if (manifest?.origin !== 'project') continue;
    widgets.set(tag, { props: manifest.declared.api.props.map((p) => ({ name: p.name, type: p.type, values: p.values })) });
  }
  return {
    widgets,
    cap: previewFrameCap(model),
    subjects: new Set((model.globals.subjects ?? []).map((s) => s.name)),
    intConsts: new Set((model.globals.consts ?? []).filter((c) => c.type === 'int').map((c) => c.name)),
  };
}

/**
 * @brief Checks the file's text against the project.
 *
 * @param text  The file's text.
 * @param shape The project's widgets, frame cap, subjects and consts.
 * @return The problems, sorted by position, and each widget's frames that
 *         check clean, in the file's order.
 */
export function checkWidgetPreviews(text: string, shape: PreviewShape): WidgetPreviewsCheck {
  const file = WIDGET_PREVIEWS_PATH;
  const problems: Diagnostic[] = [];
  const report = (severity: Severity, code: string, offset: number, path: readonly (string | number)[], what: string): void => {
    const { line, column } = lineColumnAt(text, offset);
    problems.push({ code, severity, file, line, column, message: path.length === 0 ? what : `${jsonPath(path)}: ${what}` });
  };

  // --- Step 1: JSON, an object, and a version this designer reads ---
  const read = readLocatedJson(text);
  if (!read.ok) {
    report('error', WIDGET_PREVIEW_CODES.JSON, read.offset, [], `not valid JSON, so no saved frame is shown: ${read.message}`);
    return { problems, frames: NO_FRAMES };
  }
  if (read.value.kind !== 'object') {
    report('error', WIDGET_PREVIEW_CODES.SHAPE, read.value.offset, [], 'the saved-frames file must be a JSON object');
    return { problems, frames: NO_FRAMES };
  }
  const root = read.value;
  const version = member(root, 'u8g2gl_widget_previews');
  if (version === undefined || version.value.kind !== 'number' || version.value.value !== WIDGET_PREVIEWS_VERSION) {
    report(
      'error',
      WIDGET_PREVIEW_CODES.VERSION,
      version?.value.offset ?? root.offset,
      ['u8g2gl_widget_previews'],
      version === undefined
        ? `missing: the file starts "u8g2gl_widget_previews": ${WIDGET_PREVIEWS_VERSION}`
        : `this designer reads version ${WIDGET_PREVIEWS_VERSION} of the saved-frames format, not ${JSON.stringify(plainValue(version.value))}`,
    );
    return { problems, frames: NO_FRAMES };
  }
  for (const other of root.members) {
    if (other.key !== 'u8g2gl_widget_previews' && other.key !== 'widgets') {
      report('warning', WIDGET_PREVIEW_CODES.SHAPE, other.keyOffset, [other.key], 'not part of the saved-frames format; expected "widgets"');
    }
  }

  // --- Step 2: Each widget's frames ---
  const frames = new Map<string, SavedFrame[]>();
  const widgets = member(root, 'widgets');
  if (widgets === undefined) return { problems, frames };
  if (widgets.value.kind !== 'object') {
    report('warning', WIDGET_PREVIEW_CODES.SHAPE, widgets.value.offset, ['widgets'], 'must be an object keyed by widget tag');
    return { problems, frames };
  }
  for (const entry of widgets.value.members) {
    const path = ['widgets', entry.key];
    const widget = shape.widgets.get(entry.key);
    if (widget === undefined) {
      report('warning', WIDGET_PREVIEW_CODES.UNKNOWN_WIDGET, entry.keyOffset, path, 'the project declares no widget of that name');
      continue;
    }
    if (entry.value.kind !== 'array') {
      report('warning', WIDGET_PREVIEW_CODES.SHAPE, entry.value.offset, path, 'must be an array of frames');
      continue;
    }
    const accepted: SavedFrame[] = [];
    entry.value.items.forEach((item, index) => {
      const frame = checkFrame(item, [...path, index], widget, shape, accepted, report);
      if (frame !== undefined) accepted.push(frame);
    });
    frames.set(entry.key, accepted);
  }

  problems.sort((a, b) => a.line - b.line || a.column - b.column);
  return { problems, frames };
}

/** @brief A file with no frames. */
export function emptyWidgetPreviews(): WidgetPreviewsDocument {
  return { u8g2gl_widget_previews: WIDGET_PREVIEWS_VERSION, widgets: {} };
}

/**
 * @brief The file's text as a plain document, for an edit to change and write back.
 *
 * Lenient: whatever parses is kept, and a `widgets` that is missing or not an
 * object starts empty. Text that does not parse gives undefined, since an
 * edit must not silently replace what the author wrote.
 */
export function readWidgetPreviewsDocument(text: string): WidgetPreviewsDocument | undefined {
  const read = readLocatedJson(text);
  if (!read.ok) return undefined;
  const plain = plainValue(read.value);
  if (!isRecord(plain)) return undefined;
  return {
    ...plain,
    u8g2gl_widget_previews: plain.u8g2gl_widget_previews ?? WIDGET_PREVIEWS_VERSION,
    widgets: isRecord(plain.widgets) ? plain.widgets : {},
  };
}

/** @brief A widget's frames as the document writes them; none when it has none. */
export function framesOf(document: WidgetPreviewsDocument, widget: string): readonly unknown[] {
  const frames = document.widgets[widget];
  return Array.isArray(frames) ? frames : [];
}

/**
 * @brief A document with one widget's frames replaced; an empty list removes
 *        the widget, so the file never keeps an empty entry.
 */
export function withFrames(document: WidgetPreviewsDocument, widget: string, frames: readonly unknown[]): WidgetPreviewsDocument {
  const widgets = { ...document.widgets };
  if (frames.length === 0) delete widgets[widget];
  else widgets[widget] = [...frames];
  return { ...document, widgets };
}

/**
 * @brief A document as the file's text: the version first, then `widgets` in
 *        tag order, each frame's members in a fixed order (`name`, `width`,
 *        `height`, `props`, then anything else as written) and its props in
 *        name order; two-space JSON and a final newline.
 *
 * Deterministic, so a save that changes one frame changes only its lines.
 */
export function serialiseWidgetPreviews(document: WidgetPreviewsDocument): string {
  const { u8g2gl_widget_previews: version, widgets, ...rest } = document;
  const sorted: Record<string, unknown> = {};
  for (const tag of Object.keys(widgets).sort(compare)) {
    const frames = widgets[tag];
    sorted[tag] = Array.isArray(frames) ? frames.map(orderedFrame) : frames;
  }
  return `${JSON.stringify({ u8g2gl_widget_previews: version, widgets: sorted, ...rest }, null, 2)}\n`;
}

/**
 * @brief A file value as an instance attribute writes it: a number or a bool
 *        as its text, a string as it is.
 */
export function attributeOf(value: PreviewValue): string {
  return typeof value === 'string' ? value : String(value);
}

/**
 * @brief An attribute's text as the file writes it, by the prop's type: an
 *        integer for an `int` prop written as one, `true` or `false` for a
 *        `bool` prop, the text itself otherwise (a `#const`, say).
 */
export function previewValueOf(type: PropType, text: string): PreviewValue {
  if (type === 'int' && /^\s*-?\d+\s*$/.test(text)) return Number(text);
  if (type === 'bool' && (text === 'true' || text === 'false')) return text === 'true';
  return text;
}

// checkFrame
// One frame: an object with a usable name no earlier frame of the widget has,
// a whole size from 1 to the cap, and props the widget declares with values of
// their types. A frame with an unusable name or size is left out; a bad prop
// leaves out only that prop.
//   item     — the frame's value
//   path     — its JSON path
//   widget   — the widget's declared props
//   shape    — the project's, for the cap, subjects and consts
//   earlier  — the frames already accepted for this widget
//   report   — where problems go
function checkFrame(
  item: LocatedValue,
  path: readonly (string | number)[],
  widget: PreviewWidgetShape,
  shape: PreviewShape,
  earlier: readonly SavedFrame[],
  report: (severity: Severity, code: string, offset: number, path: readonly (string | number)[], what: string) => void,
): SavedFrame | undefined {
  // --- Step 1: An object, with every member the format has ---
  if (item.kind !== 'object') {
    report('warning', WIDGET_PREVIEW_CODES.SHAPE, item.offset, path, 'a frame must be an object with a name, width, height and props');
    return undefined;
  }
  for (const other of item.members) {
    if (!FRAME_MEMBERS.includes(other.key)) {
      report('warning', WIDGET_PREVIEW_CODES.SHAPE, other.keyOffset, [...path, other.key], `not part of a frame; expected ${FRAME_MEMBERS.join(', ')}`);
    }
  }

  // --- Step 2: The name, unique within the widget ---
  const nameMember = member(item, 'name');
  if (nameMember === undefined || nameMember.value.kind !== 'string' || !validFrameName(nameMember.value.value)) {
    report(
      'warning',
      WIDGET_PREVIEW_CODES.NAME,
      nameMember?.value.offset ?? item.offset,
      [...path, 'name'],
      nameMember === undefined ? 'missing: a frame needs a name' : `must be 1 to ${MAX_NAME} characters, with no space at either end`,
    );
    return undefined;
  }
  const name = nameMember.value.value;
  if (earlier.some((frame) => frame.name === name)) {
    report('warning', WIDGET_PREVIEW_CODES.NAME, nameMember.value.offset, [...path, 'name'], `another frame of this widget is already named '${name}'; this one is left out`);
    return undefined;
  }

  // --- Step 3: The size, whole pixels from 1×1 to the cap ---
  const width = sizeOf(item, 'width', shape.cap.width, path, report);
  const height = sizeOf(item, 'height', shape.cap.height, path, report);
  if (width === undefined || height === undefined) return undefined;

  // --- Step 4: The props, each declared and of its type ---
  const values: Record<string, string> = {};
  const props = member(item, 'props');
  if (props !== undefined && props.value.kind !== 'object') {
    report('warning', WIDGET_PREVIEW_CODES.SHAPE, props.value.offset, [...path, 'props'], 'must be an object of prop values');
  } else if (props !== undefined && props.value.kind === 'object') {
    for (const entry of props.value.members) {
      const at = [...path, 'props', entry.key];
      const prop = widget.props.find((p) => p.name === entry.key);
      if (prop === undefined) {
        report('warning', WIDGET_PREVIEW_CODES.UNKNOWN_PROP, entry.keyOffset, at, 'the widget declares no prop of that name');
        continue;
      }
      const value = plainValue(entry.value);
      const problem = propValueProblem(prop, value, shape);
      if (problem !== undefined) {
        report('warning', WIDGET_PREVIEW_CODES.VALUE, entry.value.offset, at, `${problem}; the frame takes the prop's default`);
        continue;
      }
      values[entry.key] = attributeOf(value as PreviewValue);
    }
  }
  return { name, width, height, values };
}

/** A frame's members, in the order the writers put them. */
const FRAME_MEMBERS: readonly string[] = ['name', 'width', 'height', 'props'];

// sizeOf
// One axis of a frame's size: a whole number from 1 to the cap's, reported
// otherwise.
//   item   — the frame
//   key    — `width` or `height`
//   max    — the cap on that axis
//   path   — the frame's JSON path
//   report — where problems go
function sizeOf(
  item: Extract<LocatedValue, { kind: 'object' }>,
  key: 'width' | 'height',
  max: number,
  path: readonly (string | number)[],
  report: (severity: Severity, code: string, offset: number, path: readonly (string | number)[], what: string) => void,
): number | undefined {
  const found = member(item, key);
  const value = found?.value.kind === 'number' ? found.value.value : undefined;
  if (value !== undefined && Number.isInteger(value) && value >= 1 && value <= max) return value;
  report(
    'warning',
    WIDGET_PREVIEW_CODES.SIZE,
    found?.value.offset ?? item.offset,
    [...path, key],
    found === undefined
      ? `missing: a frame needs a ${key}`
      : `must be a whole number from 1 to ${max}, the largest ${key} the project's targets declare; the frame is left out`,
  );
  return undefined;
}

// propValueProblem
// Why a value cannot be a prop's in a frame, or undefined when it can: an
// int prop takes an integer (or a `#const` naming an int const), a bool true
// or false, an enum one of its values, a subject a declared subject's name,
// and every other type a string.
//   prop  — the declared prop
//   value — the value as parsed
//   shape — the project's subjects and consts
function propValueProblem(prop: PreviewWidgetShape['props'][number], value: unknown, shape: PreviewShape): string | undefined {
  switch (prop.type) {
    case 'int':
      if (typeof value === 'number' && Number.isInteger(value)) return undefined;
      if (typeof value === 'string' && value.startsWith('#') && shape.intConsts.has(value.slice(1))) return undefined;
      return `must be an integer: ${prop.name} is an int prop`;
    case 'bool':
      return typeof value === 'boolean' ? undefined : `must be true or false: ${prop.name} is a bool prop`;
    case 'enum': {
      const values = enumValues(prop.values);
      if (typeof value === 'string' && values.includes(value)) return undefined;
      return `must be one of ${values.join(', ')}`;
    }
    case 'subject':
      if (typeof value !== 'string') return `must be a subject's name: ${prop.name} is a subject prop`;
      return shape.subjects.has(value) ? undefined : `globals.xml declares no subject '${value}'`;
    default:
      return typeof value === 'string' ? undefined : `must be a string: ${prop.name} is a ${prop.type} prop`;
  }
}

// orderedFrame
// A frame with its members in the writers' order and its props sorted; a
// value that is not a frame object is kept as it is, so the check still
// reports it.
//   frame — one frame, as the document holds it
function orderedFrame(frame: unknown): unknown {
  if (!isRecord(frame)) return frame;
  const ordered: Record<string, unknown> = {};
  for (const key of FRAME_MEMBERS) {
    if (!(key in frame)) continue;
    const value = frame[key];
    ordered[key] = key === 'props' && isRecord(value) ? Object.fromEntries(Object.keys(value).sort(compare).map((prop) => [prop, value[prop]])) : value;
  }
  for (const [key, value] of Object.entries(frame)) if (!(key in ordered)) ordered[key] = value;
  return ordered;
}

// member
// An object's member by key.
function member(object: Extract<LocatedValue, { kind: 'object' }>, key: string): LocatedMember | undefined {
  return object.members.find((m) => m.key === key);
}

// compare
// Code-unit order, which no locale changes.
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// isRecord
// Whether a parsed value is a plain JSON object.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
