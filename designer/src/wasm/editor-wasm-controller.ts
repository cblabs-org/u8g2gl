/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/wasm/editor-wasm-controller.ts
 * Purpose: Decides which editor Wasm the canvas draws with, and keeps the
 *          project's own one current. The canvas
 *          starts at once with the framework editor Wasm bundled in the
 *          designer — framework elements render, project widgets are
 *          placeholders — and swaps to the project's own build when the host
 *          has one. Without a toolchain the project still opens, and
 *          the status bar says why its widgets are placeholders. A host with
 *          no build queue (the static designer) keeps the framework module.
 * Description: Builds run on the host's queue (its `editor-wasm` job),
 *              never in the edit loop. A build is requested on load and when a
 *              file that can change the build changes; a request while one is
 *              running is remembered and run after it, so the last change always
 *              gets a build. The record is polled until it finishes. A succeeded
 *              build whose hash differs from the loaded module's is fetched from
 *              the Wasm route and swapped in; a failed one leaves the last good
 *              module loaded and reports why.
 *
 *              The indicator's states:
 *              - `loading`   the framework module is starting
 *              - `building`  the first project build is running
 *              - `current`   the project's own module is loaded, at its hash
 *              - `stale`     a source changed since the loaded build; rebuilding
 *              - `none`      no toolchain, or a host that builds nothing:
 *                            framework module and placeholders
 *              - `waiting`   the target has no display yet: nothing to build
 *                            until one is chosen; not a failure
 *              - `failed`    the build failed; the last good module stays
 *
 * Exports:
 * - WasmStatus:              The indicator's state
 * - BUILD_JOB:               The server's job name
 * - BuildRecord:             A build record, as the server serves it
 * - NO_TOOLCHAIN_CODES:      The failure codes that mean "cannot build here"
 * - isNoToolchain():         Whether a record is that failure
 * - NO_DISPLAY_CODE:         The failure code that means "no display yet"
 * - isNoDisplay():           Whether a record is that refusal
 * - NO_PROJECT_BUILD_CODE:   The `none` code of a host with no build queue
 * - affectsEditorBuild():    Whether a saved file can change the build
 * - isOutOfDateRefusal():    Whether a refused scene needs a newer build, not an XML fix
 * - OUT_OF_DATE_BANNER:      What the canvas says for one
 * - EditorWasmController:    The controller
 *
 *     - status, module:       What the indicator and the edit loop read
 *     - isFramework:          Whether the module is the framework's
 *     - buildDiagnostics:     A failed build's diagnostics, for Problems
 *     - start():              Load the framework module and request a build
 *     - spareInstance():      A second instance of the loaded module, for previews
 *     - fileChanged():        Note a project file change
 *     - rebuild():            Build again, as after a toolchain is installed
 *     - dispose():            Stop polling
 */

import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import { parseBuildFailure } from '../pipeline/diagnostics';
import { classifyProjectFile } from '../project/project-model';
import type { DesignerHost, WasmLocation } from '../host/designer-host';
import { Observable } from '../state/observable';
import type { EditorModule } from '@u8g2gl/core/canvas/editor-module.js';
import { loadEditorModule } from './editor-module';

/** The editor Wasm indicator's state, as the status bar shows it. */
export type WasmStatus =
  | { readonly kind: 'loading' }
  | { readonly kind: 'building' }
  | { readonly kind: 'current'; readonly hash: string }
  | { readonly kind: 'stale'; readonly hash: string }
  | { readonly kind: 'none'; readonly reason: string; readonly code: string }
  | { readonly kind: 'waiting'; readonly reason: string; readonly hash?: string }
  | { readonly kind: 'failed'; readonly reason: string; readonly hash?: string };

/** The design server's job that builds a project's editor Wasm. */
export const BUILD_JOB = 'editor-wasm';

/** How often a running build's record is polled. */
const POLL_MS = 250;

