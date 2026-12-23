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
 *              Explorer and widened; a string subject declared from its text
 *              binding; saved, a milestone; a sample set giving the subject an
 *              invented value; saved, a milestone; the end-state checks.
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
  setField,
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

  // --- From nothing: init, then the display from the canvas ---
  scenario = await initProject(page, 'smoke');
  await tutorialShot(scenario, 'init');
  await chooseDisplay(page, 'ssd1306 128x64 noname hw_i2c', DISPLAY);
  await openScreen(page, 'main');
  await tutorialShot(scenario, 'choose-display', { region: 'canvas' });

  // --- A label, widened, its text bound to a subject declared where it is bound ---
  const label = await drop(page, 'u8g2gl_label', 10, 10);
  await select(page, label);
  await setField(page, 'width', '108');
  await tutorialShot(scenario, 'add-label');
  await declareSubject(page, 'bind_text', 'greeting', 'string');
  await tutorialShot(scenario, 'declare-subject', { region: 'properties' });
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'bind-text', { region: 'canvas' });

  // --- A sample set gives the subject a value to show ---
  await addSampleSet(page, 'typical', { greeting: 'Hello, Fernbrook' });
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'sample-set', { region: ['sidebar', 'canvas'] });
  await tutorialShot(scenario, 'validate', { region: ['problems', 'status'] });

  // --- Pinned: validated and generated, the final frame the firmware draws too ---
  await endState(scenario, 'smoke');
  await tutorialShot(scenario, 'generate', { region: 'canvas' });
});
