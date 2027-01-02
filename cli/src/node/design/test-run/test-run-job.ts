/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/test-run/test-run-job.ts
 * Purpose: Puts the test run on the design server's build queue, as the
 *          `test-run` job: serial with the editor-Wasm builds and never in the
 *          edit loop. A run takes the text the canvas showed, builds the
 *          firmware-target harness from it, runs the frame loop at fixed
 *          times, and returns the frames for the designer to compare with its
 *          own. The designer, not the server, compares: the live frames come
 *          from the module the canvas has loaded, so a verdict is about the
 *          canvas the user is looking at.
 * Description: Params (JSON):
 *              - `screen`: the screen the canvas shows;
 *              - `documents`: every buffer differing from disk,
 *                `{ path, content, version }` (stage-project.ts);
 *              - `times` (optional): frame times in ms, non-decreasing;
 *                TEST_RUN_TIMES when absent;
 *              - `sets` (optional): the sample sets to check, each as the
 *                canvas applies it (sample-set-unit.ts);
 *              - `widget` (optional): a widget and the frames to run it in
 *                (widget-stage.ts), for Run in the canvas's widget context
 *                (ui_spec §7.2). The harness is then built from a copy of the
 *                project whose screens are the frames' synthetic screens, one
 *                per frame, and `screen` is not looked up; the result's
 *                `widget.screens` names them in frame order. A frame must fit
 *                the first target's display, which the harness draws on.
 *              - `events` (optional): a scripted input sequence (§12), each
 *                an INPUT_EVENTS name. The requested screen is then also run
 *                from boot through the sequence, and the result's `input`
 *                holds a frame after the boot and after each event, with the
 *                screen then active and the callbacks the event reached, for
 *                the designer to compare step by step with its own replay.
 *              Every screen is run from boot with the initial values, then
 *              once per set that fits it (each set's optional `screens`, by
 *              screen name; absent, every screen), each on a fresh harness
 *              instance, and the
 *              result's `runs` holds them all, so parity is reported per set
 *              and per screen. `screen` and `frames` stay the requested
 *              screen's run with the initial values, as before sets.
 *              The result carries each frame's bytes (base64) and SHA-256,
 *              the timings, and the versions tested: each posted document's,
 *              the generator's, the runtime's and the compiler's. A failure
 *              throws as `editor-wasm`'s does: the no-toolchain and
 *              no-source-tree codes are the same strings, and compiler
 *              diagnostics are formatted one per line, compiler-style, which
 *              the designer turns into Problems.
 *
 * Exports:
 * - TEST_RUN_JOB:            The build queue job name
 * - TEST_RUN_TIMES:          The fixed frame times
 * - TestRunParams:           What a request asks for
 * - TestRunFrame:            One frame of the result
 * - TestRunCase:             One screen's frames with one set
 * - TestRunInputStep:        One step of a scripted input run (§12)
 * - TestRunResult:           A succeeded run
 * - parseTestRunParams():    Validate a request's params
 * - TestRunJobOptions:       Where the job builds, and with what
 * - runTestRun():            One run, end to end
 * - testRunBuildCacheRoot(): The build cache a job with these options uses
 * - registerTestRunJob():    Register the job on a build queue
 */