/**
 * @brief Whether a saved change to this project file can change the editor
 *        Wasm build, and so requests one.
 *
 * Widget sources and manifests (`widgets/`); `u8g2gl.xml`, which chooses the
 * target the build generates for; and `globals.xml` and every screen, whose
 * subjects, bindings and flag directives size the generated binding pool the
 * runtime compiles in (U-1 WO4). Without the last two, a binding added in the
 * designer outgrew the loaded build and the canvas refused it until something
 * unrelated rebuilt it.
 *
 * A request is not a rebuild. The server hashes exactly what it compiles
 * (prepare-build.ts), so a save that changes no capacity — a label's text, a
 * subject's value, a position — finishes with the loaded hash and swaps
 * nothing (runBuild(), Step 3); its cost is the server's generate-and-hash.
 * Fonts and images are injected rather than compiled (design_spec §9), so they
 * never move the hash. The style count and the busiest screen's object count
 * do move it, though no runtime source the editor compiles reads either
 * ceiling: such a save rebuilds to no visible effect, which is accepted as the
 * price of a rule that never misses a binding.
 */
export function affectsEditorBuild(path: string): boolean {
  if (path.startsWith('widgets/') || path === 'u8g2gl.xml') return true;
  const kind = classifyProjectFile(path);
  return kind === 'globals' || kind === 'screen';
}

/**
 * The bridge's refusals that a full binding pool produces (wasm/bridge.cpp's
 * bind_object()): `<element>: binding '<name>' refused` and `<element>: flag
 * directive '<name>' refused`. Matched at the end of the message, which is the
 * whole of it, since the bridge keeps only the first refusal.
 */
const POOL_REFUSALS: readonly RegExp[] = [/: binding '[^']*' refused$/, /: flag directive '[^']*' refused$/];

/**
 * @brief Whether the editor Wasm's refusal of a scene means the loaded build
 *        is out of date for it, so that saving, which rebuilds (affectsEditorBuild()),
 *        lets the canvas draw it.
 *
 * The refusal carries no code, and its text alone is not enough: each of the
 * two messages is also what the bridge says for a binding or directive its
 * registry has no entry for, or whose arguments it cannot take. So the
 * context decides as well (U-1 WO4, PA ruling), and all three must hold:
 * - the text is one of POOL_REFUSALS;
 * - the model has no errors: the validator has already refused every other
 *   cause of those texts — a subject type a binding does not take, a format on
 *   a string subject, an unknown flag or comparison;
 * - the loaded module is the project's own build. The framework's capacities
 *   admit any valid project (wasm/editor_config.h), so its refusal is never
 *   this one.
 *
 * Known false positive: a project build whose registry is older than a widget
 * manifest that was just changed refuses the new binding with the same text.
 * The banner's wording is true there too — the build is out of date, and the
 * manifest's save is already rebuilding it.
 *
 * @param refusal   The module's `lastError()`.
 * @param errors    The run's error count.
 * @param framework Whether the loaded module is the framework's.
 */
export function isOutOfDateRefusal(refusal: string, errors: number, framework: boolean): boolean {
  return errors === 0 && !framework && POOL_REFUSALS.some((pattern) => pattern.test(refusal));
}

/** What the canvas says for such a refusal; its Save button saves every unsaved file. */
export const OUT_OF_DATE_BANNER = "The canvas's editor build is out of date for this scene: save to rebuild.";

/** A build record as the host's build queue serves it. */
export interface BuildRecord {
  readonly id: string;
  readonly status: 'queued' | 'running' | 'succeeded' | 'failed';
  readonly result?: { readonly buildHash?: string };
  /** A failure's message: prose, shown to the user, never matched. */
  readonly error?: string;
  /** A failure's stable code, when the server gives one. */
  readonly code?: string;
}

/**
 * The failure codes that mean this machine cannot build the project's editor
 * Wasm — no Emscripten, or no runtime sources beside the CLI — as the server's
 * `editor-wasm` job sets them (`EDITOR_WASM_FAILURE` in the CLI). Either is a
 * normal state, not a defect: the project still opens on the framework module.
 */
export const NO_TOOLCHAIN_CODES: ReadonlySet<string> = new Set(['no-emscripten', 'no-source-tree']);

/**
 * The failure code that means the project's target has no display yet
 * (design_spec §5.1), as the `editor-wasm` job sets it. A normal, unfinished
 * state: no diagnostics, and the next `u8g2gl.xml` change builds again.
 */
export const NO_DISPLAY_CODE = 'no-display';

/**
 * The `none` status code of a host that builds no project Wasm at all (the
 * static designer, hosting_design §4): built-in elements draw, C++ widgets are
 * placeholders, and no install would change that, so nothing offers one.
 */
