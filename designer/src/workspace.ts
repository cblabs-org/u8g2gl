/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/workspace.ts
 * Purpose: The designer session's state outside the document, and the one
 *          object every panel is given: the project's documents, which file is
 *          active, what the Problems and Output panels show, and the requests
 *          that cross panels ("open this file at this line"). React renders
 *          from it; it does not live in React, because the edit loop runs at
 *          frame rate and must not wait on a render.
 * Description: Observables per concern, so each panel subscribes to only what
 *              it shows. Opening a file, and showing Output, are requests the
 *              layout fulfils, since only the layout knows where panels go.
 *              Everything beyond the project's files is asked of the host it
 *              was given (host/designer-host.ts), never of a server directly.
 *              The connection state follows the host's, where it has one (the
 *              design server): when it comes back, the documents catch up with
 *              whatever changed on disk in the gap.
 *
 * Exports:
 * - OpenRequest:     A file to show, and optionally where
 * - Workspace:       The session
 *
 *     State:
 *     - host:           What serves the designer: its services and capabilities
 *     - connection:     Whether the design server can be reached (always, for a host with no server)
 *     - documents, activeFile, selection, problems, output, projectName
 *     - shownFile:      The screen or widget the author last opened, which the canvas is to show
 *     - canvasFile:     The file the canvas draws: a screen, or a widget manifest in widget context
 *     - elementTrees:   Each screen's and widget's element rows, for the Explorer
 *     - projectSections: Each project file's section rows, for the Explorer
 *     - designHidden:   The elements the author hid in the designer (never exported)
 *     - designLocked:   The elements the author locked against the canvas (never exported)
 *     - activeTarget:   The target the designer shows (per browser, never exported)
 *     - activeSampleSet: The sample set each screen shows (per browser, never exported)
 *     - widgetFrames:   The frame each widget is previewed in (per browser, never exported)
 *     - samples:        The project's sample sets, and every change to them
 *     - savedFrames:    Every write to the saved-frames file (ui_spec §7.2)
 *     - wasm, loop:     The editor Wasm and the edit loop
 *     - toolchain:      "Install toolchain…": the offer, its confirmation and the install
 *     - testRun:        Run and its parity verdict
 *     - generate:       Generate behind `u8g2gl design`, where the host has it
 *     - replaceGuard:   Asks before Generate replaces an edited file
 *     - imageImport:    The import window, while it is open
 *     - memberGuard:    Asks before an edit renames or removes a member a widget's C++ uses
 *     - canvasEditor:   The canvas's one edit path, whose undo stops its commands close
 *     - commands:       Undo, redo, copy, paste and the canvas's other commands, for its keys, the tree's and the toolbar
 *     - formHighlight:  The range of the project-file form's focused section, for the XML
 *     - formCaret:      Where the XML caret is in a project file, for its form
 *     - formReveal:     The form section the Explorer last asked to show
 *     - displayPickerRequest: The target whose display picker the canvas asked to open
 *     - fontBrowse:     A font field's "Browse fonts…", while the Fonts view serves it
 *     - handOff:        The hand-off to the local designer, while it is open (hosting_design §4)
 *
 *     Lifecycle:
 *     - start():        Start the loop and the Wasm, once loaded; hand a C++ project off on a host that cannot build it
 *     - refreshElementTrees(): Rebuild the element and section rows from the text (each run)
 *
 *     Requests:
 *     - save():         Save one document; show Output if that fails
 *     - saveActive():   ⌘S: the active document, else the canvas's
 *     - saveAll():      ⌘⌥S: every unsaved document, one at a time
 *     - openFile():     Ask the layout to show a file
 *     - revealFormSection(): Open a project file at a section of its form
 *     - openDisplayPicker(): Open a target's display picker in u8g2gl.xml's form
 *     - schemaRaiseFor(): The schema number an edit needs, to land with it
 *     - onOpenFile():   The layout's subscription to those requests
 *     - showOutput():   Ask the layout to bring Output to the front
 *     - onShowOutput(): The layout's subscription to those requests
 *     - log():          Append a line to Output
 */

