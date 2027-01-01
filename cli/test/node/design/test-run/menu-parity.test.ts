/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/menu-parity.test.ts
 * Purpose: The two halves of Run agree on the icon menu and the page dots
 *          ([D-9], §6.3): icons from images and from a font, at rest and while
 *          they slide, are the same on the canvas as in the firmware, pixel
 *          for pixel.
 * Description: The generator's `menu-project` fixture. A set moves the bound
 *              menus, which slide there. Needs Emscripten; skipped without, with the other
 *              Emscripten tests' message.
 */

import { cpSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { declaredValues } from '../../../../src/core/canvas/screen-scene.js';
import { INPUT_EVENTS } from '../../../../src/core/schema/input-model.js';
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
  console.warn('menu-parity.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const FIXTURE = resolve(__dirname, '../../../generator/fixtures/menu-project');
const SCREENS = ['images', 'glyphs'];

/** The sets: each place the bound menus can be moved to. */
const SETS: Readonly<Record<string, Readonly<Record<string, SampleScalar>>>> = {
  second: { page: 1, mode: 'high' },
  last: { page: 3, mode: 'off' },
  nowhere: { page: 9, mode: 'low' },
};

/** A knob turned forward, back and back again past the first, then let run: the frames a slide of 150 ms draws. */
const EVERY_MS = 24;
const TURNS = [
  INPUT_EVENTS.encoder_cw,
  ...Array<number>(7).fill(0),
  INPUT_EVENTS.encoder_ccw,
  0,
  0,
  INPUT_EVENTS.encoder_ccw,
  ...Array<number>(8).fill(0),
];

/** The editor API of wasm/u8g2gl_editor.mjs, as this test drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

describe.skipIf(toolchain === undefined)('the icon menu and the page dots on the canvas and in the firmware (needs Emscripten)', () => {
  afterAll(removeTempDirs);

  it('every place is drawn the same by both, and so is every step on the way', async () => {
    // --- Step 1: Both targets ---
    const project = join(makeTempDir('menu-parity'), 'project');
    cpSync(FIXTURE, project, { recursive: true });
    const { model } = loadProject(project);
    const names = Object.keys(SETS);
    const common = { projectRoot: project, cacheRoot: makeTempDir('menu-parity-cache'), frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host };
    const [harnessBuild, editorBuild] = [
      await buildTestRunHarness({ ...common, sets: names.map((name) => ({ name, values: SETS[name]!, rows: {} })) }),
      await buildEditorWasm({ ...common, optimisation: 'O1' }),
    ];
    if (harnessBuild.status === 'failed' || editorBuild.status === 'failed') {
      throw new Error(JSON.stringify([harnessBuild.diagnostics, editorBuild.diagnostics]));
    }
    const harness = await loadHarness(harnessBuild.harnessDir);

    // --- Step 2: One canvas, shown each set on each screen, step by step ---
    const { createEditor } = (await import(pathToFileURL(join(FRAMEWORK_ROOT, 'wasm', 'u8g2gl_editor.mjs')).href)) as {
      createEditor(dir: string): Promise<EditorApi>;
    };
    const editor = await createEditor(editorBuild.wasmDir);
    await injectProjectAssets(editor._module, project);
    expect(editor.applyScene(readFileSync(editorBuild.sceneFile, 'utf8')), editor.getLastError()).toBe(true);
    const start = (screen: string, values: Readonly<Record<string, SampleScalar>>): void => {
      expect(editor.applyScene(readFileSync(editorBuild.sceneFile, 'utf8')), editor.getLastError()).toBe(true);
      expect(editor._module.ccall('selectScreen', 'number', ['string'], [screen]), editor.getLastError()).toBe(1);
      const sample = sampleValuesJson(declaredValues(model.globals), { values, rows: new Map() }, sampleShapeOf(model).subjects);
      expect(editor.applySampleData(sample), editor.getLastError()).toBe(true);
      // As the device's boot activates it: the menu, alone in its ring, is being chosen from.
      expect(editor._module.ccall('setPreview', 'number', ['number'], [1]), editor.getLastError()).toBe(1);
    };
    const same = (firmware: Uint8Array, ms: number, what: string): void => {
      const live = editor.renderFrame(ms);
      expect(live === null ? editor.getLastError() : differingPixels(live, firmware), what).toBe(0);
    };
    for (const screen of SCREENS) {
      for (const name of names) {
        start(screen, SETS[name]!);
        same((await harness.run(screen, [0], name)).frames[0]!, 0, `${screen}, ${name}`);
      }
    }

    // --- Step 3: Every frame of the slides a knob starts, of which most differ ---
    const { frames } = await harness.runEvents('images', TURNS, EVERY_MS);
    start('images', {});
    same(frames[0]!, 0, 'before the first turn');
    for (const [index, event] of TURNS.entries()) {
      if (event !== 0) expect(editor._module.ccall('dispatchEvent', 'number', ['number'], [event]), editor.getLastError()).toBe(1);
      same(frames[index + 1]!, (index + 1) * EVERY_MS, `frame ${index + 1} of the turns`);
    }
    expect(new Set(frames.map((frame) => Buffer.from(frame).toString('hex'))).size).toBeGreaterThan(12);
  }, 600_000);
});
