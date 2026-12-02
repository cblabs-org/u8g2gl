/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/samples/saved-frames.ts
 * Purpose: Every write to the saved-frames file (`widget-previews.ts`, ui_spec
 *          §7.2), in one place: saving a frame, renaming, deleting and
 *          updating one. Choosing a frame is view state and writes nothing;
 *          these are the author's explicit acts, so each is written to disk at
 *          once, and through the project's documents like any other file the
 *          designer writes, never behind their back.
 * Description: An action reads the file's current text (the open buffer,
 *              else the disk's; none when the file does not exist yet),
 *              applies a pure change to its plain document, and writes it:
 *              a missing file is created, an existing one has its text
 *              replaced as one undo step and is then saved at the version last
 *              read, exactly as a sample set is saved. A save the disk refuses
 *              because the file moved is held as a conflict, as for a sample
 *              set, and the author keeps theirs or takes the disk's in its
 *              editor tab. A file whose text does not parse is never written:
 *              overwriting it would lose what its author wrote.
 *
 * Exports:
 * - FrameContent:   A frame's size and prop values, as a write takes them
 * - propTypesOf():  A widget's declared prop types, which a write needs
 * - seedRequired(): A frame's values with each missing required prop taken from the first usage
 * - SavedFrames:    The writes
 *
 *     - save():     A new frame
 *     - rename():   A frame under a new name
 *     - remove():   Delete a frame
 *     - update():   A frame's size and values replaced
 */

import type { ProjectModel } from '@u8g2gl/core/generator/check-project.js';
import type { WidgetUsage } from '@u8g2gl/core/preview/index.js';
import type { PropType } from '@u8g2gl/core/schema/widget-manifest.js';
import type { ProjectDocuments } from '../documents/project-documents';
import { loadMonaco } from '../monaco/monaco';
import {
  emptyWidgetPreviews,
  framesOf,
  previewValueOf,
  readWidgetPreviewsDocument,
  serialiseWidgetPreviews,
  validFrameName,
  withFrameRows,
  withFrames,
  WIDGET_PREVIEWS_PATH,
  type PreviewValue,
  type WidgetPreviewsDocument,
} from './widget-previews';

/** A frame's size and prop values, as the designer holds them: values as instance attributes write them. */
export interface FrameContent {
  readonly width: number;
  readonly height: number;
  /** Prop values by name; a prop not here takes its default and is not written. */
  readonly values: Readonly<Record<string, string>>;
  /**
   * Rows by collection key, written as they are; a collection with none is
   * not written. Absent on an update keeps the frame's rows as they were.
   */
  readonly rows?: Readonly<Record<string, readonly unknown[]>>;
  /**
   * Rows edited on the frame, by collection key, each replacing that
   * collection's rows as the file holds them (an empty list removes them).
   * Applied after `rows`; absent changes none.
   */
  readonly rowEdits?: Readonly<Record<string, readonly unknown[]>>;
  /** Each declared prop's type, which decides how its value is written. */
  readonly types: ReadonlyMap<string, PropType>;
}

/**
 * @brief Each declared prop's type for a widget: what a write to the
 *        saved-frames file needs to write a value as its type's JSON.
 *
 * @param model The last run's model; undefined gives no types, and every value is then written as text.
 * @param tag   The widget.
 */
export function propTypesOf(model: Pick<ProjectModel, 'manifests'> | undefined, tag: string): ReadonlyMap<string, PropType> {
  const props = model?.manifests.get(tag)?.declared.api.props ?? [];
  return new Map(props.map((prop) => [prop.name, prop.type]));
}

/**
 * @brief A frame's prop values with each prop the widget requires and gives
 *        no default for, that the values leave out, taken from the first
 *        usage's value for it: what Save frame… writes, so a frame saved from
 *        the free frame can be drawn and run. With no usage, or none giving a
 *        value, the prop stays out, and the saved frame's check says so.
 *
 * @param values The free frame's values.
 * @param props  The widget's declared props.
 * @param usages Its usages, in document order.
 */
export function seedRequired(
  values: Readonly<Record<string, string>>,
  props: readonly { readonly name: string; readonly required?: boolean | undefined; readonly default?: string | undefined }[],
  usages: readonly Pick<WidgetUsage, 'values'>[],
): Record<string, string> {
  const seeded: Record<string, string> = { ...values };
  const first = usages[0];
  for (const prop of props) {
    if (prop.required !== true || prop.default !== undefined || (seeded[prop.name] ?? '') !== '') continue;
    const value = first?.values.get(prop.name);
    if (value !== undefined && value !== '') seeded[prop.name] = value;
  }
  return seeded;
}

/** The writes to the saved-frames file. */
export class SavedFrames {
  private readonly documents: Pick<ProjectDocuments, 'textOf' | 'create' | 'replaceText' | 'save'>;
  private readonly ready: () => Promise<unknown>;

  /**
   * @param documents The project's documents, through which the file is read and written.
   * @param ready     Resolves once a document can be edited (Monaco has loaded); the
   *                  designer's loader by default.
   */
  constructor(documents: Pick<ProjectDocuments, 'textOf' | 'create' | 'replaceText' | 'save'>, ready: () => Promise<unknown> = loadMonaco) {
    this.documents = documents;
    this.ready = ready;
  }

