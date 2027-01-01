/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/panel.spec.ts
 * Purpose: The property panel end to end (ui_spec §9): generated from the
 *          departures project's manifests, it shows the selected element's
 *          fields with geometry first, the element's own props, and the
 *          collapsed *From u8g2gl_obj* group ([Q-10]); with nothing selected,
 *          the screen's own. Each type has its control (§9.1), and each
 *          committed value — Enter, blur, a stepper, a toggle, a choice — is
 *          one undo stop with a one-line diff; typing alone writes nothing,
 *          and reset removes the attribute. A field's help is in a tooltip
 *          behind an ⓘ after its name (§9.2), with a facts line; what a user
 *          must act on stays inline.
 * Description: Each test starts `u8g2gl design` on a fresh copy of the
 *              departures project and selects and edits through the canvas and
 *              the panel, as a user would; undo is the editor's own key.
 */

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FIXTURE, startDesign, type DesignSession } from './support/design-session';
import { bufferText, clickCanvas, litIn, nextFrames, openFile, openShell, placeCaret, selectedNames } from './support/shell';
import type { TestHandle } from '../src/test-hooks';

const SCREEN = 'screens/screen_departures.xml';
/** The departures screen as the fixture has it. */
const PROJECT_TEXT = readFileSync(join(PROJECT_FIXTURE, SCREEN), 'utf8');

/** The lines of the buffer that differ from the fixture's. */
async function changedLines(page: Page): Promise<string[]> {
  const before = PROJECT_TEXT.split('\n');
  return (await bufferText(page, SCREEN)).split('\n').filter((line, i) => line !== before[i]);
}

/**
 * Undo once, with the editor's own key, as a user would. Monaco binds its
 * modifier by the user agent's platform, not the keyboard's, so the key is
 * chosen the same way.
 */
async function undo(page: Page): Promise<void> {
  await page.locator(`.editor-host[data-editor-path="${SCREEN}"] .view-lines`).click();
  const mac = await page.evaluate(() => /Macintosh/.test(navigator.userAgent));
  await page.keyboard.press(mac ? 'Meta+z' : 'Control+z');
}

/** A field of the panel by attribute. */
const field = (page: Page, key: string) => panel(page).locator(`[data-field="${key}"]`);

let session: DesignSession | undefined;
test.afterEach(async () => {
  await session?.stop();
  session = undefined;
});

/** Opens the shell on the departures screen with a still frame. */
async function open(page: Page): Promise<void> {
  session = await startDesign();
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
}

/** The panel's region. */
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' });

test('selecting an element shows its manifest’s fields: geometry first, its own props, and u8g2gl_obj’s collapsed', async ({ page }) => {
  await open(page);
  // sys_clock: 190, 51, 66 × 13.
  await clickCanvas(page, 220, 57);
  await expect(panel(page).locator('.panel-title')).toHaveText('u8g2gl_clock');
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('sys_clock');
  const sections = panel(page).locator('.panel-section');
  // Geometry, its own props, u8g2gl_obj's, its Conditions (ui_spec §9.5a), its Input (§12, ui_spec §9.6),
  // then the child events its manifest declares, read-only (§6.5, D-1 WO2b).
  await expect(sections).toHaveCount(6);
  await expect(sections.nth(3)).toHaveAttribute('data-section', 'flags');
  await expect(sections.nth(4)).toHaveAttribute('data-section', 'input');
  const events = panel(page).locator('details.child-events');
  await expect(events.locator('summary')).toHaveText('Child events');
  await expect(events).not.toHaveAttribute('open', '');
  await expect(events.locator('li').evaluateAll((items) => items.map((item) => item.getAttribute('data-event')))).resolves.toEqual([
    'press',
    'long_press',
    'focus_gained',
    'focus_lost',
    'minute_changed',
    'time_unknown',
  ]);
  await expect(events.locator('select, input, button')).toHaveCount(0);
  await expect(sections.nth(0).locator('.field').evaluateAll((fields) => fields.map((f) => f.getAttribute('data-field')))).resolves.toEqual(['x', 'y', 'width', 'height', 'overflow']);
  // The Style field first: no manifest declares it (§10).
  await expect(sections.nth(1).locator('.field').evaluateAll((fields) => fields.map((f) => f.getAttribute('data-field')))).resolves.toEqual([
    'style',
    'time',
    'format',
    'font',
    'secondary_font',
    'blink',
    'bind_time',
  ]);
  const inherited = panel(page).locator('details.inherited');
  await expect(inherited.locator('summary')).toHaveText('From u8g2gl_obj');
  await expect(inherited).not.toHaveAttribute('open', '');
  // Help is in the field's tooltip, behind its ⓘ (ui_spec §9.2).
  await field(page, 'blink').getByRole('button', { name: 'About blink' }).hover();
  await expect(page.getByRole('tooltip').locator('.field-tooltip-help')).toHaveText('true blinks the colon once a second.');
});