import type { TextEdit } from '@u8g2gl/core/cst/index.js';
import { PROJECT_FILE } from '@u8g2gl/core/project-fs/project-folder.js';
import type { ConnectionState } from '@u8g2gl/core/project-fs/served-project-file-system.js';
import type { ProjectFileSystem } from '@u8g2gl/core/project-fs/project-file-system.js';
import type { DesignerHost } from './host/designer-host';
import { DesignHiddenModel } from './canvas/design-hidden';
import { DesignLockedModel } from './canvas/design-locked';
import { effectiveMarks } from './canvas/element-marks';
import { ViewSettings } from './canvas/view-settings';
import { ActiveTarget } from './project/active-target';
import { ActiveSampleSet } from './samples/active-sample-set';
import { WidgetFrames } from './project/widget-frames';
import { SampleSets } from './samples/sample-sets';
import { SavedFrames } from './samples/saved-frames';
import { nextTrees, type ElementNode } from './documents/element-tree';
import { isFormFile } from './forms/form-model';
import { nextSectionRows, type SectionRow } from './forms/form-sections';
import { EMPTY_GLOBALS, GLOBALS_PATH, globalsMissing } from './forms/globals-file';
import { ProjectDocuments, type SaveOutcome } from './documents/project-documents';
import type { ProblemRow } from './pipeline/diagnostics';
import { EditLoop } from './pipeline/edit-loop';
import { AlignCommands } from './editing/align-commands';
import { CanvasCommands } from './editing/canvas-commands';
import { CanvasEditor, type AlongsideEdit } from './editing/canvas-editor';
import type { TextEditing } from './editing/text-editing';
import { MemberGuard } from './editing/member-guard';
import { schemaRaise } from './editing/schema-raise';
import { classifyProjectFile } from './project/project-model';
import { LocalGenerate } from './project/generate';
import { ImageImport } from './image-import/image-import';
import { importOnCanvas } from './image-import/ways-in';
import { ReplaceGuard } from './project/replace-guard';
import { SelectionModel } from './selection/selection-model';
import { Observable } from './state/observable';
import { TestRunController } from './test-run/test-run-controller';
import { saveTarget } from './ui/save-status';
import { EditorWasmController } from './wasm/editor-wasm-controller';
import { ToolchainInstaller, wantsToolchain } from './toolchain/toolchain-installer';
import type { FontBrowseRequest } from './fonts/font-browse';
import { projectNeedsLocalBuild, type HandOffReason } from './ui/hand-off';
import { hasCppWidgets } from './ui/cpp-widgets';

/** A file to show, and optionally the position to put the caret at. */
export interface OpenRequest {
  readonly path: string;
  readonly line?: number;
  readonly column?: number;
}

/** Lines kept in Output; older ones are dropped so a long session stays bounded. */
const OUTPUT_LIMIT = 500;