import { BuildJobFailure, type BuildQueue } from '../build-queue.js';
import { getGeneratorVersion } from '../../generator-version.js';
import { detectToolchain, noToolchainMessage, type SelectedToolchain, type ToolchainRequest } from '../../toolchain/detect-toolchain.js';
import { nodeToolchainHost, type ToolchainHost } from '../../toolchain/toolchain-host.js';
import { EMSCRIPTEN_VERSION, toolchainCacheRoot } from '../../toolchain/toolchain-paths.js';
import { RUNTIME_VERSION } from '../../../data/runtime-version.js';
import { INPUT_EVENTS, type InputEventName } from '../../../core/schema/input-model.js';
import type { Diagnostic } from '../../../core/schema/diagnostic.js';
import { BUILD_CODES } from '../../../core/schema/problem-codes.js';
import { buildFailureText, sha256 } from '../build/compile-units.js';
import { EDITOR_WASM_FAILURE } from '../build/editor-wasm-job.js';
import { editorBuildCacheRoot } from '../build/editor-wasm-build.js';
import { locateFrameworkRoot } from '../build/framework-sources.js';
import { loadHarness } from './harness-runner.js';
import { parseTestRunSampleSets, type TestRunSampleSet } from './sample-set-unit.js';
import { checkStagedDocuments, stageProject, type StagedDocument } from './stage-project.js';
import { buildTestRunHarness } from './test-run-build.js';
import { parseTestRunWidget, stageWidgetProject, type TestRunWidget } from './widget-stage.js';

/** The job name clients post to: `POST /api/build/test-run`. */
export const TEST_RUN_JOB = 'test-run';

/**
 * The frame times every run renders, in ms. Boot, the first frame after it,
 * then points spread over five seconds, so an animation's start, its motion
 * and its steady state are all compared.
 */
export const TEST_RUN_TIMES: readonly number[] = [0, 16, 100, 250, 500, 1000, 2000, 5000];

/** The most frame times one run may ask for. */
const MAX_TIMES = 64;

/** The most input events one scripted run may ask for. */
const MAX_EVENTS = 64;

/** A request's params, validated. */
export interface TestRunParams {
  readonly screen: string;
  readonly documents: readonly StagedDocument[];
  readonly times: readonly number[];
  /** The sample sets to check besides the initial values; none when absent. */
  readonly sets: readonly TestRunSampleSet[];
  /** A scripted input sequence (§12) to replay on the requested screen; none when absent. */
  readonly events: readonly InputEventName[];
  /** A widget to run in its frames instead of the project's screens; absent runs the screens. */
  readonly widget?: TestRunWidget;
}

/** One step of a scripted input run: the frame after it, and what it did. */
export interface TestRunInputStep {
  /** The event dispatched; null for the boot frame. */
  readonly event: InputEventName | null;
  /** The screen active after the step. */
  readonly screen: string | null;
  /** The callbacks the event reached: recorded, not run. */
  readonly callbacks: ReadonlyArray<{ readonly callback: string; readonly element: string; readonly trigger: string }>;
  readonly sha256: string;
  readonly bytes: string;
}

/** One frame of a run. */
export interface TestRunFrame {
  readonly time: number;
  /** SHA-256 hex of the buffer. */
  readonly sha256: string;
  /** The buffer, base64: U8G2's vertical_top_lsb layout, width × height / 8 bytes. */
  readonly bytes: string;
}

/** One screen run from boot with one set (or the initial values). */
export interface TestRunCase {
  readonly screen: string;
  /** The set's name; null for the initial values alone. */
  readonly set: string | null;
  readonly frames: readonly TestRunFrame[];
}

