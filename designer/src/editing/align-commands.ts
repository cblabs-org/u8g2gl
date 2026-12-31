/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/align-commands.ts
 * Purpose: Aligning and distributing the canvas's selection (ui_spec §8), for
 *          the toolbar's buttons, the Arrange menu and the canvas's own menu
 *          alike, so all three offer and do the same.
 * Description: `align.ts` has the rules; this knows the selection, what one
 *              element lines up with (its container, or the display), and what
 *              is locked. {@link AlignCommands.left} says which elements the
 *              last command left where they were, until the selection changes.
 *
 * Exports:
 * - AlignOffer:     The commands available now
 * - AlignHost:      What the commands read and write
 * - AlignCommands:  The commands
 *
 *     - left:         What the last command left, and why
 *     - offer():      Which commands would do something now
 *     - run():        One command on the selection, as one undo stop
 */

import { parseCst } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { allowed, type Allowed } from '../canvas/design-locked';
import { ancestorsOf, outermost, type ElementNode } from '../documents/element-tree';
import type { Rect } from '../pipeline/live-pipeline';
import type { SelectionModel } from '../selection/selection-model';
import { Observable } from '../state/observable';
import { alignAvailability, alignEdits, type AlignCommand } from './align';
import type { CanvasEditor } from './canvas-editor';

/** The commands available now. */
export interface AlignOffer {
  readonly commands: readonly AlignCommand[];
  /** What a single selected element would line up with, in words; undefined for several, or none. */
  readonly around: string | undefined;
}

/** What the commands read and write, all owned elsewhere. */
export interface AlignHost {
  readonly selection: SelectionModel;
  readonly editor: CanvasEditor;
  /** A document's current text. */
  readonly textOf: (file: string) => string | undefined;
  /** A file's element rows, which say what is inside what. */
  readonly tree: (file: string) => readonly ElementNode[];
  /** Every locked name in a file, those inside a locked element included. */
  readonly locked: (file: string) => ReadonlySet<string>;
  /** The drawn elements' rectangles and placements by name. */
  readonly bounds: () => ReadonlyMap<string, Rect>;
  readonly placements: () => ReadonlyMap<string, Placement>;
  /** The display's size; undefined before the first frame. */
  readonly display: () => { readonly width: number; readonly height: number } | undefined;
  /** Whether the canvas may write the text (false while it is not well-formed). */
  readonly canvasEditing: () => boolean;
}

/** Aligning and distributing what is selected. */
export class AlignCommands {
  /** What the last command left where it was, and why; empty when nothing, and once the selection changes. */
  readonly left = new Observable<string>('');
  private readonly host: AlignHost;

  /** @param host What the commands read and write. */
  constructor(host: AlignHost) {
    this.host = host;
    host.selection.current.subscribe(() => this.left.set(''));
  }

  /** @brief Which commands would do something now, and what a single element would line up with. */
  offer(): AlignOffer {
    const { file, names } = this.host.selection.current.get();
    const text = file === undefined ? undefined : this.host.textOf(file);
    if (file === undefined || text === undefined || names.length === 0) return { commands: [], around: undefined };
    const around = this.surroundings(file, names);
    const commands = this.host.canvasEditing()
      ? alignAvailability(parseCst(text, file).cst, this.movable(file, names).names, this.host.bounds(), this.host.placements(), around?.rect)
      : [];
    return { commands, around: around?.label };
  }

  /** @brief Runs one command on the selection, as one undo stop. */
  run(command: AlignCommand): void {
    const { file, names: selected } = this.host.selection.current.get();
    if (file === undefined) return;
    const { names, reasons } = this.movable(file, selected);
    let refusals: readonly string[] = [];
    this.host.editor.apply(file, (text) => {
      const outcome = alignEdits(parseCst(text, file).cst, names, this.host.bounds(), this.host.placements(), command, this.surroundings(file, selected)?.rect);
      refusals = outcome.refusals;
      return outcome.edits;
    });
    const told = [...refusals, ...reasons];
    this.left.set(told.length === 0 ? '' : `Not moved: ${told.join('; ')}`);
  }

  // movable
  // The selected elements a command may move: none locked, nor inside another.
  private movable(file: string, names: readonly string[]): Allowed {
    const tree = this.host.tree(file);
    return allowed(tree, this.host.locked(file), outermost(tree, names), false);
  }

  // surroundings
  // What a single selected element lines up with: the container it is in, or
  // the display. None for several, though a lock may leave one of them to move.
  private surroundings(file: string, names: readonly string[]): { readonly rect: Rect; readonly label: string } | undefined {
    const tree = this.host.tree(file);
    const [only, ...others] = outermost(tree, names);
    if (only === undefined || others.length > 0) return undefined;
    const container = ancestorsOf(tree, only).at(-1);
    if (container !== undefined) {
      const rect = this.host.bounds().get(container);
      return rect === undefined ? undefined : { rect, label: `'${container}'` };
    }
    const display = this.host.display();
    return display === undefined ? undefined : { rect: { x: 0, y: 0, ...display }, label: 'the display' };
  }
}
