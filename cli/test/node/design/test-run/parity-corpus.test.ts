/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/parity-corpus.test.ts
 * Purpose: The parity corpus ([D-9]): for every fixture project and every
 *          screen, the firmware target's frames (the test-run harness) must
 *          equal the editor target's (the project editor Wasm) at every
 *          test-run time, pixel for pixel. The two targets share one runtime,
 *          so a difference is a framework bug in the generator, the editor
 *          registry, the bridge or the runtime, and is reported as one: this
 *          test is a finding when it fails, not a test to adjust.
 * Description: The editor side is driven as the designer's live canvas drives
 *              it: the project's scene applied, the screen selected, the
 *              subjects' declared values applied (the frame firmware draws
 *              at boot), then each time rendered in order from that one
 *              apply. The harness side boots fresh per screen. A fixture the
 *              generator refuses is listed with its refusal, and both builds
 *              must refuse it with that code: when the refusal goes, the test
 *              fails until the fixture's frames are compared.
 *
 *              Needs Emscripten 5.0.3. Without one every case is skipped with
 *              the same message as the other Emscripten tests, which CI's
 *              wasm-tests job treats as a failure.
 */

import { cpSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildEditorWasm } from '../../../../src/node/design/build/editor-wasm-build.js';
import { loadProject } from '../../../../src/node/load-project.js';
import { differingPixels } from '../../../../src/node/design/test-run/bug-report.js';
import { loadHarness } from '../../../../src/node/design/test-run/harness-runner.js';
import { TEST_RUN_TIMES } from '../../../../src/node/design/test-run/test-run-job.js';
import { buildTestRunHarness } from '../../../../src/node/design/test-run/test-run-build.js';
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
  console.warn('parity-corpus.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const CLI_ROOT = resolve(__dirname, '../../../..');

/** One corpus project, and what both builds must do with it. */
interface CorpusProject {
  readonly name: string;
  readonly dir: string;
  /** Absent: both build, and every frame must match. Present: both must refuse with this code. */
  readonly refusedWith?: string;
  /**
   * Pixels, as [x, y], that the first firmware frame of the project's first
   * screen must show lit and unlit. Two targets agreeing proves nothing about
   * what either drew, so a fixture added for one feature says where it is seen.
   */
  readonly expectPixels?: { readonly lit: readonly (readonly [number, number])[]; readonly unlit: readonly (readonly [number, number])[] };
}

// pixel
// Whether (x, y) is lit in a full-buffer frame in U8G2's vertical_top_lsb
// layout, as the 128-pixel-wide SSD1306 targets of the corpus draw it.
function pixel(frame: Uint8Array, width: number, x: number, y: number): boolean {
  return ((frame[Math.floor(y / 8) * width + x]! >> (y % 8)) & 1) === 1;
}

const CORPUS: readonly CorpusProject[] = [
  { name: 'departures', dir: DEPARTURES_PROJECT },
  // It declares a <focus_ring>, which builds (§12.2), so its frames are compared too.
  { name: 'valid-project', dir: join(CLI_ROOT, 'test', 'integration', 'fixtures', 'valid-project') },
  { name: 'emit-project', dir: join(CLI_ROOT, 'test', 'generator', 'fixtures', 'emit-project') },
  // Layout + C++ widgets (design_spec §6.5), each built with its own class on
  // both targets, handed its members and ready after init. Lit: each meter's
  // panel border, its right edge; unlit: inside a panel, clear of its value.
  {
    name: 'hybrid-project',
    dir: join(CLI_ROOT, 'test', 'generator', 'fixtures', 'hybrid-project'),
    expectPixels: {
      lit: [[59, 17], [123, 17], [59, 55]],
      unlit: [[39, 17], [103, 17], [39, 55]],
    },
  },
  // The worked layout + C++ widget: a status bar whose class, offline at
  // boot, hides the Wi-Fi icon and slides the title into its place. Lit: the
  // title's H where the icon was designed; unlit: the icon's top arc and
  // the top of the H where it was designed, at x = 10.
  {
    name: 'status bar',
    dir: join(CLI_ROOT, 'test', 'fixtures', 'status-bar-project'),
    expectPixels: { lit: [[0, 5], [4, 5]], unlit: [[1, 2], [10, 2]] },
  },
  // One widget of each kind exactly as New widget… writes it, C++ stubs
  // unedited: both targets build and run them as written.
  { name: 'new widgets', dir: join(CLI_ROOT, 'test', 'generator', 'fixtures', 'new-widget-project') },
  // Two screens, each with a focus ring whose first member is a button: on
  // activation it is focused and drawn inverted, on both targets (§12.2).
  { name: 'input_menu', dir: join(FRAMEWORK_ROOT, 'test', 'input_menu') },
  { name: 'generated_fixture', dir: join(FRAMEWORK_ROOT, 'test', 'generated_fixture') },
  // The departures widgets as first written, at schema 0.4, before their
  // manifests carried palette metadata: the validator still accepts 0.4.
  { name: 'widget probe', dir: join(__dirname, 'fixtures', 'widget-probe') },
  // A style's `border` outline (§10) on a container with a child over it, a
  // rounded label, a named style, xor, buttons with no border and their own, and
  // wider borders.
  // Each lit pixel is on one element's outline, away from its text; each unlit
  // one is a corner a radius rounds off.
  {
    name: 'style border',
    dir: join(__dirname, 'fixtures', 'style-border'),
    expectPixels: {
      lit: [
        [59, 15], [30, 29], // panel: right and bottom edges
        [123, 7], // rounded: right edge
        [123, 22], // styled (named style): right edge
        [59, 40], // xored: right edge, under xor
        [123, 39], // framed_button: the border it has by default
        [2, 55], [35, 55], [18, 50], // thick: three pixels in, on each side
        [2, 51], [3, 50], // thick: between the layers' corner arcs
        [41, 55], [60, 49], // thick_button: two pixels in
        [85, 53], [86, 53], [100, 53], // thick_bar: its border, then its fill
      ],
      unlit: [
        [64, 0], [64, 16], [0, 48], // rounded, styled and thick: their top-left corners
        [91, 39], // bare: no border
        [3, 55], // thick: inside its border
        [120, 53], // thick_bar: past its fill
      ],
    },
  },
  // Top-level elements past the display's right and bottom edges ([D-20],
  // design_spec [D-20]): a warning, not a refusal, and each draws its part on the
  // panel only. Lit: the on-panel sides of each outline, to the last column
  // and row; unlit: where a side off the panel would have been drawn inside.
  {
    name: 'off panel',
    dir: join(__dirname, 'fixtures', 'off-panel'),
    expectPixels: {
      lit: [
        [30, 54], [0, 60], [59, 60], // row: top, left and right sides
        [110, 0], [100, 6], [110, 11], // tab: top, left and bottom sides
        [120, 56], [127, 63], // corner: filled to the last column and row
      ],
      unlit: [[30, 63], [127, 6]], // row and tab inside: their far sides are off the panel
    },
  },
  // overflow (§11.3): three labels of `W`s wider than their
  // boxes. Each W's left stroke is at x = origin + 6k. Lit: the visible
  // label's past its box (x 40, 64), up to its container's last column, and
  // the top-level one's to the panel's. Unlit: the default label's next W
  // past its box, and the visible one's first W past its container.
  {
    name: 'overflow',
    dir: join(CLI_ROOT, 'test', 'generator', 'fixtures', 'overflow-project'),
    expectPixels: {
      lit: [[28, 12], [40, 27], [68, 27], [122, 52]],
      unlit: [[34, 12], [74, 27]],
    },
  },
  // Every class a label compiles to (§6.3): still, scrolling, wrapped, turned,
  // and turned and scrolling. The editor target has one class for them all.
  { name: 'label_classes', dir: join(FRAMEWORK_ROOT, 'test', 'label_classes') },
];

/** The editor API of wasm/u8g2gl_editor.mjs, as the corpus drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

// loadEditor
// The project editor Wasm through the same wrapper the snapshot test uses.
async function loadEditor(wasmDir: string): Promise<EditorApi> {
  const module = (await import(pathToFileURL(join(FRAMEWORK_ROOT, 'wasm', 'u8g2gl_editor.mjs')).href)) as {
    createEditor(dir: string): Promise<EditorApi>;
  };
  return module.createEditor(wasmDir);
}

// declaredValues
// The subjects' declared values as the designer's live pipeline applies them
// (designer/src/pipeline/live-pipeline.ts): numbers for int and time,
// booleans for bool, text otherwise, undeclared values left out.
function declaredValues(projectRoot: string): string {
  const values: Record<string, string | number | boolean> = {};
  for (const subject of loadProject(projectRoot).model.globals.subjects ?? []) {
    const value = subject.default;
    if (value === undefined) continue;
    if (subject.type === 'int' || subject.type === 'time') {
      const number = Number(value);
      if (Number.isFinite(number)) values[subject.name] = number;
    } else if (subject.type === 'bool') {
      values[subject.name] = value === 'true';
    } else {
      values[subject.name] = value;
    }
  }
  return JSON.stringify(values);
}

describe.skipIf(toolchain === undefined)('the parity corpus: firmware frames equal live frames (needs Emscripten)', () => {
  let cache: string;
  beforeAll(() => {
    cache = makeTempDir('parity-cache');
  });
  afterAll(removeTempDirs);

  for (const fixture of CORPUS) {
    it(`${fixture.name}: every screen, every time`, async () => {
      // --- Step 1: Both targets, from one copy of the project ---
      const project = join(makeTempDir('parity-project'), 'project');
      cpSync(fixture.dir, project, { recursive: true });
      const common = { projectRoot: project, cacheRoot: cache, frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host };
      const harnessBuild = await buildTestRunHarness(common);
      const editorBuild = await buildEditorWasm({ ...common, optimisation: 'O1' });

      // --- Step 2: A refused fixture: both refuse, for the recorded reason ---
      if (fixture.refusedWith !== undefined) {
        expect(harnessBuild.status).toBe('failed');
        expect(editorBuild.status).toBe('failed');
        expect(harnessBuild.diagnostics.map((d) => d.code)).toContain(fixture.refusedWith);
        expect(editorBuild.diagnostics).toEqual(harnessBuild.diagnostics);
        console.log(`${fixture.name}: refused by generate (${fixture.refusedWith}) in both targets; no frames to compare`);
        return;
      }
      expect(harnessBuild.status, JSON.stringify(harnessBuild.diagnostics)).not.toBe('failed');
      expect(editorBuild.status, JSON.stringify(editorBuild.diagnostics)).not.toBe('failed');
      if (harnessBuild.status === 'failed' || editorBuild.status === 'failed') return;

      // --- Step 3: Every screen, every time, pixel for pixel ---
      const harness = await loadHarness(harnessBuild.harnessDir);
      const scene = readFileSync(editorBuild.sceneFile, 'utf8');
      const values = declaredValues(project);
      expect(harness.screens.length).toBeGreaterThan(0);
      const mismatches: string[] = [];
      let compared = 0;
      for (const screen of harness.screens) {
        const firmware = await harness.run(screen, TEST_RUN_TIMES);
        const editor = await loadEditor(editorBuild.wasmDir);
        // The editor compiles in no project font or image: injected, as the designer does.
        await injectProjectAssets(editor._module, project);
        expect(editor.applyScene(scene), editor.getLastError()).toBe(true);
        expect(editor._module.ccall('selectScreen', 'number', ['string'], [screen]), editor.getLastError()).toBe(1);
        expect(editor.applySampleData(values), editor.getLastError()).toBe(true);
        // Then activated, as the device's boot activates it and the designer's
        // Run does: a screen's ring focuses its first member, which a button
        // draws inverted (§12.2), so without this a ringed screen differs.
        expect(editor._module.ccall('setPreview', 'number', ['number'], [1]), editor.getLastError()).toBe(1);
        TEST_RUN_TIMES.forEach((time, i) => {
          const live = editor.renderFrame(time);
          const fw = firmware.frames[i];
          if (live === null || fw === undefined) {
            mismatches.push(`${screen} @ ${time} ms: no frame (${editor.getLastError()})`);
            return;
          }
          const differ = differingPixels(live, fw);
          compared++;
          if (differ !== 0 || live.length !== fw.length) {
            mismatches.push(`${screen} @ ${time} ms: ${differ} px differ`);
          }
        });
      }
      // --- Step 4: What the fixture exists to show is really drawn ---
      if (fixture.expectPixels !== undefined) {
        const first = (await harness.run(harness.screens[0]!, TEST_RUN_TIMES)).frames[0];
        expect(first).toBeDefined();
        const at = ([x, y]: readonly [number, number]) => `(${x}, ${y})`;
        expect(fixture.expectPixels.lit.filter((p) => !pixel(first!, 128, p[0], p[1])).map(at), 'should be lit').toEqual([]);
        expect(fixture.expectPixels.unlit.filter((p) => pixel(first!, 128, p[0], p[1])).map(at), 'should be unlit').toEqual([]);
      }
      console.log(`${fixture.name}: ${harness.screens.length} screen(s), ${compared} frames compared, ${mismatches.length} differ`);
      expect(mismatches, 'a parity mismatch is a framework bug: diagnose and report it, do not adjust this test').toEqual([]);
    }, 300_000);
  }
});
