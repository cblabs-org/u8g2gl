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
 *              **Copy, cut and paste** (`paste.ts`) move XML; the text goes
 *              to and from the system clipboard in `clipboard-events.ts`. What
 *              was copied last is remembered too, and recognised when the same
 *              text comes back, so a paste knows the container and the screen
 *              it came from. Each paste steps {@link PASTE_STEP} from the last
 *              copy of the same elements still there, the original included,
 *              so none hides another; after a cut there is none, so it lands
 *              where it was. Cut and **remove** ask first when a widget's C++
 *              uses what they delete.
 *
 *              **Select all** takes the shown document's top-level elements but
 *              those hidden with the eye: acting on what cannot be seen would
 *              surprise. **Duplicate** puts a copy of each selected element after
 *              it, {@link PASTE_STEP} right and down, and selects the copies.
 *
 *              The Edit menu's copy, cut and paste have no page event to answer,
 *              so they go through the browser's clipboard API instead
 *              ({@link SystemClipboard}), which may ask or refuse.
 *
 *              No command edits while the input preview runs: the canvas is
 *              then the device, not the drawing board.
 *
 * Exports:
 * - EDITING_OFF_REASON: Why no command edits while the XML is not well-formed
 * - PASTE_STEP:      How far a paste is moved from the last, and a duplicate from its original
 * - SystemClipboard: The clipboard as the Edit menu reaches it
 * - CanvasCommand:   Every command, by name
 * - CommandHost:     What the commands read and write
 * - broughtBack():   The elements an undo or redo step put back
 * - CanvasCommands:  The commands
 *
 *     - note:        What the last command has to say, until the next thing happens
 *     - run():       Run the command a key asked for
 *     - undo():      Take the last change back
 *     - redo():      Put it back again
 *     - copy():      The selected elements as XML
 *     - cut():       The same, deleting them
 *     - paste():     Paste XML into what the canvas shows
 *     - remove():    Delete the selected elements
 *     - selectAll(): Select every element that shows
 *     - duplicate(): Copy the selected elements beside themselves
 *     - can():       Whether a command would do anything now
 *     - copyByMenu(), cutByMenu(), pasteByMenu(): The clipboard's three, without a page event
 */

import { parseCst } from '@u8g2gl/core/cst/index.js';
import { effectiveHidden } from '../canvas/design-hidden';
import { namedElements, type ElementSpan } from '../documents/element-at';
import { projectNames } from '../documents/element-names';
import { elementTree } from '../documents/element-tree';
import type { SelectionModel } from '../selection/selection-model';
import type { CompiledAssets, TextPipelineResult } from '../pipeline/live-pipeline';
import { Observable } from '../state/observable';
import { runAgain } from './added-errors';
import type { CanvasEditor } from './canvas-editor';
import type { ClipboardCommands } from './clipboard-events';
import type { EditKey } from './edit-keys';
import { copyElements, pasteMessage, planPaste, type Copied } from './paste';
import { moveEdits, planMove, type MovePlan } from './placement-rules';
import { deletedNames, deleteEdits, duplicateEdits } from './structure-edits';

/** Why the canvas does not edit while a document is not well-formed (EDITOR-DESIGN §3.8). */
export const EDITING_OFF_REASON = 'Canvas editing is off: the XML is not well-formed';

/** Device pixels right and down between one paste and the last, or a duplicate and its original: one tile, as Shift+arrow moves. */
export const PASTE_STEP = 8;

/** The system clipboard as a menu reaches it: each may ask the author, and may be refused. */
export interface SystemClipboard {
  /** Puts a text on it. */
  readonly write: (text: string) => Promise<void>;
  /** The text on it. */
  readonly read: () => Promise<string>;
}

/** Every command there is on what the canvas shows. */
export type CanvasCommand = EditKey | 'copy' | 'cut' | 'paste' | 'remove';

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
  /** Every project document's current text. */
  readonly texts: () => ReadonlyMap<string, string>;
  /** The canvas's latest run and the assets it used; undefined before the first. */
  readonly lastRun: () => { readonly result: TextPipelineResult; readonly assets: CompiledAssets | undefined } | undefined;
  /** The names the author hid with the eye in a file. */
  readonly hidden: (file: string) => ReadonlySet<string>;
  /** Whether a document's history has a step to take back, or put back. */
  readonly hasStep: (file: string, direction: 'undo' | 'redo') => boolean;
  /** Reaches the system clipboard without a page event. */
  readonly clipboard: SystemClipboard;
  /** Whether the canvas may write the text (false while it is not well-formed). */
  readonly canvasEditing: () => boolean;
  /**
   * Asks before deleting elements a widget's C++ uses by name
   * (`MemberGuard.check`): undefined to delete at once, else the answer.
   */
  readonly guardDelete: (file: string, names: readonly string[]) => Promise<boolean> | undefined;
  /** Appends a line to Output. */
  readonly log: (line: string) => void;
}