test('with nothing selected the panel shows the screen’s own properties', async ({ page }) => {
  await open(page);
  await expect(panel(page).locator('.panel-title')).toHaveText('<screen>');
  await expect(panel(page).locator('[data-field="name"]')).toBeVisible();
  await expect(panel(page).locator('.panel-note').first()).toHaveText('Display 256×64');
});

test('a property’s help is in a tooltip, on its ⓘ and its name, with its facts; Escape closes it and keeps the selection', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 12, 12); // plat_label, a u8g2gl_label
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('plat_label');
  const longMode = field(page, 'long_mode');
  const info = longMode.getByRole('button', { name: 'About long_mode' });
  const tooltip = page.getByRole('tooltip');
  const helpText =
    'Overflow behaviour when text exceeds the widget width: clip hard-clips at the bounds; dots draws as many whole characters as fit, then an ellipsis, ' +
    'aligned as fitting text is; scroll slides the text to its end and back again; scroll_circular runs it round one way, as a news ticker does. ' +
    'Under those two, text that fits stays still, centred unless align says otherwise. wrap carries on below, on as many lines as the height holds; ' +
    'text still left over ends in an ellipsis. It cannot be used with rotation or scale.';
  const facts = 'enum · clip | dots | scroll | scroll_circular | wrap · default clip';

  // --- No help inline under any field; each field's ⓘ is after its name ---
  await expect(panel(page).locator('.field-help')).toHaveCount(0);
  await expect(panel(page).getByText(helpText)).toHaveCount(0);
  await expect(info).toBeVisible();
  await expect(longMode.locator('.field-label .field-name .field-info')).toHaveCount(1);

  // --- Hover on the ⓘ: the help, then the facts line, beside the panel to its left ---
  const counts = (): Promise<Record<string, number>> => page.evaluate(() => (window as unknown as TestHandle).__u8g2glRenders());
  await nextFrames(page, 2);
  const before = await counts();
  await info.hover();
  await expect(tooltip.locator('.field-tooltip-help')).toHaveText(helpText);
  await expect(tooltip.locator('.field-tooltip-facts')).toHaveText(facts);
  await expect(info).toHaveAttribute('aria-describedby', 'field-tooltip-long_mode');
  const tip = await tooltip.boundingBox();
  const region = await panel(page).boundingBox();
  expect((tip?.x ?? Infinity) + (tip?.width ?? 0)).toBeLessThanOrEqual(region?.x ?? -Infinity);
  // Opening it re-renders that field and nothing else in the panel.
  await nextFrames(page, 2);
  const after = await counts();
  const rendered = Object.keys(after).filter((name) => (after[name] ?? 0) > (before[name] ?? 0) && (name === 'PropertyPanel' || name.startsWith('Panel')));
  expect(rendered).toEqual(['PanelField:long_mode']);
  await page.mouse.move(700, 400);
  await expect(tooltip).toHaveCount(0);
  await expect(info).not.toHaveAttribute('aria-describedby');

  // --- Hover on the name opens the same tooltip ---
  await longMode.locator('label').hover();
  await expect(tooltip.locator('.field-tooltip-help')).toHaveText(helpText);
  await page.mouse.move(700, 400);
  await expect(tooltip).toHaveCount(0);

  // --- Escape on a hovered tooltip, the canvas focused, closes it and nothing else ---
  await longMode.locator('label').hover();
  await expect(tooltip).toHaveCount(1);
  expect(await page.evaluate(() => document.activeElement?.querySelector('canvas.frame') !== null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
  await nextFrames(page, 2);
  expect((await selectedNames(page)).names).toEqual(['plat_label']);

  // --- Keyboard focus opens it; Escape closes it and keeps the selection ---
  await page.mouse.move(700, 400);
  await info.focus();
  await expect(tooltip.locator('.field-tooltip-facts')).toHaveText(facts);
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
  await expect(info).toBeFocused();
  expect((await selectedNames(page)).names).toEqual(['plat_label']);

  // --- The control: with no tooltip open, Escape on the canvas clears the selection ---
  await page.locator('.canvas-frame canvas.frame').evaluate((canvas) => (canvas.closest('[tabindex="0"]') as HTMLElement | null)?.focus());
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await selectedNames(page)).names).toEqual([]);

  // --- What a user must act on stays inline: a disabled reason (a problem: below) ---
  // message_bar, under formation: the second click at that point.
  await clickCanvas(page, 100, 22);
  await clickCanvas(page, 100, 22);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('message_bar');
  await expect(field(page, 'text').locator('.field-reason')).toBeVisible();
  await expect(tooltip).toHaveCount(0);
});

