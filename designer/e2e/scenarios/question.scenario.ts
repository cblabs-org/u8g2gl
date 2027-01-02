/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/scenarios/question.scenario.ts
 * Purpose: A screen that asks a question and a function that acts on the
 *          answer, built from nothing through the designer alone and pinned
 *          by its committed fixture, as every scenario is.
 * Description: An invented cat feeder on a 128×64 SSD1306. `main` counts the
 *              day's meals and has a Feed button, which opens `ask`. `ask`
 *              names a function for when it opens, which writes its question,
 *              and has Yes, a callback and then back, and No, back alone.
 *              Each step tutorial 5 shows is anchored (`tutorialShot`).
 *              Needs the toolchain and skips without it. Headless, port 0.
 */

import { expect, test } from '@playwright/test';
import { endState } from '../support/scenario-end';
import { toolchainReady } from '../support/scenario-read';
import {
  addEvent,
  addSampleSet,
  addStyle,
  checkFocusRing,
  chooseDisplay,
  declareSubject,
  drop,
  initProject,
  milestone,
  newScreen,
  openScreen,
  previewStep,
  saveAll,
  select,
  setField,
  setScreenCallback,
  setZoom,
  startInputPreview,
  stopInputPreview,
  tutorialShot,
  type Scenario,
} from '../support/scenario-steps';

/** The display the scenario chooses: a 128×64 SSD1306 on hardware I²C. */
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
/** The screens, in the order the end state pins their frames. */
const SCREENS = ['main', 'ask'] as const;

let scenario: Scenario | undefined;
test.afterEach(async () => {
  await scenario?.stop();
  scenario = undefined;
});

// placeBox
// Drops a label or a button at (x, y), sizes it, and returns its name.
async function placeBox(page: Scenario['page'], tag: 'u8g2gl_label' | 'u8g2gl_button', x: number, y: number, width: number, height: number): Promise<string> {
  const name = await drop(page, tag, x, y);
  await select(page, name);
  await setField(page, 'width', String(width));
  await setField(page, 'height', String(height));
  return name;
}

// placeButton
// A button with its text, inverted while it has focus.
async function placeButton(page: Scenario['page'], x: number, y: number, text: string): Promise<string> {
  const button = await placeBox(page, 'u8g2gl_button', x, y, 50, 14);
  await setField(page, 'text', text);
  await setField(page, 'focus_style', 'selected');
  return button;
}

test('question: a button opens a screen that asks, and its answer goes to a function and back, built from nothing, previewed and pinned', async ({ page }) => {
  test.skip(!toolchainReady(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(1_200_000);

  // --- 1. From nothing: the display, a style for focus, and the second screen ---
  scenario = await initProject(page, 'question');
  await chooseDisplay(page, 'ssd1306 128x64', DISPLAY);
  await openScreen(page, 'main');
  await saveAll(page);
  await setZoom(page, '3×');
  await addStyle(page, 'selected', { invert: 'true' });
  await saveAll(page);
  await newScreen(page, 'ask');
  await milestone(page);
  await tutorialShot(scenario, 'start', { region: 'sidebar' });

  // --- 2. main: the count, and the button that asks ---
  await openScreen(page, 'main');
  await placeBox(page, 'u8g2gl_label', 4, 10, 80, 10);
  await setField(page, 'text', 'Meals today');
  await placeBox(page, 'u8g2gl_label', 90, 10, 34, 10);
  await declareSubject(page, 'bind_text', 'meals', 'int');
  const feed = await placeButton(page, 4, 40, 'Feed');
  await addEvent(page, 'Load screen', 'ask');
  await checkFocusRing(page, [feed]);
  await saveAll(page);
  await milestone(page);
  await select(page, feed);
  await tutorialShot(scenario, 'main', { region: ['editor', 'properties'] });

  // --- 3. ask: the question, Yes and No ---
  await openScreen(page, 'ask');
  await placeBox(page, 'u8g2gl_label', 4, 10, 120, 10);
  await declareSubject(page, 'bind_text', 'question', 'string', '20');
  const yes = await placeButton(page, 4, 40, 'Yes');
  // In this order: an event that changes screen ends the press.
  await addEvent(page, 'Callback', 'on_yes');
  await addEvent(page, 'Back');
  await tutorialShot(scenario, 'yes', { region: ['editor', 'properties'] });
  const no = await placeButton(page, 74, 40, 'No');
  await addEvent(page, 'Back');
  await tutorialShot(scenario, 'no', { region: ['editor', 'properties'] });
  await checkFocusRing(page, [yes, no]);

  // --- 4. What the screen calls as it opens ---
  await setScreenCallback(page, 'When it opens', 'write_question');
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'on-open', { region: 'properties' });

  // --- 5. Values to draw it with, then the round trip ---
  await addSampleSet(page, 'typical', { meals: '2', question: 'Give meal 3?' });
  await saveAll(page);
  await milestone(page);
  await openScreen(page, 'main');
  expect(await startInputPreview(page)).toEqual({ screen: 'main', focused: feed });
  await previewStep(page, 'Press', { screen: 'ask', focused: yes });
  await tutorialShot(scenario, 'preview', { region: 'canvas' });
  await previewStep(page, 'Press', { screen: 'main', focused: feed });
  await previewStep(page, 'Press', { screen: 'ask', focused: yes });
  await previewStep(page, 'Next', { screen: 'ask', focused: no });
  await previewStep(page, 'Press', { screen: 'main', focused: feed });
  await stopInputPreview(page);

  // --- 6. Pinned: the fixture, a final frame per screen, validate and generate ---
  await endState(scenario, 'question', { screens: SCREENS });
});
