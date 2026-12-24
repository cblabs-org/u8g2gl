/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/scenarios/smoke.scenario.ts
 * Purpose: The smallest scenario, which proves the harness (S-1 WO1): a
 *          project built from nothing through the designer alone, checked at
 *          two milestones and pinned at the end by its committed fixture,
 *          its final frame and the CLI's validate and generate; ctest
 *          compiles the same fixture's generated output and runs its editor
 *          parity (test/scenarios/smoke/).
 * Description: `u8g2gl init` with no display; the display chosen from the
 *              canvas; a label dropped from the Palette, selected from the
 *              Explorer, widened and made as tall as its font; a string subject declared from its text
 *              binding; saved, a milestone; a sample set giving the subject an
 *              invented value; saved, a milestone; the end-state checks.
 *              The display is saved as soon as it is chosen, and the canvas
 *              zoomed to 3×, so tutorial 1's shots show a legible panel and
 *              a started build (D-1 WO4); neither changes the end state.
 *              Each step tutorial 1 shows is anchored (`tutorialShot`), and
 *              under U8G2GL_TUTORIAL_SHOTS=1 saves its shot to
 *              docs/tutorials/img/smoke/ (docs/tutorials/README.md).
 *              Needs the toolchain (the project's editor build) and skips
 *              without it. Headless, port 0.
 */

import { test } from '@playwright/test';
import { endState } from '../support/scenario-end';
import { toolchainReady } from '../support/scenario-read';
import {
  addSampleSet,
  chooseDisplay,
  declareSubject,
  drop,
  initProject,
  milestone,
  openScreen,
  saveAll,
  select,
  selectNothing,
  setField,
  setZoom,
  tutorialShot,
  type Scenario,
} from '../support/scenario-steps';

/** The display the scenario chooses: a common 128×64 OLED. */
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

let scenario: Scenario | undefined;
test.afterEach(async () => {
  await scenario?.stop();
  scenario = undefined;
});

test('smoke: init, a display, a label bound to a declared subject, a sample set, pinned', async ({ page }) => {
  test.skip(!toolchainReady(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(900_000);

  // --- From nothing: init, then the display from the canvas, saved ---
  scenario = await initProject(page, 'smoke');
  await tutorialShot(scenario, 'init');
  await chooseDisplay(page, 'ssd1306 128x64 noname hw_i2c', DISPLAY);
  await openScreen(page, 'main');
  // Saved at once, so the editor build starts from the chosen display, and
  // zoomed so the 128×64 panel is legible in tutorial 1's shots.
  await saveAll(page);
  await setZoom(page, '3×');
  await tutorialShot(scenario, 'choose-display', { region: 'canvas' });

  // --- A label, sized to its text, its text bound to a subject declared where it is bound ---
  const label = await drop(page, 'u8g2gl_label', 10, 10);
  await select(page, label);
  await setField(page, 'width', '108');
  // The font's height: a dropped label is 8 pixels tall, its font 10.
  await setField(page, 'height', '10');
  await tutorialShot(scenario, 'add-label');
  // The binding outgrows the build the display's save started, so the canvas
  // asks for a save to rebuild (ui_spec §8): the shot waits for the rebuild.
  await declareSubject(page, 'bind_text', 'greeting', 'string');
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'declare-subject', { region: 'properties' });
  await tutorialShot(scenario, 'bind-text', { region: 'canvas' });

  // --- A sample set gives the subject a value to show ---
  await addSampleSet(page, 'typical', { greeting: 'Hello, Fernbrook' });
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'sample-set', { region: 'sidebar' });
  // Back to the Explorer, nothing selected, so the canvas has its room again
  // and the frame is seen without the selection's handles.
  await openScreen(page, 'main');
  await selectNothing(page);
  await tutorialShot(scenario, 'sample-shown', { region: 'canvas' });
  await tutorialShot(scenario, 'validate', { region: ['problems', 'status'] });

  // --- Pinned: validated and generated, the final frame the firmware draws too ---
  await endState(scenario, 'smoke');
  await tutorialShot(scenario, 'generate', { region: 'canvas' });
});