/** The designer session. */
export class Workspace {
  /** What serves the designer: every request that is not file I/O goes through it. */
  readonly host: DesignerHost;
  /** The project's documents. */
  readonly documents: ProjectDocuments;
  /** The project file the editor shows, if any: any document, not only a screen. */
  readonly activeFile = new Observable<string | undefined>(undefined);
  /**
   * The screen or widget manifest the author last opened, which is what the
   * canvas is to show; undefined until one is opened, when it shows the first
   * screen. It is not `activeFile`, because a file with no screen of its own
   * (a sample set, `globals.xml`) opens without changing what is shown.
   */
  readonly shownFile = new Observable<string | undefined>(undefined);
  /**
   * The file the canvas last drew, if any — a screen, or a widget manifest in
   * widget context (ui_spec §7.2): what its Save button and a ⌘S with no
   * editor tab save. It changes only when that file does, never per frame, so the canvas toolbar's Save does not
   * re-render on a keystroke or a drag.
   */
  readonly canvasFile = new Observable<string | undefined>(undefined);
  /**
   * Each screen's element tree, and each widget manifest's `<view>`'s, by
   * project path in listing order, from its current buffer (ui_spec §6, §7.2). Rebuilt after every pipeline run, but
   * replaced only when a row would change, so the Explorer does not re-render
   * on a keystroke or a drag that moves no row.
   */
  readonly elementTrees = new Observable<ReadonlyMap<string, readonly ElementNode[]>>(new Map());
  /**
   * The section rows of `u8g2gl.xml` and `globals.xml`, from their current
   * buffers (ui_spec §6), rebuilt with the element trees and replaced only when
   * a row would change.
   */
  readonly projectSections = new Observable<ReadonlyMap<string, readonly SectionRow[]>>(new Map());
  /**
   * The elements the author hid in the designer: a view setting of this
   * browser, never the XML's or the device's `hidden`. Loaded at `start()`,
   * once the project's name is known.
   */
  readonly designHidden = new DesignHiddenModel();
  /** The elements the author locked against the canvas: a view setting too, loaded with the hidden ones. */
  readonly designLocked = new DesignLockedModel();
  /** How the author looks at the canvas: its zoom, grids and rulers, remembered in this browser. */
  readonly view = new ViewSettings();
  /**
   * The target the canvas, inserts and the impact preview resolve against:
   * the status bar's switcher ([U-3]). A view setting of this browser, never
   * written to the XML. Loaded at `start()`, with the project's name.
   */
  readonly activeTarget = new ActiveTarget();
  /**
   * The sample set the canvas draws with (ui_spec §11): a view setting of
   * this browser, never written to the project. None draws the initial
   * values. Loaded at `start()`, with the project's name.
   */
  readonly activeSampleSet = new ActiveSampleSet();
  /**
   * The frame each widget is previewed in, in widget context (ui_spec §7.2):
   * the frame is not the widget's, so it is a view setting of this browser,
   * never written to the project. Loaded at `start()`, with the project's name.
   */
  readonly widgetFrames = new WidgetFrames();
  /** The Problems panel's rows. */
  readonly problems = new Observable<readonly ProblemRow[]>([]);
  /** The Output panel's lines, oldest first. */
  readonly output = new Observable<readonly string[]>([]);
  /**
   * The selected elements, by file and name: the canvas outlines them and the
   * XML editor decorates them. Selection is never an edit.
   */
  readonly selection: SelectionModel;
  /** The project's name from `u8g2gl.xml`, once loaded, for the title and status bar. */
  readonly projectName = new Observable<string>('');
  /** Whether the design server can be reached: the session banner shows while it is `lost`. */
  readonly connection: Observable<ConnectionState>;
  /**
   * The text range of the project-file form's focused section, item or part:
   * the XML editor highlights it, without taking focus. Never an edit.
   */
  readonly formHighlight = new Observable<{ readonly path: string; readonly start: number; readonly end: number } | undefined>(undefined);
  /**
   * Where the caret was last put in a project file's XML: its form scrolls to
   * the section, item or part it is in, without taking focus.
   */
  readonly formCaret = new Observable<{ readonly path: string; readonly offset: number } | undefined>(undefined);
  /**
   * A property panel font field's "Browse fonts…": the Fonts view opens to
   * serve it, and clears it once the field has its font or the author cancels.
   */
  readonly fontBrowse = new Observable<FontBrowseRequest | undefined>(undefined);
  /**
   * Why the hand-off to the local designer is open, while it is: a project
   * with C++ widgets on a host that cannot build them, or Run on one that
   * cannot run (hosting_design §4). Closing it sets it back to undefined.
   */
  readonly handOff = new Observable<HandOffReason | undefined>(undefined);
  /**
   * The form section the Explorer last asked to show, with a count so the
   * same section asked for twice is shown twice.
   */
  readonly formReveal = new Observable<{ readonly path: string; readonly key: string; readonly seq: number } | undefined>(undefined);
  /**
   * The target whose display picker the canvas's "Choose a display…" asked to
   * open, by its form key; the picker opens itself and clears it.
   */
  readonly displayPickerRequest = new Observable<{ readonly key: string; readonly seq: number } | undefined>(undefined);

  private readonly openListeners = new Set<(request: OpenRequest) => void>();
  private readonly outputListeners = new Set<() => void>();
  /** The screen texts the element trees were last built from. */
  private treeTexts: ReadonlyMap<string, string> = new Map();

