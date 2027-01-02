/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/test-run/screen-table.test.ts
 * Purpose: What the test-run build decides without a compiler: the screen
 *          table it adds to the firmware code, read from the scene generated
 *          beside it, and the cache keys and flags it shares with the editor
 *          Wasm build, so the harness reuses the editor's U8G2 and runtime
 *          objects and links neither the bridge nor the scene parser.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { frameworkBuildSetup } from '../../../../src/node/design/build/compile-units.js';
import { readFrameworkSources } from '../../../../src/node/design/build/framework-sources.js';
import { prepareBuild } from '../../../../src/node/design/build/prepare-build.js';
import { readSceneLayout, screenTableUnit } from '../../../../src/node/design/test-run/screen-table.js';
import type { SelectedToolchain } from '../../../../src/node/toolchain/detect-toolchain.js';
import { DEPARTURES_PROJECT, FRAMEWORK_ROOT } from '../build/departures-project.js';
import { makeTempDir, removeTempDirs } from '../temp-project.js';

/** A toolchain that is never run: only its version reaches a key. */
const TOOLCHAIN: SelectedToolchain = { source: 'path', version: '5.0.3', emxx: '/em/em++', emcc: '/em/emcc', env: {} };

describe('the screen table', () => {
  it('reads the screens, in document order, and the display from a scene', () => {
    const scene = readFileSync(join(FRAMEWORK_ROOT, 'test', 'generated_fixture', 'generated_editor', 'ui_scene.json'), 'utf8');
    expect(readSceneLayout(scene)).toMatchObject({ display: { width: 128, height: 64 }, screens: ['bounds', 'gauges', 'home'], callbacks: [] });
  });

  it('refuses text that is not a sized scene', () => {
    expect(readSceneLayout('not json')).toBeUndefined();
    expect(readSceneLayout('{"screens": []}')).toBeUndefined();
    expect(readSceneLayout('{"display": {"width": 128, "height": 64}, "screens": [{}]}')).toBeUndefined();
  });

  it('names each screen by the generated descriptor and records the panel', () => {
    const unit = screenTableUnit({ display: { width: 256, height: 64 }, screens: ['home', 'settings'], callbacks: [], screenCallbacks: [], objects: [] });
    expect(unit).toContain('#include "ui.hpp"');
    expect(unit).toContain('#include "harness.h"');
    expect(unit).toContain('    {"home", &ui_screen_home},\n    {"settings", &ui_screen_settings},');
    expect(unit).toContain('const uint8_t u8g2gl_harness_screen_count = 2;');
    expect(unit).toContain('const int32_t u8g2gl_harness_display_width = 256;');
    expect(unit).toContain('const int32_t u8g2gl_harness_display_height = 64;');
  });

  it('is deterministic, so the table\'s object is reused until a screen or the display changes', () => {
    const layout = { display: { width: 128, height: 64 }, screens: ['a', 'b'], callbacks: [], screenCallbacks: [], objects: [] };
    expect(screenTableUnit(layout)).toBe(screenTableUnit({ ...layout, screens: [...layout.screens] }));
    expect(screenTableUnit(layout)).not.toBe(screenTableUnit({ ...layout, screens: ['b', 'a'] }));
  });

  it('still links for a project with no screens: one null row the count excludes', () => {
    const unit = screenTableUnit({ display: { width: 128, height: 64 }, screens: [], callbacks: [], screenCallbacks: [], objects: [] });
    expect(unit).toContain('    {nullptr, nullptr},');
    expect(unit).toContain('u8g2gl_harness_screen_count = 0;');
  });
});

