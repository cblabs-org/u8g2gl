/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/host/designer-host.ts
 * Purpose: Everything the designer asks of whatever serves it, beyond the
 *          project's files, behind one interface. The designer runs in two
 *          places: under `u8g2gl design`, whose local server can build a
 *          project's own editor Wasm, run the firmware, install a toolchain
 *          and open files on the author's machine; and as a static site
 *          (hosting_design §3), which can do none of those. The workspace is
 *          given a host at start-up and never asks which kind it has: it asks
 *          the host's capabilities, and calls a service only when it exists.
 * Description: A host is a set of optional services and the capabilities they
 *              add up to. `capabilitiesOf()` derives the second from the first,
 *              so the two can never disagree: the UI hides what the host
 *              lacks by reading `capabilities`, and a controller reaches a
 *              service through its optional property. Every service answers
 *              in plain values (outcomes, records), never an HTTP response, so
 *              no module outside a host knows how the host reaches its server,
 *              or that there is one. The served host is `served-host.ts`, the
 *              static one `static-host.ts`.
 *
 * Exports:
 * - HostCapabilities:    Which of the host's services exist
 * - WasmLocation:        Where an editor Wasm's loader and module are fetched from
 * - BuiltinFontAnswer:   A built-in font's bytes, or why there are none
 * - HostOutcome:         An action that succeeded, or why it did not
 * - BuildService:        The project build queue: a project's editor Wasm and Run's firmware
 * - ProjectGenerated:    What the host's Generate did, or why it did nothing
 * - ProjectGenerator:    Generate, on the host: the C++ `u8g2gl generate` writes
 * - TestRunReports:      Where Run's bug report is saved
 * - ToolchainService:    "Install toolchain…"'s status and install
 * - FileOpener:          Open in editor, Reveal in Finder
 * - SampleSetRemover:    Delete a sample set at the version last read
 * - HostConnection:      Whether the host can be reached, and its changes
 * - UsageRecorder:       Records an anonymous usage event
 * - HostServices:        The optional services a host has
 * - DesignerHost:        A host: its services, its capabilities, its build, fonts and the framework Wasm
 * - BUNDLED_FRAMEWORK_WASM: The framework editor Wasm bundled beside the application
 * - capabilitiesOf():    The capabilities a set of services adds up to
 */

import type { EditedFile, FileChange, StoppedToAsk } from '@u8g2gl/core/generator/write-plan.js';
import type { ConnectionState } from '@u8g2gl/core/project-fs/served-project-file-system.js';
import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import type { UsageEvent } from '../../../services/events/src/event-list';
import type { DesignerBuild } from './build-facts';

/**
 * Which of the host's services exist. The UI hides what is absent (hosting
 * design §4): an action the host cannot perform is not offered, and a project
 * that needs one is handed off to the local designer instead.
 */
export interface HostCapabilities {
  /** A project's own editor Wasm, built from its C++ widgets. */
  readonly projectWasm: boolean;
  /** Generate: the project's C++, written into its output directory. */
  readonly generate: boolean;
  /** Run: the firmware target compared with the canvas, and its bug report. */
  readonly testRun: boolean;
  /** "Install toolchain…": the managed Emscripten. */
  readonly toolchain: boolean;
  /** Open a project file in the author's editor. */
  readonly openInEditor: boolean;
  /** Show a project file in the file manager. */
  readonly reveal: boolean;
  /** Delete a sample set (and so rename one). */
  readonly removeSampleSet: boolean;
}

/** Where an editor Wasm is fetched from, and the headers both requests carry. */
export interface WasmLocation {
  readonly loader: string;
  readonly wasm: string;
  readonly headers: Readonly<Record<string, string>>;
}

/**
 * A built-in U8G2 font's bytes, or why there are none: `refused` when the host
 * answered that it has no such font, `unreachable` when it could not be asked.
 */
export type BuiltinFontAnswer =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly kind: 'refused' | 'unreachable'; readonly reason: string };

/** An action the host performed, or the host's own reason it did not. */
export type HostOutcome = { readonly ok: true } | { readonly ok: false; readonly message: string };

/**
 * The host's build queue (the design server's `editor-wasm` and `test-run`
 * jobs). Records are returned as the queue serves them; each caller types its
 * own job's record.
 */
export interface BuildService {
  /**
   * @brief Submits a job.
   * @param job    The job's name.
   * @param params The job's parameters, sent as JSON; none for a job that takes none.
   * @return The job's first record.
   * @throws Error naming the answer when the queue refuses or cannot be reached.
   */
  submit(job: string, params?: unknown): Promise<unknown>;
  /**
   * @brief One job's current record, for polling it to the end.
   * @throws Error naming the answer when the queue refuses or cannot be reached.
   */
  record(id: string): Promise<unknown>;
  /** @brief Where a succeeded `editor-wasm` build's module is fetched from. */
  editorWasm(buildId: string): WasmLocation;
}