  /** The project's sample sets: the Sample data view's and the subjects table's edits go through it. */
  readonly samples: SampleSets;
  /** Saving, renaming, deleting and updating a widget's saved frames: the only writes a frame makes. */
  readonly savedFrames: SavedFrames;
  /** The editor Wasm the canvas draws with. */
  readonly wasm: EditorWasmController;
  /** "Install toolchain…", offered while the editor Wasm has no Emscripten. */
  readonly toolchain: ToolchainInstaller;
  /** The live loop from text to pixels. */
  readonly loop: EditLoop;
  /** Run: the firmware target checked against the live canvas. */
  readonly testRun: TestRunController;
  /** Generate on the host, from the project menu; undefined where the host has none (a folder's is its own bar's). */
  readonly generate: LocalGenerate | undefined;
  /**
   * The guard on renaming or deleting an element a layout + C++ widget's class
   * uses by name: the canvas and the panel ask it before writing such an edit.
   */
  readonly memberGuard: MemberGuard;
  /**
   * The canvas's edit path: one for its gestures, its commands and the align
   * toolbar, so a command closes any open nudge group as a gesture does.
   */
  readonly canvasEditor: CanvasEditor;
  /** The commands on what the canvas shows, for its keys, the element tree's and the toolbar. */
  readonly commands: CanvasCommands;
  /** Aligning and distributing the selection, for the toolbar and every menu. */
  readonly align: AlignCommands;
  /**
   * The XML editor that had the keyboard last, which the menu bar's Edit then
   * acts on; undefined once the canvas or the element tree has had it since.
   */
  readonly textEditing = new Observable<TextEditing | undefined>(undefined);
  /** The element that has the canvas's keys, for a menu to give the keyboard to. */
  readonly canvasElement = new Observable<HTMLElement | undefined>(undefined);
  /** The guard on Generate replacing a generated file the author has edited, in a folder or on the host. */
  readonly replaceGuard = new ReplaceGuard();
  /** The import window: opened with a picture or pasted C, and hands back an image. */
  readonly imageImport = new ImageImport();