/** A succeeded run, as the job's record serves it. */
export interface TestRunResult {
  readonly screen: string;
  readonly display: { readonly width: number; readonly height: number };
  readonly frames: readonly TestRunFrame[];
  /**
   * Every screen with the initial values, then with each set, in screen order
   * and set order: what parity is reported for, per set and per screen.
   */
  readonly runs: readonly TestRunCase[];
  /** The requested screen driven through `events`, when the request had any (§12). */
  readonly input?: { readonly screen: string; readonly steps: readonly TestRunInputStep[] };
  /** For a widget's run, the synthetic screen of each frame, in frame order. */
  readonly widget?: { readonly screens: readonly string[] };
  /** Whether the harness was linked for this run, or found current. */
  readonly build: 'built' | 'current';
  readonly harnessHash: string;
  readonly versions: {
    /** Each posted document's version, as the designer sent it. */
    readonly documents: ReadonlyArray<{ readonly path: string; readonly version: string }>;
    readonly generator: string;
    readonly runtime: string;
    readonly emscripten: string;
  };
  readonly timings: {
    readonly stageMs: number;
    readonly prepareMs: number;
    readonly compileMs: number;
    readonly linkMs: number;
    readonly runMs: number;
    readonly totalMs: number;
  };
  /** Generator and compiler warnings. */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * @brief Validates a request's params.
 *
 * @return The params, or a sentence saying what is wrong with them.
 */
export function parseTestRunParams(params: unknown): TestRunParams | string {
  // --- Step 1: The shape ---
  if (typeof params !== 'object' || params === null) {
    return 'a test run needs { "screen", "documents" }';
  }
  const { screen, documents, times, sets, events, widget } = params as {
    screen?: unknown;
    documents?: unknown;
    times?: unknown;
    sets?: unknown;
    events?: unknown;
    widget?: unknown;
  };
  if (typeof screen !== 'string' || screen === '') {
    return 'a test run needs the screen the canvas shows';
  }
  if (!Array.isArray(documents)) {
    return 'a test run needs the documents that differ from disk (an empty list when none do)';
  }
  const parsed: StagedDocument[] = [];
  for (const document of documents as unknown[]) {
    const { path, content, version } = (typeof document === 'object' && document !== null ? document : {}) as Partial<
      Record<'path' | 'content' | 'version', unknown>
    >;
    if (typeof path !== 'string' || typeof content !== 'string' || typeof version !== 'string') {
      return 'each document needs a string path, content and version';
    }
    parsed.push({ path, content, version });
  }

  // --- Step 2: The documents' paths, and the times ---
  const refused = checkStagedDocuments(parsed);
  if (refused !== undefined) {
    return refused;
  }
  const wanted = times === undefined ? TEST_RUN_TIMES : times;
  if (
    !Array.isArray(wanted) ||
    wanted.length === 0 ||
    wanted.length > MAX_TIMES ||
    !wanted.every((t, i) => Number.isInteger(t) && t >= 0 && t <= 0xffffffff && (i === 0 || t >= (wanted[i - 1] as number)))
  ) {
    return `times must be 1 to ${MAX_TIMES} non-decreasing whole milliseconds`;
  }
  const parsedSets = parseTestRunSampleSets(sets);
  if (typeof parsedSets === 'string') {
    return parsedSets;
  }
  const script = events === undefined ? [] : events;
  if (
    !Array.isArray(script) ||
    script.length > MAX_EVENTS ||
    !script.every((event): event is InputEventName => typeof event === 'string' && event in INPUT_EVENTS)
  ) {
    return `events must be up to ${MAX_EVENTS} of ${Object.keys(INPUT_EVENTS).join(', ')}`;
  }
  const parsedWidget = parseTestRunWidget(widget);
  if (typeof parsedWidget === 'string') {
    return parsedWidget;
  }
  if (parsedWidget !== undefined && script.length > 0) {
    return 'a widget is run without events: its elements join no focus ring';
  }
  return { screen, documents: parsed, times: wanted as number[], sets: parsedSets, events: script, ...(parsedWidget !== undefined ? { widget: parsedWidget } : {}) };
}

/** Where the job builds, and with what. Every field has a real-machine default. */
export interface TestRunJobOptions {
  readonly host?: ToolchainHost;
  /** The toolchain cache (detection's managed install lives beneath it). */
  readonly toolchainCacheRoot?: string;
  /** Which source to build with; the host's `U8G2GL_TOOLCHAIN`, else the managed install, when absent. */
  readonly toolchain?: ToolchainRequest;
  /** The editor build cache, shared with `editor-wasm`. */
  readonly buildCacheRoot?: string;
  /** The framework sources (locateFrameworkRoot()); `null` for none. */
  readonly frameworkRoot?: string | null;
}

/** What runTestRun() needs, resolved. */
interface RunContext {
  readonly projectRoot: string;
  readonly cacheRoot: string;
  readonly frameworkRoot: string;
  readonly toolchain: SelectedToolchain;
  readonly host: ToolchainHost;
}

/**
 * @brief One test run: stage the text, build the harness, then run every
 *        screen with the initial values and with each posted sample set, each
 *        on a freshly booted harness.
 *
 * @return The result, whose `runs` holds every case and whose `frames`
 *         repeat the requested screen's run with the initial values; or the
 *         diagnostics that stopped the build.
 */
export async function runTestRun(
  context: RunContext,
  params: TestRunParams,
): Promise<{ readonly ok: true; readonly result: TestRunResult } | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] }> {
  const started = Date.now();

  // --- Step 1: The text the canvas showed, staged in the cache ---
  // A widget's run builds from a further copy whose screens are its frames.
  const staged = stageProject(context.projectRoot, context.cacheRoot, params.documents);
  const widgetStage = params.widget === undefined ? undefined : stageWidgetProject(staged.root, context.cacheRoot, context.projectRoot, params.widget);
  const stageMs = Date.now() - started;

  // --- Step 2: The harness, from the staged copy ---
  const build = await buildTestRunHarness({
    projectRoot: widgetStage?.root ?? staged.root,
    cacheRoot: context.cacheRoot,
    frameworkRoot: context.frameworkRoot,
    toolchain: context.toolchain,
    host: context.host,
    sets: params.sets,
  });
  if (build.status === 'failed') {
    return { ok: false, diagnostics: build.diagnostics };
  }
  if (widgetStage === undefined && !build.layout.screens.includes(params.screen)) {
    return {
      ok: false,
      diagnostics: [
        { code: BUILD_CODES.TEST_RUN_SCREEN, severity: 'error', file: '', line: 1, column: 1, message: `the project has no screen '${params.screen}'` },
      ],
    };
  }
  // The harness draws on the first target's display; a frame past it would be cut.
  const display = build.layout.display;
  const outside = params.widget?.frames.find((frame) => frame.width > display.width || frame.height > display.height);
  if (outside !== undefined) {
    return {
      ok: false,
      diagnostics: [
        {
          code: BUILD_CODES.TEST_RUN_FRAME,
          severity: 'error',
          file: '',
          line: 1,
          column: 1,
          message: `the frame ${outside.width}×${outside.height} is larger than the first target's display, ${display.width}×${display.height}, which the test run draws on`,
        },
      ],
    };
  }
  const requestedScreen = widgetStage?.screens[0] ?? params.screen;

  // --- Step 3: Every screen with the initial values, then with each set, each on a freshly booted harness ---
  // `frames` stays the requested screen's initial-values run, as it was
  // before sets, so a client that reads only it still gets its answer.
  const runStarted = Date.now();
  const harness = await loadHarness(build.harnessDir);
  const encode = (frames: readonly Uint8Array[]): TestRunFrame[] =>
    frames.map((frame, i) => ({ time: params.times[i] ?? 0, sha256: sha256(frame), bytes: Buffer.from(frame).toString('base64') }));
  const runs: TestRunCase[] = [];
  for (const screen of build.layout.screens) {
    // A set that names its screens is run on those alone (ui_spec §11.1).
    const own = params.sets.filter((s) => s.screens === undefined || s.screens.includes(screen));
    for (const set of [undefined, ...own.map((s) => s.name)]) {
      const run = await harness.run(screen, params.times, set);
      runs.push({ screen, set: set ?? null, frames: encode(run.frames) });
    }
  }
  const requested = runs.find((r) => r.screen === requestedScreen && r.set === null);

  // --- Step 4: The scripted input sequence, on the requested screen from boot ---
  let input: TestRunResult['input'];
  if (params.events.length > 0) {
    const replay = await harness.runEvents(params.screen, params.events.map((event) => INPUT_EVENTS[event]));
    input = {
      screen: params.screen,
      steps: replay.frames.map((frame, i) => {
        const stepScreen = replay.screens[i] ?? null;
        const names = build.layout.objects[stepScreen === null ? -1 : build.layout.screens.indexOf(stepScreen)] ?? [];
        return {
          event: i === 0 ? null : (params.events[i - 1] ?? null),
          screen: stepScreen,
          callbacks: (replay.callbacks[i] ?? []).map(({ callback, object, screen: own, trigger }) => ({
            callback,
            element: own ?? names[object] ?? '',
            trigger,
          })),
          sha256: sha256(frame),
          bytes: Buffer.from(frame).toString('base64'),
        };
      }),
    };
  }
  const runMs = Date.now() - runStarted;

  return {
    ok: true,
    result: {
      screen: requestedScreen,
      display: harness.display,
      frames: requested?.frames ?? [],
      runs,
      ...(input === undefined ? {} : { input }),
      ...(widgetStage === undefined ? {} : { widget: { screens: widgetStage.screens } }),
      build: build.status,
      harnessHash: build.harnessHash,
      versions: {
        documents: params.documents.map(({ path, version }) => ({ path, version })),
        generator: getGeneratorVersion(),
        runtime: `${RUNTIME_VERSION.major}.${RUNTIME_VERSION.minor}.${RUNTIME_VERSION.patch}`,
        emscripten: context.toolchain.version,
      },
      timings: {
        stageMs,
        prepareMs: build.timings.prepareMs,
        compileMs: build.timings.compileMs,
        linkMs: build.timings.linkMs,
        runMs,
        totalMs: Date.now() - started,
      },
      diagnostics: build.diagnostics,
    },
  };
}

