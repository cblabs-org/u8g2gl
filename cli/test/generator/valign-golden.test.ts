/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/valign-golden.test.ts
 * Purpose: A label's `valign`, from the XML to the generated C++: each value
 *          becomes its enumerator, an unknown value is an error at the
 *          attribute, and the generator emits set_valign() only where it is
 *          written, which is what keeps every other firmware golden
 *          byte-identical. `valign` is a style property, as `align` is (§10):
 *          a `<style>` sets it, a label's own value beats its style's,
 *          `style_valign` overrides it inline, and every element takes it,
 *          although only the label draws by it.
 * Description: The `valign-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared byte
 *              for byte with `fixtures/valign-project/expected/`. The
 *              validator cases edit the fixture's screen and globals text in
 *              memory.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { parseGlobalsFile, parseScreenFile } from '../../src/core/parser/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/valign-project');
const expectedDir = join(fixtureDir, 'expected');
const SCREEN = 'screens/screen_valign.xml';

// generateWith
// The fixture generated, with its screen's or its globals' text replaced when
// one is given.
async function generateWith(screenText?: string, globalsText?: string): Promise<ReturnType<typeof generate>> {
  const loaded = loadProject(fixtureDir);
  let model = loaded.model;
  if (screenText !== undefined) {
    model = { ...model, screens: [parseScreenFile(screenText, SCREEN).value!] };
  }
  if (globalsText !== undefined) {
    model = { ...model, globals: parseGlobalsFile(globalsText, 'globals.xml').value! };
  }
  const compiledAssets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
  return generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

const screenText = readFileSync(join(fixtureDir, SCREEN), 'utf8');
const globalsText = readFileSync(join(fixtureDir, 'globals.xml'), 'utf8');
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
    // The inline override is applied with the styles (Step 2), as every
    // `style_*` override is; the attributes after them (Step 3).
    expect(unit.split('\n').filter((line) => line.includes('set_valign')).map((line) => line.trim())).toEqual([
      'ui_obj_overridden.set_valign(U8G2GL_VALIGN_TOP);',
      'ui_obj_top.set_valign(U8G2GL_VALIGN_TOP);',
      'ui_obj_middle.set_valign(U8G2GL_VALIGN_CENTER);',
      'ui_obj_bottom.set_valign(U8G2GL_VALIGN_BOTTOM);',
      'ui_obj_marquee.set_valign(U8G2GL_VALIGN_BOTTOM);',
      'ui_obj_own.set_valign(U8G2GL_VALIGN_TOP);',
    ]);
  });

  it('a style sets it through the style setter, and the styled label calls no setter of its own', () => {
    const styles = generated.files.find((file) => file.path === 'ui_styles.cpp')?.content ?? '';
    expect(styles.split('\n').filter((line) => line.includes('set_valign')).map((line) => line.trim())).toEqual([
      'ui_style_sink.set_valign(U8G2GL_VALIGN_BOTTOM);',
    ]);
    const unit = generated.files.find((file) => file.path === 'ui_screen_valign.cpp')?.content ?? '';
    expect(unit).toContain('ui_obj_styled.apply_style(ui_style_sink);');
    expect(unit).not.toContain('ui_obj_styled.set_valign');
  });

  it('a style\'s unknown value is an error at the style\'s attribute, as an element\'s is', async () => {
    const result = await generateWith(undefined, globalsText.replace('valign="bottom"', 'valign="middle"'));
    const found = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_ENUM_VALUE);
    expect(found.map((d) => [d.severity, d.file, d.offendingText])).toEqual([['error', 'globals.xml', 'middle']]);
    expect(found[0]?.message).toContain('Expected one of: top, center, bottom');
    expect(result.files).toEqual([]);
  });

  it('an inline style_valign with an unknown value is an error at the override, as any style_* value is', async () => {
    const result = await generateWith(screenText.replace('style_valign="top"', 'style_valign="middle"'));
    const found = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.TYPE_MISMATCH);
    expect(found.map((d) => [d.severity, d.file, d.offendingText])).toEqual([['error', SCREEN, 'middle']]);
    expect(found[0]?.message).toContain('one of top, center, bottom');
    expect(result.files).toEqual([]);
  });

  it('an unknown value is an error at the attribute', async () => {
    const at = screenText.indexOf('valign="top"');
    const result = await generateWith(`${screenText.slice(0, at)}valign="middle"${screenText.slice(at + 'valign="top"'.length)}`);
    const found = result.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_ENUM_VALUE);
    expect(found.map((d) => [d.severity, d.file, d.line, d.offendingText])).toEqual([['error', SCREEN, 6, 'middle']]);
    expect(found[0]?.message).toContain('Expected one of: top, center, bottom');
    expect(result.files).toEqual([]);
  });

  it('every element takes it, as every element takes align: an object that is not a label generates its setter', async () => {
    const result = await generateWith(
      screenText.replace('<view>', '<view>\n        <u8g2gl_obj name="holder" x="0" y="0" width="4" height="4" valign="top" />'),
    );
    expect(result.diagnostics).toEqual([]);
    const unit = result.files.find((file) => file.path === 'ui_screen_valign.cpp')?.content ?? '';
    expect(unit).toContain('ui_obj_holder.set_valign(U8G2GL_VALIGN_TOP);');
  });
});
