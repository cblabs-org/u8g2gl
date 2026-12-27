/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/widget-collections.spec.ts
 * Purpose: A layout + C++ widget's `<data>` and static-child `<element>`
 *          declared from the `<api>` editor alone (ui_spec §7.2), end to end:
 *          neither is XML-only. Each declaration is one undo stop in the
 *          manifest, the project validates clean, and the instance-side
 *          editors take the declarations as they take a hand-written
 *          manifest's.
 * Description: The departures project, fresh. New widget… (Layout + C++)
 *              makes `wd_board`; Add data… declares `headlines` with a new
 *              capacity prop and two fields, Add static child… a `column`
 *              with two args. Placed on the departures screen, a column is
 *              added in the Properties panel's static-children table and a
 *              row in the Sample data view. Then every declaration is undone,
 *              one step each, back to New widget…'s manifest. No class is
 *              compiled, so no toolchain is needed.
 */

import { expect, test, type Page } from '@playwright/test';
import { startDesign, type DesignSession } from './support/design-session';
import { bufferText, dropTag, openShell, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const WIDGET = 'widgets/wd_board/wd_board.xml';
const SCREEN = 'screens/screen_departures.xml';
const SET = 'samples/typical.json';

let session: DesignSession;

test.afterEach(async () => {
  await session.stop();
});

/** The property panel. */
const panel = (page: Page) => page.locator('.property-panel');

// problemCount
// The Problems list's length, every severity: validate's errors and warnings.
function problemCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as TestHandle).__u8g2gl.problems.get().length);
}

// commit
// Types into a table cell and commits it with Enter, as the panel's cells take a value.
async function commit(page: Page, label: string, value: string): Promise<void> {
  const cell = panel(page).getByLabel(label, { exact: true });
  await cell.fill(value);
  await cell.press('Enter');
}