describe('the caches and flags the harness shares with the editor Wasm', () => {
  afterAll(removeTempDirs);

  it('keeps the bridge apart from the runtime, and the harness beside it, at one configuration key', async () => {
    const cache = makeTempDir('test-run-keys');
    const prepared = await prepareBuild(DEPARTURES_PROJECT, cache);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    const setup = frameworkBuildSetup(readFrameworkSources(FRAMEWORK_ROOT), TOOLCHAIN, cache, join(prepared.generatedDir, 'u8g2gl_generated_config.h'));
    const key = (dir: string): string => dir.slice(dir.lastIndexOf('/') + 1);
    expect(setup.runtimeDir).toBe(join(cache, 'runtime', key(setup.runtimeDir)));
    expect(setup.editorHostDir).toBe(join(cache, 'editor-host', key(setup.runtimeDir)));
    expect(setup.harnessDir).toBe(join(cache, 'harness', key(setup.runtimeDir)));
    expect(key(setup.runtimeDir)).toMatch(/^\d+\.\d+\.\d+-em5\.0\.3-[0-9a-f]{16}-[0-9a-f]{16}$/);
    expect(readFileSync(join(setup.runtimeDir, 'u8g2gl_generated_config.h'), 'utf8')).toBe(
      readFileSync(join(prepared.generatedDir, 'u8g2gl_generated_config.h'), 'utf8'),
    );
  });

  it('compiles the test run without U8G2GL_EDITOR, its runtime too, and every unit of the editor Wasm with it', async () => {
    const cache = makeTempDir('test-run-flags');
    const prepared = await prepareBuild(DEPARTURES_PROJECT, cache);
    if (!prepared.ok) throw new Error('departures did not prepare');
    const setup = frameworkBuildSetup(readFrameworkSources(FRAMEWORK_ROOT), TOOLCHAIN, cache, join(prepared.generatedDir, 'u8g2gl_generated_config.h'));
    expect(setup.runtimeFlags).toContain('-DU8G2GL_EDITOR');
    expect(setup.projectFlags(true)).toContain('-DU8G2GL_EDITOR');
    const firmware = setup.projectFlags(false);
    expect(firmware).not.toContain('-DU8G2GL_EDITOR');
    // Otherwise identical to an editor unit's: same optimisation, warnings and includes.
    const asFirmware = (flags: readonly string[]): string[] => flags.map((flag) => (flag === '-DU8G2GL_EDITOR' ? '-DU8G2GL_HOST_TEST' : flag));
    expect(firmware).toEqual(asFirmware(setup.projectFlags(true)));
    // A label's class has another layout in the editor build (§6.3), so the
    // firmware units never link with its runtime objects.
    expect(setup.firmwareRuntimeFlags).toEqual(asFirmware(setup.runtimeFlags));
    expect(setup.firmwareRuntimeDir).not.toBe(setup.runtimeDir);
    // No include directory of the project's, generated or widget (A-1 WO3): the
    // two include each other by relative paths, as a sketch must.
    const includes = firmware.flatMap((flag, index) => (flag === '-I' ? [firmware[index + 1] ?? ''] : []));
    expect(includes.some((dir) => dir.startsWith(prepared.dir) || dir.startsWith(DEPARTURES_PROJECT))).toBe(false);
  });

  it('a different configuration gets its own runtime, editor-host and harness caches', async () => {
    const cache = makeTempDir('test-run-config');
    const prepared = await prepareBuild(DEPARTURES_PROJECT, cache);
    if (!prepared.ok) throw new Error('departures did not prepare');
    const framework = readFrameworkSources(FRAMEWORK_ROOT);
    const departures = frameworkBuildSetup(framework, TOOLCHAIN, cache, join(prepared.generatedDir, 'u8g2gl_generated_config.h'));
    const fixture = frameworkBuildSetup(
      framework,
      TOOLCHAIN,
      cache,
      join(FRAMEWORK_ROOT, 'test', 'generated_fixture', 'generated', 'u8g2gl_generated_config.h'),
    );
    expect(fixture.u8g2Dir).toBe(departures.u8g2Dir);
    expect(fixture.runtimeDir).not.toBe(departures.runtimeDir);
    expect(fixture.harnessDir).not.toBe(departures.harnessDir);
  });
  it("reads a scene's callbacks once each, in first use, and each screen's object names (§12)", () => {
    const scene = JSON.stringify({
      display: { width: 128, height: 64 },
      screens: [
        {
          name: 'a',
          on_open: 'note',
          on_close: 'note',
          elements: [
            { name: 'go', realisation: 'object', object: 0, events: [{ trigger: 'press', action: 'callback', callback: 'on_go' }] },
            { name: 'line', realisation: 'draw_calls' },
            { name: 'sw', realisation: 'object', object: 1, events: [{ trigger: 'value_changed', action: 'callback', callback: 'on_go' }] },
          ],
        },
        { name: 'b', elements: [{ name: 'back', realisation: 'object', object: 0, events: [{ trigger: 'press', action: 'screen_back' }, { trigger: 'long_press', action: 'callback', callback: 'on_hold' }] }] },
      ],
    });
    expect(readSceneLayout(scene)).toEqual({
      display: { width: 128, height: 64 },
      screens: ['a', 'b'],
      callbacks: ['on_go', 'on_hold'],
      screenCallbacks: ['note'],
      objects: [['go', 'sw'], ['back']],
    });
  });

  it('defines each callback, recording itself with the harness in place of the application', () => {
    const unit = screenTableUnit({ display: { width: 128, height: 64 }, screens: ['a'], callbacks: ['on_go'], screenCallbacks: [], objects: [] });
    expect(unit).toContain('void on_go(u8g2gl_obj& target, u8g2gl_trigger_t trigger) {');
    expect(unit).toContain('    u8g2gl_harness_record_callback("on_go", target, trigger);');
  });

  it("defines each screen's own function the same way", () => {
    const unit = screenTableUnit({ display: { width: 128, height: 64 }, screens: ['a'], callbacks: [], screenCallbacks: ['note'], objects: [] });
    expect(unit).toContain('void note(u8g2gl_screen& screen) {\n    u8g2gl_harness_record_screen_callback("note", screen);\n}');
  });
});
