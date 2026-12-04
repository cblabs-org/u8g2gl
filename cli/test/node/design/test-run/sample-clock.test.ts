/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/sample-clock.test.ts
 * Purpose: A time subject advances from its sample value with elapsed time in
 *          the test run too (ui_spec §11.1), and the two halves of Run agree
 *          while it does. Before, the harness left a time subject where boot
 *          put it, so a seconds clock could be checked at t = 0 only, and the
 *          canvas's would have differed from it the moment the canvas ticked.
 * Description: The departures fixture shows `system_time` in a HH:MM:SS clock
 *              (`sys_clock`, no blink). The harness's frames at 0, 999, 1000
 *              and 61000 ms are compared, in the clock's rectangle, with
 *              references: a run with the expected time as a sample set's
 *              value, at t = 0. Then Run's two halves, the editor Wasm (as the
 *              designer drives it) and the harness, are compared pixel for
 *              pixel across 0–3 s, with the initial value and with a set.
 *              Needs Emscripten 5.0.3; skipped without, with the other
 *              Emscripten tests' message.
 */

import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { buildEditorWasm } from '../../../../src/node/design/build/editor-wasm-build.js';
import { differingPixels } from '../../../../src/node/design/test-run/bug-report.js';
import { loadHarness } from '../../../../src/node/design/test-run/harness-runner.js';
import type { TestRunSampleSet } from '../../../../src/node/design/test-run/sample-set-unit.js';
import { buildTestRunHarness } from '../../../../src/node/design/test-run/test-run-build.js';
import { loadProject } from '../../../../src/node/load-project.js';
import { detectToolchain, type SelectedToolchain } from '../../../../src/node/toolchain/detect-toolchain.js';
import { nodeToolchainHost } from '../../../../src/node/toolchain/toolchain-host.js';
import { toolchainCacheRoot } from '../../../../src/node/toolchain/toolchain-paths.js';
import { DEPARTURES_PROJECT, FRAMEWORK_ROOT } from '../build/departures-project.js';
import { injectProjectAssets } from '../build/inject-project-assets.js';
import { makeTempDir, removeTempDirs } from '../temp-project.js';

const host = nodeToolchainHost();
// Detection only reads the real cache directory; nothing here writes it.
const toolchain: SelectedToolchain | undefined = (await detectToolchain(host, toolchainCacheRoot(host.platform, host.env, host.home)))
  .selected;