  /**
   * @param fs   The project's files, connected.
   * @param host What serves the designer: fonts, the editor Wasm, builds,
   *             Run, the toolchain, and the Explorer's open and reveal.
   */
  constructor(fs: ProjectFileSystem, host: DesignerHost) {
    this.host = host;
    this.documents = new ProjectDocuments(fs, (line) => this.log(line), host.removeSampleSet);
    // The server going and coming back. Events sent in the gap were lost, so
    // a return re-lists the project, as ServedProjectFileSystem.connect asks.
    // The workspace lives as long as the page, so this is never unsubscribed.
    this.connection = new Observable<ConnectionState>(host.connection?.get() ?? 'connected');
    host.connection?.onChange((state) => {
      this.connection.set(state);
      if (state === 'lost') {
        this.log('the design server has stopped: saving is not possible until a new session is open');
      } else {
        this.log('the design server is back');
        void this.documents.resync().catch((error: unknown) => console.error(error));
      }
    });
    this.selection = new SelectionModel((path) => this.documents.textOf(path));
    this.samples = new SampleSets(this.documents, this.activeSampleSet, (line) => this.log(line), (path) => this.save(path));
    this.savedFrames = new SavedFrames(this.documents);
    // Canvas or tree to XML: a selection made on the canvas or in the
    // Explorer's tree shows its file, so the editor can reveal it, and the
    // canvas draws that file's screen. An open request without a position
    // never moves the caret or takes focus.
    this.selection.current.subscribe(() => {
      const selection = this.selection.current.get();
      if (selection.origin !== 'text' && selection.file !== undefined) this.openFile({ path: selection.file });
    });
    // Only a screen or a widget has something to show, so any other file, or
    // no file once the last tab closes, leaves the canvas as it was.
    this.activeFile.subscribe(() => {
      const active = this.activeFile.get();
      const kind = active === undefined ? undefined : classifyProjectFile(active);
      if (kind === 'screen' || kind === 'widget') this.shownFile.set(active);
    });
    this.wasm = new EditorWasmController(host, (line) => this.log(line));
    // The offer is asked for when the editor Wasm reports no Emscripten, and
    // an install that succeeds rebuilds it, which is what makes Run available.
    this.toolchain = new ToolchainInstaller(host.toolchain, (line) => this.log(line), () => this.wasm.rebuild(), () => this.showOutput());
    this.wasm.status.subscribe(() => {
      const status = this.wasm.status.get();
      if (wantsToolchain(status)) void this.toolchain.refresh();
    });
    this.loop = new EditLoop(this, this.wasm);
    this.memberGuard = new MemberGuard({
      manifests: () => this.loop.lastRun.get()?.result.model.manifests,
      files: () => this.documents.files.get(),
      read: async (path) => {
        const read = await this.documents.fileSystem.read(path);
        return read.ok ? read.text : undefined;
      },
    });
    // Each finished edit may have put a child past a widget's free frame,
    // which then grows to fit it (ui_spec §7.2).
    this.canvasEditor = new CanvasEditor((path) => this.documents.open(path), {
      onEdited: (path) => this.loop.growFrameFor(path),
      alongside: (path, text, edits) => this.schemaRaiseFor(path, text, edits),
    });
    this.commands = new CanvasCommands({
      file: () => this.canvasFile.get(),
      textOf: (path) => this.documents.textOf(path),
      previewing: () => this.loop.preview.get() !== undefined,
      selection: this.selection,
      editor: this.canvasEditor,
      texts: () => this.documents.texts(),
      lastRun: () => this.loop.lastRun.get(),
      hidden: (path) => this.designHidden.namesIn(path),
      locked: (path) => this.lockedIn(path),
      setLocked: (path, names, on) => this.designLocked.mark(path, names, on),
      hasStep: (path, direction) => this.documents.modelOf(path)?.[direction === 'undo' ? 'canUndo' : 'canRedo']() === true,
      // Read when used: a page not served securely has no such API, which is then a refusal.
      clipboard: { write: async (text) => navigator.clipboard.writeText(text), read: async () => navigator.clipboard.readText() },
      canvasEditing: () => this.loop.canvasEditing.get(),
      guardDelete: (path, names) => this.memberGuard.check(path, names, 'delete'),
      log: (line) => this.log(line),
      importPasted: (source) => importOnCanvas(this, source, 'middle', 'Not pasted'),
    });
    this.align = new AlignCommands({
      selection: this.selection,
      editor: this.canvasEditor,
      textOf: (path) => this.documents.textOf(path),
      tree: (path) => this.elementTrees.get().get(path) ?? [],
      locked: (path) => this.lockedIn(path),
      bounds: () => this.loop.bounds.get(),
      placements: () => this.loop.placements,
      display: () => this.loop.frameState.get().display,
      canvasEditing: () => this.loop.canvasEditing.get(),
    });
    // An edit made anywhere may have settled what a command's note says.
    this.documents.onDidChangeContent(() => this.commands.note.set(undefined));
    // The drawn frame's hit targets carry its screen's file. They are replaced
    // on every run; `canvasFile` notifies only when the file itself moves.
    this.loop.hitTargets.subscribe(() => this.canvasFile.set(this.loop.hitTargets.get().file));
    this.testRun = new TestRunController({
      host,
      wasmStatus: this.wasm.status,
      module: this.wasm.module,
      lastRun: this.loop.lastRun,
      wellFormed: this.loop.canvasEditing,
      canvas: this.loop.frameState,
      cppWidgets: () => hasCppWidgets(this),
      settled: () => this.loop.settled(),
      restoreCanvas: () => this.loop.restoreAfterTestRun(),
      // Only the XML is staged. A sample set is not: the run sends each set
      // as the canvas applies it (`sampleSets`), and the firmware never reads
      // one; nor are the saved frames, which a widget's run sends as drawn.
      dirtyDocuments: () =>
        [...this.documents.dirty.get()]
          .filter((path) => path.endsWith('.xml'))
          .sort()
          .flatMap((path) => {
            const model = this.documents.modelOf(path);
            return model === undefined ? [] : [{ path, content: model.getValue(), version: String(model.getVersionId()) }];
          }),
      sampleSets: () =>
        this.samples.names.get().flatMap((name) => {
          const text = this.documents.textOf(this.samples.pathOf(name));
          return text === undefined ? [] : [{ name, text }];
        }),
      gallery: this.loop.gallery,
      activeSampleSet: () => {
        const name = this.activeSampleSet.name.get();
        return name !== undefined && this.samples.names.get().includes(name) ? name : undefined;
      },
      onEdit: (listener) => this.documents.onDidChangeContent(() => listener()),
      log: (line) => this.log(line),
    });
    this.generate = host.generator === undefined ? undefined : new LocalGenerate(this, host.generator);
    this.loop.addDiagnosticSource(this.testRun.diagnostics);
    this.testRun.mismatch.subscribe(() => this.loop.showDiff(this.testRun.mismatch.get()?.pixels));
  }

