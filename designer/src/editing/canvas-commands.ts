/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/canvas-commands.ts
 * Purpose: The commands on the screen or widget the canvas shows (ui_spec §8)
 *          that are asked for from more than one place: a key on the canvas, a
 *          key in the Explorer's element tree, a toolbar button. Each is
 *          written here once, so every way of asking does the same.
 * Description: **Undo and redo** step the shown document's one history
 *              ([UD-3]) through `CanvasEditor`. Elements the step brings back
 *              are selected, so undoing a delete leaves them ready to move;
 *              otherwise the selection follows the text by itself. "Brought
 *              back" means the text has more elements than before the step, so
 *              undoing a rename does not count.
 *
 *              No command edits while the input preview runs: the canvas is
 *              then the device, not the drawing board.
 *
 * Exports:
 * - CommandHost:     What the commands read and write
 * - broughtBack():   The elements an undo or redo step put back
 * - CanvasCommands:  The commands
 *
 *     - run():       Run the command a key asked for
 *     - undo():      Take the last change back
 *     - redo():      Put it back again
 */

import { namedElements, type ElementSpan } from '../documents/element-at';
import type { SelectionModel } from '../selection/selection-model';
import type { CanvasEditor } from './canvas-editor';
import type { EditKey } from './edit-keys';

/** What the commands read and write, all owned elsewhere. */
export interface CommandHost {
  /** The file the canvas shows; undefined before its first frame. */
  readonly file: () => string | undefined;
  /** A document's current text. */
  readonly textOf: (file: string) => string | undefined;
  /** Whether the input preview is running, when nothing edits. */
  readonly previewing: () => boolean;
  /** The selection the commands act on and leave behind. */
  readonly selection: SelectionModel;
  /** The edit path every write goes through. */
  readonly editor: CanvasEditor;
}

/**
 * @brief The elements a step of the history put back: names the text did not
 *        have before it, when the step added elements rather than renamed them.
 *
 * @param before The document's named elements before the step.
 * @param after  Those after it.
 * @return Their names, without any inside another of them.
 */
export function broughtBack(before: readonly ElementSpan[], after: readonly ElementSpan[]): string[] {
  if (after.length <= before.length) return [];
  const had = new Set(before.map((span) => span.name));
  const back = after.filter((span) => !had.has(span.name));
  return back.filter((span) => !back.some((other) => other !== span && other.start < span.start && span.end <= other.end)).map((span) => span.name);
}

/** The commands on what the canvas shows. */
export class CanvasCommands {
  private readonly host: CommandHost;

  /** @param host What the commands read and write. */
  constructor(host: CommandHost) {
    this.host = host;
  }

  /** @brief Runs the command a key asked for (`editKeyOf()`). */
  run(key: EditKey): void {
    this[key]();
  }

  /** @brief Takes back the last change to the document the canvas shows. */
  undo(): void {
    this.step('undo');
  }

  /** @brief Puts back the last change taken back. */
  redo(): void {
    this.step('redo');
  }

  // step
  // One step of the shown document's history, then what it brought back is
  // selected.
  //   direction — which way
  private step(direction: 'undo' | 'redo'): void {
    const file = this.host.file();
    if (file === undefined || this.host.previewing()) return;
    const before = this.elements(file);
    if (!this.host.editor[direction](file)) return;
    const after = this.elements(file);
    if (before === undefined || after === undefined) return;
    const back = broughtBack(before, after);
    if (back.length > 0) this.host.selection.select(file, back, 'canvas');
  }

  // elements
  // The document's named elements now; undefined while it is not well-formed.
  private elements(file: string): ElementSpan[] | undefined {
    const text = this.host.textOf(file);
    return text === undefined ? undefined : namedElements(text);
  }
}
