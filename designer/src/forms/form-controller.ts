/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/forms/form-controller.ts
 * Purpose: Connects one project file's form to the session: it reads the form
 *          from the document's current buffer whenever the buffer changes,
 *          places the Problems rows on it, offers what the project declares,
 *          and lands each change as a text edit on the document's own model,
 *          as one undo stop of that document ([UD-3], ui_spec §6.4). The form
 *          never holds the document: the text is the model.
 * Description: The edit goes through `CanvasEditor.apply`, the path the
 *              canvas's commands use, so a form change and a canvas command
 *              group into undo stops the same way. A change is computed by
 *              `formEdit` from the text at the moment it applies. While the
 *              text cannot be read, the last good form is kept and every
 *              change is refused.
 *
 *              A project with no `globals.xml` shows its form empty
 *              (`EMPTY_GLOBALS`), and `land()` creates the file before the
 *              first change it makes (`globals-file.ts`), so every add the
 *              form or the Fonts view makes works without one. Opening the
 *              form writes nothing.
 *
 * Exports:
 * - formOptions():          What reference fields offer, from the last run
 * - ProjectFormController:  One file's form, live
 *
 *     - state:     What the form draws
 *     - start():   Follow the buffer, the Problems rows and the run; returns the stop
 *     - apply():   Land a change on the document as it is
 *     - land():    Land a change, creating a missing globals.xml first
 *     - refresh(): Read the form again now
 * - declareBuiltinFont(): Add a `<builtin>` to globals.xml, creating it if need be
 * - declareSubject():     Add a subject to globals.xml, creating it if need be
 */

import { CanvasEditor } from '../editing/canvas-editor';
import type { CompletedRun } from '../pipeline/edit-loop';
import { Observable } from '../state/observable';
import type { Workspace } from '../workspace';
import { NO_OPTIONS, type FormOptions } from './form-options';
import { formEdit, type FormChange } from './form-edits';
import { buildFormModel, type FormFile, type FormModel, type FormNode } from './form-model';
import { ensureGlobals, globalsMissing, globalsText, GLOBALS_PATH, listOfKind } from './globals-file';
import { placeProblems } from './form-problems';
import { subjectListOf, type DeclarationCheck } from '../panel/declare-subject';
import type { FormViewState } from './form-view';

/** No rows placed. */
const NO_PROBLEMS = { byField: new Map(), byNode: new Map() } as const;

/**
 * @brief What reference fields offer: the fonts, subjects, styles and images
 *        the last run's globals declare, the project's files, and every
 *        catalogued setup.
 */
export function formOptions(run: CompletedRun | undefined, files: readonly string[]): FormOptions {
  if (run === undefined) return { ...NO_OPTIONS, paths: files };
  const { globals, catalogue } = run.result.model;
  return {
    fonts: globals.fonts.map((font) => font.name),
    subjects: globals.subjects.map((subject) => subject.name),
    styles: globals.styles.map((style) => style.name),
    images: globals.images.map((image) => image.name),
    paths: files,
    setups: catalogue.map((record) => record.setup),
  };
}

