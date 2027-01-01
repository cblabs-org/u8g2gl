/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/chart-parity.test.ts
 * Purpose: The two halves of Run agree on the chart ([D-9], §6.3): every kind,
 *          on both scales, with numbers, a grid and peak marks, drawn from
 *          series that are empty, part full, full and with gaps, is the same
 *          on the canvas as in the firmware, pixel for pixel.
 * Description: The generator's `chart-project` fixture. The canvas shows the
 *              sets one after another, as a designer switching between them
 *              does, which must leave nothing of the sets before, peak marks
 *              included. Needs Emscripten; skipped without, with the other
 *              Emscripten tests' message.
 */

import { cpSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { declaredValues } from '../../../../src/core/canvas/screen-scene.js';
import { sampleValuesJson, type SampleReadings } from '../../../../src/core/samples/sample-set.js';
import { sampleShapeOf } from '../../../../src/core/samples/sample-shape.js';
import { buildEditorWasm } from '../../../../src/node/design/build/editor-wasm-build.js';
import { differingPixels } from '../../../../src/node/design/test-run/bug-report.js';
import { loadHarness } from '../../../../src/node/design/test-run/harness-runner.js';
import { buildTestRunHarness } from '../../../../src/node/design/test-run/test-run-build.js';
import { loadProject } from '../../../../src/node/load-project.js';
import { detectToolchain, type SelectedToolchain } from '../../../../src/node/toolchain/detect-toolchain.js';
import { nodeToolchainHost } from '../../../../src/node/toolchain/toolchain-host.js';
import { toolchainCacheRoot } from '../../../../src/node/toolchain/toolchain-paths.js';
import { FRAMEWORK_ROOT } from '../build/departures-project.js';
import { injectProjectAssets } from '../build/inject-project-assets.js';
import { makeTempDir, removeTempDirs } from '../temp-project.js';

const host = nodeToolchainHost();
// Detection only reads the real cache directory; nothing here writes it.
const toolchain: SelectedToolchain | undefined = (await detectToolchain(host, toolchainCacheRoot(host.platform, host.env, host.home)))
  .selected;
if (toolchain === undefined) {
  console.warn('chart-parity.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const FIXTURE = resolve(__dirname, '../../../generator/fixtures/chart-project');
const SCREEN = 'home';
const WIDTH = 128;

// wave
// A sine wave of readings, its middle and its height as given.
const wave = (length: number, middle: number, height: number): number[] =>
  Array.from({ length }, (_, i) => Math.round(middle + height * Math.sin(i / 4)));

/** The sets: `outside` holds 24 int16 readings, `heartbeat` 100 int8 ones, `bands` 8 uint8 ones. */
const SETS: Readonly<Record<string, Readonly<Record<string, SampleReadings>>>> = {
  full: { outside: wave(24, 200, 40), heartbeat: wave(100, 0, 90), bands: [0, 36, 72, 109, 145, 182, 218, 255] },
  part: { outside: wave(9, -20, 30), heartbeat: wave(33, 0, 90), bands: [255, 128] },
  gaps: { outside: [null, 100, null, null, 200], heartbeat: [5, null, -100, 127, null], bands: [0, 90, 0, 30] },
  empty: { outside: [], heartbeat: [], bands: [] },
};

/** The editor API of wasm/u8g2gl_editor.mjs, as this test drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

// isDrawn
// Whether anything is lit between two columns in the top or the bottom half.
function isDrawn(frame: Uint8Array, from: number, to: number, bottom: boolean): boolean {
  const pages = bottom ? [4, 5, 6, 7] : [0, 1, 2, 3];
  return pages.some((page) => frame.subarray(page * WIDTH + from, page * WIDTH + to).some((byte) => byte !== 0));
}

describe.skipIf(toolchain === undefined)('a chart on the canvas and in the firmware (needs Emscripten)', () => {
  afterAll(removeTempDirs);

  it('every set is drawn the same by both, and switching sets leaves nothing behind', async () => {
    // --- Step 1: Both targets ---
    const project = join(makeTempDir('chart-parity'), 'project');
    cpSync(FIXTURE, project, { recursive: true });
    const { model } = loadProject(project);
    const names = Object.keys(SETS);
    const common = { projectRoot: project, cacheRoot: makeTempDir('chart-parity-cache'), frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host };
    const [harnessBuild, editorBuild] = [
      await buildTestRunHarness({ ...common, sets: names.map((name) => ({ name, values: SETS[name]!, rows: {} })) }),
      await buildEditorWasm({ ...common, optimisation: 'O1' }),
    ];
    if (harnessBuild.status === 'failed' || editorBuild.status === 'failed') {
      throw new Error(JSON.stringify([harnessBuild.diagnostics, editorBuild.diagnostics]));
    }
    const harness = await loadHarness(harnessBuild.harnessDir);

    // --- Step 2: One canvas, shown each set in turn, then none ---
    const { createEditor } = (await import(pathToFileURL(join(FRAMEWORK_ROOT, 'wasm', 'u8g2gl_editor.mjs')).href)) as {
      createEditor(dir: string): Promise<EditorApi>;
    };
    const editor = await createEditor(editorBuild.wasmDir);
    await injectProjectAssets(editor._module, project);
    expect(editor.applyScene(readFileSync(editorBuild.sceneFile, 'utf8')), editor.getLastError()).toBe(true);
    const frames = new Map<string | undefined, Uint8Array>();
    for (const name of [...names, undefined]) {
      const applied = { values: name === undefined ? {} : SETS[name]!, rows: new Map() };
      const values = sampleValuesJson(declaredValues(model.globals), applied, sampleShapeOf(model).subjects);
      expect(editor.applySampleData(values), editor.getLastError()).toBe(true);
      const live = editor.renderFrame(0);
      const firmware = (await harness.run(SCREEN, [0], name)).frames[0]!;
      expect(live === null ? editor.getLastError() : differingPixels(live, firmware), name ?? 'no set').toBe(0);
      frames.set(name, firmware);
    }

    // --- Step 3: Each drew its charts: two blank frames agree too ---
    const drawn = (name: string | undefined): boolean[] => {
      const frame = frames.get(name)!;
      return [isDrawn(frame, 18, 64, false), isDrawn(frame, 64, 128, false), isDrawn(frame, 0, 64, true), isDrawn(frame, 64, 96, true)];
    };
    for (const name of ['full', 'part', 'gaps']) expect(drawn(name), name).toEqual([true, true, true, true]);
    // The grid alone.
    for (const name of ['empty', undefined]) expect(drawn(name)).toEqual([true, false, false, false]);
  }, 600_000);
});
