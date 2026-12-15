/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/bound-container.spec.ts
 * Purpose: A container whose position is bound, holding children, on the
 *          designer canvas (design_spec §7.2, §21 Q-16): switching the sample
 *          set changes the bound subject, and the container's children follow
 *          it — an element drawn without an object, one inside a nested
 *          container, an anchored one, and a bound composite instance's drawn
 *          element. The document raises no problem, where it used to raise
 *          U8G2GL_BOUND_POSITION_HAS_CHILDREN.
 * Description: The generator's bound-container fixture: `panel` binds its x to
 *              `panel_x` and `badge` its y to `badge_y`. Two sample sets give
 *              the subjects different values; the active set is a view setting
 *              of the browser, so the test seeds it before the designer loads
 *              and then chooses the other through the workspace, as the
 *              samples spec does. The fixture has no class of its own, so the
 *              designer's own editor Wasm draws it and no toolchain is needed.
 *              It starts its own server.
 */

import { expect, test, type Page } from '@playwright/test';
import type { TestHandle } from '../src/test-hooks';
import { BOUND_CONTAINER_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { litIn, openFile, openShell } from './support/shell';

const SCREEN = 'screens/screen_home.xml';
/** The fixture's project name, which keys the browser's view settings. */
const PROJECT = 'bound_container_project';

/** A sample set giving the two bound subjects their values. */
function sampleSet(panelX: number, badgeY: number): string {
  return `${JSON.stringify({ u8g2gl_samples: 1, values: { panel_x: panelX, badge_y: badgeY }, rows: {} }, null, 2)}\n`;
}

/** Where each set puts the panel (its x) and the badge (its y). */
const LEFT = { panelX: 2, badgeY: 30 } as const;
const RIGHT = { panelX: 8, badgeY: 44 } as const;

/**
 * Regions lit under one set and dark under the other, in device pixels. Each
 * stays clear of the other set's borders: the panel's left border is at
 * panel_x, the nested container's at panel_x + 4.
 */
const REGIONS = {
  // `rule`, an hline at (panel_x + 2, 22), 40 wide, drawn without an object.
  rule: { left: { x: 4, y: 22, width: 3, height: 1 }, right: { x: 44, y: 22, width: 6, height: 1 } },
  // `pip`, a 4x4 box at (2, 2) inside `inner`, itself at (4, 18) inside the panel.
  pip: { left: { x: 9, y: 28, width: 3, height: 4 }, right: { x: 14, y: 28, width: 4, height: 4 } },
  // `corner`, a 3x3 box anchored right="2" bottom="2" in the 60x40 panel.
  corner: { left: { x: 57, y: 43, width: 3, height: 3 }, right: { x: 63, y: 43, width: 3, height: 3 } },
  // The badge's `dot`, a 4x4 box at (20, 4) inside the badge at (80, badge_y).
  dot: { left: { x: 100, y: 34, width: 4, height: 4 }, right: { x: 100, y: 48, width: 4, height: 4 } },
} as const;

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** @brief Seeds this browser's remembered set for the screen, before the designer loads. */
async function rememberSet(page: Page, name: string): Promise<void> {
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: `u8g2gl.samples:${PROJECT}`,
    value: JSON.stringify({ [SCREEN]: name }),
  });
}

/** @brief Chooses a set in the page, as the browser remembers it. */
async function chooseSet(page: Page, name: string): Promise<void> {
  await page.evaluate((name) => (window as unknown as TestHandle).__u8g2gl.activeSampleSet.choose(name), name);
}

// expectDrawnAt
// Every followed element lit where `side`'s set puts it, and dark where the
// other set would.
//   page — the designer
//   side — the active set
async function expectDrawnAt(page: Page, side: 'left' | 'right'): Promise<void> {
  const other = side === 'left' ? 'right' : 'left';
  for (const [name, region] of Object.entries(REGIONS)) {
    await expect.poll(() => litIn(page, region[side]), { message: `${name} under ${side}` }).toBe(region[side].width * region[side].height);
    expect(await litIn(page, region[other]), `${name} not where ${other} puts it`).toBe(0);
  }
}

test('a bound container’s children follow it on the canvas when the sample set changes its subject, and nothing is reported', async ({ page }) => {
  session = await startDesign({
    fixture: BOUND_CONTAINER_FIXTURE,
    files: {
      'samples/left.json': sampleSet(LEFT.panelX, LEFT.badgeY),
      'samples/right.json': sampleSet(RIGHT.panelX, RIGHT.badgeY),
    },
  });
  await rememberSet(page, 'left');
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false');

  // --- The document is accepted: no problem, the retired code nowhere ---
  await expect(page.locator('.problems .problem')).toHaveCount(0);
  await expect(page.getByText('U8G2GL_BOUND_POSITION_HAS_CHILDREN')).toHaveCount(0);

  // --- One set, then the other, then back: the children follow each time ---
  await expectDrawnAt(page, 'left');
  await chooseSet(page, 'right');
  await expectDrawnAt(page, 'right');
  await chooseSet(page, 'left');
  await expectDrawnAt(page, 'left');
});
