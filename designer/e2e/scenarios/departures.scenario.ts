/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/scenarios/departures.scenario.ts
 * Purpose: Scenario A (S-1 WO2): a departures board for an invented station,
 *          built from nothing through the designer alone, the path the U-1
 *          user test walked and more: a display chosen, a header bound to
 *          declared subjects, a row widget made with New widget… and placed
 *          three times, a scrolling message, a style and a sample set.
 *          Pinned at the end by its committed fixture and final frame and the
 *          CLI's validate and generate; ctest compiles the same fixture's
 *          generated output and runs its editor parity
 *          (test/scenarios/departures/).
 * Description: A 256×64 SSD1322 board. Each block ends with a milestone:
 *              the display; the header (station name, clock, separator); the
 *              service-row widget (four subject props, its labels from those
 *              props, dots on the destination, the expected time
 *              right-aligned, a style giving the row its font); three rows
 *              placed, each prop bound to a subject declared from its own
 *              control; the scrolling message; the sample set. Every name,
 *              place and time is invented. Each step tutorial 2 shows is
 *              anchored (`tutorialShot`), and under U8G2GL_TUTORIAL_SHOTS=1
 *              saves its shot, and the vignettes the tutorial shows, to
 *              docs/tutorials/img/departures/ (docs/tutorials/README.md). The
 *              board stays at fit zoom (1×): at 3× the 256-pixel panel
 *              overflows the canvas and the clock's drop misses. Needs the
 *              toolchain (the project's editor build) and skips without it.
 *              Headless, port 0.
 */

import { test } from '@playwright/test';
import { endState } from '../support/scenario-end';
import { toolchainReady } from '../support/scenario-read';
import {
  addProp,
  addSampleSet,
  addStyle,
  chooseDisplay,
  declareSubject,
  drop,
  freezeCanvas,
  fromProp,
  initProject,
  milestone,
  newWidget,
  openScreen,
  placeWidget,
  resetField,
  saveAll,
  select,
  selectNothing,
  setField,
  tutorialShot,
  type Scenario,
} from '../support/scenario-steps';

/** The display the scenario chooses: a 256×64 SSD1322 on 4-wire hardware SPI. */
const DISPLAY = 'U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI';
/** The row widget's props, each a subject its instance binds. */
const ROW_PROPS = ['time', 'destination', 'platform', 'expected'] as const;
/**
 * The row's labels, left to right in device pixels: each takes its text from
 * the prop of the same name. 6 px a character, so the destination shows 23
 * and the expected time 9 ("Cancelled").
 */
const ROW_LABELS: Readonly<Record<(typeof ROW_PROPS)[number], { readonly x: number; readonly width: number }>> = {
  time: { x: 0, width: 30 },
  destination: { x: 36, width: 138 },
  platform: { x: 180, width: 18 },
  expected: { x: 202, width: 54 },
};
/** The three rows' tops on the board. */
const ROW_TOPS = [14, 26, 38] as const;
/** What the morning_peak sample set shows: an invented station, its clock at 07:42 and three trains. */
const MORNING_PEAK: Readonly<Record<string, string>> = {
  station_name: 'Fernbrook Junction',
  clock_time: String(7 * 3600 + 42 * 60),
  service_1_time: '07:48',
  service_1_destination: 'Hollin Cross',
  service_1_platform: '2',
  service_1_expected: 'On time',
  service_2_time: '07:55',
  // 29 characters for 23 places: shortened with dots.
  service_2_destination: 'Ashcombe Parkway via Tidmarsh',
  service_2_platform: '4',
  service_2_expected: '08:01',
  service_3_time: '08:03',
  service_3_destination: 'Wrenmoor',
  service_3_platform: '1',
  service_3_expected: 'Cancelled',
  // Wider than the board's 42 characters, so it scrolls; within the 64 the
  // C++ parity host (test/editor_host) holds.
  message: 'Platform 3 is closed this morning: please use the footbridge.',
};

let scenario: Scenario | undefined;
test.afterEach(async () => {
  await scenario?.stop();
  scenario = undefined;
});

test('departures: a board built from nothing, a row widget placed three times, a scrolling message and a sample set, pinned', async ({ page }) => {
  test.skip(!toolchainReady(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  // Eleven editor builds, a few minutes each when a runner's cache is cold.
  test.setTimeout(1_800_000);

  // --- From nothing: init, then the display from the canvas ---
  scenario = await initProject(page, 'departures');
  await chooseDisplay(page, 'ssd1322 256x64', DISPLAY);
  await openScreen(page, 'main');
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'display', { region: 'canvas' });

  // --- The header: the station's name and a clock on the top row, a line under them ---
  const station = await drop(page, 'u8g2gl_label', 0, 0);
  await select(page, station);
  await setField(page, 'width', '200');
  await setField(page, 'height', '10');
  await declareSubject(page, 'bind_text', 'station_name', 'string');

  const clock = await drop(page, 'u8g2gl_clock', 226, 0);
  await select(page, clock);
  await setField(page, 'width', '30');
  await setField(page, 'height', '10');
  await declareSubject(page, 'bind_time', 'clock_time', 'time');

  const rule = await drop(page, 'u8g2gl_hline', 0, 11);
  await select(page, rule);
  await setField(page, 'width', '256');
  await saveAll(page);
  await milestone(page);
  // Frozen, so the clock's colon stops blinking and every shot of the board
  // is the same frame from run to run (the end state freezes it too).
  await freezeCanvas(page);
  await tutorialShot(scenario, 'header', { region: 'canvas' });
  // The clock's panel, its time subject bound, once the build has caught up.
  await select(page, clock);
  await tutorialShot(scenario, 'clock', { region: 'properties' });

  // --- The row widget: four subject props, a label from each, and a style for their font ---
  await addStyle(page, 'row_text', { font: 'u8g2_font_6x10_tr' });
  await tutorialShot(scenario, 'style', { region: ['sidebar', 'editor', 'properties'] });
  await newWidget(page, 'wd_service_row', 'Layout');
  await tutorialShot(scenario, 'new-widget', { region: ['sidebar', 'editor', 'properties'] });
  for (const prop of ROW_PROPS) await addProp(page, prop, 'subject');
  await tutorialShot(scenario, 'widget-props', { region: 'properties' });
  for (const prop of ROW_PROPS) {
    const label = await drop(page, 'u8g2gl_label', ROW_LABELS[prop].x, 0);
    await select(page, label);
    await setField(page, 'x', String(ROW_LABELS[prop].x));
    await setField(page, 'y', '0');
    await setField(page, 'width', String(ROW_LABELS[prop].width));
    await setField(page, 'height', '10');
    await setField(page, 'style', 'row_text');
    await resetField(page, 'font');
    await fromProp(page, 'bind_text', prop);
    if (prop === 'destination') await setField(page, 'long_mode', 'dots');
    if (prop === 'expected') await setField(page, 'align', 'right');
  }
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'row-labels', { region: ['sidebar', 'editor', 'properties'] });

  // --- Three rows on the board, each prop bound to a subject declared from its own control ---
  for (const [index, top] of ROW_TOPS.entries()) {
    const row = await placeWidget(page, 'wd_service_row', 'main', 0, top);
    await select(page, row);
    for (const prop of ROW_PROPS) await declareSubject(page, prop, `service_${index + 1}_${prop}`, 'string');
  }
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'place-rows', { region: ['sidebar', 'editor', 'properties'] });

  // --- A message along the bottom, scrolling round ---
  const message = await drop(page, 'u8g2gl_label', 0, 54);
  await select(page, message);
  await setField(page, 'width', '256');
  await setField(page, 'height', '10');
  await setField(page, 'long_mode', 'scroll_circular');
  await declareSubject(page, 'bind_text', 'message', 'string', '64');
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'message', { region: 'properties' });

  // --- The morning peak, as sample data ---
  await addSampleSet(page, 'morning_peak', MORNING_PEAK);
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'sample-set', { region: 'sidebar' });
  // Back to the Explorer, nothing selected, so the board is seen whole.
  await openScreen(page, 'main');
  await selectNothing(page);

  // --- Pinned: validated and generated, the final frame frozen at t = 0 ---
  await endState(scenario, 'departures');
  await tutorialShot(scenario, 'generate', { region: 'canvas' });
});
