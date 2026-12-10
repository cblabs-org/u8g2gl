/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/widget-preview-parity.test.ts
 * Purpose: A widget's preview (ui_spec §7.2) is trusted only if
 *          it draws what the widget draws on a screen. For every project
 *          widget in the fixtures and every place a screen uses it — composites,
 *          nested ones, and children anchored with `right=`, `bottom=` and
 *          `#parent_*` — the preview at that usage's
 *          size and arguments must draw exactly the pixels of that instance's
 *          region on its screen, through the editor target the parity corpus
 *          uses (the project editor Wasm).
 * Description: Per project, one project editor Wasm is built and loaded, with
 *              the project's fonts and images injected as the designer does.
 *              The screen side applies the project's scene, selects the
 *              screen, applies the subjects' declared values, and hides
 *              (`setDesignHidden`, the designer's own view switch) every
 *              element that is neither the instance, inside it, nor an
 *              instance it sits inside, so nothing else on the screen reaches
 *              its region; the region is then cut out of the frame. The
 *              preview side applies `previewWidget()`'s scene at the usage's
 *              size, values and static children. Both render at every
 *              test-run time.
 *
 *              Collections take rows (ui_spec §7.2): for a project with a
 *              sample set, both sides apply the set's values, the screen side
 *              its rows for the whole screen and the preview side that
 *              usage's rows on the synthetic instance, both through the
 *              editor's fill path (`applyCollectionData`), exactly as the
 *              designer gives a usage frame the active set's rows. That puts
 *              the departures fixture's C++ collection widgets here, which
 *              draw nothing without rows: two blank frames would prove nothing.
 *
 *              Needs Emscripten 5.0.3, as the parity corpus does; without it
 *              every case is skipped with the same message.
 */

import { cpSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../../../src/core/assets/index.js';
import { placeScreen } from '../../../../src/core/generator/emit/screen-model.js';
import { PREVIEW_INSTANCE_NAME, previewWidget, widgetUsages } from '../../../../src/core/preview/index.js';
import { realiseScreens, type RealisedElement } from '../../../../src/core/realise/index.js';
import { createScreenPipeline, findOrientedDisplay } from '../../../../src/core/resolver/index.js';
import { buildEditorWasm } from '../../../../src/node/design/build/editor-wasm-build.js';
import { TEST_RUN_TIMES } from '../../../../src/node/design/test-run/test-run-job.js';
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
  console.warn('widget-preview-parity.test.ts: skipped, no Emscripten 5.0.3 (run `u8g2gl toolchain install` or put em++ on PATH)');
}

const CLI_ROOT = resolve(__dirname, '../../../..');

/** One fixture whose project widgets are compared. */
interface ParityProject {
  readonly name: string;
  readonly dir: string;
  /**
   * Subject values over the declared ones, on both sides. A binding written on
   * an instance in a screen belongs to that screen, not to the widget, and a
   * preview draws the widget: where one hides an instance at the declared
   * values, this shows it, so its pixels are compared rather than its absence.
   */
  readonly subjects?: Readonly<Record<string, string | number | boolean>>;
  /**
   * A sample set whose values and rows both sides draw with: the screen its
   * rows for the screen file, each usage its own (by the instance's name).
   */
  readonly samples?: string;
}

/** The fixtures whose project widgets are compared, and why each is here. */
const PROJECTS: readonly ParityProject[] = [
  // A composite nested in another, children anchored right, bottom and to #parent_*,
  // one widget used twice with different arguments.
  { name: 'widget preview', dir: join(CLI_ROOT, 'test', 'preview', 'fixtures', 'widget-preview') },
  // design_spec §6.4's status bar, a hidden-able panel, and bound positions in a slider.
  // The panel instance carries its own bind_flag_if_eq on show_panel.
  { name: 'generated_fixture', dir: join(FRAMEWORK_ROOT, 'test', 'generated_fixture'), subjects: { show_panel: true } },
  { name: 'valid-project', dir: join(CLI_ROOT, 'test', 'integration', 'fixtures', 'valid-project') },
  { name: 'emit-project', dir: join(CLI_ROOT, 'test', 'generator', 'fixtures', 'emit-project') },
  // Layout + C++ widgets (design_spec §6.5): the preview runs the class too.
  { name: 'hybrid-project', dir: join(CLI_ROOT, 'test', 'generator', 'fixtures', 'hybrid-project') },
  // C++ collection widgets, with static children (<column>), filled from a sample set's rows.
  {
    name: 'departures',
    dir: join(CLI_ROOT, 'test', 'fixtures', 'departures-project'),
    samples: join(__dirname, 'fixtures', 'departures-samples', 'worst-case.json'),
  },
];

/** A sample set's values and rows, as the designer reads them. */
interface SampleSet {
  readonly values: Readonly<Record<string, string | number | boolean>>;
  readonly rows: Readonly<Record<string, Readonly<Record<string, readonly unknown[]>>>>;
}

/** The editor API of wasm/u8g2gl_editor.mjs, as this test drives it. */
interface EditorApi {
  applyScene(json: string): boolean;
  applySampleData(json: string): boolean;
  applyCollectionData(json: string): boolean;
  renderFrame(ms: number): Uint8Array | null;
  getLastError(): string;
  _module: { ccall(name: string, returns: string, types: string[], args: unknown[]): number };
}

// loadEditor
// The project editor Wasm through the same wrapper the parity corpus uses.
async function loadEditor(wasmDir: string): Promise<EditorApi> {
  const module = (await import(pathToFileURL(join(FRAMEWORK_ROOT, 'wasm', 'u8g2gl_editor.mjs')).href)) as {
    createEditor(dir: string): Promise<EditorApi>;
  };
  return module.createEditor(wasmDir);
}

// pixel
// Whether (x, y) is lit in a frame of the given display width, in U8G2's
// vertical_top_lsb full-buffer layout. A page row is whole tiles wide, so a
// display whose width is not a multiple of 8 (a free frame's) has a wider row.
function pixel(frame: Uint8Array, width: number, x: number, y: number): boolean {
  const stride = Math.ceil(width / 8) * 8;
  return ((frame[Math.floor(y / 8) * stride + x]! >> (y % 8)) & 1) === 1;
}

// declaredValues
// The subjects' declared values, as the designer's live pipeline applies them.
function declaredValues(
  subjects: readonly { name: string; type: string; default?: string }[],
  over: Readonly<Record<string, string | number | boolean>> = {},
): string {
  const values: Record<string, string | number | boolean> = {};
  for (const subject of subjects) {
    if (subject.default === undefined) continue;
    if (subject.type === 'int' || subject.type === 'time') values[subject.name] = Number(subject.default);
    else if (subject.type === 'bool') values[subject.name] = subject.default === 'true';
    else values[subject.name] = subject.default;
  }
  return JSON.stringify({ ...values, ...over });
}

// othersThan
// Every scene element on the screen that is neither the instance, nor inside
// it, nor an instance it sits inside: what must be hidden so only the instance
// draws in its region.
//   elements — the screen's realised top-level elements
//   instance — the instance's realised element
function othersThan(elements: readonly RealisedElement[], instance: RealisedElement): string[] {
  const keep = new Set<string>();
  const subtree = (element: RealisedElement): void => {
    keep.add(element.identifier);
    element.children.forEach(subtree);
  };
  subtree(instance);
  for (const site of instance.element.instantiation) keep.add(site.identifier);
  const hidden: string[] = [];
  const walk = (list: readonly RealisedElement[]): void => {
    for (const element of list) {
      if (element.identifier !== '' && !keep.has(element.identifier)) hidden.push(element.identifier);
      walk(element.children);
    }
  };
  walk(elements);
  return hidden;
}

// findRealised
// The realised element with an identifier, anywhere in the tree.
function findRealised(elements: readonly RealisedElement[], identifier: string): RealisedElement | undefined {
  for (const element of elements) {
    if (element.identifier === identifier) return element;
    const inner = findRealised(element.children, identifier);
    if (inner !== undefined) return inner;
  }
  return undefined;
}

describe.skipIf(toolchain === undefined)('a widget preview draws what its instances draw (needs Emscripten)', () => {
  let cache: string;
  beforeAll(() => {
    cache = makeTempDir('preview-parity-cache');
  });
  afterAll(removeTempDirs);

  for (const fixture of PROJECTS) {
    it(`${fixture.name}: every usage of every project widget, every time`, async () => {
      // --- Step 1: The project, its editor Wasm and its scene ---
      const project = join(makeTempDir('preview-parity'), 'project');
      cpSync(fixture.dir, project, { recursive: true });
      const build = await buildEditorWasm({ projectRoot: project, cacheRoot: cache, frameworkRoot: FRAMEWORK_ROOT, toolchain: toolchain!, host, optimisation: 'O1' });
      expect(build.status, JSON.stringify(build.diagnostics)).not.toBe('failed');
      if (build.status === 'failed') return;
      const editor = await loadEditor(build.wasmDir);
      await injectProjectAssets(editor._module, project);
      const screenScene = readFileSync(build.sceneFile, 'utf8');

      // --- Step 2: The model, its pipeline and placements, as the designer builds them ---
      const loaded = loadProject(project);
      const model = loaded.model;
      const target = model.project.targets[0];
      const display = findOrientedDisplay(target, model.catalogue);
      const pipeline = createScreenPipeline({ globals: model.globals, screens: model.screens, manifests: model.manifests, ...(display ? { display } : {}) });
      const realisation = realiseScreens({ globals: model.globals, manifests: model.manifests, expansion: pipeline.expansion });
      const assets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
      const set = fixture.samples === undefined ? undefined : (JSON.parse(readFileSync(fixture.samples, 'utf8')) as SampleSet);
      const values = declaredValues(model.globals.subjects ?? [], { ...fixture.subjects, ...set?.values });
      const widgets = model.manifests.tags.filter((tag) => model.manifests.get(tag)?.origin === 'project');
      // rowsOf
      // A screen element's rows in the set, keyed by its manifest's one <data>, as the designer applies them.
      const rowsOf = (file: string | undefined, element: string, tag: string): Record<string, readonly unknown[]> | undefined => {
        const rows = file === undefined ? undefined : set?.rows[file]?.[element];
        const data = model.manifests.get(tag)?.api.data?.[0]?.name;
        return rows === undefined || data === undefined ? undefined : { [data]: rows };
      };
      let filled = 0;

      // --- Step 3: Every usage: the screen's region against the preview ---
      const mismatches: string[] = [];
      let compared = 0;
      let litTotal = 0;
      for (const widget of widgets) {
        for (const usage of widgetUsages(pipeline, model.manifests, widget)) {
          const label = `${widget} at ${usage.screen} › ${usage.chain.join(' › ')}`;
          if (usage.width === undefined || usage.height === undefined) {
            mismatches.push(`${label}: no resolved size`);
            continue;
          }
          const index = model.screens.findIndex((screen) => screen.name === usage.screen);
          const realised = realisation.screens[index]!;
          const instance = findRealised(realised.elements, usage.identifier)!;
          const placement = placeScreen(realised, pipeline.resolution.screens[index]!, model.manifests).placements.get(instance);
          const left = placement?.absolute.geometry.x?.value ?? 0;
          const top = placement?.absolute.geometry.y?.value ?? 0;

          const preview = previewWidget({
            model,
            widget,
            frame: { width: usage.width, height: usage.height },
            values: usage.values,
            staticChildren: usage.staticChildren,
            target,
            assets,
          });
          expect(preview.scene, `${label}: ${JSON.stringify(preview.diagnostics)}`).toBeDefined();
          const previewScene = JSON.stringify(preview.scene);
          const hidden = JSON.stringify(othersThan(realised.elements, instance));
          // The screen's rows for every collection on it; the preview's for this instance alone.
          const screenFile = model.screens[index]?.loc?.file;
          const screenRows: Record<string, Record<string, readonly unknown[]>> = {};
          for (const element of realised.elements) {
            const rows = rowsOf(screenFile, element.identifier, element.element.node.tag);
            if (rows !== undefined) screenRows[element.identifier] = rows;
          }
          const ownRows = usage.chain.length === 1 ? rowsOf(screenFile, usage.chain[0]!, widget) : undefined;
          if (ownRows !== undefined) filled++;

          for (const time of TEST_RUN_TIMES) {
            // The screen, with nothing but the instance drawn.
            expect(editor.applyScene(screenScene), editor.getLastError()).toBe(true);
            expect(editor._module.ccall('selectScreen', 'number', ['string'], [usage.screen]), editor.getLastError()).toBe(1);
            expect(editor.applySampleData(values), editor.getLastError()).toBe(true);
            if (Object.keys(screenRows).length > 0) expect(editor.applyCollectionData(JSON.stringify(screenRows)), editor.getLastError()).toBe(true);
            expect(editor._module.ccall('setDesignHidden', 'number', ['string'], [hidden]), editor.getLastError()).toBe(1);
            const screenFrame = editor.renderFrame(time);
            const screenWidth = display?.width ?? 0;
            const region = screenFrame === null ? undefined : Uint8Array.from(screenFrame);

            // The preview, at the usage's size and arguments, with the usage's rows on the synthetic instance.
            expect(editor.applyScene(previewScene), editor.getLastError()).toBe(true);
            expect(editor.applySampleData(values), editor.getLastError()).toBe(true);
            if (ownRows !== undefined) expect(editor.applyCollectionData(JSON.stringify({ [PREVIEW_INSTANCE_NAME]: ownRows })), editor.getLastError()).toBe(true);
            const previewFrame = editor.renderFrame(time);
            if (region === undefined || previewFrame === null) {
              mismatches.push(`${label} @ ${time} ms: no frame (${editor.getLastError()})`);
              continue;
            }
            let differ = 0;
            let lit = 0;
            for (let y = 0; y < usage.height; y++) {
              for (let x = 0; x < usage.width; x++) {
                const onScreen = pixel(region, screenWidth, left + x, top + y);
                if (onScreen) lit++;
                if (onScreen !== pixel(previewFrame, usage.width, x, y)) differ++;
              }
            }
            compared++;
            litTotal += lit;
            if (differ !== 0) mismatches.push(`${label} @ ${time} ms: ${differ} px differ (${lit} lit on screen)`);
          }
        }
      }
      console.log(`${fixture.name}: ${widgets.length} project widget(s), ${compared} frames compared, ${filled} usage(s) with rows, ${litTotal} lit px, ${mismatches.length} differ`);
      expect(compared).toBeGreaterThan(0);
      // A project with a set fills every collection usage it names.
      if (set !== undefined) expect(filled).toBeGreaterThan(0);
      // Equal blank frames prove nothing: something must really be drawn.
      expect(litTotal).toBeGreaterThan(0);
      expect(mismatches).toEqual([]);
    }, 600_000);
  }
});
