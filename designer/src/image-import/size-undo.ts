/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/size-undo.ts
 * Purpose: Undo and redo of an image's size change, whole: the image, its
 *          settings file and the elements of every document follow an undo or
 *          redo made in any one of them.
 * Description: The undo path is not touched. Monaco gives a document's
 *              alternative version id again when a step is undone or redone,
 *              and says which it was, so a listener knows the size change's
 *              steps from every other. The author's step has already happened
 *              by then; the rest follows it, one change at a time:
 *              - A document whose last step is the size change has that step
 *                undone or redone. Any other is given the sizes by a new edit,
 *                so what was done in it since stays.
 *              - The files are written after, only over the versions this
 *                change last wrote. If either has changed, nothing else is
 *                done and the author is told.
 *              A record is forgotten once no document has a step of it left to
 *              undo or redo. It lives in memory, as the undo history does.
 *
 * Exports:
 * - Side:        Before the change, or after it
 * - KeptText:    A file's content on one side
 * - KeptFile:    One of the image's files, on both sides
 * - Stepped:     A document's undo step of the change
 * - SizeRecord:  What a size change records
 * - SizeUndoHost: What following a change needs
 * - SizeUndo:    The recorded size changes
 *
 *     - add():       Record a change that has just landed
 *     - count:       How many changes are still kept
 *     - whenIdle():  Resolves once every step so far has been followed
 */

import { CanvasEditor } from '../editing/canvas-editor';
import type { ProjectDocuments } from '../documents/project-documents';
import type { SizeChange } from './size-change';

/** Before the change, or after it. */
export type Side = 'old' | 'new';

/** A file's content on one side, and the version a file holding it has. */
export interface KeptText {
  readonly text: string;
  readonly bom: boolean;
  readonly version: string;
}

/** One of the image's files. */
export interface KeptFile {
  readonly path: string;
  readonly old: KeptText;
  readonly new: KeptText;
}

/** The undo step the change made in one document: its undo positions either side. */
export interface Stepped {
  readonly file: string;
  readonly before: number;
  readonly after: number;
}

/** A size change that has just landed. */
export interface SizeRecord {
  /** The `.xbm`, then its settings file. */
  readonly files: readonly KeptFile[];
  readonly steps: readonly Stepped[];
  /**
   * The edits that give every element one side's size, as the documents now
   * are; `leave` is told of each element that cannot be given it.
   */
  plan(side: Side, leave: (reason: string) => void): SizeChange;
}

/** What following a change reads and writes. */
export interface SizeUndoHost {
  readonly documents: ProjectDocuments;
  /** Says something to the author. */
  tell(title: string, ...lines: string[]): void;
}

// A document's part in one change, for the model it was recorded on.
interface Part {
  model: object;
  /** The change's undo steps in this document, newest last. */
  steps: { readonly before: number; readonly after: number }[];
  /** The side the document has at each undo position known. */
  sides: Map<number, Side>;
  /** The side its elements were last known to have. */
  holds: Side;
  /** Its undo position now, which an edit moves on from. */
  last: number;
}

interface Kept {
  readonly record: SizeRecord;
  readonly parts: Map<string, Part>;
  /** The side each file was last written at, in `record.files` order. */
  readonly written: Side[];
  /** The side the author last asked for. */
  wanted: Side;
}

const other = (side: Side): Side => (side === 'old' ? 'new' : 'old');

/** The recorded size changes of one session. */
export class SizeUndo {
  private readonly host: SizeUndoHost;
  private readonly kept = new Set<Kept>();
  private unsubscribe: (() => void) | undefined;
  /** True while this class edits a document, so that it does not answer itself. */
  private moving = false;
  private queue: Promise<void> = Promise.resolve();

  /** @param host What is read and written. */
  constructor(host: SizeUndoHost) {
    this.host = host;
  }

  /** How many changes are still kept. */
  get count(): number {
    return this.kept.size;
  }

  /**
   * @brief Records a change whose files are written and whose steps have just
   *        landed in their documents.
   *
   * A change with no step can never be undone, so it is not kept.
   */
  add(record: SizeRecord): void {
    const kept: Kept = { record, parts: new Map(), written: record.files.map(() => 'new'), wanted: 'new' };
    for (const { file, before, after } of record.steps) {
      const model = this.host.documents.modelOf(file);
      if (model === undefined) continue;
      kept.parts.set(file, { model, steps: [{ before, after }], sides: new Map([[before, 'old'], [after, 'new']]), holds: 'new', last: after });
    }
    if (kept.parts.size === 0) return;
    this.kept.add(kept);
    this.unsubscribe ??= this.host.documents.onDidChangeContent((path, _changes, history) => this.changed(path, history));
  }

  /** @brief Resolves once every undo and redo so far has been followed. */
  whenIdle(): Promise<void> {
    return this.queue;
  }

