/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/scenarios/console.scenario.ts
 * Purpose: A boot console (W-3 WO3): a `<u8g2gl_log>` built from nothing
 *          through the designer alone, its lines from a string subject on
 *          `bind_line`, previewed from a sample set and pinned at the end by
 *          its committed fixture, its final frame and the CLI's validate and
 *          generate; ctest compiles the same fixture's generated output and
 *          runs its editor parity (test/scenarios/console/).
 * Description: `u8g2gl init` with no display; a 128×64 SSD1306 chosen from
 *              the canvas; a log dropped from the Palette and given the whole
 *              panel; the project's font swapped for a fixed-width one, which
 *              the log asks for (W-3 ruling 5: the proportional font it was
 *              given is a warning in Problems until then); a string subject
 *              declared from `bind_line`; a sample set whose one value is
 *              `"one\ntwo\nthree"`, entered in the set's own tab, because a
 *              sample field is a single line (W-3 ruling 11). The log logs
 *              each change of its subject, so the one value is three lines,
 *              and the frame shows three text rows and nothing below them.
 *              Needs the toolchain (the project's editor build) and skips
 *              without it. Headless, port 0.
 */

import { expect, test } from '@playwright/test';
import { endState } from '../support/scenario-end';
import { readFrame, toolchainReady } from '../support/scenario-read';
import {
  addSampleSet,
  changeBuiltinFont,
  chooseDisplay,
  declareSubject,
  drop,
  initProject,
  milestone,
  openScreen,
  replaceInSetText,
  saveAll,
  select,
  setField,
  type Scenario,
} from '../support/scenario-steps';

/** The display the scenario chooses: a common 128×64 OLED. */
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';

/** The font `u8g2gl init` declares, which a dropped element is given. */
const INIT_FONT = 'u8g2_font_6x10_tr';

/** A fixed-width font: 5 px a column, 7 px a glyph, 8 px a row. */
const CONSOLE_FONT = 'u8g2_font_5x7_mf';

let scenario: Scenario | undefined;
test.afterEach(async () => {
  await scenario?.stop();
  scenario = undefined;
});

test('console: a log bound to a declared subject, three lines from one sample value, pinned', async ({ page }) => {
  test.skip(!toolchainReady(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  test.setTimeout(900_000);

  // --- From nothing: init, then the display from the canvas, saved ---
  scenario = await initProject(page, 'console');
  await chooseDisplay(page, 'ssd1306 128x64 noname hw_i2c', DISPLAY);
  await openScreen(page, 'main');
  await saveAll(page);

  // --- A log over the whole panel, in a fixed-width font ---
  const log = await drop(page, 'u8g2gl_log', 10, 10);
  await select(page, log);
  await setField(page, 'x', '0');
  await setField(page, 'y', '0');
  await setField(page, 'width', '128');
  await setField(page, 'height', '64');
  await setField(page, 'columns', '25');
  await changeBuiltinFont(page, INIT_FONT, CONSOLE_FONT);

  // --- Its lines from a string subject declared where it is bound ---
  await openScreen(page, 'main');
  await select(page, log);
  await declareSubject(page, 'bind_line', 'boot_status', 'string');
  await saveAll(page);
  await milestone(page);

  // --- One sample value of three lines, typed in the set's own tab ---
  await addSampleSet(page, 'boot', {});
  await replaceInSetText(page, 'boot', '"values": {}', '"values": { "boot_status": "one\\ntwo\\nthree" }');
  await saveAll(page);
  await milestone(page);

  // --- The frame: three text rows, 8 px apart, and nothing below them ---
  await openScreen(page, 'main');
  await expect
    .poll(async () => {
      const frame = await readFrame(page);
      const rows: number[] = [];
      for (let band = 0; band < frame.height / 8; band += 1) {
        let lit = 0;
        for (let y = band * 8; y < band * 8 + 8; y += 1) {
          for (let x = 0; x < frame.width; x += 1) lit += frame.bits[y * frame.width + x] ?? 0;
        }
        rows.push(lit > 0 ? 1 : 0);
      }
      return rows;
    })
    .toEqual([1, 1, 1, 0, 0, 0, 0, 0]);

  // --- Pinned: validated (0 errors, 0 warnings) and generated, the final frame the firmware draws too ---
  await endState(scenario, 'console');
});