  /**
   * @brief Saves a new frame for a widget, after its other frames.
   *
   * @return Why it was not saved, or undefined when it was.
   */
  async save(widget: string, name: string, content: FrameContent): Promise<string | undefined> {
    if (!validFrameName(name)) return `'${name}' cannot name a frame: use 1 to 64 characters, with no space at either end`;
    return this.change((document) => {
      const frames = framesOf(document, widget);
      if (frames.some((frame) => nameOf(frame) === name)) return `${widget} already has a frame '${name}'`;
      return withFrames(document, widget, [...frames, frameOf(name, content)]);
    });
  }

  /** @brief Renames a widget's frame, keeping its place in the list. */
  async rename(widget: string, from: string, to: string): Promise<string | undefined> {
    if (!validFrameName(to)) return `'${to}' cannot name a frame: use 1 to 64 characters, with no space at either end`;
    return this.change((document) => {
      const frames = framesOf(document, widget);
      if (!frames.some((frame) => nameOf(frame) === from)) return `${widget} has no frame '${from}'`;
      if (from !== to && frames.some((frame) => nameOf(frame) === to)) return `${widget} already has a frame '${to}'`;
      return withFrames(
        document,
        widget,
        frames.map((frame) => (nameOf(frame) === from && isRecord(frame) ? { ...frame, name: to } : frame)),
      );
    });
  }

  /** @brief Deletes a widget's frame. */
  async remove(widget: string, name: string): Promise<string | undefined> {
    return this.change((document) => {
      const frames = framesOf(document, widget);
      if (!frames.some((frame) => nameOf(frame) === name)) return `${widget} has no frame '${name}'`;
      return withFrames(
        document,
        widget,
        frames.filter((frame) => nameOf(frame) !== name),
      );
    });
  }

  /**
   * @brief Replaces a frame's size and prop values, keeping its name, its
   *        place, and any member this designer does not write.
   */
  async update(widget: string, name: string, content: FrameContent): Promise<string | undefined> {
    return this.change((document) => {
      const frames = framesOf(document, widget);
      if (!frames.some((frame) => nameOf(frame) === name)) return `${widget} has no frame '${name}'`;
      return withFrames(
        document,
        widget,
        frames.map((frame) => {
          if (nameOf(frame) !== name) return frame;
          const kept: Record<string, unknown> = { ...(isRecord(frame) ? frame : {}) };
          if (content.rows !== undefined) delete kept.rows;
          let next: Record<string, unknown> = { ...kept, ...frameOf(name, content) };
          for (const [key, rows] of Object.entries(content.rowEdits ?? {})) next = withFrameRows(next, key, rows);
          return next;
        }),
      );
    });
  }

  // change
  // One write: the file's document changed and written. Refusals — from the
  // change, or because the file does not parse — say why and write nothing.
  //   change — the document's new state, or the reason it cannot change
  private async change(change: (document: WidgetPreviewsDocument) => WidgetPreviewsDocument | string): Promise<string | undefined> {
    // --- Step 1: The current document; a missing file is an empty one ---
    const path = WIDGET_PREVIEWS_PATH;
    const text = this.documents.textOf(path);
    const document = text === undefined ? emptyWidgetPreviews() : readWidgetPreviewsDocument(text);
    if (document === undefined) return `${path} is not valid JSON, so it was not changed: fix it in its editor tab first`;

    // --- Step 2: The change, or why not ---
    const next = change(document);
    if (typeof next === 'string') return next;
    const written = serialiseWidgetPreviews(next);

    // --- Step 3: Created, or replaced as one undo step and saved ---
    if (text === undefined) {
      const outcome = await this.documents.create(path, written);
      return outcome === 'saved' ? undefined : outcome === 'conflict' ? `${path} appeared on disk meanwhile: try again` : `${path} could not be written: see Output`;
    }
    await this.ready();
    if (!this.documents.replaceText(path, written)) return `${path} could not be edited: see Output`;
    const outcome = await this.documents.save(path);
    if (outcome === 'conflict') return `${path} changed on disk since it was read: keep yours or take theirs in its editor tab`;
    return outcome === 'failed' ? `${path} could not be saved: see Output` : undefined;
  }
}

// frameOf
// A frame as the file writes it: its name and size, each prop value the
// designer holds written as its type's JSON (`previewValueOf()`), and its
// rows for each collection that has any.
//   name    — the frame's name
//   content — its size, values and the props' types
function frameOf(name: string, content: FrameContent): Record<string, unknown> {
  const props: Record<string, PreviewValue> = {};
  for (const [prop, value] of Object.entries(content.values)) {
    if (value === '') continue;
    props[prop] = previewValueOf(content.types.get(prop) ?? 'string', value);
  }
  const rows = Object.fromEntries(Object.entries(content.rows ?? {}).filter(([, list]) => list.length > 0));
  return { name, width: content.width, height: content.height, props, ...(Object.keys(rows).length > 0 ? { rows } : {}) };
}

// nameOf
// A frame's name as written, if it has one.
function nameOf(frame: unknown): string | undefined {
  return isRecord(frame) && typeof frame.name === 'string' ? frame.name : undefined;
}

// isRecord
// Whether a parsed value is a plain JSON object.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