/**
 * @brief The build cache the job uses with these options: the editor build's.
 */
export function testRunBuildCacheRoot(options: TestRunJobOptions): string {
  if (options.buildCacheRoot !== undefined) {
    return options.buildCacheRoot;
  }
  const host = options.host ?? nodeToolchainHost();
  return editorBuildCacheRoot(options.toolchainCacheRoot ?? toolchainCacheRoot(host.platform, host.env, host.home));
}

/**
 * @brief Registers the `test-run` job on a design server's build queue.
 *
 * @param queue   `server.builds`.
 * @param options Overrides for tests; the real machine's otherwise.
 */
export function registerTestRunJob(queue: BuildQueue, options: TestRunJobOptions = {}): void {
  queue.register(TEST_RUN_JOB, async ({ projectRoot, params }) => {
    // --- Step 1: The request, then what to build with ---
    const parsed = parseTestRunParams(params);
    if (typeof parsed === 'string') {
      throw new Error(parsed);
    }
    const host = options.host ?? nodeToolchainHost();
    const cacheRoot = options.toolchainCacheRoot ?? toolchainCacheRoot(host.platform, host.env, host.home);
    const frameworkRoot = options.frameworkRoot === null ? undefined : (options.frameworkRoot ?? locateFrameworkRoot());
    if (frameworkRoot === undefined) {
      throw new BuildJobFailure(
        EDITOR_WASM_FAILURE.noSourceTree,
        'no U8G2GL framework sources: none staged in this package, and no source tree beside the CLI, so the test-run harness cannot be built',
      );
    }
    const status = await detectToolchain(host, cacheRoot, options.toolchain);
    const selected = status.selected;
    if (selected === undefined) {
      throw new BuildJobFailure(EDITOR_WASM_FAILURE.noEmscripten, `no Emscripten ${EMSCRIPTEN_VERSION}: ${noToolchainMessage(status)}`);
    }

    // --- Step 2: Run, and turn a failed build into the queue's error ---
    const outcome = await runTestRun(
      { projectRoot, cacheRoot: testRunBuildCacheRoot({ ...options, host, toolchainCacheRoot: cacheRoot }), frameworkRoot, toolchain: selected, host },
      parsed,
    );
    if (!outcome.ok) {
      throw new Error(buildFailureText(outcome.diagnostics));
    }
    return outcome.result;
  });
}