test('typing in a field writes nothing until Enter; the commit is a one-line diff and one undo stop', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57); // sys_clock
  const x = field(page, 'x').getByRole('textbox', { name: 'x' });
  await x.fill('180');
  await page.waitForTimeout(100);
  expect(await bufferText(page, SCREEN)).toBe(PROJECT_TEXT);
  await x.press('Enter');
  await expect.poll(() => changedLines(page)).toEqual([
    '        <u8g2gl_clock name="sys_clock" x="180" y="51" width="66" height="13" font="u8g2_font_6x10_mr" format="hh_mm_ss" blink="false" bind_time="system_time" />',
  ]);
  await expect(page.locator('.selection-geometry')).toHaveText('sel 180,51 66×13');
  await undo(page);
  await expect.poll(() => bufferText(page, SCREEN)).toBe(PROJECT_TEXT);
});

test('blur commits, Escape abandons the draft, and a draft the type refuses is flagged as typed and not written', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57);
  const width = field(page, 'width').getByRole('textbox', { name: 'width' });
  await width.fill('60');
  await width.press('Escape');
  await width.blur();
  expect(await bufferText(page, SCREEN)).toBe(PROJECT_TEXT);
  await expect(width).toHaveValue('66');

  await width.fill('6x');
  await expect(width).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page, 'width').locator('.field-problem.draft')).toContainText('integer');
  await width.press('Enter');
  await width.blur();
  expect(await bufferText(page, SCREEN)).toBe(PROJECT_TEXT);

  await width.fill('60');
  await width.blur();
  await expect.poll(async () => (await changedLines(page))[0]).toContain('width="60"');
});

test('each stepper click commits one value and one undo stop', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57);
  await field(page, 'y').getByRole('button', { name: 'y − 1' }).click();
  await expect.poll(async () => (await changedLines(page))[0]).toContain('y="50"');
  await field(page, 'y').getByRole('button', { name: 'y − 1' }).click();
  await expect.poll(async () => (await changedLines(page))[0]).toContain('y="49"');
  await undo(page);
  await expect.poll(async () => (await changedLines(page))[0]).toContain('y="50"');
  await undo(page);
  await expect.poll(() => bufferText(page, SCREEN)).toBe(PROJECT_TEXT);
});

test('a toggle, a segmented control and a dropdown each commit their choice; reset removes the attribute', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57); // sys_clock: blink="false", format="hh_mm_ss"
  const blink = field(page, 'blink').getByRole('switch', { name: 'blink' });
  await expect(blink).toHaveAttribute('aria-checked', 'false');
  await blink.click();
  await expect.poll(async () => (await changedLines(page))[0]).toContain('blink="true"');
  await expect(blink).toHaveAttribute('aria-checked', 'true');

  // Two options: a segmented control.
  await field(page, 'format').getByRole('button', { name: 'hh_mm', exact: true }).click();
  await expect.poll(async () => (await changedLines(page))[0]).toContain('format="hh_mm"');

  // A font: a dropdown of the project's fonts, built-ins with their pixel heights.
  await expect(field(page, 'font').getByRole('combobox', { name: 'font' }).locator('option')).toContainText(['u8g2_font_6x10_mr · 10 px', 'u8g2_font_helvR08_tr · 11 px']);
  await expect(panel(page).locator('.panel-note', { hasText: 'Font heights' })).toHaveCount(0);
  await field(page, 'font').getByRole('combobox', { name: 'font' }).selectOption('u8g2_font_helvR08_tr');
  await expect.poll(async () => (await changedLines(page))[0]).toContain('font="u8g2_font_helvR08_tr"');

  // Reset: the attribute goes, and the field shows the default, greyed.
  await field(page, 'blink').getByRole('button', { name: 'Reset blink' }).click();
  await expect.poll(async () => (await changedLines(page))[0]).not.toContain('blink=');
  await expect(field(page, 'blink')).toHaveAttribute('data-written', 'false');
  await expect(field(page, 'blink').getByRole('button', { name: 'Reset blink' })).toHaveCount(0);
});