export const NO_PROJECT_BUILD_CODE = 'no-project-build';

/** What the status bar's tooltip says for it. */
const NO_PROJECT_BUILD_REASON = 'this designer draws built-in elements only: C++ widgets need the local designer (npx u8g2gl design)';

/** @brief Whether a finished record is the "no display yet" refusal, decided by its code alone. */
export function isNoDisplay(record: BuildRecord): boolean {
  return record.status === 'failed' && record.code === NO_DISPLAY_CODE;
}

/** @brief Whether a finished record is the "cannot build here" failure, decided by its code alone. */
export function isNoToolchain(record: BuildRecord): boolean {
  return record.status === 'failed' && record.code !== undefined && NO_TOOLCHAIN_CODES.has(record.code);
}

/** Chooses and loads the editor Wasm, and keeps the project's current. */
export class EditorWasmController {
  /** The indicator's state. */
  readonly status = new Observable<WasmStatus>({ kind: 'loading' });
  /** The module the canvas draws with; undefined until one has loaded. */
  readonly module = new Observable<EditorModule | undefined>(undefined);
  /** Whether that module is the framework's (true) or the project's own. */
  readonly isFramework = new Observable<boolean>(true);
  /** The last failed build's diagnostics, located in the project's files, for Problems. */
  readonly buildDiagnostics = new Observable<readonly Diagnostic[]>([]);

  private readonly host: Pick<DesignerHost, 'frameworkWasm' | 'builds'>;
  private readonly log: (line: string) => void;
  private loadedHash: string | undefined;
  /** Where the module the canvas draws with was loaded from, for a spare instance. */
  private source: WasmLocation | undefined;
  /** A second instance of that module, for previews; replaced when the source changes. */
  private spare: { readonly from: string; readonly module: Promise<EditorModule> } | undefined;
  private building = false;
  private rebuildWanted = false;
  private disposed = false;

  /**
   * @param host Where the framework module is, and the build queue, if the host has one.
   * @param log  Where build progress is written (the Output panel).
   */
  constructor(host: Pick<DesignerHost, 'frameworkWasm' | 'builds'>, log: (line: string) => void) {
    this.host = host;
    this.log = log;
  }

  /**
   * @brief Loads the framework module, then asks the host for the project's;
   *        a host with no build queue keeps the framework module.
   */
  async start(): Promise<void> {
    const framework = this.host.frameworkWasm;
    try {
      const module = await loadEditorModule(framework.loader, framework.wasm, framework.headers);
      if (this.module.get() === undefined) {
        this.source = framework;
        this.module.set(module);
      }
      this.log('editor Wasm: the framework renderer is loaded');
    } catch (error) {
      this.log(`editor Wasm: no framework renderer in this designer build (${describe(error)})`);
    }
    if (this.host.builds === undefined) {
      this.status.set({ kind: 'none', reason: NO_PROJECT_BUILD_REASON, code: NO_PROJECT_BUILD_CODE });
      return;
    }
    this.status.set({ kind: 'building' });
    this.requestBuild();
  }

  /**
   * @brief A second instance of the module the canvas draws with, for drawing
   *        something the canvas must not: the display picker's impact preview
   *        renders a candidate display in it, leaving the canvas's own scene
   *        untouched. Loaded once per module and kept.
   *
   * @return The instance, or undefined while no module is loaded.
   * @throws Error if it cannot be fetched or started.
   */
  spareInstance(): Promise<EditorModule> | undefined {
    const source = this.source;
    if (source === undefined) return undefined;
    if (this.spare === undefined || this.spare.from !== source.wasm) {
      const module = loadEditorModule(source.loader, source.wasm, source.headers);
      // A failed load is not kept, so the next request tries again.
      module.catch(() => {
        if (this.spare?.module === module) this.spare = undefined;
      });
      this.spare = { from: source.wasm, module };
    }
    return this.spare.module;
  }

  /** @brief Notes a project file change; rebuilds if it can change the build. */
  fileChanged(path: string): void {
    if (this.host.builds === undefined || !affectsEditorBuild(path)) {
      return;
    }
    if (this.loadedHash !== undefined) {
      this.status.set({ kind: 'stale', hash: this.loadedHash });
    } else if (this.status.get().kind === 'waiting') {
      // A display may just have been chosen: say a build is under way.
      this.status.set({ kind: 'building' });
    }
    this.requestBuild();
  }

