/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/valign-golden.test.ts
 * Purpose: A label's `valign`, from the XML to the generated C++: each value
 *          becomes its enumerator, an unknown value is an error at the
 *          attribute, an element that is not a label does not take it, and the
 *          generator emits set_valign() only where it is written, which is what
 *          keeps every other firmware golden byte-identical.
 * Description: The `valign-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared byte
 *              for byte with `fixtures/valign-project/expected/`. The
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

const fixtureDir = resolve(__dirname, 'fixtures/valign-project');
const expectedDir = join(fixtureDir, 'expected');
const SCREEN = 'screens/screen_valign.xml';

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

describe("valign: a label's vertical alignment and the generated code", () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((file) => file.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const file of generated.files) {
      expect(file.content, file.path).toBe(readFileSync(join(expectedDir, file.path), 'utf8'));
    }
  });

  it('emits set_valign() where it is written, each value its enumerator, and never for a label without it', () => {
    const unit = generated.files.find((file) => file.path === 'ui_screen_valign.cpp')?.content ?? '';
    expect(unit.split('\n').filter((line) => line.includes('set_valign')).map((line) => line.trim())).toEqual([
      'ui_obj_top.set_valign(U8G2GL_VALIGN_TOP);',
      'ui_obj_middle.set_valign(U8G2GL_VALIGN_CENTER);',
      'ui_obj_bottom.set_valign(U8G2GL_VALIGN_BOTTOM);',
      'ui_obj_marquee.set_valign(U8G2GL_VALIGN_BOTTOM);',
    ]);
  });

  it('an unknown value is an error at the attribute', async () => {
    const at = screenText.indexOf('valign="top"');
    const result = await generateWith(`${screenText.slice(0, at)}valign="middle"${screenText.slice(at + 'valign="top"'.length)}`);
    const found = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_ENUM_VALUE);
    expect(found.map((d) => [d.severity, d.file, d.line, d.offendingText])).toEqual([['error', SCREEN, 6, 'middle']]);
    expect(found[0]?.message).toContain('Expected one of: top, center, bottom');
    expect(result.files).toEqual([]);
  });

  it('is a label attribute: an element that is not a label does not take it', async () => {
    const result = await generateWith(
      screenText.replace('<view>', '<view>\n        <u8g2gl_obj name="holder" x="0" y="0" width="4" height="4" valign="top" />'),
    );
    expect(result.diagnostics.map((d) => [d.code, d.offendingText])).toContainEqual([DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, 'valign']);
  });
});