if (toolchain === undefined) {
  console.warn('sample-clock.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const SCREEN = 'departures';
const WIDTH = 256;
/** `sys_clock`'s rectangle on the departures screen. */
const CLOCK = { x: 190, y: 51, width: 66, height: 13 };
/** `system_time`'s initial value in the fixture: 19:55:00. */
const INITIAL = 71700;
/** Run's half-second steps across 0–3 s, with each side of each second boundary. */
const RUN_TIMES = [0, 16, 500, 999, 1000, 1500, 1999, 2000, 2500, 2999, 3000];

/** The editor API of wasm/u8g2gl_editor.mjs, as this test drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

// clockPixels
// The clock's rectangle of a frame, one byte per pixel (vertical_top_lsb).
function clockPixels(frame: Uint8Array): number[] {
  const out: number[] = [];
  for (let y = CLOCK.y; y < CLOCK.y + CLOCK.height; y++) {
    for (let x = CLOCK.x; x < CLOCK.x + CLOCK.width; x++) out.push((frame[Math.floor(y / 8) * WIDTH + x]! >> (y % 8)) & 1);
  }
  return out;
}

// timeSet
// A sample set whose only value is system_time.
function timeSet(name: string, seconds: number): TestRunSampleSet {
  return { name, values: { system_time: seconds }, rows: {} };
}

describe.skipIf(toolchain === undefined)('a time subject in the test run (needs Emscripten)', () => {
  afterAll(removeTempDirs);

  it('the harness advances a seconds clock from its value at boot: 0, 999, 1000 and 61000 ms; and Run agrees with the canvas across 0–3 s', async () => {
    // --- Step 1: Both targets, with the references as sets ---
    const project = join(makeTempDir('sample-clock'), 'project');
    cpSync(DEPARTURES_PROJECT, project, { recursive: true });
    const sets = [timeSet('plus-1', INITIAL + 1), timeSet('plus-61', INITIAL + 61), timeSet('late', 86399)];
    const cache = makeTempDir('sample-clock-cache');
    const common = { projectRoot: project, cacheRoot: cache, frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host };
    const harnessBuild = await buildTestRunHarness({ ...common, sets });
    const editorBuild = await buildEditorWasm({ ...common, optimisation: 'O1' });
    expect(harnessBuild.status, JSON.stringify(harnessBuild.diagnostics)).not.toBe('failed');
    expect(editorBuild.status, JSON.stringify(editorBuild.diagnostics)).not.toBe('failed');
    if (harnessBuild.status === 'failed' || editorBuild.status === 'failed') return;
    const harness = await loadHarness(harnessBuild.harnessDir);

    // --- Step 2: The harness's own frames against the references ---
    const run = await harness.run(SCREEN, [0, 999, 1000, 61000]);
    const plus1 = (await harness.run(SCREEN, [0], 'plus-1')).frames[0]!;
    const plus61 = (await harness.run(SCREEN, [0], 'plus-61')).frames[0]!;
    const [f0, f999, f1000, f61000] = run.frames.map((frame) => clockPixels(frame));
    expect(f0).not.toEqual(clockPixels(plus1));
    expect(f999, 'at 999 ms the clock still shows its value at boot').toEqual(f0);
    expect(f1000, 'at 1000 ms it shows one second later').toEqual(clockPixels(plus1));
    expect(f61000, 'at 61000 ms it shows 61 seconds later').toEqual(clockPixels(plus61));

    // --- Step 3: Run's two halves across 0–3 s: initial values, and a set across midnight ---
    const scene = readFileSync(editorBuild.sceneFile, 'utf8');
    const { createEditor } = (await import(pathToFileURL(join(FRAMEWORK_ROOT, 'wasm', 'u8g2gl_editor.mjs')).href)) as { createEditor(dir: string): Promise<EditorApi> };
    const initial = initialValues(project);
    const mismatches: string[] = [];
    for (const [set, value] of [[undefined, INITIAL], ['late', 86399]] as const) {
      const firmware = await harness.run(SCREEN, RUN_TIMES, set);
      const editor = await createEditor(editorBuild.wasmDir);
      await injectProjectAssets(editor._module, project);
      expect(editor.applyScene(scene), editor.getLastError()).toBe(true);
      expect(editor._module.ccall('selectScreen', 'number', ['string'], [SCREEN]), editor.getLastError()).toBe(1);
      expect(editor.applySampleData(JSON.stringify({ ...initial, system_time: value })), editor.getLastError()).toBe(true);
      RUN_TIMES.forEach((time, i) => {
        const live = editor.renderFrame(time);
        const differ = live === null ? -1 : differingPixels(live, firmware.frames[i]!);
        if (differ !== 0) mismatches.push(`${set ?? 'initial'} @ ${time} ms: ${differ} px differ`);
      });
      // The clock really moved in the frames compared: two still clocks agree too.
      expect(clockPixels(firmware.frames[RUN_TIMES.indexOf(3000)]!)).not.toEqual(clockPixels(firmware.frames[0]!));
    }
    expect(mismatches, 'a parity mismatch is a framework bug: diagnose and report it, do not adjust this test').toEqual([]);
  }, 600_000);
});

// initialValues
// The subjects' initial values as the designer applies them (live-pipeline.ts).
function initialValues(project: string): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const subject of loadProject(project).model.globals.subjects ?? []) {
    const value = subject.default;
    if (value === undefined) continue;
    if (subject.type === 'int' || subject.type === 'time') values[subject.name] = Number(value);
    else if (subject.type === 'bool') values[subject.name] = value === 'true';
    else values[subject.name] = value;
  }
  return values;
}