test('a label’s valign is a segmented control; each value commits one line and moves the text on the canvas', async ({ page }) => {
  // The formation draws across rows 17..48 at every column, so it is left out
  // here: what is lit beside the platform number is then the number alone.
  const text = PROJECT_TEXT.split('\n').filter((line) => !line.includes('name="formation"')).join('\n');
  session = await startDesign({ files: { [SCREEN]: text } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  const changed = async (): Promise<string[]> => {
    const before = text.split('\n');
    return (await bufferText(page, SCREEN)).split('\n').filter((line, i) => line !== before[i]);
  };

  // plat_num: 4, 20, 20 × 24, helvR08 (an 11 px glyph box), drawing "9". The
  // spare height is 13 rows: centred, the glyph box spans rows 26..36; at the
  // top, 20..30; at the bottom, 33..43. The two bands below are inside the
  // box's columns and clear of the centred glyph box.
  await placeCaret(page, SCREEN, 'name="plat_num"');
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('plat_num');
  const valign = field(page, 'valign');
  await expect(valign.locator('.segmented button')).toHaveText(['top', 'center', 'bottom']);
  await expect(valign).toHaveAttribute('data-written', 'false');
  const upper = { x: 4, y: 20, width: 20, height: 6 };
  const lower = { x: 4, y: 38, width: 20, height: 6 };
  await nextFrames(page, 2);
  expect(await litIn(page, upper)).toBe(0);
  expect(await litIn(page, lower)).toBe(0);

  // --- top: one line, and the text drawn in the upper band, not the lower ---
  await valign.getByRole('button', { name: 'top', exact: true }).click();
  await expect.poll(changed).toEqual([expect.stringContaining('valign="top"')]);
  await expect.poll(async () => litIn(page, upper)).toBeGreaterThan(0);
  expect(await litIn(page, lower)).toBe(0);

  // --- bottom: the same line rewritten, and the text drawn in the lower band ---
  await valign.getByRole('button', { name: 'bottom', exact: true }).click();
  await expect.poll(changed).toEqual([expect.stringContaining('valign="bottom"')]);
  await expect.poll(async () => litIn(page, lower)).toBeGreaterThan(0);
  expect(await litIn(page, upper)).toBe(0);

  // --- Reset: the attribute goes, and the text is centred again ---
  await valign.getByRole('button', { name: 'Reset valign' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toBe(text);
  await expect.poll(async () => litIn(page, lower)).toBe(0);
  expect(await litIn(page, upper)).toBe(0);
});

test('a progress bar’s border is a number; 0 commits one line and the canvas fills the whole box', async ({ page }) => {
  // A bar in the formation's place (the formation left out), clear of every
  // other element: 40, 36, 100 × 8, half full, solid.
  const bar = '        <u8g2gl_progress_bar name="bar" x="40" y="36" width="100" height="8" value="50" fill_style="solid" />';
  const text = PROJECT_TEXT.split('\n')
    .map((line) => (line.includes('name="formation"') ? bar : line))
    .join('\n');
  session = await startDesign({ files: { [SCREEN]: text } });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  const changed = async (): Promise<string[]> => {
    const before = text.split('\n');
    return (await bufferText(page, SCREEN)).split('\n').filter((line, i) => line !== before[i]);
  };

  await placeCaret(page, SCREEN, 'name="bar"');
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('bar');
  const border = field(page, 'border').getByRole('textbox', { name: 'border' });
  await expect(border).toHaveAttribute('placeholder', '1');
  await expect(field(page, 'border')).toHaveAttribute('data-written', 'false');

  // Framed: the frame is lit along the whole top and bottom edges, the
  // unfilled half included. Unframed, those pixels are the empty half of the
  // fill. The fill's own top row is the frame's row plus one, framed, and the
  // box's top row, unframed.
  const unfilledTopEdge = { x: 100, y: 36, width: 39, height: 1 };
  const unfilledBottomEdge = { x: 100, y: 43, width: 39, height: 1 };
  const filledTopRow = { x: 41, y: 36, width: 49, height: 1 };
  await nextFrames(page, 2);
  expect(await litIn(page, unfilledTopEdge)).toBe(39);
  expect(await litIn(page, unfilledBottomEdge)).toBe(39);

  // --- 0: one line, no frame, and the fill from the box's own corner ---
  await border.fill('0');
  await border.press('Enter');
  await expect.poll(changed).toEqual([expect.stringContaining('border="0"')]);
  await expect.poll(async () => litIn(page, unfilledTopEdge)).toBe(0);
  expect(await litIn(page, unfilledBottomEdge)).toBe(0);
  // Half of the full 100 px width, every one of the 8 rows: the whole box's
  // left half, and nothing right of it.
  expect(await litIn(page, filledTopRow)).toBe(49);
  expect(await litIn(page, { x: 40, y: 36, width: 50, height: 8 })).toBe(400);
  expect(await litIn(page, { x: 90, y: 36, width: 50, height: 8 })).toBe(0);

  // --- Reset: the attribute goes, and the frame is back ---
  await field(page, 'border').getByRole('button', { name: 'Reset border' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toBe(text);
  await expect.poll(async () => litIn(page, unfilledTopEdge)).toBe(39);
});

test('a binding’s dropdown offers only subjects of a type it accepts, and choosing one binds it', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57); // sys_clock: bind_time takes a time subject
  const bindTime = field(page, 'bind_time').getByRole('combobox', { name: 'bind_time' });
  const options = await bindTime.locator('option').allTextContents();
  // The subjects, then Declare a subject… ([FD-5], U-1 WO3).
  expect(options).toEqual(['not bound', 'system_time · time', 'Declare a subject…']);
  // message_bar's bind_text accepts string or int subjects. formation is drawn
  // over it, so the second click at that point cycles down to it.
  await clickCanvas(page, 100, 22);
  await clickCanvas(page, 100, 22);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('message_bar');
  const bindText = field(page, 'bind_text').getByRole('combobox', { name: 'bind_text' });
  expect(await bindText.locator('option').allTextContents()).toEqual([
    'not bound',
    'platform · string',
    'row0_time · string',
    'row0_dest · string',
    'row0_status · string',
    'box_fill · int',
    'message_text · string',
    'Declare a subject…',
  ]);
  await bindText.selectOption('row0_dest');
  await expect.poll(async () => (await changedLines(page))[0]).toContain('bind_text="row0_dest"');
});

/** The fixture's globals with one constant, and its screen with an expression and an anchor. */
function guidanceProject(): Record<string, string> {
  const globals = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace('<globals>', '<globals>\n    <consts>\n        <int name="margin" value="4" />\n    </consts>');
  const screen = PROJECT_TEXT.replace('name="sys_clock" x="190"', 'name="sys_clock" x="#margin + 186"').replace('name="plat_label" x="5"', 'name="plat_label" right="233"');
  return { 'globals.xml': globals, [SCREEN]: screen };
}

/** Opens the shell on the guidance project's screen, frozen. */
async function openGuidance(page: Page): Promise<string> {
  const files = guidanceProject();
  session = await startDesign({ files });
  await openShell(page, session.url);
  await openFile(page, SCREEN);
  await page.getByRole('button', { name: /live/ }).click();
  return files[SCREEN] ?? '';
}

test('an expression offers Detach, which writes the literal the scene computed as one undo stop, and Edit in XML', async ({ page }) => {
  const original = await openGuidance(page);
  await clickCanvas(page, 220, 57); // sys_clock, at #margin + 186 = 190
  const x = field(page, 'x');
  await expect(x.locator('.field-reason')).toContainText('x is computed from #margin + 186');
  await x.getByRole('button', { name: 'Detach' }).click();
  await expect.poll(() => bufferText(page, SCREEN)).toBe(original.replace('x="#margin + 186"', 'x="190"'));
  await expect(x.getByRole('button', { name: 'Detach' })).toHaveCount(0);
  await undo(page);
  await expect.poll(() => bufferText(page, SCREEN)).toBe(original);

  // Edit in XML: the editor takes the keyboard, its caret at the start of the
  // expression, so what is typed next lands there.
  await clickCanvas(page, 220, 57);
  await x.getByRole('button', { name: 'Edit in XML' }).click();
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('.monaco-editor') != null)).toBe(true);
  await page.keyboard.type('(');
  await expect.poll(() => bufferText(page, SCREEN)).toBe(original.replace('x="#margin + 186"', 'x="(#margin + 186"'));
});

test('right disables x and bind_text disables text, each with its reason, and Edit in XML shows what disabled it', async ({ page }) => {
  const original = await openGuidance(page);
  await clickCanvas(page, 12, 12); // plat_label, anchored by right="233"
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('plat_label');
  const x = field(page, 'x');
  await expect(x).toHaveAttribute('data-disabled', 'true');
  await expect(x.getByRole('textbox', { name: 'x' })).toBeDisabled();
  await expect(x.locator('.field-reason')).toHaveText(
    `x is set by right="233": the element is anchored to its container's right edge, and setting both would position it twice.`,
  );
  await expect(field(page, 'y')).toHaveAttribute('data-disabled', 'false');
  await x.getByRole('button', { name: 'Edit in XML' }).click();
  await page.keyboard.type('1');
  await expect.poll(() => bufferText(page, SCREEN)).toBe(original.replace('right="233"', 'right="1233"'));

  // message_bar, under formation: the second click at that point.
  await clickCanvas(page, 100, 22);
  await clickCanvas(page, 100, 22);
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('message_bar');
  const text = field(page, 'text');
  await expect(text).toHaveAttribute('data-disabled', 'true');
  await expect(text.locator('.field-reason')).toHaveText(
    "text is bound to 'message_text' by bind_text: the subject's value replaces it, so edit the binding or the sample data instead.",
  );
  await expect(text.getByRole('button', { name: 'Detach' })).toHaveCount(0);
  await expect(text.getByRole('button', { name: 'Edit in XML' })).toBeVisible();
});

test('a value the validator rejects is flagged at its field, with the validator’s reason', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57); // sys_clock, x 190, 66 wide
  // A negative width is an error at the attribute. (Past the panel's edge is a
  // warning at the element, design_spec [D-20], so it marks no field.)
  const width = field(page, 'width');
  await width.getByRole('textbox', { name: 'width' }).fill('-5');
  await width.getByRole('textbox', { name: 'width' }).press('Enter');
  await expect(width.locator('.field-problem.error')).toHaveCount(1);
  await expect(width.locator('.field-problem.error')).toContainText('display is 256px wide');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(field(page, 'height').locator('.field-problem')).toHaveCount(0);
});

