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
 *              uses what they delete. A pasted picture, or a text that is not
 *              XML and holds a byte array, goes to the image import.
 *
 *              **Select all** takes the shown document's top-level elements but
 *              those hidden with the eye: acting on what cannot be seen would
 *              surprise. **Duplicate** puts a copy of each selected element after
 *              it, {@link PASTE_STEP} right and down, and selects the copies.
 *
 *              **Order** (`order.ts`), **group** and **ungroup** (`group.ts`)
 *              change where the elements' text is and nothing on the display but
 *              what is drawn over what. {@link moveRows} is the same for a drag
 *              in the element tree, which may cross containers.
 *
 *              **Lock** marks elements no command here changes
 *              (`design-locked.ts`). A command asked to change several does the
 *              ones it may and {@link note} names the rest. Copying changes
 *              nothing, so it takes locked elements too.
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
 * - RowPlace:        Where a drag in the element tree drops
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
 *     - pastePicture(): Import a pasted picture
 *     - remove():    Delete the selected elements
 *     - selectAll(): Select every element that shows
 *     - duplicate(): Copy the selected elements beside themselves
 *     - forward(), backward(), front(), back(): Change what the selected elements are drawn over
 *     - group():     Put the selected elements in a container
 *     - ungroup():   Take a container's elements out of it
 *     - moveRows():  Put elements where a drag in the element tree dropped them
 *     - lock(), unlock(): Keep the canvas from changing the selected elements, or stop
 *     - tellLeft():  Say which elements were left alone
 *     - can():       Whether a command would do anything now
 *     - copyByMenu(), cutByMenu(), pasteByMenu(): The clipboard's three, without a page event
 */

import { applyEdits, parseCst } from '@u8g2gl/core/cst/index.js';
import { findByteArrays } from '@u8g2gl/core/images/index.js';
import { effectiveHidden } from '../canvas/design-hidden';
import { allowed, leftAlone, type Allowed } from '../canvas/design-locked';
import { namedElements, type ElementSpan } from '../documents/element-at';
import { projectNames } from '../documents/element-names';
import { ancestorsOf, elementTree, findNode, type ElementNode } from '../documents/element-tree';
import type { ImportSource } from '../image-import/image-import';
import type { SelectionModel } from '../selection/selection-model';
import type { CompiledAssets, TextPipelineResult } from '../pipeline/live-pipeline';
import { Observable } from '../state/observable';
import { runAgain } from './added-errors';
import type { CanvasEditor } from './canvas-editor';
import { isXmlText, type ClipboardCommands } from './clipboard-events';
import type { EditKey } from './edit-keys';
import { minimalEdit } from './element-blocks';
import { planGroup, planMoveInto, planUngroup, type Restructure, type RestructureInput } from './group';
import { orderText, placeText, type OrderCommand } from './order';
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
export type CanvasCommand = EditKey | 'copy' | 'cut' | 'paste' | 'remove' | 'lock' | 'unlock';