/** The last copy or cut made here. */
interface Clip extends Copied {
  /** The file it was copied from. */
  readonly file: string;
  /** The names of each set of these elements put in each file: the original's, then each paste's. */
  readonly landed: Map<string, (readonly string[])[]>;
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
export class CanvasCommands implements ClipboardCommands {
  /** What the last command has to say; undefined once anything else happens. */
  readonly note = new Observable<string | undefined>(undefined);
  private readonly host: CommandHost;
  private clip: Clip | undefined;

  /** @param host What the commands read and write. */
  constructor(host: CommandHost) {
    this.host = host;
    // Whatever the author does next, the note is about the past.
    host.selection.current.subscribe(() => this.note.set(undefined));
  }

  /** @brief Runs the command a key asked for (`editKeyOf()`). */
  run(key: EditKey): void {
    this.note.set(undefined);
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

  /**
   * @brief Copies the selected elements.
   *
   * @return Their XML for the clipboard; undefined when nothing is selected or
   *         the input preview is running.
   */
  copy(): string | undefined {
    const { file, names } = this.host.selection.current.get();
    const text = file === undefined ? undefined : this.host.textOf(file);
    if (file === undefined || text === undefined || this.host.previewing()) return undefined;
    const copied = copyElements(parseCst(text, file).cst, names);
    if (copied.names.length === 0) return undefined;
    this.note.set(undefined);
    this.clip = { ...copied, file, landed: new Map([[file, [copied.names]]]) };
    return copied.xml;
  }

  /**
   * @brief Copies the selected elements and deletes them. The copy is made at
   *        once, since the clipboard cannot wait for an answer; the delete
   *        waits for one where Delete would.
   *
   * @return As {@link copy}; undefined too when editing is off.
   */
  cut(): string | undefined {
    if (this.editingOff()) return undefined;
    const xml = this.copy();
    if (xml !== undefined) this.remove();
    return xml;
  }

  /**
   * @brief Deletes the selected elements, as one undo stop, and clears the
   *        selection. A referenced element is deleted all the same; what then
   *        fails to resolve shows in Problems. A delete that takes a member a
   *        layout + C++ widget's class uses waits for the author's answer first
   *        (ui_spec §7.2); it is then made from the text as it is by that time,
   *        by name, so typing in the meantime does not misplace it.
   */
  remove(): void {
    const { file, names } = this.host.selection.current.get();
    const text = file === undefined ? undefined : this.host.textOf(file);
    if (file === undefined || text === undefined || names.length === 0 || this.host.previewing() || !this.host.canvasEditing()) return;
    const doRemove = (): void => {
      this.host.editor.apply(file, (now) => deleteEdits(parseCst(now, file).cst, names));
      this.host.selection.clear();
    };
    const asked = this.host.guardDelete(file, deletedNames(parseCst(text, file).cst, names));
    if (asked === undefined) {
      doRemove();
      return;
    }
    void asked.then((confirmed) => {
      if (confirmed && this.host.canvasEditing()) doRemove();
    });
  }

  /**
   * @brief Pastes XML into the document the canvas shows, as one undo stop,
   *        and selects what it put there. {@link note} says what is wrong with
   *        it, or why it is impossible.
   *
   * @param xml The clipboard's text.
   * @return False while the input preview runs or nothing is drawn, when the
   *         paste is not the canvas's.
   */
  paste(xml: string): boolean {
    const file = this.host.file();
    const run = this.host.lastRun();
    if (file === undefined || run === undefined || this.host.previewing()) return false;
    if (!this.host.canvasEditing()) {
      this.note.set(EDITING_OFF_REASON);
      return true;
    }

    // --- Step 1: Whether it was copied here, and how many of it are there ---
    // Line breaks aside: a clipboard may hand back a Windows text's own.
    const clip = this.clip !== undefined && this.clip.xml.replace(/\r\n?/g, '\n') === xml.replace(/\r\n?/g, '\n') ? this.clip : undefined;
    const texts = this.host.texts();
    const present = new Set(this.elements(file)?.map((span) => span.name));
    const landed = (clip?.landed.get(file) ?? []).filter((names) => names.some((name) => present.has(name)));

    // --- Step 2: Plan it, then write it as one stop ---
    const plan = planPaste({
      xml,
      file,
      ...(clip?.file === file ? { containers: clip.containers } : {}),
      offset: landed.length * PASTE_STEP,
      texts,
      base: run.result,
      assets: run.assets,
    });
    if (plan.kind === 'refused') {
      this.say(`Not pasted: ${plan.reason}`);
      return true;
    }
    this.host.editor.apply(file, (text) => (text === plan.text ? plan.edits : []));
    clip?.landed.set(file, [...landed, plan.names]);

    // --- Step 3: It is the selection, and its problems are said ---
    this.host.selection.select(file, plan.names, 'canvas');
    this.note.set(undefined);
    if (plan.problems.length > 0) this.say(pasteMessage(plan.problems));
    return true;
  }

  /**
   * @brief Selects the shown document's top-level elements, without any hidden
   *        with the eye. Nothing while its XML is not well-formed.
   */
  selectAll(): void {
    const file = this.host.file();
    const tree = file === undefined || this.host.previewing() ? undefined : elementTree(this.host.textOf(file) ?? '');
    if (file === undefined || tree === undefined) return;
    const hidden = effectiveHidden(tree, this.host.hidden(file));
    this.host.selection.select(
      file,
      tree.map((node) => node.name).filter((name) => !hidden.has(name)),
      'canvas',
    );
  }

  /**
   * @brief Puts a copy of each selected element after it with fresh names, a
   *        step right and down where the XML places it, as one undo stop, and
   *        selects the copies.
   */
  duplicate(): void {
    const { file, names } = this.host.selection.current.get();
    const run = this.host.lastRun();
    if (file === undefined || names.length === 0 || run === undefined || this.editingOff()) return;
    // Run afresh: the canvas's own run may be from before a duplicate a moment
    // ago, whose names it does not know and whose copies it has not placed.
    const { model, placements } = runAgain(run.result, run.assets, file, this.host.texts());
    const gesture = this.host.editor.begin(file);
    let copies: ReadonlyMap<string, string> = new Map();
    gesture?.update((text) => {
      const duplication = duplicateEdits(parseCst(text, file).cst, names, projectNames(model));
      copies = duplication.copies;
      return duplication.edits;
    });
    gesture?.update((text) => {
      const cst = parseCst(text, file).cst;
      // A copy shares its original's attributes, so its original's placement
      // says where a default puts it.
      const plans = [...copies].map(([original, copy]) => planMove(cst, copy, placements.get(original))).filter((plan): plan is MovePlan => plan !== undefined);
      return moveEdits(cst, plans, PASTE_STEP, PASTE_STEP);
    });
    gesture?.end();
    if (copies.size > 0) this.host.selection.select(file, [...copies.values()], 'canvas');
  }

  /** @brief Whether a command would do anything now, for the button or menu entry that offers it. */
  can(command: CanvasCommand): boolean {
    const file = this.host.file();
    if (file === undefined || this.host.previewing()) return false;
    switch (command) {
      case 'undo':
      case 'redo':
        return this.host.hasStep(file, command);
      case 'selectAll':
        return true;
      case 'paste':
        return this.host.canvasEditing();
      case 'copy':
        return this.host.selection.current.get().names.length > 0;
      case 'cut':
      case 'duplicate':
      case 'remove':
        return this.host.canvasEditing() && this.host.selection.current.get().names.length > 0;
    }
  }

  /** @brief Copies the selected elements to the system clipboard. */
  async copyByMenu(): Promise<void> {
    const xml = this.copy();
    if (xml !== undefined) await this.write(xml, 'copied');
  }

  /** @brief Copies the selected elements to the system clipboard and, only once they are on it, deletes them. */
  async cutByMenu(): Promise<void> {
    if (this.editingOff()) return;
    const xml = this.copy();
    if (xml !== undefined && (await this.write(xml, 'cut'))) this.remove();
  }

  /** @brief Pastes what the system clipboard holds; {@link note} says so when the browser does not let it be read. */
  async pasteByMenu(): Promise<void> {
    let xml: string;
    try {
      xml = await this.host.clipboard.read();
    } catch {
      this.say('Not pasted: the browser did not let the menu read the clipboard. Click the canvas and press ⌘V or Ctrl+V');
      return;
    }
    this.paste(xml);
  }

  // write
  // Puts a text on the system clipboard, or says that it could not.
  //   xml  — the text
  //   what — what was not done, if it is refused
  private async write(xml: string, what: string): Promise<boolean> {
    try {
      await this.host.clipboard.write(xml);
      return true;
    } catch {
      this.say(`Not ${what}: the browser did not let the menu use the clipboard. Click the canvas and use the keyboard instead`);
      return false;
    }
  }

  // editingOff
  // Whether nothing may be edited now, saying why when that is not plain.
  private editingOff(): boolean {
    if (this.host.previewing()) return true;
    if (this.host.canvasEditing()) return false;
    this.note.set(EDITING_OFF_REASON);
    return true;
  }

  // say
  // Shows a note over the canvas, and keeps it in Output.
  private say(note: string): void {
    this.note.set(note);
    this.host.log(note);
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