  /**
   * @brief Starts the session once the documents are loaded: the edit loop,
   *        the editor Wasm and its rebuilds on source changes. On a host
   *        that cannot build a project Wasm, a project with C++ widgets
   *        opens the hand-off to the local designer, once.
   */
  start(): void {
    if (!this.host.capabilities.projectWasm && projectNeedsLocalBuild(this.documents.files.get())) this.handOff.set('cpp-widgets');
    this.designHidden.load(this.projectName.get());
    this.designLocked.load(this.projectName.get());
    this.activeTarget.load(this.projectName.get());
    this.activeSampleSet.load(this.projectName.get());
    this.widgetFrames.load(this.projectName.get());
    this.documents.onDidChangeOnDisk((path) => this.wasm.fileChanged(path));
    this.loop.start();
    this.testRun.start();
    void this.wasm.start();
  }

  /** @brief Every locked name in a file, those inside a locked element included. */
  lockedIn(path: string): ReadonlySet<string> {
    const locked = this.designLocked.namesIn(path);
    return locked.size === 0 ? locked : effectiveMarks(this.elementTrees.get().get(path) ?? [], locked);
  }

  /**
   * @brief Rebuilds each listed screen's element tree, and each widget's, from its current text,
   *        keeping a tree whose text no longer parses (element-tree.ts), and
   *        drops hidden names the trees no longer have; and the project
   *        files' section rows, under the same rule (form-sections.ts). The edit loop calls it
   *        in each run, before it draws, so the rows, the hiding and the frame
   *        all come from the same text.
   */
  refreshElementTrees(): void {
    const texts = new Map<string, string>();
    for (const path of this.documents.files.get()) {
      const kind = classifyProjectFile(path);
      if (kind !== 'screen' && kind !== 'widget') continue;
      const text = this.documents.textOf(path);
      if (text !== undefined) texts.set(path, text);
    }
    this.elementTrees.set(nextTrees(this.elementTrees.get(), texts, this.treeTexts));
    this.treeTexts = texts;
    this.designHidden.prune(this.elementTrees.get());
    this.designLocked.prune(this.elementTrees.get());
    const projectTexts = new Map<string, string>();
    for (const path of this.documents.files.get()) {
      if (!isFormFile(path)) continue;
      const text = this.documents.textOf(path);
      if (text !== undefined) projectTexts.set(path, text);
    }
    // globals.xml is listed before it exists, with an empty form's sections.
    if (globalsMissing(this.documents)) projectTexts.set(GLOBALS_PATH, EMPTY_GLOBALS);
    this.projectSections.set(nextSectionRows(this.projectSections.get(), projectTexts));
  }

  /**
   * @brief Saves one document. Explicit only: there is no autosave, because a
   *        write the author did not ask for, into a file their IDE also holds,
   *        makes a conflict out of nothing.
   *
   * A save that fails brings Output to the front, since it holds the reason;
   * a conflict has its own bar on the editor, so it does not.
   *
   * @param path A project document; one not open in a model reports `failed`.
   * @return What the save did.
   */
  async save(path: string): Promise<SaveOutcome> {
    const outcome = await this.documents.save(path);
    if (outcome === 'failed') this.showOutput();
    return outcome;
  }