// sameStrings
// Whether two lists hold the same strings in the same order.
function sameStrings(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

// sameOptions
// Whether two option sets offer the same, so a run that changed none of them
// does not re-render the form.
function sameOptions(a: FormOptions, b: FormOptions): boolean {
  return (
    sameStrings(a.fonts, b.fonts) &&
    sameStrings(a.subjects, b.subjects) &&
    sameStrings(a.styles, b.styles) &&
    sameStrings(a.images, b.images) &&
    sameStrings(a.paths, b.paths) &&
    sameStrings(a.setups, b.setups)
  );
}

/** One project file's form, following its buffer. */
export class ProjectFormController {
  /** What the form draws. */
  readonly state: Observable<FormViewState>;

  private readonly workspace: Workspace;
  private readonly file: FormFile;
  private readonly editor: CanvasEditor;
  private refusal: string | undefined;

  /**
   * @param workspace The session.
   * @param file      The project file the form is of.
   */
  constructor(workspace: Workspace, file: FormFile) {
    this.workspace = workspace;
    this.file = file;
    this.editor = new CanvasEditor((path) => workspace.documents.open(path), {
      alongside: (path, text, edits) => workspace.schemaRaiseFor(path, text, edits),
    });
    this.state = new Observable<FormViewState>({ model: undefined, problems: NO_PROBLEMS, options: NO_OPTIONS });
    this.refresh();
  }

  /**
   * @brief Follows the document's buffer, the Problems rows, the run and the
   *        XML caret, re-reading the form on each.
   *
   * @return Stops following.
   */
  start(): () => void {
    const stops = [
      this.workspace.documents.onDidChangeContent((path) => {
        if (path === this.file) this.refresh();
      }),
      this.workspace.documents.onDidOpen((path) => {
        if (path === this.file) this.refresh();
      }),
      this.workspace.problems.subscribe(() => this.refresh()),
      this.workspace.loop.lastRun.subscribe(() => this.refresh()),
      this.workspace.documents.files.subscribe(() => this.refresh()),
      this.workspace.formCaret.subscribe(() => this.refresh()),
    ];
    this.refresh();
    return () => stops.forEach((stop) => stop());
  }

  /**
   * @brief Reads the form from the buffer now: a new form, or the last good
   *        one kept and marked unreadable, with the Problems rows placed.
   */
  refresh(): void {
    const previous = this.state.get();
    // A missing globals.xml reads as an empty one, so every section can be added to.
    const held = this.workspace.documents.textOf(this.file);
    const text = this.file === GLOBALS_PATH ? globalsText(held) : (held ?? '');
    const reading = buildFormModel(this.file, text);
    const model = reading.kind === 'form' ? reading.model : previous.model;
    const options = formOptions(this.workspace.loop.lastRun.get(), this.workspace.documents.files.get());
    const caret = this.workspace.formCaret.get();
    const current = caret !== undefined && caret.path === this.file && model !== undefined ? currentKey(model, caret.offset) : previous.current;
    const next: FormViewState = {
      model,
      ...(reading.kind === 'unreadable' ? { unreadable: { problem: reading.problem, line: reading.line, column: reading.column } } : {}),
      problems: model === undefined ? NO_PROBLEMS : placeProblems(model, this.workspace.problems.get()),
      options: sameOptions(options, previous.options) ? previous.options : options,
      ...(current !== undefined ? { current } : {}),
      ...(this.refusal !== undefined ? { refusal: this.refusal } : {}),
    };
    this.state.set(next);
  }

  /**
   * @brief Lands a change on the document as one undo stop.
   *
   * @return True if the text changed. A refused change sets the form's
   *         refusal until the next change.
   */
  apply(change: FormChange): boolean {
    if (this.state.get().unreadable !== undefined) return false;
    let refused: string | undefined;
    const changed = this.editor.apply(this.file, (text) => {
      const result = formEdit(this.file, text, change);
      refused = result.refused;
      return result.edits;
    });
    this.refusal = refused;
    this.refresh();
    return changed;
  }

  /**
   * @brief Lands a change as `apply()` does, first creating `globals.xml` when
   *        this is its form and the project has none.
   *
   * The file is written at once, holding only its root, and the change then
   * lands on it as one undo stop: undoing that change leaves the file there,
   * empty of the entry.
   *
   * @return True if the text changed; false, with nothing written, when the
   *         file could not be created (logged in Output).
   */
  async land(change: FormChange): Promise<boolean> {
    if (this.file === GLOBALS_PATH && globalsMissing(this.workspace.documents) && !(await ensureGlobals(this.workspace.documents))) return false;
    return this.apply(change);
  }

  /**
   * @brief Refuses a change before it is made, showing why in the form's
   *        refusal banner until the next change, as a refused edit does.
   */
  refuse(reason: string): void {
    this.refusal = reason;
    this.refresh();
  }
}

/**
 * @brief Adds `<builtin name="…">` to globals.xml as one undo stop, through
 *        the form's edit path, creating the file first if the project has none.
 *
 * @param workspace The session.
 * @param name      The U8G2 font.
 * @return False, logged, when globals.xml cannot take it (unreadable, say, or
 *         not created).
 */
export async function declareBuiltinFont(workspace: Workspace, name: string): Promise<boolean> {
  const created = await ensureGlobals(workspace.documents);
  const list = created ? listOfKind(globalsText(workspace.documents.textOf(GLOBALS_PATH)), 'font-builtin') : undefined;
  const added = list !== undefined && new ProjectFormController(workspace, GLOBALS_PATH).apply({ kind: 'add', list: list.key, itemKind: 'font-builtin', values: { name } });
  if (!added) workspace.log(`fonts: '${name}' could not be added to globals.xml`);
  return added;
}

/**
 * @brief Adds a subject to globals.xml as one undo stop, through the form's
 *        edit path, creating the file first if the project has none: the
 *        first of *Declare a subject…*'s two edits ([FD-5]); the binding is
 *        the second, in its own document (ui_spec §14).
 *
 * @param workspace The session.
 * @param check     A declaration `checkDeclaration()` accepted.
 * @return False, logged, when globals.xml cannot take it (unreadable, say, or
 *         not created).
 */
export async function declareSubject(workspace: Workspace, check: Extract<DeclarationCheck, { ok: true }>): Promise<boolean> {
  const created = await ensureGlobals(workspace.documents);
  const target = created ? subjectListOf(workspace.documents.textOf(GLOBALS_PATH), check.type) : undefined;
  const added = target !== undefined && new ProjectFormController(workspace, GLOBALS_PATH).apply({ kind: 'add', ...target, values: check.values });
  if (!added) workspace.log(`subjects: '${check.name}' could not be added to globals.xml`);
  return added;
}

// currentKey
// The key of the deepest section, item or part whose element holds an offset.
function currentKey(model: FormModel, offset: number): string | undefined {
  let best: { key: string; span: number } | undefined;
  const consider = (key: string, range: { start: number; end: number } | undefined): void => {
    if (range === undefined || offset < range.start || offset >= range.end) return;
    const span = range.end - range.start;
    if (best === undefined || span <= best.span) best = { key, span };
  };
  for (const section of model.sections) {
    consider(section.key, section.range);
    const visit = (node: FormNode): void => {
      if (node.index !== undefined || node !== section.node) consider(node.key, node.range);
      node.parts.forEach(visit);
      node.lists.forEach((list) => list.items.forEach(visit));
    };
    if (section.node !== undefined) visit(section.node);
    section.list?.items.forEach(visit);
  }
  return best?.key;
}
