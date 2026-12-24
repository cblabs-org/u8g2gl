/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: wasm/test/buffer.test.mjs
 * Purpose: Instance buffers (schema 0.7 `<buffer>`, design_spec §9.7) on the
 *          canvas, in the real Wasm. The bridge must size each instance's
 *          block from that instance's props, as generated init's arrays are
 *          sized, and size it again when a factor prop changes. The test
 *          widget, tw_buffer_probe, draws each block's size as a run of lit
 *          pixels, one row per buffer, so the frame shows the size attached.
 * Description: Loads the buffer test Wasm (build-wasm/wasm/buffers/, built by
 *              wasm/CMakeLists.txt) and test/buffer_data/'s committed scene,
 *              then the same scene with factor props changed: written, added
 *              where the default stood, and set to 0, which attaches nothing.
 *              PASS/FAIL lines, exit 1 on any failure.
 *
 * Usage: node wasm/test/buffer.test.mjs
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEditor } from '../u8g2gl_editor.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const sceneText = readFileSync(join(root, 'test', 'buffer_data', 'generated_editor', 'ui_scene.json'), 'utf-8');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
  if (!ok) failures += 1;
}

const WIDTH = 128;
function pixel(buffer, x, y) {
  return (buffer[Math.floor(y / 8) * WIDTH + x] >> (y % 8)) & 1;
}
// The lit run on one row: the probe draws a block's size from x = 0.
function run(buffer, y) {
  let count = 0;
  for (let x = 0; x < WIDTH; x += 1) count += pixel(buffer, x, y);
  return count;
}

// The committed scene, with `edit` applied to each element's properties by name.
function sceneWith(edit) {
  const scene = JSON.parse(sceneText);
  for (const element of scene.screens[0].elements) {
    const props = new Map(element.properties.map((p) => [p.name, p.value]));
    for (const [name, value] of Object.entries(edit[element.name] ?? {})) props.set(name, value);
    element.properties = [...props].map(([name, value]) => ({ name, value }));
  }
  return JSON.stringify(scene);
}

const editor = await createEditor(join(root, 'build-wasm', 'wasm', 'buffers'));

function frameOf(scene) {
  if (!editor.applyScene(scene)) throw new Error(`applyScene: ${editor.getLastError()}`);
  return editor.renderFrame(0);
}

// --- The committed scene: each instance sized from its own props ---
let frame = frameOf(sceneText);
check("wide's cells are cols 12 × lines 3 = 36 bytes", run(frame, 0) === 36, `${run(frame, 0)}`);
check("wide's scratch is the literal 8 bytes", run(frame, 1) === 8, `${run(frame, 1)}`);
check("plain's cells are the defaults 4 × 2 = 8 bytes", run(frame, 4) === 8, `${run(frame, 4)}`);
check("plain's scratch is the literal 8 bytes", run(frame, 5) === 8, `${run(frame, 5)}`);

// --- A factor prop changed: the new size, and only the buffer it names ---
frame = frameOf(sceneWith({ wide: { cols: 20 }, plain: { lines: 9 } }));
check('a written factor changed re-sizes its buffer: 20 × 3 = 60', run(frame, 0) === 60, `${run(frame, 0)}`);
check('a factor written where the default stood: 4 × 9 = 36', run(frame, 4) === 36, `${run(frame, 4)}`);
check('a buffer no changed factor names keeps its size', run(frame, 1) === 8 && run(frame, 5) === 8);

// --- Back to the committed sizes: nothing is left of the larger blocks ---
frame = frameOf(sceneText);
check('re-applying the committed scene restores 36 and 8', run(frame, 0) === 36 && run(frame, 4) === 8);

// --- A factor of 0: a buffer of no bytes is attached nothing, as firmware attaches nothing ---
frame = frameOf(sceneWith({ wide: { lines: 0 } }));
check('a buffer of 0 bytes is never attached', run(frame, 0) === 0, `${run(frame, 0)}`);
check('its sibling buffer is still attached', run(frame, 1) === 8, `${run(frame, 1)}`);

editor.teardown();
if (failures > 0) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log('All buffer checks passed.');
