/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/progress-frame-golden.test.ts
 * Purpose: A progress bar's `border`, from the XML to the generated C++: it is
 *          part of the bar's look only where it is written, 0 included, and
 *          the words it replaced, `frame` and a `true` or `false`, are errors
 *          that say what to write.
 * Description: The `progress-frame-project` fixture is generated as the goldens
 *              were (refresh-goldens.mjs, the fixed golden version) and compared
 *              byte for byte with `fixtures/progress-frame-project/expected/`. The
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

const fixtureDir = resolve(__dirname, 'fixtures/progress-frame-project');
const expectedDir = join(fixtureDir, 'expected');
const SCREEN = 'screens/screen_progress_frame.xml';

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

describe("border: a progress bar's frame and the generated code", () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((file) => file.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const file of generated.files) {
      expect(file.content, file.path).toBe(readFileSync(join(expectedDir, file.path), 'utf8'));
    }
  });

  it('gives a bar a look with the border it writes, and none for a bar that writes none', () => {
    const text = (path: string): string => generated.files.find((file) => file.path === path)?.content ?? '';
    expect(text('ui_screen_progress_frame.cpp').split('\n').filter((line) => line.includes('set_look')).map((line) => line.trim())).toEqual([
      'ui_obj_framed_written.set_look(ui_looks[0]);',
      'ui_obj_unframed.set_look(ui_looks[1]);',
      'ui_obj_thin.set_look(ui_looks[1]);',
      'ui_obj_labelled.set_look(ui_looks[2]);',
    ]);
    expect(text('ui_styles.cpp').match(/\.with_border\(\d+\)/g)).toEqual(['.with_border(1)', '.with_border(0)', '.with_border(0)']);
  });

  it.each([
    ['frame="false"', 'frame', DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE, "Unknown attribute 'frame' on <u8g2gl_progress_bar>: write 'border', a width in pixels: 0 for none, 1 as it starts.", 'border'],
    ['border="false"', 'false', DIAGNOSTIC_CODES.TYPE_MISMATCH, `'border' on <u8g2gl_progress_bar> 'framed_written' is a width in pixels: write border="0", not border="false".`, '0'],
  ])('refuses %s, naming what to write', async (attribute, offendingText, code, message, suggestion) => {
    const result = await generateWith(screenText.replace('border="1"', attribute));
    expect(result.diagnostics.map((d) => [d.file, d.line, d.code, d.offendingText, d.message, d.suggestions])).toEqual([
      [SCREEN, 7, code, offendingText, message, [suggestion]],
    ]);
    expect(result.files).toEqual([]);
  });
});