test('overflow sits beside the geometry, shows its default, and writes visible as one attribute (§11.3)', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 220, 57); // sys_clock, which does not write overflow
  const geometry = panel(page).locator('.panel-section[data-section="geometry"]');
  const overflow = geometry.locator('[data-field="overflow"]');
  await expect(overflow).toHaveAttribute('data-written', 'false');
  await expect(overflow.getByRole('button', { name: 'clip', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await overflow.getByRole('button', { name: 'About overflow' }).hover();
  await expect(page.getByRole('tooltip').locator('.field-tooltip-help')).toContainText("visible, its container's clip");

  await overflow.getByRole('button', { name: 'visible', exact: true }).click();
  await expect.poll(async () => (await changedLines(page))[0]).toContain('overflow="visible"');
  expect(await changedLines(page)).toHaveLength(1);
  await expect(overflow).toHaveAttribute('data-written', 'true');
  await expect(panel(page).locator('.problem, .field-error')).toHaveCount(0);
});

test('a prop at its default is greyed with no reset; a collection widget states its storage, a framework one no RAM line', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 100, 5); // row0, a wd_service_list: max_rows written, max_cols not
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('row0');
  const maxCols = field(page, 'max_cols');
  await expect(maxCols).toHaveAttribute('data-written', 'false');
  await expect(maxCols.getByRole('textbox', { name: 'max_cols' })).toHaveAttribute('placeholder', '6');
  await expect(maxCols.getByRole('textbox', { name: 'max_cols' })).toHaveClass(/default/);
  await expect(maxCols.getByRole('button', { name: 'Reset max_cols' })).toHaveCount(0);
  await expect(field(page, 'max_rows').getByRole('button', { name: 'Reset max_rows' })).toBeVisible();
  // The author's help as written, now true: max_rows sizes the storage, and
  // the panel's line states the figure §18 reports for it (§9.2).
  await field(page, 'max_rows').getByRole('button', { name: 'About max_rows' }).hover();
  await expect(page.getByRole('tooltip').locator('.field-tooltip-help')).toHaveText('Row capacity. Determines allocated RAM.');
  await expect(panel(page).locator('.panel-note', { hasText: 'RAM 152 bytes for rows: 1 row × 152 bytes' })).toBeVisible();
  await expect(panel(page).locator('.panel-note', { hasText: 'RAM cost not reported for project widgets' })).toHaveCount(0);

  await clickCanvas(page, 220, 57); // sys_clock, a framework widget
  await expect(panel(page).locator('.panel-note', { hasText: 'RAM' })).toHaveCount(0);
});