  /**
   * @brief Saves what ⌘S means: the active editor tab's document, or, with no
   *        editor tab active, the document of the screen the canvas draws.
   */
  async saveActive(): Promise<void> {
    const path = saveTarget(this.activeFile.get(), this.canvasFile.get());
    if (path !== undefined) await this.save(path);
  }

  /**
   * @brief Saves every unsaved document (⌘⌥S, and the status bar's Save).
   *
   * One at a time, sorted, each through `ProjectDocuments.save`, so every file
   * gets the same conditional write, conflict and failure handling as a
   * single save, and Output logs each one's outcome. Output comes to the front
   * once, after them all, if any failed.
   *
   * @return Each path's outcome, in the order saved.
   */
  async saveAll(): Promise<ReadonlyMap<string, SaveOutcome>> {
    const outcomes = new Map<string, SaveOutcome>();
    for (const path of [...this.documents.dirty.get()].sort()) {
      outcomes.set(path, await this.documents.save(path));
    }
    if ([...outcomes.values()].includes('failed')) this.showOutput();
    return outcomes;
  }

  /** @brief Asks the layout to show a file, at a position if given. */
  openFile(request: OpenRequest): void {
    for (const listener of [...this.openListeners]) listener(request);
  }

  /**
   * @brief Opens a project file and shows a section of its form: an Explorer
   *        section row's click.
   *
   * @param path `u8g2gl.xml` or `globals.xml`.
   * @param key  The form section's (or item's) key.
   */
  revealFormSection(path: string, key: string): void {
    this.openFile({ path });
    this.formReveal.set({ path, key, seq: (this.formReveal.get()?.seq ?? 0) + 1 });
  }

  /**
   * @brief Opens `u8g2gl.xml`'s form at a target and opens its display picker:
   *        the canvas's "Choose a display…" for a target with no display yet.
   *
   * @param target The target's name; nothing happens if the last run has no
   *               target of that name.
   */
  openDisplayPicker(target: string): void {
    const index = this.loop.lastRun.get()?.result.model.project.targets.findIndex((t) => t.name === target) ?? -1;
    if (index < 0) return;
    // The form keys a target by its index in <targets> (form-model.ts).
    const key = `u8g2gl.xml>targets#${index}`;
    this.revealFormSection('u8g2gl.xml', key);
    this.displayPickerRequest.set({ key, seq: (this.displayPickerRequest.get()?.seq ?? 0) + 1 });
  }

  /**
   * @brief The change to the project's schema number that an edit needs, when
   *        it writes an attribute a later schema added.
   *
   * @param path  The document being edited.
   * @param text  Its text before the edit.
   * @param edits The edit.
   * @return What to land with it, or undefined: nearly always.
   */
  schemaRaiseFor(path: string, text: string, edits: readonly TextEdit[]): AlongsideEdit | undefined {
    const manifests = this.loop.lastRun.get()?.result.model.manifests;
    if (manifests === undefined || path === PROJECT_FILE) return undefined;
    const project = this.documents.textOf(PROJECT_FILE);
    const raise = project === undefined ? [] : schemaRaise(path, text, edits, project, manifests);
    const model = raise.length === 0 ? undefined : this.documents.open(PROJECT_FILE);
    return model === undefined ? undefined : { model, edits: raise };
  }

  /** @brief The layout's subscription to open requests; returns the unsubscribe. */
  onOpenFile(listener: (request: OpenRequest) => void): () => void {
    this.openListeners.add(listener);
    return () => {
      this.openListeners.delete(listener);
    };
  }

  /** @brief Asks the layout to bring the Output panel to the front. */
  showOutput(): void {
    for (const listener of [...this.outputListeners]) listener();
  }

  /** @brief The layout's subscription to show-Output requests; returns the unsubscribe. */
  onShowOutput(listener: () => void): () => void {
    this.outputListeners.add(listener);
    return () => {
      this.outputListeners.delete(listener);
    };
  }

  /** @brief Appends a line to Output, stamped with the time of day. */
  log(line: string): void {
    const stamp = new Date().toTimeString().slice(0, 8);
    this.output.set([...this.output.get(), `${stamp}  ${line}`].slice(-OUTPUT_LIMIT));
  }
}