test('a layout + C++ widget’s <data> and static child are declared in the panel, validate clean, fill on a screen, and undo one step each', async ({ page }) => {
  session = await startDesign();
  await openShell(page, session.url);
  // The project as shipped validates clean, so any problem below is the widget's.
  await expect.poll(() => problemCount(page)).toBe(0);

  // --- New widget… (Layout + C++, the default) ---
  await page.getByRole('button', { name: 'New widget…' }).click();
  const form = page.getByRole('form', { name: 'New widget' });
  await expect(form.getByRole('radio', { name: 'Layout + C++' })).toBeChecked();
  await form.getByLabel('Widget name').fill('wd_board');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText('widget wd_board');
  await expect(panel(page).locator('.widget-data')).toBeVisible();
  // Add prop stays disabled on a widget with C++.
  await expect(panel(page).getByRole('button', { name: 'Add prop' })).toBeDisabled();
  const snapshots = [await bufferText(page, WIDGET)];
  // step
  // Waits for one action's text, then keeps it, so undo can be checked against each.
  const step = async (expected: (text: string) => boolean): Promise<void> => {
    await expect.poll(async () => expected(await bufferText(page, WIDGET))).toBe(true);
    snapshots.push(await bufferText(page, WIDGET));
  };

  // --- Add data…: name, the suggested access, and a new capacity prop ---
  await panel(page).getByRole('button', { name: 'Add data…' }).click();
  const data = panel(page).getByRole('form', { name: 'Add data' });
  await data.getByLabel('Data name').fill('headlines');
  await expect(data.getByLabel('Data access')).toHaveValue('add_headline');
  await expect(data.getByLabel('Data capacity', { exact: true })).toHaveValue('+new');
  await expect(data.getByLabel('Data capacity new prop name')).toHaveValue('max_headlines');
  await data.getByLabel('Data help').fill('The headlines, in order.');
  await data.getByRole('button', { name: 'Add' }).click();
  await step(
    (text) =>
      text.includes('<prop name="max_headlines" type="int" default="4" />') &&
      text.includes('<data name="headlines" access="add_headline" capacity="max_headlines" help="The headlines, in order." />'),
  );

  // --- Two fields: a string text, an int priority ---
  await panel(page).getByRole('button', { name: 'Add field to headlines' }).click();
  await step((text) => text.includes('<field name="field_1" type="string" max_len="32" />'));
  await commit(page, 'headlines field_1 name', 'text');
  await step((text) => text.includes('<field name="text" type="string" max_len="32" />'));
  await panel(page).getByRole('button', { name: 'Add field to headlines' }).click();
  await step((text) => text.includes('<field name="field_2" type="string" max_len="32" />'));
  await commit(page, 'headlines field_2 name', 'priority');
  await step((text) => text.includes('<field name="priority" type="string" max_len="32" />'));
  await panel(page).getByLabel('headlines priority type').selectOption('int');
  await step((text) => text.includes('<field name="priority" type="int" />'));

  // --- Add static child…: a column with an int width and an enum align ---
  await panel(page).getByRole('button', { name: 'Add static child…' }).click();
  const child = panel(page).getByRole('form', { name: 'Add static child' });
  await child.getByLabel('Static child name').fill('column');
  await expect(child.getByLabel('Static child access')).toHaveValue('add_column');
  await child.getByRole('button', { name: 'Add' }).click();
  await step((text) => text.includes('<element name="column" access="add_column" />'));
  await panel(page).getByRole('button', { name: 'Add arg to column' }).click();
  await step((text) => text.includes('<arg name="arg_1" type="int" />'));
  await commit(page, 'column arg_1 name', 'width');
  await step((text) => text.includes('<arg name="width" type="int" />'));
  await panel(page).getByRole('button', { name: 'Add arg to column' }).click();
  await step((text) => text.includes('<arg name="arg_2" type="int" />'));
  await commit(page, 'column arg_2 name', 'align');
  await step((text) => text.includes('<arg name="align" type="int" />'));
  await panel(page).getByLabel('column align type').selectOption('enum');
  await step((text) => text.includes('<arg name="align" type="enum" />'));
  // An enum with no values is the validator's problem, shown on its row, until it has some.
  await expect(panel(page).locator('.element-arg[data-arg-name="align"] .field-problem')).toContainText('enum with no values');
  await commit(page, 'column align values', 'left,right');
  await step((text) => text.includes('<arg name="align" type="enum" values="left,right" />'));

  // --- validate 0/0, and the C++ untouched ---
  await expect.poll(() => problemCount(page)).toBe(0);
  const hpp = session.read('widgets/wd_board/wd_board.hpp');
  expect(hpp).not.toContain('add_headline');
  expect(hpp).not.toContain('add_column');

  // --- Placed on a screen: a column in the static-children table ---
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.click(`.sidebar .file[data-path="${SCREEN}"]`);
  await expect(page.locator('.canvas-toolbar .screen-name')).not.toHaveText(/^widget /);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dropTag(page, 'wd_board', 200, 20);
  await expect.poll(async () => bufferText(page, SCREEN)).toMatch(/<wd_board name="board_\d+"/);
  const instance = /<wd_board name="(board_\d+)"/.exec(await bufferText(page, SCREEN))![1]!;
  await expect.poll(async () => (await selectedNames(page)).names).toEqual([instance]);
  const columns = panel(page).locator('[data-static-tag="column"]');
  await columns.getByRole('button', { name: 'Add <column>' }).click();
  await expect.poll(async () => bufferText(page, SCREEN)).toMatch(/<column width="0" align="left" \/>/);
  await expect.poll(() => problemCount(page)).toBe(0);

  // --- And a row in the Sample data view ---
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'Data', exact: true }).click();
  const view = page.getByRole('complementary', { name: 'Data', exact: true });
  await view.getByRole('button', { name: 'New…' }).click();
  await view.getByRole('form', { name: 'New set' }).getByRole('textbox').fill('typical');
  await view.getByRole('button', { name: 'Create', exact: true }).click();
  const collection = view.locator(`.sample-collection[data-collection="${instance}"]`);
  // The instance is selected, so its grid is already open (as selecting a collection on the canvas opens it).
  await expect(collection.locator('.sample-capacity')).toHaveText('0 / 4');
  await collection.getByRole('button', { name: '+ Row' }).click();
  const text = collection.locator('table.sample-grid').getByRole('textbox', { name: 'text of row 1' });
  await text.fill('Delayed');
  await text.press('Enter');
  await expect
    .poll(async () => JSON.parse(await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.textOf(path) ?? '{}', SET)).rows?.[SCREEN]?.[instance])
    .toEqual([{ text: 'Delayed', priority: 0 }]);

  // --- Each declaration undoes in one step, back to New widget…'s manifest ---
  for (let at = snapshots.length - 2; at >= 0; at -= 1) {
    await page.evaluate((path) => (window as unknown as TestHandle).__u8g2gl.documents.modelOf(path)?.undo(), WIDGET);
    expect(await bufferText(page, WIDGET)).toBe(snapshots[at]);
  }
});