/** Where a drag in the element tree drops: beside a row, or inside it, in front of what it holds. */
export interface RowPlace {
  readonly where: 'before' | 'after' | 'inside';
  readonly row: string;
}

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
  /** Every locked name in a file, those inside a locked element included. */
  readonly locked: (file: string) => ReadonlySet<string>;
  /** Locks or unlocks elements. */
  readonly setLocked: (file: string, names: readonly string[], on: boolean) => void;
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
  /** Imports a pasted picture or byte array (`image-import/ways-in.ts`). */
  readonly importPasted?: (source: ImportSource) => void;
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
  run(key: EditKey | 'remove'): void {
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
   * @param only The names to copy, when not every selected one.
   * @return Their XML for the clipboard; undefined when nothing is selected or
   *         the input preview is running.
   */
  copy(only?: readonly string[]): string | undefined {
    const { file, names: selected } = this.host.selection.current.get();
    const names = only ?? selected;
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
    const xml = this.copyToCut();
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
    const { file, names: selected } = this.host.selection.current.get();
    const text = file === undefined ? undefined : this.host.textOf(file);
    if (file === undefined || text === undefined || selected.length === 0 || this.host.previewing() || !this.host.canvasEditing()) return;
    const { names, reasons } = this.free(file, selected, true);
    if (names.length === 0) {
      this.tellLeft(reasons);
      return;
    }
    const doRemove = (): void => {
      this.host.editor.apply(file, (now) => deleteEdits(parseCst(now, file).cst, names));
      this.host.selection.clear();
      this.tellLeft(reasons);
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
    // A byte array copied from C is an image, not elements.
    if (!isXmlText(xml) && this.host.importPasted !== undefined && findByteArrays(xml).some((array) => array.reason === undefined)) {
      this.host.importPasted({ kind: 'text', text: xml });
      return true;
    }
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

    const shut = clip?.file !== file ? undefined : clip.containers.find((name) => name !== undefined && this.host.locked(file).has(name));
    if (shut !== undefined) {
      this.say(`Not pasted: '${shut}', which it was copied from, is locked`);
      return true;
    }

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
   * @brief Imports a pasted picture.
   *
   * @return False, as {@link paste}, when the paste is not the canvas's.
   */
  pastePicture(picture: Blob): boolean {
    if (this.host.file() === undefined || this.host.lastRun() === undefined || this.host.previewing() || this.host.importPasted === undefined) return false;
    const fileName = picture instanceof File ? picture.name : undefined;
    this.host.importPasted({ kind: 'picture', file: picture, ...(fileName === undefined ? {} : { fileName }) });
    return true;
  }

  /**
   * @brief Selects the shown document's top-level elements, without any hidden
   *        with the eye or locked. Nothing while its XML is not well-formed.
   */
  selectAll(): void {
    const file = this.host.file();
    const tree = file === undefined || this.host.previewing() ? undefined : elementTree(this.host.textOf(file) ?? '');
    if (file === undefined || tree === undefined) return;
    const hidden = effectiveHidden(tree, this.host.hidden(file));
    const locked = this.host.locked(file);
    this.host.selection.select(
      file,
      tree.map((node) => node.name).filter((name) => !hidden.has(name) && !locked.has(name)),
      'canvas',
    );
  }

  /**
   * @brief Puts a copy of each selected element after it with fresh names, a
   *        step right and down where the XML places it, as one undo stop, and
   *        selects the copies.
   */
  duplicate(): void {
    const { file, names: selected } = this.host.selection.current.get();
    const run = this.host.lastRun();
    if (file === undefined || selected.length === 0 || run === undefined || this.editingOff()) return;
    const { names, reasons } = this.free(file, selected, false);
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
    this.tellLeft(reasons);
  }

  /** @brief Draws the selected elements over the next one up in their container. */
  forward(): void {
    this.order('forward');
  }

  /** @brief Draws the selected elements under the next one down in their container. */
  backward(): void {
    this.order('backward');
  }

  /** @brief Draws the selected elements over everything else in their container. */
  front(): void {
    this.order('front');
  }

  /** @brief Draws the selected elements under everything else in their container. */
  back(): void {
    this.order('back');
  }

  /**
   * @brief Puts the selected elements in a new container, where they are on
   *        the display, and selects it. {@link note} says why when it cannot.
   */
  group(): void {
    const { file, names: selected } = this.host.selection.current.get();
    if (file === undefined || selected.length === 0 || this.editingOff()) return;
    const { names, reasons } = this.free(file, selected, false);
    if (names.length > 0 && !this.restructure(file, 'Not grouped', (input) => planGroup(input, names))) return;
    this.tellLeft(reasons);
  }

  /**
   * @brief Takes the elements out of each selected container, where they are
   *        on the display, and selects them, as one undo stop. {@link note}
   *        says why one stays. A container that a widget's C++ uses by name
   *        waits for the author's answer first, as a delete does.
   */
  ungroup(): void {
    const { file, names: selected } = this.host.selection.current.get();
    if (file === undefined || selected.length === 0 || this.editingOff()) return;
    const { names, reasons } = this.free(file, selected, true);
    const doUngroup = (): void => {
      // Each is planned on the text the last one left, so they are written together.
      const run = this.host.lastRun();
      const before = this.host.textOf(file);
      if (run === undefined || before === undefined) return;
      let text = before;
      const out: string[] = [];
      const kept: string[] = [];
      for (const name of names) {
        const plan = planUngroup({ file, texts: new Map(this.host.texts()).set(file, text), base: run.result, assets: run.assets }, name);
        if (plan.kind === 'refused') kept.push(plan.reason);
        else {
          text = applyEdits(text, plan.edits);
          out.push(...plan.names);
        }
      }
      this.host.editor.apply(file, (now) => (now === before ? minimalEdit(before, text) : []));
      if (out.length > 0) this.host.selection.select(file, out, 'canvas');
      if (kept.length > 0) this.say(`Not ungrouped: ${[...kept, ...reasons].join('; ')}`);
      else this.tellLeft(reasons);
    };
    const asked = names.length === 0 ? undefined : this.host.guardDelete(file, names);
    if (asked === undefined) {
      doUngroup();
      return;
    }
    void asked.then((confirmed) => {
      if (confirmed && this.host.canvasEditing()) doUngroup();
    });
  }

  /**
   * @brief Puts elements where a drag in the element tree dropped them, as one
   *        undo stop, and selects them. They keep their place on the display;
   *        {@link note} says why when they cannot go there.
   *
   * @param file  The file whose tree it is, which the canvas may not show yet.
   * @param names The rows dragged.
   * @param place Where they were dropped.
   */
  moveRows(file: string, names: readonly string[], place: RowPlace): void {
    if (this.host.file() !== file || this.editingOff()) return;
    const text = this.host.textOf(file);
    const tree = text === undefined ? undefined : elementTree(text);
    if (text === undefined || tree === undefined) return;
    const { names: free, reasons } = allowed(tree, this.host.locked(file), names, false);
    if (free.length === 0) {
      this.tellLeft(reasons);
      return;
    }

    // --- Step 1: The container, and the row they go before ---
    const container = place.where === 'inside' ? place.row : ancestorsOf(tree, place.row).at(-1);
    if (container !== undefined && this.host.locked(file).has(container)) {
      this.say(`Not moved: '${container}' is locked`);
      return;
    }
    const siblings = (container === undefined ? tree : (findNode(tree, container)?.children ?? [])).map((node) => node.name);
    const from = place.where === 'inside' ? siblings.length : siblings.indexOf(place.row) + (place.where === 'after' ? 1 : 0);
    const before = siblings.slice(from).find((name) => !free.includes(name));

    // --- Step 2: In the same container only the order changes ---
    const placed = placeText(text, free, container, before);
    if (placed !== undefined) {
      this.host.editor.apply(file, (now) => (now === text ? minimalEdit(text, placed) : []));
      this.host.selection.select(file, free, 'canvas');
      this.note.set(undefined);
    } else if (!this.restructure(file, 'Not moved', (input) => planMoveInto(input, free, container, before))) return;
    this.tellLeft(reasons);
  }

  /** @brief Locks the selected elements, which stay selected. */
  lock(): void {
    this.setLocked(true);
  }

  /** @brief Unlocks the selected elements. */
  unlock(): void {
    this.setLocked(false);
  }

  /** @brief Shows which elements a command or a gesture left alone, if any; empty changes nothing. */
  tellLeft(reasons: readonly string[]): void {
    const note = leftAlone(reasons);
    if (note !== undefined) this.note.set(note);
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
      case 'forward':
      case 'backward':
      case 'front':
      case 'back': {
        const { names } = this.host.selection.current.get();
        const text = this.host.textOf(file) ?? '';
        return this.host.canvasEditing() && names.length > 0 && orderText(text, this.free(file, names, false).names, command) !== text;
      }
      case 'ungroup': {
        const tree = this.tree(file);
        return this.host.canvasEditing() && this.host.selection.current.get().names.some((name) => (findNode(tree, name)?.children.length ?? 0) > 0);
      }
      case 'lock':
        return this.host.selection.current.get().names.some((name) => !this.host.locked(file).has(name));
      case 'unlock': {
        const tree = this.tree(file);
        const locked = this.host.locked(file);
        // One locked with its container is unlocked with it, not alone.
        return this.host.selection.current.get().names.some((name) => locked.has(name) && !ancestorsOf(tree, name).some((outer) => locked.has(outer)));
      }
      case 'cut':
      case 'duplicate':
      case 'group':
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
    const xml = this.copyToCut();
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

  // copyToCut
  // Copies the selected elements a cut may delete, saying so when that is none.
  private copyToCut(): string | undefined {
    const { file, names: selected } = this.host.selection.current.get();
    if (file === undefined) return undefined;
    const { names, reasons } = this.free(file, selected, true);
    if (names.length > 0) return this.copy(names);
    this.tellLeft(reasons);
    return undefined;
  }

  // tree
  // The document's element rows now; none while it is not well-formed.
  private tree(file: string): ElementNode[] {
    return elementTree(this.host.textOf(file) ?? '') ?? [];
  }

  // free
  // Which of some elements a command may change (`allowed()`).
  private free(file: string, names: readonly string[], contents: boolean): Allowed {
    return allowed(this.tree(file), this.host.locked(file), names, contents);
  }

  // order
  // One order command on the selection, as one undo stop.
  private order(command: OrderCommand): void {
    const { file, names: selected } = this.host.selection.current.get();
    if (file === undefined || selected.length === 0 || this.editingOff()) return;
    const { names, reasons } = this.free(file, selected, false);
    this.host.editor.apply(file, (text) => minimalEdit(text, orderText(text, names, command)));
    this.tellLeft(reasons);
  }

  // restructure
  // Writes a plan as one undo stop and selects its elements, or says why not.
  //   refusal — what was not done
  //   plan    — makes the plan
  // Returns whether it was written.
  private restructure(file: string, refusal: string, plan: (input: RestructureInput) => Restructure): boolean {
    const run = this.host.lastRun();
    if (run === undefined) return false;
    const made = plan({ file, texts: this.host.texts(), base: run.result, assets: run.assets });
    if (made.kind === 'refused') {
      this.say(`${refusal}: ${made.reason}`);
      return false;
    }
    this.host.editor.apply(file, (text) => (text === made.text ? made.edits : []));
    this.host.selection.select(file, made.names, 'canvas');
    this.note.set(undefined);
    return true;
  }

  // setLocked
  // Locks or unlocks the selected elements. Never an edit.
  private setLocked(on: boolean): void {
    const { file, names } = this.host.selection.current.get();
    if (file === undefined || this.host.previewing()) return;
    this.note.set(undefined);
    this.host.setLocked(file, names, on);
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
