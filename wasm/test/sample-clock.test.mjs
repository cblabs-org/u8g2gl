/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: wasm/test/sample-clock.test.mjs
 * Purpose: Proves the bridge's time subject advances with the frame clock
 *          (ui_spec §11.1): its sample value is its value at t = 0, and at t it
 *          reads sample + floor(t / 1000). A clock that never ticks on the
 *          canvas cannot be designed against, and the test run's firmware half
 *          applies the same rule, so a bridge that drifted from it would show
 *          up only as a parity mismatch.
 * Description: The fixture's home screen binds a clock (`bar_clock`, HH:MM) to
 *              the time subject `system_time`. Its blink is turned off in the
 *              scene, so each frame depends on the subject's value alone, and
 *              each frame is compared with a reference: a fresh apply with the
 *              expected value as the sample, drawn at t = 0. The sample is one
 *              second before a minute changes, so the clock's text changes
 *              across the second boundary. Checked: the boundary at 999 and
 *              1000 ms; t counted from the first frame after an apply, not from
 *              0; a re-apply restarting t; and the freeze toggle's repeated
 *              t = 0 holding the sample.
 *
 * Usage: node wasm/test/sample-clock.test.mjs [wasm-dir]
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEditor } from '../u8g2gl_editor.mjs';
import { injectAssets, projectAssets } from './inject-assets.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const scenePath = join(__dirname, '..', '..', 'test', 'generated_fixture', 'generated_editor', 'ui_scene.json');

/** 00:59:59: the minute changes one second later. */
const SAMPLE = 3599;

// steadyScene
// The fixture's scene with the clock's colon blink off, so a frame shows the
// time and nothing that moves on its own.
function steadyScene() {
  const scene = JSON.parse(readFileSync(scenePath, 'utf-8'));
  const home = scene.screens.find((screen) => screen.name === 'home');
  const clock = home.elements.find((element) => element.name === 'bar_clock');
  clock.properties = clock.properties.map((p) => (p.name === 'blink' ? { ...p, value: false } : p));
  return JSON.stringify(scene);
}

// same
// Whether two frames are byte for byte equal.
function same(a, b) {
  return a !== null && b !== null && a.length === b.length && a.every((byte, i) => byte === b[i]);
}

async function main() {
  const editor = await createEditor(process.argv[2]);
  injectAssets(editor._module, await projectAssets(fileURLToPath(new URL('../../test/generated_fixture', import.meta.url))));
  const scene = steadyScene();
  const checks = [];
  const check = (what, ok, detail) => checks.push({ what, ok, detail });

  // apply
  // A fresh apply of the home screen with system_time's sample.
  const apply = (sample) =>
    editor.applyScene(scene) &&
    editor._module.ccall('selectScreen', 'number', ['string'], ['home']) === 1 &&
    editor.applySampleData(JSON.stringify({ system_time: sample }));

  // --- Step 1: References, each value drawn at t = 0 ---
  check('the scene applies', apply(SAMPLE), editor.getLastError());
  const at59 = editor.renderFrame(0);
  check('a reference apply at 3600 succeeds', apply(SAMPLE + 1), editor.getLastError());
  const at60 = editor.renderFrame(0);
  check('a reference apply at 3660 succeeds', apply(SAMPLE + 61), editor.getLastError());
  const at61 = editor.renderFrame(0);
  check('the clock draws the minute change', at59 !== null && at60 !== null && !same(at59, at60), '');

  // --- Step 2: Across the second boundary, from t = 0 ---
  apply(SAMPLE);
  check('t = 0 shows the sample', same(editor.renderFrame(0), at59), '');
  check('t = 999 still shows the sample', same(editor.renderFrame(999), at59), '');
  check('t = 1000 shows the sample + 1 s', same(editor.renderFrame(1000), at60), '');
  check('t = 61000 shows the sample + 61 s', same(editor.renderFrame(61000), at61), '');

  // --- Step 3: t counts from the first frame after an apply ---
  apply(SAMPLE);
  check('a first frame at 50000 ms is t = 0', same(editor.renderFrame(50000), at59), '');
  check('50999 ms is t = 999', same(editor.renderFrame(50999), at59), '');
  check('51000 ms is t = 1000', same(editor.renderFrame(51000), at60), '');

  // --- Step 4: A re-apply restarts t, and the freeze toggle's t = 0 holds the sample ---
  apply(SAMPLE);
  check('after a re-apply, 52000 ms is t = 0 again', same(editor.renderFrame(52000), at59), '');
  apply(SAMPLE);
  const frozen = [0, 0, 0].map(() => editor.renderFrame(0));
  check('frozen at 0, every frame shows the sample', frozen.every((frame) => same(frame, at59)), '');
  apply(SAMPLE);
  check('a first frame at 5000 ms is t = 0', same(editor.renderFrame(5000), at59), '');
  check('a later frame at 0 ms, before the first, is t = 0', same(editor.renderFrame(0), at59), '');

  editor.teardown();
  for (const { what, ok, detail } of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  }
  if (checks.some(({ ok }) => !ok)) {
    process.exit(1);
  }
  console.log('Sample-clock test passed.');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
