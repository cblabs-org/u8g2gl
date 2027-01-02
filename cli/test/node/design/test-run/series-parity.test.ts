/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/series-parity.test.ts
 * Purpose: The two halves of Run agree on a series ([D-9], §8.1): with a sample
 *          set's readings empty, part full, full and with gaps, for a signed
 *          and an unsigned type, the firmware target's frame (filled through
 *          `ui_set_<name>()`) equals the editor target's (filled through
 *          `applySampleData`), pixel for pixel, and each draws its readings.
 * Description: The generator's `series-project` fixture: a widget draws one dot
 *              for each reading. The canvas shows the sets one after another,
 *              as a designer switching between them does, and with no set last,
 *              which must leave nothing of the sets before. Needs Emscripten;
 *              skipped without, with the other Emscripten tests' message.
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
  console.warn('series-parity.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const FIXTURE = resolve(__dirname, '../../../generator/fixtures/series-project');
const SCREEN = 'home';
const WIDTH = 128;

/** The sets: `outside` holds 32 int16 readings, `spectrum` 8 uint8 ones, `spare` 2 int32 ones. */
const SETS: Readonly<Record<string, Readonly<Record<string, SampleReadings>>>> = {
  full: {
    outside: Array.from({ length: 32 }, (_, i) => i * 10),
    spectrum: [0, 36, 72, 109, 145, 182, 218, 255],
    spare: [2147483647, -2147483647],
  },
  part: { outside: [310, 0, 155], spectrum: [255] },
  gaps: { outside: [null, 100, null, null, 200], spare: [null, 1] },
  empty: { outside: [], spectrum: [], spare: [] },
};

/** The editor API of wasm/u8g2gl_editor.mjs, as this test drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

// litColumns
// The columns with a lit pixel in the top 32 rows, between two columns: the
// readings drawn (U8G2's vertical_top_lsb layout).
function litColumns(frame: Uint8Array, from: number, to: number): number[] {
  const columns = Array.from({ length: to - from }, (_, i) => i);
  return columns.filter((i) => [0, 1, 2, 3].some((page) => frame[page * WIDTH + from + i] !== 0));
}

describe.skipIf(toolchain === undefined)('a series on the canvas and in the firmware (needs Emscripten)', () => {
  afterAll(removeTempDirs);

  it('every set is drawn the same by both, and switching sets leaves nothing behind', async () => {
    // --- Step 1: Both targets ---
    const project = join(makeTempDir('series-parity'), 'project');
    cpSync(FIXTURE, project, { recursive: true });
    const { model } = loadProject(project);
    const names = Object.keys(SETS);
    const common = { projectRoot: project, cacheRoot: makeTempDir('series-parity-cache'), frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host };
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

    // --- Step 3: Each drew its readings: two blank frames agree too ---
    const columns = (name: string | undefined): number[][] => [litColumns(frames.get(name)!, 0, 64), litColumns(frames.get(name)!, 64, 128)];
    expect(columns('full')).toEqual([Array.from({ length: 32 }, (_, i) => i), [0, 1, 2, 3, 4, 5, 6, 7]]);
    expect(columns('part')).toEqual([[0, 1, 2], [0]]);
    expect(columns('gaps')).toEqual([[1, 4], []]);
    expect(columns('empty')).toEqual([[], []]);
    expect(columns(undefined)).toEqual([[], []]);
  }, 600_000);
});