test("a collection widget's RAM line follows its capacity as it is edited (§9.2)", async ({ page }) => {
  await open(page);
  await clickCanvas(page, 100, 5); // row0, max_rows="1"
  await expect(panel(page).locator('.panel-note', { hasText: 'RAM 152 bytes for rows' })).toBeVisible();
  const maxRows = field(page, 'max_rows').getByRole('textbox', { name: 'max_rows' });
  await maxRows.fill('10');
  await maxRows.press('Enter');
  await expect(panel(page).locator('.panel-note', { hasText: 'RAM 1520 bytes for rows: 10 rows × 152 bytes' })).toBeVisible();
  expect(await changedLines(page)).toEqual([expect.stringContaining('max_rows="10"')]);
});

test('several selected: shared fields show a common value or mixed, geometry their box read-only, and a commit to all is one undo stop', async ({ page }) => {
  await open(page);
  await clickCanvas(page, 12, 12); // plat_label: helvR08
  await clickCanvas(page, 100, 5, ['Shift']); // row0: 6x10
  await expect(panel(page).locator('.panel-title')).toHaveText('2 elements');
  await expect(panel(page).locator('.panel-subtitle')).toHaveText('plat_label, row0');
  // Geometry: the box around both, read-only.
  await expect(field(page, 'x').getByRole('textbox', { name: 'x' })).toHaveValue('5');
  await expect(field(page, 'width').getByRole('textbox', { name: 'width' })).toHaveValue('251');
  await expect(field(page, 'x').getByRole('textbox', { name: 'x' })).toBeDisabled();
  // Only what both have: a label's text is not a list's.
  await expect(field(page, 'text')).toHaveCount(0);
  await expect(field(page, 'max_rows')).toHaveCount(0);
  const font = field(page, 'font').getByRole('combobox', { name: 'font' });
  await expect(font).toHaveValue('\n(mixed)');
  await expect(field(page, 'font')).toHaveAttribute('data-mixed', 'true');
  await font.selectOption('u8g2_font_6x10_mr');
  await expect.poll(() => changedLines(page)).toEqual([
    '        <u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" font="u8g2_font_6x10_mr" text="Plat" align="center" />',
  ]);
  await expect(font).toHaveValue('u8g2_font_6x10_mr');
  await font.selectOption('u8g2_font_helvR08_tr');
  await expect.poll(async () => (await changedLines(page)).length).toBe(1);
  expect((await changedLines(page))[0]).toContain('name="row0" x="32" y="0" width="224" height="16" font="u8g2_font_helvR08_tr"');
  await undo(page);
  await expect.poll(() => changedLines(page)).toEqual([
    '        <u8g2gl_label name="plat_label" x="5" y="6" width="18" height="13" font="u8g2_font_6x10_mr" text="Plat" align="center" />',
  ]);
});

