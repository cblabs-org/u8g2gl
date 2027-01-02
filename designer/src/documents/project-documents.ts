/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/documents/project-documents.ts
 * Purpose: The project's documents as the designer holds them: the text on
 *          disk, with its version, for every XML document the project reads
 *          and every sample set (`samples/*.json`), and a Monaco model for
 *          each one the user has opened. Text is the
 *          single source of truth ([UD-3]); this is where it is kept, and the
 *          only place the pipeline reads it from, so the canvas can never show
 *          a document other than the one in the editor.
 * Description: `load()` lists the project through its `ProjectFileSystem` and
 *              reads every document. `open()` creates a document's model the
 *              first time it is opened, with any missing element names already
 *              written in ([U-1]), and returns the same model after.
 *              `texts()` is what the pipeline runs on: an open model's text
 *              where there is one, the disk text otherwise.
 *
 *              Saving, with the user's IDE open on the same files:
 *              - Save is explicit, and conditional on the version last read,
 *                so a file that moved underneath is never overwritten.
 *              - A file read with a byte-order mark is saved with one. Mixed
 *                line endings are not kept: Monaco normalises them on load.
 *              - A model is dirty when its undo position differs from the one
 *                it was saved or loaded at (Monaco's alternative version id),
 *                so undoing back to the saved text is clean again, and names
 *                generated on open do not make it dirty.
 *              - A file changed on disk while its buffer is clean reloads
 *                silently, keeping the caret on the element of the same name.
 *              - While it is dirty, the change is held as a conflict and the
 *                user chooses: keep mine, take theirs, or compare. Nothing is
 *                written until they save.
 *              - A clean document is disposed when its tab closes and is never
 *                written: opening a file to look at it does not rewrite it.
 *                A dirty one keeps its model, so closing a tab loses nothing.
 *              - A save that fails for any other reason (the server is gone)
 *                is held in `notSaved` until the file saves or its buffer is
 *                clean again, so the failure stays visible after the moment.
 *              - Saves of one file run one after another, so two quick ones
 *                never make a conflict of each other.
 *              - A file deleted on disk while its buffer is dirty keeps the
 *                buffer, and saving writes the file again.
 *              - Events missed while the server was unreachable are caught up
 *                by `resync()`, under the same rules as a change event.
 *              - A read-only project (`readOnly`) opens no document for
 *                editing and creates none, just as while Monaco is loading.
 *
 * Exports:
 * - DiskText:              A document's text on disk and its version
 * - SaveOutcome:           What a save did
 * - ContentListener:       What is told of an edit
 * - ProjectDocuments:      The documents
 *
 *     Loading:
 *     - load():            List the project and read its documents
 *     - resync():          List and read again, after the event stream was lost
 *     - files:             Every project file, as listed
 *     - fileSystem:        Where the documents come from
 *
 *     Documents:
 *     - isDocument():      Whether the pipeline reads a path
 *     - open():            The path's model, creating it on first open
 *     - modelOf():         The path's model, if open
 *     - openPaths():       Every open document
 *     - close():           Dispose a clean model; keep a dirty one
 *     - textOf():          One document's current text
 *     - texts():           Every document's current text
 *
 *     Whole-document edits (the Sample data view's):
 *     - replaceText():     Replace a document's text as one undo step
 *     - create():          Write a new document, never over an existing one
 *     - remove():          Delete a sample set at the version last read
 *
 *     Saving and conflicts:
 *     - dirty:             The paths whose buffer differs from what was saved
 *     - notSaved:          The dirty paths whose last save failed
 *     - conflicts:         Paths changed on disk while dirty, with their text
 *     - readOnly:          Why nothing here may be edited, if so
 *     - save():            Write a buffer, conditionally
 *     - unsavedConflicts(): The dirty paths a save would not write as it stands
 *     - keepMine():        Resolve a conflict for the buffer
 *     - takeTheirs():      Resolve a conflict for the disk
 *
 *     Change:
 *     - onDidChangeContent(): Subscribe to edits in any open model
 *     - onDidOpen():          Subscribe to documents being opened
 *     - onDidChangeOnDisk():  Subscribe to files changing on disk
 */

import type { ProjectFileSystem } from '@u8g2gl/core/project-fs/project-file-system.js';
import type * as monaco from 'monaco-editor/editor/editor.api';
import type { SampleSetRemover } from '../host/designer-host';
import { loadedMonaco } from '../monaco/monaco';
import { classifyProjectFile, projectStaticChildNames } from '../project/project-model';
import { Observable } from '../state/observable';
import type { TextChange } from '../selection/selection-model';
import { elementAt, namedElements } from './element-at';
import { withGeneratedNames } from './generated-names';

/** A document's text on disk, the version the server gave it, and whether it has a BOM. */
export interface DiskText {
  readonly text: string;
  readonly version: string;
  /** The file starts with a byte-order mark; `text` does not hold it, and a save writes it back. */
  readonly bom: boolean;
}

/** What a save did. */
export type SaveOutcome = 'saved' | 'unchanged' | 'conflict' | 'failed';

/** Told of an open model's change: its document, its spans, and the history step that made it, if one did. */
export type ContentListener = (path: string, changes: readonly TextChange[], history?: 'undo' | 'redo') => void;

/**
 * Deletes a project file at the version last read: the host's sample-set
 * removal (designer-host.ts). The project file system has no removal, so the
 * documents are handed this.
 */
export type FileRemover = SampleSetRemover;

/** An open document: its model and the undo position it was last saved at. */
interface OpenDocument {
  readonly model: monaco.editor.ITextModel;
  savedAt: number;
}

/** The project's documents: disk text for all, a Monaco model for the open ones. */
export class ProjectDocuments {
  /** Every file in the project, as last listed, sorted by code unit. */
  readonly files = new Observable<readonly string[]>([]);
  /** Open documents whose buffer differs from what was last saved or loaded. */
  readonly dirty = new Observable<ReadonlySet<string>>(new Set());
  /** Documents changed on disk while dirty, with the disk's text: the three-way choice is pending. */
  readonly conflicts = new Observable<ReadonlyMap<string, DiskText>>(new Map());
  /**
   * Documents whose last save failed (`failed`, not `conflict`), until the
   * file saves or its buffer is clean again: what the status bar's
   * "not saved" item shows.
   */
  readonly notSaved = new Observable<ReadonlySet<string>>(new Set());
  /**
   * Why the project may not be edited: a folder whose schema is newer than
   * this designer's. Buffers already open keep what was typed in them, and
   * the file system refuses to write them.
   */
  readonly readOnly = new Observable<string | undefined>(undefined);

  private readonly fs: ProjectFileSystem;
  private readonly log: (line: string) => void;
  private readonly remover: FileRemover | undefined;
  private readonly disk = new Map<string, DiskText>();
  private readonly open_ = new Map<string, OpenDocument>();
  /** Each path's last save, which the next one waits for. */
  private readonly saving = new Map<string, Promise<unknown>>();
  private readonly contentListeners = new Set<ContentListener>();
  private readonly openListeners = new Set<(path: string) => void>();
  private readonly diskListeners = new Set<(path: string) => void>();

  /**
   * @param fs  The served project file system, already connected.
   * @param log Where saves and reloads are reported (the Output panel).
   * @param remover How a sample set is deleted; none means `remove()` fails.
   */
  constructor(fs: ProjectFileSystem, log: (line: string) => void = () => undefined, remover?: FileRemover) {
    this.fs = fs;
    this.log = log;
    this.remover = remover;
  }

  /** The file system the documents are read from and saved to. */
  get fileSystem(): ProjectFileSystem {
    return this.fs;
  }

  /**
   * @brief Lists the project, reads every document the pipeline reads, and
   *        starts following changes on disk.
   *
   * @throws Error if the listing or a read fails: without its documents there
   *         is no project to show.
   */
  async load(): Promise<void> {
    const listing = await this.fs.list();
    if (!listing.ok) {
      throw new Error(`could not list the project: ${listing.message}`);
    }
    const documents = listing.files.filter((path) => this.isDocument(path));
    const reads = await Promise.all(documents.map((path) => this.fs.read(path)));
    for (const read of reads) {
      if (!read.ok) {
        throw new Error(`could not read the project: ${read.message}`);
      }
      this.disk.set(read.path, { text: read.text, version: read.version, bom: read.bom });
    }
    this.files.set(listing.files);
    this.fs.watch((event) => {
      void this.diskChanged(event.path, event.kind).catch((error: unknown) => console.error(error));
    });
  }

  /**
   * @brief Catches up with the disk after the event stream came back.
   *
   * Changes made while the server could not be reached sent no event, so the
   * project is listed again and every document read again. Each is then
   * treated as a change event would have been: a clean buffer reloads, a
   * dirty one becomes a conflict, and the disk listeners hear of every file
   * added, removed, or whose text moved.
   */
  async resync(): Promise<void> {
    // --- Step 1: The listing ---
    const listing = await this.fs.list();
    if (!listing.ok) {
      this.log(`could not list the project again: ${listing.message}`);
      return;
    }
    const before = new Set(this.files.get());
    const after = new Set(listing.files);
    this.files.set(listing.files);

    // --- Step 2: Each file that came, went, or whose document text moved ---
    const touched: string[] = [];
    for (const path of listing.files) {
      const moved = this.isDocument(path) && (await this.catchUp(path));
      if (moved || !before.has(path)) touched.push(path);
    }
    for (const path of before) {
      if (!after.has(path)) {
        this.gone(path);
        touched.push(path);
      }
    }

    // --- Step 3: Tell the disk listeners, once the documents are consistent ---
    for (const path of touched) {
      for (const listener of [...this.diskListeners]) listener(path);
    }
  }

  /** @brief Whether the pipeline reads this path as a project document. */
  isDocument(path: string): boolean {
    return classifyProjectFile(path) !== undefined;
  }

  /**
   * @brief The document's model, created on first open from its disk text with
   *        any missing element names written in.
   *
   * The generated names are the model's starting text, not an edit, so the
   * document opens clean: closing it unedited writes nothing, because opening
   * a file to look at it must not rewrite it (ui_spec §16.1).
   *
   * A model is Monaco's, so none can be opened before Monaco has loaded
   * (`monaco/monaco.ts`); until then the documents are their disk text.
   *
   * @return The model, or undefined for a path that is not a loaded document,
   *         while Monaco has not loaded, or in a read-only project.
   */
  open(path: string): monaco.editor.ITextModel | undefined {
    const existing = this.open_.get(path);
    if (existing !== undefined) {
      return existing.model;
    }
    const disk = this.disk.get(path);
    const api = loadedMonaco();
    if (disk === undefined || api === undefined || this.readOnly.get() !== undefined) {
      return undefined;
    }
    // The URI carries the project path, so markers set for a file find it.
    const model = api.editor.createModel(
      withGeneratedNames(path, disk.text, projectStaticChildNames(this.texts())),
      // A sample set, like the saved frames, is JSON, which the shell's Monaco has no grammar for.
      classifyProjectFile(path) === 'sample' || classifyProjectFile(path) === 'previews' ? 'plaintext' : 'xml',
      api.Uri.from({ scheme: 'u8g2gl', path: `/${path}` }),
    );
    const document: OpenDocument = { model, savedAt: model.getAlternativeVersionId() };
    model.onDidChangeContent((event) => {
      this.updateDirty(path);
      // Monaco reports each change in the coordinates of the text before the
      // event, as the CST's TextEdits are, so a listener can map an offset.
      const changes = event.changes.map((change) => ({
        start: change.rangeOffset,
        end: change.rangeOffset + change.rangeLength,
        text: change.text,
      }));
      const history = event.isUndoing ? 'undo' : event.isRedoing ? 'redo' : undefined;
      for (const listener of [...this.contentListeners]) listener(path, changes, history);
    });
    this.open_.set(path, document);
    for (const listener of [...this.openListeners]) listener(path);
    return model;
  }

  /** @brief The paths of every open document. */
  openPaths(): string[] {
    return [...this.open_.keys()];
  }

  /** @brief The document's model if it is open. */
  modelOf(path: string): monaco.editor.ITextModel | undefined {
    return this.open_.get(path)?.model;
  }

  /**
   * @brief Closes a document's tab: a clean model is disposed, a dirty one kept.
   *
   * Nothing is written either way. A dirty buffer outlives its tab so closing
   * a tab can never lose an edit; reopening the file shows it again.
   */
  close(path: string): void {
    const document = this.open_.get(path);
    if (document === undefined || this.dirty.get().has(path)) {
      return;
    }
    document.model.dispose();
    this.open_.delete(path);
  }

  /** @brief One document's current text: the open model's, else the disk's; undefined for a non-document. */
  textOf(path: string): string | undefined {
    return this.open_.get(path)?.model.getValue() ?? this.disk.get(path)?.text;
  }

  /** @brief Every document's current text: the open model's, else the disk's. */
  texts(): Map<string, string> {
    const texts = new Map<string, string>();
    for (const [path, disk] of this.disk) {
      texts.set(path, this.open_.get(path)?.model.getValue() ?? disk.text);
    }
    return texts;
  }

  /**
   * @brief Replaces a document's whole text as one edit, so one undo restores it.
   *
   * The document is opened if it is not, and is then dirty like any edit:
   * saving is the author's, as for the XML. A text equal to the current one
   * makes no edit.
   *
   * @param path A loaded document.
   * @param text Its new text.
   * @return False when the path is not a loaded document or Monaco has not loaded.
   */
  replaceText(path: string, text: string): boolean {
    const model = this.open(path);
    if (model === undefined) return false;
    if (model.getValue() === text) return true;
    model.pushStackElement();
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
    model.pushStackElement();
    return true;
  }

  /**
   * @brief Writes a new file: created on disk at once, never over a file
   *        that exists. Creating a sample set or a widget is the author's
   *        explicit action, so it does not wait for a save. A file that is not
   *        a project document (a widget's C++ stub) is listed but not loaded.
   *
   * @param path A project path no file has.
   * @param text Its text.
   * @return `saved`, `conflict` when a file is already there, or `failed`.
   */
  async create(path: string, text: string): Promise<SaveOutcome> {
    const readOnly = this.readOnly.get();
    if (readOnly !== undefined) {
      this.log(`could not create ${path}: ${readOnly}`);
      return 'failed';
    }
    const result = await this.fs.write(path, text, { expectedVersion: null });
    if (!result.ok) {
      this.log(result.code === 'conflict' ? `${path} already exists: not created` : `could not create ${path}: ${result.message}`);
      return result.code === 'conflict' ? 'conflict' : 'failed';
    }
    // A file the pipeline does not read — a widget's C++ stub — is listed,
    // never loaded as a document.
    if (this.isDocument(path)) this.disk.set(path, { text, version: result.version, bom: false });
    if (!this.files.get().includes(path)) {
      this.files.set([...this.files.get(), path].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    }
    this.log(`created ${path}`);
    for (const listener of [...this.diskListeners]) listener(path);
    return 'saved';
  }

  /**
   * @brief Deletes a sample set from disk, at the version last read, and
   *        forgets its document, buffer included.
   *
   * The caller has asked the author first: unlike closing a tab, this loses
   * the file. A set changed on disk since it was read is not deleted.
   *
   * @param path A loaded sample set.
   * @return Whether it was deleted; a refusal is logged.
   */
  async remove(path: string): Promise<boolean> {
    const disk = this.disk.get(path);
    if (disk === undefined || this.remover === undefined) return false;
    const result = await this.remover(path, disk.version);
    if (!result.ok) {
      this.log(`could not delete ${path}: ${result.message ?? 'refused'}`);
      return false;
    }
    const document = this.open_.get(path);
    this.open_.delete(path);
    this.disk.delete(path);
    if (this.conflicts.get().has(path)) this.setConflict(path, undefined);
    this.updateDirty(path);
    document?.model.dispose();
    this.files.set(this.files.get().filter((p) => p !== path));
    this.log(`deleted ${path}`);
    for (const listener of [...this.diskListeners]) listener(path);
    return true;
  }

  /**
   * @brief Saves an open document's buffer (⌘S).
   *
   * The write names the version last read, so the server refuses it if the file
   * changed since; the change is then held as a conflict and nothing is
   * overwritten. A buffer equal to the disk text is not written at all. An
   * unsaved buffer whose file was deleted is written as a new file, which is
   * refused in the same way if one has come back.
   *
   * @return What happened.
   */
  save(path: string): Promise<SaveOutcome> {
    const turn = (this.saving.get(path) ?? Promise.resolve()).then(() => this.saveNow(path));
    // A save that throws has told its caller; the next one starts all the same.
    this.saving.set(path, turn.catch(() => undefined));
    return turn;
  }

  /**
   * @brief Reads every unsaved document's file again, and says which would
   *        not be written as they stand: changed on disk, or deleted.
   *
   * A changed one becomes a conflict, with its bar on the editor, exactly as
   * if its change had just been noticed. Called before an action that saves
   * for the author, so a conflict stops it before anything is written.
   *
   * @return Those paths, sorted; empty when every one can be saved.
   */
  async unsavedConflicts(): Promise<readonly string[]> {
    for (const path of this.dirty.get()) await this.catchUp(path);
    const conflicts = this.conflicts.get();
    return [...this.dirty.get()].filter((path) => conflicts.has(path) || !this.disk.has(path)).sort();
  }

  // saveNow
  // save(), once every earlier save of the same file is done.
  private async saveNow(path: string): Promise<SaveOutcome> {
    // --- Step 1: Nothing to write if the buffer is the disk text ---
    const document = this.open_.get(path);
    const disk = this.disk.get(path);
    if (document === undefined || (disk === undefined && !this.dirty.get().has(path))) {
      return 'failed';
    }
    const text = document.model.getValue();
    const at = document.model.getAlternativeVersionId();
    if (text === disk?.text) {
      this.markSaved(path, at);
      return 'unchanged';
    }

    // --- Step 2: The conditional write ---
    // A file read with a byte-order mark is written back with one; Monaco never holds it.
    const result = await this.fs.write(path, text, { expectedVersion: disk?.version ?? null, bom: disk?.bom ?? false });
    if (result.ok) {
      this.disk.set(path, { text, version: result.version, bom: disk?.bom ?? false });
      this.markSaved(path, at);
      this.log(`saved ${path}`);
      return 'saved';
    }

    // --- Step 3: Refused: hold the disk's text as a conflict, or report ---
    if (result.code === 'conflict') {
      const theirs = await this.fs.read(path);
      if (theirs.ok) {
        this.setConflict(path, { text: theirs.text, version: theirs.version, bom: theirs.bom });
      } else if (theirs.code === 'not-found') {
        this.gone(path);
        return 'conflict';
      }
      this.log(`${path} changed on disk since it was opened: not saved. Keep yours, take theirs, or compare.`);
      return 'conflict';
    }
    this.log(`could not save ${path}: ${result.message}`);
    this.setNotSaved(path, true);
    return 'failed';
  }

  /**
   * @brief Resolves a conflict for the buffer: it stays as it is, dirty, and the
   *        next save replaces the disk's version deliberately.
   */
  keepMine(path: string): void {
    const theirs = this.conflicts.get().get(path);
    if (theirs === undefined) return;
    this.disk.set(path, theirs);
    this.setConflict(path, undefined);
    this.updateDirty(path);
  }

  /** @brief Resolves a conflict for the disk: the buffer becomes the disk's text, clean. */
  takeTheirs(path: string): void {
    const theirs = this.conflicts.get().get(path);
    if (theirs === undefined) return;
    this.setConflict(path, undefined);
    this.reload(path, theirs);
  }

  /** @brief Calls `listener` with a document's path when its model is created. */
  onDidOpen(listener: (path: string) => void): () => void {
    return subscribe(this.openListeners, listener);
  }

  /**
   * @brief Calls `listener` with the path of any open model whose content
   *        changes, and the change's spans in the text before it, and whether
   *        an undo or a redo made it.
   */
  onDidChangeContent(listener: ContentListener): () => void {
    return subscribe(this.contentListeners, listener);
  }

  /**
   * @brief Calls `listener` with a project path after the file changed on disk
   *        and the documents have caught up with it.
   */
  onDidChangeOnDisk(listener: (path: string) => void): () => void {
    return subscribe(this.diskListeners, listener);
  }

  // diskChanged
  // A watcher event. The listing for an added or removed file; for a changed
  // document, the save rules above: a buffer equal to the new text is simply saved
  // (this is the echo of our own save), a clean buffer reloads, a dirty one
  // becomes a conflict.
  //   path — project-relative
  //   kind — what happened
  private async diskChanged(path: string, kind: 'changed' | 'added' | 'removed'): Promise<void> {
    // --- Step 1: The listing, when the set of files changed ---
    if (kind !== 'changed') {
      const listing = await this.fs.list();
      if (listing.ok) this.files.set(listing.files);
    }

    // --- Step 2: A document's new text, and what it means for its buffer ---
    if (kind === 'removed') {
      this.gone(path);
    } else if (this.isDocument(path)) {
      await this.catchUp(path);
    }
    for (const listener of [...this.diskListeners]) listener(path);
  }

  // gone
  // A file deleted on disk. An open buffer is kept, so nothing typed is lost;
  // it is no longer read by the pipeline once its disk text is gone. A choice
  // that was pending is over: there is nothing left to take.
  //   path — project-relative
  private gone(path: string): void {
    this.disk.delete(path);
    if (this.conflicts.get().has(path)) this.setConflict(path, undefined);
    if (this.dirty.get().has(path)) this.log(`${path} was deleted on disk. Your unsaved edits are still here: save it to write the file again.`);
  }

  // catchUp
  // Reads a document and applies the save rules above to what it finds: a
  // buffer equal to the new text is simply saved (the echo of our own save), a
  // clean buffer reloads, a dirty one becomes a conflict. Returns whether the
  // disk held anything new.
  //   path — a project document
  private async catchUp(path: string): Promise<boolean> {
    // A save in flight has its file on disk before `disk` says so. Read then,
    // our own text would look like somebody else's, and what the author typed
    // since like a conflict with it: so the read waits, and is made again if
    // a save began meanwhile.
    let read: Awaited<ReturnType<ProjectFileSystem['read']>>;
    let save: Promise<unknown> | undefined;
    do {
      save = this.saving.get(path);
      await save;
      read = await this.fs.read(path);
    } while (this.saving.get(path) !== save);
    const known = this.disk.get(path);
    if (!read.ok && read.code === 'not-found' && known !== undefined) {
      this.gone(path);
      return true;
    }
    if (!read.ok || (known !== undefined && read.text === known.text && read.version === known.version)) {
      return false;
    }
    const theirs = { text: read.text, version: read.version, bom: read.bom };
    const document = this.open_.get(path);
    if (document === undefined) {
      this.disk.set(path, theirs);
    } else if (document.model.getValue() === theirs.text) {
      this.disk.set(path, theirs);
      this.markSaved(path, document.model.getAlternativeVersionId());
    } else if (!this.dirty.get().has(path)) {
      this.reload(path, theirs);
      this.log(`${path} changed on disk: reloaded`);
    } else {
      this.setConflict(path, theirs);
      this.log(`${path} changed on disk while you were editing it: keep yours, take theirs, or compare`);
    }
    return true;
  }

  // reload
  // Replaces a buffer with the disk's text, clean, keeping the caret on the
  // element of the same name in every editor showing it. One edit, so
  // the user can still undo back to what was there.
  //   path   — the document
  //   theirs — the disk's text and version
  private reload(path: string, theirs: DiskText): void {
    this.disk.set(path, theirs);
    const document = this.open_.get(path);
    if (document === undefined) return;
    const model = document.model;
    // A document is open, so Monaco has loaded.
    const editors = (loadedMonaco()?.editor.getEditors() ?? []).filter((editor) => editor.getModel() === model);
    const names = editors.map((editor) => {
      const position = editor.getPosition();
      const found = position === null ? undefined : elementAt(model.getValue(), model.getOffsetAt(position));
      return typeof found === 'object' ? found.name : undefined;
    });
    const text = withGeneratedNames(path, theirs.text, projectStaticChildNames(this.texts()));
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
    const spans = namedElements(text) ?? [];
    editors.forEach((editor, i) => {
      const span = spans.find((s) => s.name === names[i]);
      if (span !== undefined) editor.setPosition(model.getPositionAt(span.start + 1));
    });
    this.markSaved(path, model.getAlternativeVersionId());
  }

  // markSaved
  // Records the undo position a buffer was saved or loaded at, so it is clean.
  private markSaved(path: string, at: number): void {
    const document = this.open_.get(path);
    if (document !== undefined) document.savedAt = at;
    this.updateDirty(path);
  }

  // updateDirty
  // Recomputes one path's place in the dirty set, notifying only on change. A
  // clean buffer has nothing left unsaved, so it also leaves `notSaved`.
  private updateDirty(path: string): void {
    const document = this.open_.get(path);
    const isDirty = document !== undefined && document.model.getAlternativeVersionId() !== document.savedAt;
    if (!isDirty) this.setNotSaved(path, false);
    const current = this.dirty.get();
    if (current.has(path) === isDirty) return;
    const next = new Set(current);
    if (isDirty) next.add(path);
    else next.delete(path);
    this.dirty.set(next);
  }

  // setNotSaved
  // Adds a path to, or removes it from, the failed saves, notifying only on change.
  private setNotSaved(path: string, failed: boolean): void {
    const current = this.notSaved.get();
    if (current.has(path) === failed) return;
    const next = new Set(current);
    if (failed) next.add(path);
    else next.delete(path);
    this.notSaved.set(next);
  }

  // setConflict
  // Holds, or clears, a path's pending three-way choice.
  private setConflict(path: string, theirs: DiskText | undefined): void {
    const next = new Map(this.conflicts.get());
    if (theirs === undefined) next.delete(path);
    else next.set(path, theirs);
    this.conflicts.set(next);
  }
}

// subscribe
// Adds a wrapped listener to a set, returning its unsubscribe: the same
// function subscribed twice is two subscriptions.
function subscribe<A extends unknown[]>(listeners: Set<(...args: A) => void>, listener: (...args: A) => void): () => void {
  const entry = (...args: A): void => listener(...args);
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}