  // changed
  // A document was edited, undone or redone.
  //   path    — the document
  //   history — which of the last two, or undefined for a new edit
  private changed(path: string, history: 'undo' | 'redo' | undefined): void {
    const model = this.host.documents.modelOf(path);
    if (model === undefined) return;
    const at = model.getAlternativeVersionId();
    for (const kept of this.kept) {
      const part = kept.parts.get(path);
      if (part === undefined) continue;

      // --- Step 1: A document closed and opened again has none of the old history ---
      if (part.model !== model) Object.assign(part, { model, steps: [], sides: new Map() });

      // --- Step 2: A new edit drops the redo of a step taken back ---
      if (history === undefined) part.steps = part.steps.filter((step) => step.before !== part.last);
      part.last = at;

      // --- Step 3: An undo or redo that brings the change back or takes it away ---
      const side = history === undefined ? undefined : part.sides.get(at);
      if (side !== undefined) {
        part.holds = side;
        if (!this.moving && side !== kept.wanted) {
          kept.wanted = side;
          this.queue = this.queue.then(() => this.follow(kept, path)).catch((error: unknown) => console.error(error));
        }
      }
    }
    this.forget();
  }

  // forget
  // Drops each change no document can undo or redo any longer.
  private forget(): void {
    for (const kept of this.kept) {
      const left = [...kept.parts].some(([path, part]) => part.steps.length > 0 && this.host.documents.modelOf(path) === part.model);
      if (!left) this.kept.delete(kept);
    }
    if (this.kept.size === 0) {
      this.unsubscribe?.();
      this.unsubscribe = undefined;
    }
  }

  // follow
  // Brings everything to the side last asked for.
  //   kept   — the change
  //   origin — the document the author stepped, named in a refusal
  private async follow(kept: Kept, origin: string): Promise<void> {
    const { files } = kept.record;
    const behind = (): boolean => kept.written.some((side) => side !== kept.wanted) || [...kept.parts.values()].some((part) => part.holds !== kept.wanted);
    if (!behind()) return;

    // --- Step 1: Nothing else is done unless both files are as this change left them ---
    for (const [i, file] of files.entries()) {
      const now = await this.host.documents.fileSystem.read(file.path);
      if (now.ok && now.version === file[kept.written[i]!].version) continue;
      const undoing = kept.wanted === 'old';
      kept.wanted = kept.written[0]!;
      this.host.tell(
        undoing ? 'The image was not put back' : 'The image was not changed again',
        `${file.path} has changed since this size change, so neither the image nor its settings were written, and no other document was changed.`,
        `Only ${origin} was changed. ${undoing ? 'Redo' : 'Undo'} there to match the image again, or use Adjust image… to set the size you want.`,
      );
      return;
    }

    // --- Step 2: The documents, then the files ---
    // Read once: an undo made while a file is being written queues its own turn.
    const side = kept.wanted;
    this.moveDocuments(kept, side);
    for (const [i, file] of files.entries()) {
      if (kept.written[i] === side) continue;
      const { text, bom } = file[side];
      const wrote = await this.host.documents.fileSystem.write(file.path, text, { expectedVersion: file[kept.written[i]!].version, bom });
      if (!wrote.ok) {
        this.host.tell('The image was not saved', `${file.path} could not be written: ${wrote.message}`, 'Use Adjust image… to set the size you want.');
        return;
      }
      kept.written[i] = side;
    }
  }

  // moveDocuments
  // Every element given one side's size.
  private moveDocuments(kept: Kept, side: Side): void {
    const { documents } = this.host;
    const refused: string[] = [];
    this.moving = true;
    try {
      // --- Step 1: A document whose next undo or redo is the change itself ---
      for (const [path, part] of kept.parts) {
        const model = documents.modelOf(path);
        if (part.holds === side || model === undefined || model !== part.model) continue;
        const at = model.getAlternativeVersionId();
        if (part.steps.some((step) => step.after === at && part.sides.get(step.before) === side)) void model.undo();
        else if (model.canRedo() && part.steps.some((step) => step.before === at && part.sides.get(step.after) === side)) void model.redo();
      }

      // --- Step 2: Whatever is still the wrong size, by a new edit ---
      // Opening a document can write names, which moves offsets: open, then plan.
      const first = kept.record.plan(side, () => undefined);
      if (first.ok) for (const { file } of first.files) documents.open(file);
      const planned = kept.record.plan(side, (reason) => refused.push(reason));
      if (!planned.ok) refused.push(planned.reason);
      const editor = new CanvasEditor((path) => documents.open(path));
      for (const { file, edits, elements } of planned.ok ? planned.files : []) {
        const model = documents.open(file);
        const before = model?.getAlternativeVersionId();
        if (model === undefined || before === undefined || !editor.apply(file, () => edits)) {
          refused.push(`${file} could not be edited, so these elements kept their size: ${elements.join(', ')}.`);
          continue;
        }
        const after = model.getAlternativeVersionId();
        const part = kept.parts.get(file);
        const same = part?.model === model ? part : { model, steps: [], sides: new Map<number, Side>(), holds: side, last: after };
        same.steps.push({ before, after });
        same.sides.set(before, other(side)).set(after, side);
        same.last = after;
        kept.parts.set(file, same);
      }
    } finally {
      this.moving = false;
    }
    for (const part of kept.parts.values()) part.holds = side;
    if (refused.length > 0) this.host.tell('Some elements could not be resized', ...refused, 'Set their width and height to match the image.');
  }
}