test('every manifest prop of the departures project is editable from the panel', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  const names = ['plat_box', 'plat_label', 'plat_num', 'header_sep', 'row0', 'message_bar', 'formation', 'services', 'sys_clock'];
  const edited: string[] = [];
  for (const name of names) {
    // --- Select it through the XML, as the caret does ---
    await placeCaret(page, SCREEN, `name="${name}"`);
    await expect(panel(page).locator('.panel-subtitle')).toHaveText(name);
    const inherited = panel(page).locator('details.inherited');
    if ((await inherited.count()) > 0) await inherited.locator('summary').click();

    // --- Every field, in panel order; one held by a binding after it is unbound ---
    const keys = await panel(page).locator('.field').evaluateAll((fields) => fields.map((f) => f.getAttribute('data-field') ?? ''));
    const held: string[] = [];
    for (const key of keys) {
      if ((await field(page, key).getAttribute('data-disabled')) === 'true') {
        held.push(key);
        continue;
      }
      await editField(page, name, key);
      edited.push(`${name}.${key}`);
    }
    for (const key of held) {
      if ((await field(page, `bind_${key}`).getAttribute('data-written')) === 'true') {
        await field(page, `bind_${key}`).getByRole('button', { name: `Reset bind_${key}` }).click();
      }
      await expect(field(page, key)).toHaveAttribute('data-disabled', 'false');
      await editField(page, name, key);
      edited.push(`${name}.${key}`);
    }
    expect(keys.length, `${name} has fields`).toBeGreaterThan(0);
  }
  console.log(`edited ${edited.length} fields from the panel across ${names.length} elements`);
  expect(new Set(edited).size).toBe(edited.length);
});