/** What the host's Generate did, or why it did nothing. */
export type ProjectGenerated =
  | {
      readonly ok: true;
      /** The output directory, project-relative. */
      readonly outputDir: string;
      /** The target generated for. */
      readonly target: string;
      /** Every output file and what happened to it, the unchanged ones included. */
      readonly changes: readonly FileChange[];
      readonly warnings: number;
    }
  | {
      readonly ok: false;
      readonly message: string;
      readonly diagnostics: readonly Diagnostic[];
      /** The edited files that stopped it, for the author to be asked about. */
      readonly ask?: StoppedToAsk;
    };

/**
 * Generate, on the host's machine, from the files on its disk. Which project,
 * and where its output goes, are the host's to know, and are never given.
 */
export interface ProjectGenerator {
  /**
   * @brief Generates and writes, once whatever else is building has finished.
   * @param replace   The edited files the author agreed to lose, as a refusal gave them.
   * @param onWaiting Called once if it has to wait.
   * @throws Error when the host cannot be asked, or fails; it may have written.
   */
  generate(replace: readonly EditedFile[], onWaiting: () => void): Promise<ProjectGenerated>;
}

/** Where Run's bug report for a mismatch is saved. */
export interface TestRunReports {
  /**
   * @brief Saves one report.
   * @param report The report, as the host's report route takes it.
   * @return Where it was written, or the host's reason it was not.
   */
  save(report: unknown): Promise<{ readonly ok: true; readonly path: string } | { readonly ok: false; readonly message: string }>;
}

/** "Install toolchain…": what an install would be, and the install itself. */
export interface ToolchainService {
  /**
   * @brief The install's status, and its progress lines after `since`.
   * @throws Error with the host's message when it refuses, or cannot be reached.
   */
  status(request: { readonly since?: number }): Promise<unknown>;
  /**
   * @brief Starts the install; the author has confirmed it.
   * @throws Error with the host's message when it refuses to start.
   */
  install(): Promise<void>;
}

/** The author's own tools, started on the host's machine. */
export interface FileOpener {
  /** @brief Opens a project file in the author's editor, at a 1-based line if given. */
  openInEditor(path: string, line?: number): Promise<HostOutcome>;
  /** @brief Shows a project file in the file manager. */
  reveal(path: string): Promise<HostOutcome>;
}

/**
 * Deletes a project file (a sample set, the only kind the designer deletes) at
 * the version the documents last read. The project file system has no removal,
 * so the documents are handed this.
 */
export type SampleSetRemover = (path: string, version: string) => Promise<{ readonly ok: boolean; readonly message?: string }>;

/** Whether the host can be reached, for a host that can be lost (the design server). */
export interface HostConnection {
  /** @brief The state now. */
  get(): ConnectionState;
  /** @brief Subscribes to changes; returns the unsubscribe. */
  onChange(listener: (state: ConnectionState) => void): () => void;
}

/**
 * Records that something notable happened, from a fixed list (hosting_design
 * §9). Only the hosted demo has one: the local designer records nothing.
 */
export interface UsageRecorder {
  /** @brief Records one event. Never throws, never waits, and says nothing if it is lost. */
  record(event: UsageEvent): void;
}

/**
 * The framework editor Wasm as `vite.config.ts` bundles it, beside the page:
 * fixed names, relative to it, needing no header. Every build has it.
 */
export const BUNDLED_FRAMEWORK_WASM: WasmLocation = {
  loader: './framework-wasm/u8g2gl_editor.js',
  wasm: './framework-wasm/u8g2gl_editor.wasm',
  headers: {},
};

/** The services a host may have; each is undefined where the host has none. */
export interface HostServices {
  readonly builds: BuildService | undefined;
  readonly generator: ProjectGenerator | undefined;
  readonly testRunReports: TestRunReports | undefined;
  readonly toolchain: ToolchainService | undefined;
  readonly files: FileOpener | undefined;
  readonly removeSampleSet: SampleSetRemover | undefined;
  readonly connection: HostConnection | undefined;
  readonly usage: UsageRecorder | undefined;
}

/** What serves the designer: its services and capabilities, its fonts, and the framework editor Wasm. */
export interface DesignerHost extends HostServices {
  /** Which services exist, as the UI reads it. */
  readonly capabilities: HostCapabilities;
  /** Which build of the designer this is, for a person to read; nothing branches on it. */
  readonly build: DesignerBuild;
  /** The framework editor Wasm, which every host has: built-in elements draw everywhere. */
  readonly frameworkWasm: WasmLocation;
  /**
   * @brief One built-in U8G2 font's bytes, exactly as the firmware links them.
   * @param name A U8G2 font name, `u8g2_font_…`.
   */
  builtinFont(name: string): Promise<BuiltinFontAnswer>;
}

/**
 * @brief The capabilities a set of services adds up to.
 *
 * Run needs both the build queue and somewhere to save its report; a project
 * Wasm needs the queue alone.
 */
export function capabilitiesOf(services: HostServices): HostCapabilities {
  return {
    projectWasm: services.builds !== undefined,
    generate: services.generator !== undefined,
    testRun: services.builds !== undefined && services.testRunReports !== undefined,
    toolchain: services.toolchain !== undefined,
    openInEditor: services.files !== undefined,
    reveal: services.files !== undefined,
    removeSampleSet: services.removeSampleSet !== undefined,
  };
}
