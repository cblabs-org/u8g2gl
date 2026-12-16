/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/build/editor-wasm-job.ts
 * Purpose: Puts the project editor Wasm build on the design server's build
 *          queue, as the `editor-wasm` job. The queue keeps builds serial and
 *          out of the per-edit loop; this module only translates between its
 *          contract (JSON params in, a JSON result or a thrown message out)
 *          and buildEditorWasm()'s.
 * Description: Params `{ "testRun": true }` link at `-O3`; anything else at
 *              `-O1`. The toolchain is detected at each run, so installing one
 *              while the server runs is picked up by the next build; which
 *              source counts (the managed install, or PATH when asked for) is
 *              the request `design` was started with. A failed
 *              build throws, its diagnostics formatted compiler-style one per
 *              line (`file:line:column: error: message [code]`), which the
 *              queue records as the job's error. The two failures that mean
 *              "this machine cannot build", not "this project is wrong", also
 *              carry a code (EDITOR_WASM_FAILURE), so the designer can show
 *              the no-toolchain state without parsing the message, and so
 *              does a target with no display yet (`no-display`), which is an
 *              unfinished project rather than a failed build.
 *
 * Exports:
 * - EDITOR_WASM_FAILURE:      The failure codes the job's record can carry
 * - EditorWasmFailureCode:    One of them
 * - refusedOnlyForNoDisplay(): Whether a failed build's only error is a target with no display
 * - EditorWasmJobOptions:     Where the job builds, and with what
 * - parseEditorWasmParams():  The optimisation level a request asks for
 * - registerEditorWasmJob():  Register the job on a build queue
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../../../core/schema/diagnostic.js';
import { BuildJobFailure, type BuildQueue } from '../build-queue.js';
import { formatDiagnostics } from '../../format-diagnostic.js';
import { detectToolchain, noToolchainMessage, type ToolchainRequest } from '../../toolchain/detect-toolchain.js';
import { nodeToolchainHost, type ToolchainHost } from '../../toolchain/toolchain-host.js';
import { EMSCRIPTEN_VERSION, toolchainCacheRoot } from '../../toolchain/toolchain-paths.js';
import { buildEditorWasm, EDITOR_WASM_JOB, editorBuildCacheRoot, type OptimisationLevel } from './editor-wasm-build.js';
import { locateFrameworkRoot } from './framework-sources.js';

/**
 * The codes a failed `editor-wasm` record can carry. Part of the server's
 * protocol: the designer matches these strings, so they never change meaning.
 * - `no-emscripten`:  no usable Emscripten of the pinned version
 * - `no-source-tree`: no framework sources, neither staged in the package nor
 *   in a source tree beside the CLI
 * - `no-display`:     the target the build generates for has no display yet
 *   (design_spec §5.1), and nothing else refuses the build: an unfinished
 *   project, which builds once a display is chosen, not a broken one
 */
export const EDITOR_WASM_FAILURE = {
  noEmscripten: 'no-emscripten',
  noSourceTree: 'no-source-tree',
  noDisplay: 'no-display',
} as const;

/**
 * @brief Whether a failed build was refused only because its target has no
 *        display yet: every error is U8G2GL_TARGET_NO_DISPLAY, and there is one.
 *
 * Decided by the stable code alone, never the message. Any other error beside
 * it makes the build an ordinary failure, so a real defect is never hidden
 * behind the unfinished state.
 *
 * @param diagnostics The failed build's diagnostics.
 */
export function refusedOnlyForNoDisplay(diagnostics: readonly Diagnostic[]): boolean {
  const errors = diagnostics.filter((d) => d.severity === 'error');
  return errors.length > 0 && errors.every((d) => d.code === DIAGNOSTIC_CODES.TARGET_NO_DISPLAY);
}

/** One of EDITOR_WASM_FAILURE's codes. */
export type EditorWasmFailureCode = (typeof EDITOR_WASM_FAILURE)[keyof typeof EDITOR_WASM_FAILURE];

/** Where the job builds, and with what. Every field has a real-machine default. */
export interface EditorWasmJobOptions {
  readonly host?: ToolchainHost;
  /** The toolchain cache (detection's managed install lives beneath it). */
  readonly toolchainCacheRoot?: string;
  /** Which source to build with; the host's `U8G2GL_TOOLCHAIN`, else the managed install, when absent. */
  readonly toolchain?: ToolchainRequest;
  /** The editor build cache. */
  readonly buildCacheRoot?: string;
  /** The framework sources (locateFrameworkRoot()); `null` for none. */
  readonly frameworkRoot?: string | null;
}

/**
 * @brief The optimisation level a job's params ask for: `-O3` for a test run, else `-O1`.
 */
export function parseEditorWasmParams(params: unknown): OptimisationLevel {
  const testRun = typeof params === 'object' && params !== null && (params as { testRun?: unknown }).testRun === true;
  return testRun ? 'O3' : 'O1';
}

/**
 * @brief Registers the `editor-wasm` job on a design server's build queue.
 *
 * @param queue   `server.builds`.
 * @param options Overrides for tests; the real machine's otherwise.
 */
export function registerEditorWasmJob(queue: BuildQueue, options: EditorWasmJobOptions = {}): void {
  queue.register(EDITOR_WASM_JOB, async ({ projectRoot, params }) => {
    // --- Step 1: What to build with: the framework tree and a toolchain ---
    const host = options.host ?? nodeToolchainHost();
    const cacheRoot = options.toolchainCacheRoot ?? toolchainCacheRoot(host.platform, host.env, host.home);
    const frameworkRoot = options.frameworkRoot === null ? undefined : (options.frameworkRoot ?? locateFrameworkRoot());
    if (frameworkRoot === undefined) {
      throw new BuildJobFailure(
        EDITOR_WASM_FAILURE.noSourceTree,
        'no U8G2GL framework sources: none staged in this package, and no source tree beside the CLI, so the project editor Wasm cannot be built',
      );
    }
    const status = await detectToolchain(host, cacheRoot, options.toolchain);
    const selected = status.selected;
    if (selected === undefined) {
      throw new BuildJobFailure(EDITOR_WASM_FAILURE.noEmscripten, `no Emscripten ${EMSCRIPTEN_VERSION}: ${noToolchainMessage(status)}`);
    }

    // --- Step 2: Build, and turn a failure into the queue's error ---
    const build = await buildEditorWasm({
      projectRoot,
      cacheRoot: options.buildCacheRoot ?? editorBuildCacheRoot(cacheRoot),
      frameworkRoot,
      toolchain: selected,
      host,
      optimisation: parseEditorWasmParams(params),
    });
    if (build.status === 'failed') {
      // No display yet is a state the designer shows calmly, as it does a
      // missing toolchain: a code, and no diagnostics for Problems, whose
      // live validation already carries the target's warning.
      if (refusedOnlyForNoDisplay(build.diagnostics)) {
        throw new BuildJobFailure(
          EDITOR_WASM_FAILURE.noDisplay,
          'the target has no display yet: the project editor Wasm is built once one is chosen',
        );
      }
      throw new Error(formatDiagnostics(build.diagnostics, undefined, { color: false }).trimEnd());
    }
    return build;
  });
}