// editField
// Commits a new value to one field through its control, and waits for the
// element's line to carry it.
//   name — the selected element
//   key  — the field
async function editField(page: Page, name: string, key: string): Promise<void> {
  const control = field(page, key);
  let expected: string;
  if ((await control.getByRole('switch').count()) > 0) {
    const on = (await control.getByRole('switch').getAttribute('aria-checked')) === 'true';
    await control.getByRole('switch').click();
    expected = `${key}="${on ? 'false' : 'true'}"`;
  } else if ((await control.locator('.segmented').count()) > 0) {
    const choice = control.locator('.segmented button[aria-pressed="false"]').first();
    expected = `${key}="${await choice.textContent()}"`;
    await choice.click();
  } else if ((await control.getByRole('combobox').count()) > 0) {
    const select = control.getByRole('combobox');
    const current = await select.inputValue();
    const values = await select.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
    const choice = values.find((value) => value !== '' && value !== current && !value.startsWith('\n'));
    if (choice === undefined) {
      // The only choice is already made (one time subject, bound): the other
      // edit a dropdown makes is to unset it.
      await select.selectOption('');
      await expect.poll(async () => elementLine(page, name), { message: `${name}.${key}` }).not.toContain(`${key}="`);
      return;
    }
    await select.selectOption(choice);
    expected = `${key}="${choice}"`;
  } else {
    const input = control.getByRole('textbox', { name: key });
    const type = (await input.locator('xpath=ancestor::*[@data-field][1]').locator('.stepper').count()) > 0 ? 'int' : 'string';
    const value = type === 'int' ? String(3 + (key.length % 5)) : `edited ${key}`;
    await input.fill(value);
    await input.press('Enter');
    expected = `${key}="${value}"`;
  }
  await expect.poll(async () => elementLine(page, name), { message: `${name}.${key}` }).toContain(expected);
}

/** The buffer's line that writes the named element. */
async function elementLine(page: Page, name: string): Promise<string> {
  return (await bufferText(page, SCREEN)).split('\n').find((line) => line.includes(`name="${name}"`)) ?? '';
}

test('an image field is a picker of the project’s images, each drawn at 1:1, and choosing one commits it', async ({ page }) => {
  const xbm = (name: string, bits: string): string => `#define ${name}_width 8\n#define ${name}_height 8\nstatic unsigned char ${name}_bits[] = {\n   ${bits} };\n`;
  const globals = readFileSync(join(PROJECT_FIXTURE, 'globals.xml'), 'utf8').replace(
    '</globals>',
    '    <images>\n        <xbm name="icon_a" src="images/a.xbm" />\n        <xbm name="icon_b" src="images/b.xbm" />\n        <xbm name="icon_c" src="images/c.xbm" />\n    </images>\n</globals>',
  );
  const screen = PROJECT_TEXT.replace('    </view>', '        <u8g2gl_xbm name="icon" x="240" y="0" width="8" height="8" src="icon_a" />\n    </view>');
  session = await startDesign({
    files: {
      'globals.xml': globals,
      [SCREEN]: screen,
      'images/a.xbm': xbm('a', '0x00, 0x18, 0x24, 0x42, 0x00, 0x18, 0x00, 0x00'),
      'images/b.xbm': xbm('b', '0xff, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0xff'),
      'images/c.xbm': xbm('c', '0x01, 0x02').replace('_height 8', '_height 2'),
    },
  });
  // Not openShell: a project's images are compiled into its own editor Wasm,
  // and this session has no toolchain to build one, so the framework Wasm
  // refuses the scene and there is no live frame to wait for. The panel does
  // not need one: it reads the text and the page's compiled assets.
  await page.goto(session.url);
  await openFile(page, SCREEN);
  await placeCaret(page, SCREEN, 'name="icon"');
  const src = field(page, 'src');
  await expect(src.locator('.image-picker button')).toHaveCount(3);
  await expect(src.getByRole('button', { name: /icon_a/ })).toHaveAttribute('aria-pressed', 'true');
  // 1:1: one canvas pixel per image pixel, laid out at that size.
  const thumbnail = src.locator('canvas[data-image="icon_b"]');
  await expect(thumbnail).toHaveJSProperty('width', 8);
  expect((await thumbnail.boundingBox())?.width).toBe(8);
  const lit = await thumbnail.evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')?.getImageData(0, 0, 8, 8).data ?? new Uint8ClampedArray();
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 0) > 128) count++;
    return count;
  });
  expect(lit).toBe(28); // b's frame: 8 + 8 + 2 × 6
  await src.getByRole('button', { name: /icon_b/ }).click();
  await expect.poll(async () => (await changedLines(page)).find((line) => line.includes('name="icon"')) ?? '').toContain('src="icon_b"');
  // One of another size brings its size with it, and nothing else sets it.
  await src.getByRole('button', { name: /icon_c/ }).click();
  await expect.poll(() => elementLine(page, 'icon')).toContain('width="8" height="2" src="icon_c"');
  await expect(field(page, 'width').locator('input')).toBeDisabled();
});
