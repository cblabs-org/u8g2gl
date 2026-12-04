/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/overflow-golden.test.ts
 * Purpose: The `overflow` attribute (design_spec §11.3, DB1-GAPS Q3a), from the
 *          XML to the generated C++: every element with a box takes it, an
 *          unknown value is an error at the attribute, an element without one
 *          (a drawing element) does not take it, and the generator emits
 *          set_overflow() only where it is written, which is what keeps every
 *          other golden byte-identical.
 * Description: The `overflow-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared byte
 *              for byte with `fixtures/overflow-project/expected/`. The
 *              validator cases edit the fixture's screen text in memory.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/overflow-project');
const expectedDir = join(fixtureDir, 'expected');
const SCREEN = 'screens/screen_overflow.xml';

// generateWith
// The fixture generated, with its screen's text replaced when one is given.
async function generateWith(screenText?: string): Promise<ReturnType<typeof generate>> {
  const loaded = loadProject(fixtureDir);
  const model =
    screenText === undefined ? loaded.model : { ...loaded.model, screens: [parseScreenFile(screenText, SCREEN).value!] };
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  return generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

const screenText = readFileSync(join(fixtureDir, SCREEN), 'utf8');
const generated = await generateWith();

describe('overflow: the attribute and the generated code (§11.3)', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((file) => file.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const file of generated.files) {
      expect(file.content, file.path).toBe(readFileSync(join(expectedDir, file.path), 'utf8'));
    }
  });

  it('emits set_overflow() for the visible elements only, never for the default', () => {
    const unit = generated.files.find((file) => file.path === 'ui_screen_overflow.cpp')?.content ?? '';
    expect(unit.split('\n').filter((line) => line.includes('set_overflow')).map((line) => line.trim())).toEqual([
      'ui_obj_spilling.set_overflow(U8G2GL_OVERFLOW_VISIBLE);',
      'ui_obj_loose.set_overflow(U8G2GL_OVERFLOW_VISIBLE);',
    ]);
  });

  it('an unknown value is an error at the attribute', async () => {
    // The last element's, `loose`'s, value made unknown.
    const at = screenText.lastIndexOf('overflow="visible"');
    const result = await generateWith(`${screenText.slice(0, at)}overflow="spill"${screenText.slice(at + 'overflow="visible"'.length)}`);
    const found = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_ENUM_VALUE);
    expect(found.map((d) => [d.severity, d.file, d.line, d.offendingText])).toEqual([['error', SCREEN, 16, 'spill']]);
    expect(found[0]?.message).toContain('Expected one of: clip, visible');
    expect(result.files).toEqual([]);
  });

  it('a drawing element has no box of its own to overflow, so it does not take the attribute', async () => {
    const result = await generateWith(screenText.replace('<view>', '<view>\n        <u8g2gl_box name="dot" x="0" y="0" width="4" height="4" overflow="visible" />'));
    expect(result.diagnostics.map((d) => [d.code, d.offendingText])).toContainEqual([DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, 'overflow']);
  });
});
