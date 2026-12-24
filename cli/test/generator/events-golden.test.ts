/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/events-golden.test.ts
 * Purpose: Child events for C++ extensions need nothing from the generator: a
 *          class hears its elements through the hook every element has, and
 *          the screen's parent table the generator already emits. This pins
 *          the `events-project` fixture's generated code, which the C++ suite
 *          compiles and ticks with the widget's class
 *          (test/test_child_event_fixture.cpp) and the designer canvas runs.
 * Description: The fixture is generated as the goldens were (refresh-goldens.mjs,
 *              the fixed golden version) and compared byte for byte with
 *              `fixtures/events-project/expected/`; and the generated code is
 *              checked to name no event, so the events stay C++ only.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/events-project');
const expectedDir = join(fixtureDir, 'expected');

const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
const generated = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });

describe('child events: the events-project fixture', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((f) => f.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const f of generated.files) {
      expect(f.content, f.path).toBe(readFileSync(join(expectedDir, f.path), 'utf8'));
    }
  });

  it("gives the class the nested label as a member and puts it under its container in the parent table", () => {
    const base = generated.files.find((f) => f.path === 'wd_ticker_view.hpp')!.content;
    expect(base).toContain('u8g2gl_scroll_label* message = nullptr;');
    const screen = generated.files.find((f) => f.path === 'ui_screen_home.cpp')!.content;
    expect(screen).toContain('1,  // ui_obj_ticker_message');
    expect(screen).toContain('0,  // ui_obj_ticker_frame');
  });

  it('emits no event: child events are C++ only, with no attribute and no table', () => {
    for (const f of generated.files) {
      expect(f.content, f.path).not.toMatch(/SCROLL_CYCLE|on_child_event/);
    }
  });
});
