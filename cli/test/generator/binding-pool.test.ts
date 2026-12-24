/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/binding-pool.test.ts
 * Purpose: Pins the generated binding pool (§16): `ui.cpp` declares a pool sized
 *          from the document and hands it to the runtime as `ui_init()`'s first
 *          step, which is what lets a project build with no flag on any
 *          toolchain. The goldens hold the exact bytes; this says what about
 *          those bytes matters, for a project with bindings and one without,
 *          so a refreshed golden that dropped the call would still fail here.
 * Description: Generates two committed fixtures through the core API, as the
 *              goldens are made: `emit-project` (six bindings) and
 *              `valign-project` (none). Reads `ui.cpp` and
 *              `u8g2gl_generated_config.h` from the result.
 */

import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The goldens' fixed version (emit-golden.test.ts). */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

// generateFixture
// One fixture's emitted files by path, generated as the goldens are.
//   name — a directory under test/generator/fixtures/
async function generateFixture(name: string): Promise<Map<string, string>> {
  const loaded = loadProject(resolve(__dirname, 'fixtures', name));
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  const result = generate({ ...loaded.model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
  expect(result.errors).toBe(0);
  return new Map(result.files.map((file) => [file.path, file.content]));
}

const SET_POOL_CALL =
  'u8g2gl_set_binding_pool(ui_binding_pool, U8G2GL_MAX_TOTAL_BINDINGS, U8G2GL_MAX_BINDINGS_PER_OBJ);';

const withBindings = await generateFixture('emit-project');
const withoutBindings = await generateFixture('valign-project');

describe('the generated binding pool (§16)', () => {
  it('sizes the pool from the counted total, spelled once in the generated config', () => {
    // The pool's extent is the macro, not a second copy of the number, so the
    // header and the pool cannot disagree.
    expect(withBindings.get('u8g2gl_generated_config.h')).toMatch(/^#define U8G2GL_MAX_TOTAL_BINDINGS 6$/m);
    expect(withBindings.get('ui.cpp')).toContain('static u8g2gl_binding_slot ui_binding_pool[U8G2GL_MAX_TOTAL_BINDINGS];');
  });

  it('hands the pool over as the first thing ui_init() does', () => {
    const unit = withBindings.get('ui.cpp') ?? '';
    const body = unit.slice(unit.indexOf('void ui_init() {'));
    const call = body.indexOf(SET_POOL_CALL);
    expect(call).toBeGreaterThan(-1);
    // Before the subjects, the styles and every screen: nothing binds first.
    expect(call).toBeLessThan(body.indexOf('ui_subjects_init();'));
    expect(call).toBeLessThan(body.indexOf('ui_styles_init();'));
    expect(call).toBeLessThan(body.indexOf('ui_screen_home_init();'));
  });

  it("refuses at compile time a cap the runtime's uint8_t parameter cannot carry", () => {
    expect(withBindings.get('ui.cpp')).toContain('static_assert(U8G2GL_MAX_BINDINGS_PER_OBJ <= 255,');
  });

  it('declares no pool and makes no call for a document with no bindings', () => {
    // Its config still floors U8G2GL_MAX_TOTAL_BINDINGS at 1, for the editor
    // build that sizes a pool by it; ui.cpp declares nothing and the runtime has
    // no pool of its own, so no slot is reserved.
    expect(withoutBindings.get('u8g2gl_generated_config.h')).toMatch(/^#define U8G2GL_MAX_TOTAL_BINDINGS 1$/m);
    const unit = withoutBindings.get('ui.cpp') ?? '';
    expect(unit).not.toContain('u8g2gl_binding_slot');
    expect(unit).not.toContain('u8g2gl_set_binding_pool');
    // The comment tells an application that binds by hand what to do instead.
    expect(unit).toContain('U8G2GL_SET_BINDING_POOL()');
    expect(unit).toContain('    // None: the document makes no binding.');
  });
});
