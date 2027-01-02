/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/status-parity.test.ts
 * Purpose: The two halves of Run agree on the battery and the signal ([D-9],
 *          §6.3): every look, lying and standing, as a fan and as bars, is the
 *          same on the canvas as in the firmware, pixel for pixel.
 * Description: The generator's `status-project` fixture. The canvas shows the
 *              sets one after another, as a designer switching between them
 *              does. Needs Emscripten; skipped without, with the other
 *              Emscripten tests' message.
 */

import { cpSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { declaredValues } from '../../../../src/core/canvas/screen-scene.js';
import { sampleValuesJson, type SampleScalar } from '../../../../src/core/samples/sample-set.js';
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
  console.warn('status-parity.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const FIXTURE = resolve(__dirname, '../../../generator/fixtures/status-project');
const SCREEN = 'home';

/** The sets: each look the bound ones have. */
const SETS: Readonly<Record<string, Readonly<Record<string, SampleScalar>>>> = {
  strong: { wifi_strength: -45, mobile_bars: 4, battery_percent: 100, plugged_in: false },
  weak: { wifi_strength: -85, mobile_bars: 1, battery_percent: 12, plugged_in: false },
  charging: { wifi_strength: -70, mobile_bars: 0, battery_percent: 63, plugged_in: true },
  lost: { wifi_strength: 0, mobile_bars: -2147483648, battery_percent: -1, plugged_in: false, busy: false },
};

/** The editor API of wasm/u8g2gl_editor.mjs, as this test drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

describe.skipIf(toolchain === undefined)('the battery, the signal and the spinner on the canvas and in the firmware (needs Emscripten)', () => {
  afterAll(removeTempDirs);

  it('every set is drawn the same by both, and switching sets leaves nothing behind', async () => {
    // --- Step 1: Both targets ---
    const project = join(makeTempDir('status-parity'), 'project');
    cpSync(FIXTURE, project, { recursive: true });
    const { model } = loadProject(project);
    const names = Object.keys(SETS);
    const common = { projectRoot: project, cacheRoot: makeTempDir('status-parity-cache'), frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host };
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

    // --- Step 3: Each set has a look of its own: two blank frames agree too ---
    expect(new Set([...frames.values()].map((frame) => Buffer.from(frame).toString('hex'))).size).toBe(names.length + 1);

    // --- Step 4: The spinners' steps, as the clock goes: the canvas shows no set now ---
    const times = Array.from({ length: 17 }, (_, index) => index * 125);
    const { frames: turning } = await harness.run(SCREEN, times);
    for (const [index, ms] of times.entries()) {
      const live = editor.renderFrame(ms);
      expect(live === null ? editor.getLastError() : differingPixels(live, turning[index]!), `${ms} ms`).toBe(0);
    }
    // Two turns of one in one turn of the other, whose steps are half as many.
    expect(new Set(turning.map((frame) => Buffer.from(frame).toString('hex'))).size).toBe(16);
  }, 600_000);
});
