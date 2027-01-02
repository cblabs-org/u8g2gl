/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/test-run/harness-runner.ts
 * Purpose: Runs a built test-run harness in Node and reads its frames back:
 *          the firmware target's half of a parity check. The harness boots
 *          the generated code once per instance, as firmware does, so this
 *          module owns the rule that each screen gets a fresh instance —
 *          a fresh `ui_init()` — compiled once and instantiated per screen,
 *          and per sample set, which the instance applies after its boot.
 * Description: The Emscripten loader is a CommonJS factory
 *              (`createU8g2glHarness`); it is given the module's bytes, read
 *              once, so a second screen costs an instantiation and not a
 *              compile from disk. Frames are copied out of the Wasm heap, so
 *              they outlive the instance.
 *
 * Exports:
 * - HarnessRun:      The frames one screen produced
 * - HarnessCallback, HarnessInputRun: One screen driven through scripted input (§12)
 * - LoadedHarness:   A harness ready to run screens
 * - loadHarness():   Load one from its build directory
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { HARNESS_FILES } from './test-run-build.js';

/** The frames one screen produced, one per requested time. */
export interface HarnessRun {
  readonly screen: string;
  /** The sample set applied after boot; undefined for none (the initial values). */
  readonly set: string | undefined;
  readonly times: readonly number[];
  /** Each a copy of the display buffer, U8G2's vertical_top_lsb layout. */
  readonly frames: readonly Uint8Array[];
}

/** One callback an input step reached, as the harness recorded it. */
export interface HarnessCallback {
  readonly callback: string;
  /** The target's index in the then-active screen's object array. */
  readonly object: number;
  /** For a function a screen names: that screen, and no object. */
  readonly screen?: string;
  readonly trigger: string;
}

/** One screen driven through a scripted input sequence (§12). */
export interface HarnessInputRun {
  readonly screen: string;
  /** Frame 0 is the boot frame; frame i + 1 follows event i. */
  readonly frames: readonly Uint8Array[];
  /** The screen active after each frame's step, by name; null for none. */
  readonly screens: readonly (string | null)[];
  /** The callbacks each frame's event reached; none for the boot frame. */
  readonly callbacks: readonly (readonly HarnessCallback[])[];
}

/** A harness ready to run screens. */
export interface LoadedHarness {
  /** Screen names in document order. */
  readonly screens: readonly string[];
  /** The sample sets the harness was built with, in the order it numbers them. */
  readonly sets: readonly string[];
  readonly display: { readonly width: number; readonly height: number };
  /**
   * @brief Boots a fresh instance and runs one screen at the given times.
   *
   * @param screen A name from `screens`.
   * @param times  Milliseconds, non-decreasing.
   * @param set    A name from `sets`, applied after `ui_init()`; none when omitted.
   * @throws Error naming the harness's reason, for an unknown screen or set,
   *         or decreasing times: each the caller's error, not the project's.
   */
  run(screen: string, times: readonly number[], set?: string): Promise<HarnessRun>;
  /**
   * @brief Boots a fresh instance, activates one screen and dispatches each
   *        event, keeping a frame after the boot and after each (§12).
   *
   * @param screen A name from `screens`.
   * @param events u8g2gl_event_t values (INPUT_EVENTS); 0 is none, a frame without one.
   * @param everyMs The time from one frame to the next; 0, the default, when only the events matter.
   * @throws Error naming the harness's reason, for an unknown screen.
   */
  runEvents(screen: string, events: readonly number[], everyMs?: number): Promise<HarnessInputRun>;
}

/** The harness's exports, as this module uses them. */
interface HarnessModule {
  readonly HEAPU8: Uint8Array;
  readonly HEAPU32: Uint32Array;
  UTF8ToString(ptr: number): string;
  _malloc(size: number): number;
  _free(ptr: number): void;
  _getScreenCount(): number;
  _getScreenName(index: number): number;
  _getDisplayWidth(): number;
  _getDisplayHeight(): number;
  _runScreen(index: number, times: number, count: number): number;
  _runEvents(index: number, events: number, count: number, everyMs: number): number;
  _getStepScreen(index: number): number;
  _getStepCallbacks(index: number): number;
  _getFrameCount(): number;
  _getFramePtr(index: number): number;
  _getBufferSize(): number;
  _getLastError(): number;
  _getSampleSetCount(): number;
  _getSampleSetName(index: number): number;
  _selectSampleSet(index: number): number;
}

