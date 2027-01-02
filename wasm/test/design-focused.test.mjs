/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: wasm/test/design-focused.test.mjs
 * Purpose: Proves the designer's marking of what is selected
 *          (setDesignFocused()) draws a selector's and a number stepper's
 *          arrows and nothing else, on a canvas where nothing has ever had a
 *          focus style, and never reaches the input preview or a fresh scene.
 * Description: The input menu's scene. A marked frame is compared, pixel for
 *              pixel, with the plain one: pixels are only added, all of them
 *              in the control's own two ends.
 *
 * Usage: node wasm/test/design-focused.test.mjs [wasm-dir]
 */

import { readFileSync } from 'node:fs';
import { createEditor } from '../u8g2gl_editor.mjs';

const scene = readFileSync(new URL('../../test/input_menu/generated_editor/ui_scene.json', import.meta.url), 'utf-8');
/** How far in from a control's sides an arrow reaches, in pixels: at most. */
const END = 10;

async function main() {
  // A fresh editor: no style has been applied and nothing focused, which is
  // when the runtime has no function for combining styles yet.
  const editor = await createEditor(process.argv[2]);
  const call = (name, text) => editor._module.ccall(name, 'number', ['string'], [text]);
  const mark = (names) => call('setDesignFocused', names);
  const checks = [];
  const check = (what, ok, detail = '') => checks.push({ what, ok, detail });
  const show = (screen) => {
    if (!editor.applyScene(scene) || call('selectScreen', screen) !== 1) throw new Error(editor.getLastError());
  };
  const { width } = (show('choices'), editor.getDisplaySize());
  // lit
  // The frame's lit pixels now, as "x,y".
  const lit = () => {
    const buffer = editor.renderFrame(0);
    const on = new Set();
    for (let at = 0; at < buffer.length * 8; at++) {
      const column = Math.floor(at / 8);
      if ((buffer[column] >> (at % 8)) & 1) on.add(`${column % width},${Math.floor(column / width) * 8 + (at % 8)}`);
    }
    return on;
  };
  const minus = (a, b) => [...a].filter((pixel) => !b.has(pixel));

  // --- Step 1: Marked, each draws its arrows, in its two ends only, and keeps the rest ---
  for (const [screen, name] of [['choices', 'sel_fan'], ['panel', 'sp_level']]) {
    show(screen);
    const plain = lit();
    check(`${name}: accepted`, mark(JSON.stringify([name])) === 1, editor.getLastError());
    const marked = lit();
    const added = minus(marked, plain).map((pixel) => pixel.split(',').map(Number));
    const [x, y, w, h] = JSON.parse(scene).screens.find((s) => s.name === screen).elements.find((e) => e.name === name).rect;
    check(`${name}: arrows are drawn`, added.length > 0);
    check(`${name}: in its own ends only`, added.every(([px, py]) => py >= y && py < y + h && ((px >= x && px < x + END) || (px >= x + w - END && px < x + w))), JSON.stringify(added));
    check(`${name}: not inverted, nothing else changed`, minus(plain, marked).length === 0);
    mark('[]');
    check(`${name}: unmarked, as it was`, minus(lit(), plain).length === 0);
  }

  // --- Step 2: A fresh scene forgets it; bad text is refused and changes nothing ---
  show('choices');
  const plain = lit();
  mark('["sel_fan"]');
  const marked = lit();
  check('malformed JSON is refused', mark('["sel_fan"') === 0);
  check('and says why', /focused names must be a JSON array of strings/.test(editor.getLastError()), editor.getLastError());
  check('a name that is no string is refused', mark('[3]') === 0);
  check('a refusal keeps the previous set', minus(marked, lit()).length === 0);
  show('choices');
  check('applyScene forgets it', minus(lit(), plain).length === 0);

  // --- Step 3: The input preview has a focus of its own ---
  editor._module._setPreview(1);
  const previewed = lit();
  mark('["sel_fan"]');
  const both = lit();
  check('ignored while input is previewed', minus(both, previewed).length + minus(previewed, both).length === 0);

  editor.teardown();
  for (const { what, ok, detail } of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${!ok && detail ? ` (${detail})` : ''}`);
  if (checks.some(({ ok }) => !ok)) process.exit(1);
  console.log('Design-focused test passed.');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