  /**
   * @brief Builds again with nothing changed in the project: after a
   *        toolchain was installed, so the server can now build. With no
   *        project module loaded yet the indicator shows `building`.
   */
  rebuild(): void {
    if (this.host.builds === undefined) return;
    if (this.loadedHash === undefined) {
      this.status.set({ kind: 'building' });
    }
    this.requestBuild();
  }

  /** @brief Stops polling; a build in flight finishes on the server unobserved. */
  dispose(): void {
    this.disposed = true;
  }

  // requestBuild
  // Starts a build, or remembers to start one when the running build finishes.
  private requestBuild(): void {
    if (this.building) {
      this.rebuildWanted = true;
      return;
    }
    this.building = true;
    this.runBuild()
      .catch((error: unknown) => {
        this.status.set({ kind: 'failed', reason: describe(error), ...(this.loadedHash !== undefined ? { hash: this.loadedHash } : {}) });
        this.log(`editor Wasm: ${describe(error)}`);
      })
      .finally(() => {
        this.building = false;
        if (this.rebuildWanted && !this.disposed) {
          this.rebuildWanted = false;
          this.requestBuild();
        }
      });
  }

  // runBuild
  // One build, from submission to the module swapped in (or the failure shown).
  private async runBuild(): Promise<void> {
    // --- Step 1: Submit, then poll the record until it finishes ---
    const builds = this.host.builds;
    if (builds === undefined) return;
    const started = performance.now();
    this.log('editor Wasm: building the project renderer…');
    let record = (await builds.submit(BUILD_JOB)) as BuildRecord;
    while ((record.status === 'queued' || record.status === 'running') && !this.disposed) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      record = (await builds.record(record.id)) as BuildRecord;
    }
    if (this.disposed) {
      return;
    }

    // --- Step 2: A failure: no toolchain is a state, anything else an error ---
    if (record.status === 'failed') {
      const reason = record.error ?? 'the build failed';
      this.log(`editor Wasm: ${reason}`);
      // No display yet is not a failure: Problems already holds the target's
      // warning from live validation, so the build adds nothing, and the
      // module already loaded (the framework's, or an earlier build) stays.
      if (isNoDisplay(record)) {
        this.setBuildDiagnostics([]);
        this.status.set({ kind: 'waiting', reason, ...(this.loadedHash !== undefined ? { hash: this.loadedHash } : {}) });
        return;
      }
      this.setBuildDiagnostics(parseBuildFailure(reason));
      // A missing toolchain is the one failure that is a normal state, not a
      // defect, so the indicator shows it differently: the project still opens
      // without one. The record's code says so; its message is only shown.
      if (isNoToolchain(record) && this.loadedHash === undefined) {
        this.status.set({ kind: 'none', reason, code: record.code ?? '' });
      } else {
        this.status.set({ kind: 'failed', reason, ...(this.loadedHash !== undefined ? { hash: this.loadedHash } : {}) });
      }
      return;
    }

    // --- Step 3: A success: swap the module in unless it is the one loaded ---
    this.setBuildDiagnostics([]);
    const hash = record.result?.buildHash ?? '';
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    if (hash !== '' && hash === this.loadedHash) {
      this.status.set({ kind: 'current', hash });
      this.log(`editor Wasm: current (${hash.slice(0, 8)}), checked in ${seconds} s`);
      return;
    }
    const location = builds.editorWasm(record.id);
    const module = await loadEditorModule(location.loader, location.wasm, location.headers);
    this.source = location;
    this.loadedHash = module.buildHash() ?? hash;
    this.module.set(module);
    this.isFramework.set(false);
    this.status.set({ kind: 'current', hash: this.loadedHash });
    this.log(`editor Wasm: project renderer ${this.loadedHash.slice(0, 8)} loaded after ${seconds} s`);
  }

  // setBuildDiagnostics
  // Replaces the build's diagnostics, but an empty list with an empty list is
  // no change: each notification books a pipeline run.
  private setBuildDiagnostics(diagnostics: readonly Diagnostic[]): void {
    if (diagnostics.length === 0 && this.buildDiagnostics.get().length === 0) return;
    this.buildDiagnostics.set(diagnostics);
  }
}

// describe
// An unknown thrown value as a sentence.
function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