type HarnessFactory = (overrides: { wasmBinary: Uint8Array }) => Promise<HarnessModule>;

/**
 * @brief Loads a built harness from its directory.
 *
 * @param harnessDir TestRunBuild's `harnessDir`.
 */
export async function loadHarness(harnessDir: string): Promise<LoadedHarness> {
  // --- Step 1: The loader and the module's bytes, read once ---
  const require = createRequire(join(harnessDir, HARNESS_FILES.loader));
  const factory = require(join(harnessDir, HARNESS_FILES.loader)) as HarnessFactory;
  const wasmBinary = new Uint8Array(readFileSync(join(harnessDir, HARNESS_FILES.module)));
  const instantiate = (): Promise<HarnessModule> => factory({ wasmBinary });

  // --- Step 2: What the project has, from a first instance ---
  const probe = await instantiate();
  const screens = Array.from({ length: probe._getScreenCount() }, (_, i) => probe.UTF8ToString(probe._getScreenName(i)));
  const display = { width: probe._getDisplayWidth(), height: probe._getDisplayHeight() };
  const sets = Array.from({ length: probe._getSampleSetCount() }, (_, i) => probe.UTF8ToString(probe._getSampleSetName(i)));

  return {
    screens,
    sets,
    display,
    async run(screen, times, set) {
      // --- Step 3: A fresh instance per screen and set: firmware boots once ---
      const index = screens.indexOf(screen);
      if (index < 0) {
        throw new Error(`the harness has no screen '${screen}'`);
      }
      const setIndex = set === undefined ? -1 : sets.indexOf(set);
      if (set !== undefined && setIndex < 0) {
        throw new Error(`the harness has no sample set '${set}'`);
      }
      const module = await instantiate();
      module._selectSampleSet(setIndex);
      const timesPtr = module._malloc(Math.max(1, times.length) * 4);
      try {
        module.HEAPU32.set(times, timesPtr >>> 2);
        if (module._runScreen(index, timesPtr, times.length) !== 1) {
          throw new Error(`the harness refused the run: ${module.UTF8ToString(module._getLastError())}`);
        }
      } finally {
        module._free(timesPtr);
      }
      const size = module._getBufferSize();
      const frames = Array.from({ length: module._getFrameCount() }, (_, i) => {
        const ptr = module._getFramePtr(i);
        return module.HEAPU8.slice(ptr, ptr + size);
      });
      return { screen, set, times: [...times], frames };
    },
    async runEvents(screen, events, everyMs = 0) {
      const index = screens.indexOf(screen);
      if (index < 0) {
        throw new Error(`the harness has no screen '${screen}'`);
      }
      const module = await instantiate();
      module._selectSampleSet(-1);
      const eventsPtr = module._malloc(Math.max(1, events.length) * 4);
      try {
        module.HEAPU32.set(events, eventsPtr >>> 2);
        if (module._runEvents(index, eventsPtr, events.length, everyMs) !== 1) {
          throw new Error(`the harness refused the run: ${module.UTF8ToString(module._getLastError())}`);
        }
      } finally {
        module._free(eventsPtr);
      }
      const size = module._getBufferSize();
      const count = module._getFrameCount();
      const frames = Array.from({ length: count }, (_, i) => {
        const ptr = module._getFramePtr(i);
        return module.HEAPU8.slice(ptr, ptr + size);
      });
      const stepScreens = Array.from({ length: count }, (_, i) => screens[module._getStepScreen(i)] ?? null);
      const callbacks = Array.from(
        { length: count },
        (_, i) => JSON.parse(module.UTF8ToString(module._getStepCallbacks(i))) as HarnessCallback[],
      );
      return { screen, frames, screens: stepScreens, callbacks };
    },
  };
}
