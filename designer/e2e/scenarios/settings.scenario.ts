/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/scenarios/settings.scenario.ts
 * Purpose: Scenario B (S-1 WO3): the settings menu of an invented weather
 *          station, "Brightwater", built from nothing through the designer
 *          alone: three screens, a focus ring of buttons with a focus style,
 *          screen loads and backs, an enum subject shown through flag
 *          conditions, a progress bar and a switch bound to subjects declared
 *          from their own controls, an arc dial opened by dragging its two
 *          end handles, a condition on the switch's subject, a
 *          scrolling credit line, styles, a constant and two sample sets; then
 *          walked with the canvas's input preview. Pinned at the end by its
 *          committed fixture, a final frame per screen and the CLI's validate
 *          and generate; ctest compiles the same fixture's generated output
 *          and runs its editor parity for every screen
 *          (test/scenarios/settings/).
 * Description: A 128×64 SSD1306. Each block ends with a milestone: the
 *              display; the styles and the constant; the two new screens; the
 *              menu (title, three buttons in a ring, each focused in the
 *              `selected` style, Brightness and About loading their screens,
 *              Units calling back); the `units` enum, made in globals.xml's
 *              subjects table (Declare a subject… never offers an enum), and
 *              a label for each of its values, shown by a condition; the
 *              brightness screen, with its dial; the about screen; the sample
 *              sets. Every name and value is invented. The canvas is zoomed to
 *              3×, and each step tutorial 3 shows is anchored (`tutorialShot`), and
 *              under U8G2GL_TUTORIAL_SHOTS=1 saves its shot, and the vignettes
 *              the tutorial shows, to docs/tutorials/img/settings/
 *              (docs/tutorials/README.md). Needs the toolchain (the project's
 *              editor build) and skips without it. Headless, port 0.
 */

import { expect, test } from '@playwright/test';
import { endState } from '../support/scenario-end';
import { toolchainReady } from '../support/scenario-read';
import {
  addCondition,
  addConstant,
  addEnumSubject,
  addEvent,
  addSampleSet,
  addStyle,
  addToFocusRing,
  chooseDisplay,
  declareSubject,
  dragOnCanvas,
  drop,
  initProject,
  milestone,
  newScreen,
  openScreen,
  previewStep,
  resetField,
  saveAll,
  select,
  setField,
  setZoom,
  startInputPreview,
  stopInputPreview,
  tutorialShot,
  type Scenario,
} from '../support/scenario-steps';

/** The display the scenario chooses: a 128×64 SSD1306 on hardware I²C. */
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
/** The project's one font, which a dropped text element is given. */
const FONT = 'u8g2_font_6x10_tr';
/** The screens, in the order the end state pins their frames. */
const SCREENS = ['main', 'brightness', 'about'] as const;
/** The callback the Units item calls: the application defines it. */
const UNITS_CALLBACK = 'on_units_pressed';

let scenario: Scenario | undefined;
test.afterEach(async () => {
  await scenario?.stop();
  scenario = undefined;
});

// placeText
// Drops a label or a button at (x, y), sizes it, gives it its text, and
// returns its name.
async function placeText(page: Scenario['page'], tag: 'u8g2gl_label' | 'u8g2gl_button', x: number, y: number, width: number, height: number, text: string): Promise<string> {
  const name = await drop(page, tag, x, y);
  await select(page, name);
  await setField(page, 'width', String(width));
  await setField(page, 'height', String(height));
  await setField(page, 'text', text);
  return name;
}

// placeTitle
// The screen's title across the top row, centred by the `title` style, whose
// font it takes in place of its own.
async function placeTitle(page: Scenario['page'], text: string): Promise<string> {
  const title = await placeText(page, 'u8g2gl_label', 0, 0, 128, 10, text);
  await setField(page, 'style', 'title');
  await resetField(page, 'font');
  return title;
}

// placeBack
// A Back button along the bottom row: its press goes back, and it joins the
// screen's focus ring.
async function placeBack(page: Scenario['page']): Promise<string> {
  const back = await placeText(page, 'u8g2gl_button', 4, 51, 40, 12, 'Back');
  await setField(page, 'x', '#margin');
  await setField(page, 'focus_style', 'selected');
  await addEvent(page, 'Back');
  return back;
}

test('settings: a three-screen menu with a focus ring, an enum shown by conditions, a bar and a switch, built from nothing, previewed and pinned', async ({ page }) => {
  test.skip(!toolchainReady(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  // Several editor builds, a few minutes each when a runner's cache is cold.
  test.setTimeout(1_800_000);

  // --- 1. From nothing: init, then the display from the canvas ---
  scenario = await initProject(page, 'settings');
  await chooseDisplay(page, 'ssd1306 128x64', DISPLAY);
  await openScreen(page, 'main');
  await saveAll(page);
  await milestone(page);
  // Zoomed so the 128×64 panel is legible in tutorial 3's shots (a view
  // choice: it writes nothing).
  await setZoom(page, '3×');
  await tutorialShot(scenario, 'display', { region: 'canvas' });

  // --- 2. Styles and a constant: a centred title, an inverted focus, a common margin ---
  await addStyle(page, 'title', { font: FONT, align: 'center' });
  await addStyle(page, 'selected', { invert: 'true' });
  await addConstant(page, 'margin', '4');
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'styles', { region: ['sidebar', 'editor', 'properties'] });

  // --- 3. Screens: main is the menu; New screen… for the other two ---
  await newScreen(page, 'brightness');
  await newScreen(page, 'about');
  // New screen… writes each screen's file as it creates it: nothing to save.
  await milestone(page);
  await tutorialShot(scenario, 'screens', { region: 'sidebar' });

  // --- 4. The menu: a title and three items in a ring, each focused in `selected` ---
  await openScreen(page, 'main');
  await placeTitle(page, 'Brightwater');
  const items: string[] = [];
  for (const [index, text] of ['Brightness', 'Units', 'About'].entries()) {
    const item = await placeText(page, 'u8g2gl_button', 4, 13 + index * 13, 80, 12, text);
    await setField(page, 'x', '#margin');
    await setField(page, 'focus_style', 'selected');
    items.push(item);
  }
  const [brightnessItem, unitsItem, aboutItem] = items as [string, string, string];
  await select(page, brightnessItem);
  await addEvent(page, 'Load screen', 'brightness');
  await select(page, unitsItem);
  await addEvent(page, 'Callback', UNITS_CALLBACK);
  await select(page, aboutItem);
  await addEvent(page, 'Load screen', 'about');
  await tutorialShot(scenario, 'events', { region: 'properties' });
  for (const item of items) await addToFocusRing(page, item);
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'focus-ring', { region: ['sidebar', 'editor', 'properties'] });

  // --- 5. Units: an enum, and a label for each value, shown only while it holds ---
  await addEnumSubject(page, 'units', ['metric', 'imperial'], 'metric');
  await tutorialShot(scenario, 'enum', { region: ['sidebar', 'editor', 'properties'] });
  await openScreen(page, 'main');
  for (const [unit, text] of [['metric', 'deg C'], ['imperial', 'deg F']] as const) {
    await placeText(page, 'u8g2gl_label', 90, 28, 36, 10, text);
    await addCondition(page, { subject: 'units', variant: 'not_eq', ref: unit, flag: 'hidden' });
  }
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'conditions', { region: ['sidebar', 'editor', 'properties'] });

  // --- 6. Brightness: a bar and a switch, each bound to a subject declared from it, and a dial ---
  await openScreen(page, 'brightness');
  await placeTitle(page, 'Brightness');
  const bar = await drop(page, 'u8g2gl_progress_bar', 4, 14);
  await select(page, bar);
  await setField(page, 'x', '#margin');
  await setField(page, 'width', '120');
  await setField(page, 'height', '10');
  await declareSubject(page, 'bind_value', 'brightness', 'int');
  const toggle = await drop(page, 'u8g2gl_switch', 4, 28);
  await select(page, toggle);
  await setField(page, 'x', '#margin');
  await setField(page, 'width', '24');
  await setField(page, 'height', '12');
  await setField(page, 'focus_style', 'selected');
  await declareSubject(page, 'bind_value', 'auto_brightness', 'bool');
  await placeText(page, 'u8g2gl_label', 32, 29, 24, 10, 'Auto');
  // "Manual" is said only while the brightness is set by hand.
  await placeText(page, 'u8g2gl_label', 70, 29, 36, 10, 'Manual');
  await addCondition(page, { subject: 'auto_brightness', variant: 'eq', ref: 'true', flag: 'hidden' });
  const brightnessBack = await placeBack(page);
  await addToFocusRing(page, toggle);
  await addToFocusRing(page, brightnessBack);
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'brightness', { region: ['sidebar', 'editor', 'properties'] });

  // A dial beside the labels: an arc dropped as a whole ring and saved, so the
  // canvas draws it from a current build; then opened by its two end handles,
  // which sit together at 3 o'clock. The end (on top) goes round to 6 o'clock,
  // then the start back to 9: a three-quarter dial.
  const dial = await drop(page, 'u8g2gl_arc', 116, 36);
  await setField(page, 'x', '116');
  await setField(page, 'y', '36');
  await setField(page, 'radius', '8');
  await saveAll(page);
  await milestone(page);
  await dragOnCanvas(page, [124, 36], [116, 44]);
  await dragOnCanvas(page, [124, 36], [108, 36]);
  const properties = page.getByRole('complementary', { name: 'Properties' });
  await expect(properties.locator('.panel-subtitle')).toHaveText(dial);
  await expect(properties.getByRole('textbox', { name: 'end_angle', exact: true })).toHaveValue('90');
  await expect(properties.getByRole('textbox', { name: 'start_angle', exact: true })).toHaveValue('180');
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'dial', { region: ['editor', 'properties'] });

  // --- 7. About: a version, a credit line scrolling round, and back ---
  await openScreen(page, 'about');
  await placeTitle(page, 'About');
  await placeText(page, 'u8g2gl_label', 0, 14, 128, 10, 'Version 1.4.2');
  await placeText(page, 'u8g2gl_label', 0, 28, 128, 10, 'Brightwater WS-2, made by an invented team of weather watchers');
  await setField(page, 'long_mode', 'scroll_circular');
  await tutorialShot(scenario, 'about', { region: 'properties' });
  const aboutBack = await placeBack(page);
  await addToFocusRing(page, aboutBack);
  await saveAll(page);
  await milestone(page);

  // --- 8. Sample sets: the defaults, and a night with everything changed ---
  await addSampleSet(page, 'defaults', { units: 'metric', brightness: '70', auto_brightness: 'false' });
  await addSampleSet(page, 'night', { units: 'imperial', brightness: '20', auto_brightness: 'true' });
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'sample-sets', { region: 'sidebar' });

  // --- 9. Run it as the device does: step the ring, press, go to a screen and back ---
  await openScreen(page, 'main');
  expect(await startInputPreview(page)).toEqual({ screen: 'main', focused: brightnessItem });
  await tutorialShot(scenario, 'preview', { region: 'canvas' });
  await previewStep(page, 'Press', { screen: 'brightness', focused: toggle });
  await tutorialShot(scenario, 'preview-press', { region: 'canvas' });
  await previewStep(page, 'Next', { screen: 'brightness', focused: brightnessBack });
  await previewStep(page, 'Press', { screen: 'main', focused: brightnessItem });
  await previewStep(page, 'Next', { screen: 'main', focused: unitsItem });
  await previewStep(page, 'Next', { screen: 'main', focused: aboutItem });
  await previewStep(page, 'Press', { screen: 'about', focused: aboutBack });
  await previewStep(page, 'Press', { screen: 'main', focused: aboutItem });
  await stopInputPreview(page);

  // --- 10. Pinned: the fixture, a final frame per screen, validate and generate ---
  await endState(scenario, 'settings', { screens: SCREENS });
  // The menu again, frozen at t = 0 as the end state left the canvas.
  await openScreen(page, 'main');
  await tutorialShot(scenario, 'generate', { region: 'canvas' });
});
