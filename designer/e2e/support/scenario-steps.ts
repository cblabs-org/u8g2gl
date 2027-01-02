/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/scenario-steps.ts
 * Purpose: The steps a scenario test is written in, each one a thing an
 *          author does in the designer, done the way they do it: clicks, keys,
 *          typing and the browser's own drag and drop. The UI knowledge lives
 *          here, so a change to the designer's chrome means fixing one step,
 *          not every scenario (S-1 PLAN, "Costs").
 * Description: The one step outside the designer is `initProject`, the built
 *              CLI's `u8g2gl init`, as an author starts. Every other step
 *              acts through Playwright's input only and never through the
 *              test hook (`scripts/check-scenario-ui-only.mjs` holds this
 *              module to that), and waits on the condition that shows the
 *              step took effect, never on a sleep: a step returns once the
 *              designer shows its result.
 *              Reads (Problems, buffers, the build, the frame) come from
 *              `scenario-read.ts`.
 *              Under the tutorial flag, each step also photographs the
 *              control it uses, outlined (a step vignette, D-1 WO5), and
 *              {@link tutorialShot} writes those under the next anchor; with
 *              the flag off a step does exactly what it does without it.
 *
 * Exports:
 * - Scenario:          A project being built, its server and its page
 * - InitOptions:       Options for {@link initProject}
 * - BUILD_TIMEOUT:     How long an editor build may take
 * - initProject():     `u8g2gl init` in a fresh folder, then the designer on it
 * - chooseDisplay():   The canvas's "Choose a display…", searched and chosen
 * - openScreen():      Show a screen on the canvas, from the Explorer
 * - drop():            Drag a Palette tile onto a device pixel of the canvas
 * - dragOnCanvas():    Drag on the canvas from one device pixel to another: a handle, or what is under it
 * - select():          Select an element by name, from the Explorer's element tree
 * - setField():        Set a property in the Properties panel
 * - declareSubject():  "Declare a subject…" from a binding's control
 * - newScreen():       "New screen…" from the Explorer
 * - newWidget():       "New widget…" from the Explorer
 * - placeWidget():     Drop a project widget onto a screen
 * - setProp():         Set a placed widget's prop in the Properties panel
 * - resetField():      A property's Reset, so its default or a style applies
 * - addProp():         Add prop, typed and named, in widget context
 * - fromProp():        A field taken "from prop" in widget context
 * - addStyle():        + Style in globals.xml's form, named and set
 * - addConstant():     + Int constant in globals.xml's form, named and valued
 * - addEnumSubject():  + Enum subject in globals.xml's subjects table, named, its values and initial value set
 * - changeBuiltinFont(): A <builtin>'s Change font…, chosen in the picker and renamed everywhere
 * - selectNothing():   A click on the canvas, then Esc: nothing selected
 * - checkFocusRing():  The shown screen's focus ring, which dropped controls joined
 * - addEvent():        An event added to the selection from its Input section
 * - addCondition():    A flag condition added from the selection's Conditions
 * - startInputPreview(): The canvas's input preview, started
 * - previewStep():     One input preview button, and the screen and focus it leads to
 * - stopInputPreview(): The input preview, stopped
 * - addSampleSet():    A new sample set in the Sample data view, with values (text, number, enum or bool)
 * - replaceInSetText(): Text replaced in a sample set's own tab, with the editor's Find and Replace
 * - DataField, DataBlock: A `<data>` block as Add data… declares it
 * - addData():         Add data… in widget context: a `<data>` block, its capacity prop and fields
 * - StaticChildArg:    A static child's argument
 * - addStaticChild():  Add static child… in widget context: an `<element>` type and its args
 * - addStaticChildRow(): Add <tag> on the selected instance, its arguments set
 * - WidgetClassSource: A widget's class, header and source
 * - editInAuthorsEditor(): The author's editor writes a widget's .hpp and .cpp (Open in editor's stand-in)
 * - addSampleRows():   A collection's rows typed into a sample set
 * - setLayoutOnly():   The canvas's Layout only toggle, on or off, and the new frame it draws
 * - playCanvas():      The canvas's live/frozen toggle, to live
 * - CanvasZoom:        A choice in the canvas toolbar's Zoom dropdown
 * - setZoom():         The canvas toolbar's Zoom, chosen, and the canvas drawn at it
 * - saveAll():         ⌘⌥S / Ctrl-Alt-S, then wait until nothing is unsaved
 * - showGenerate():    The side bar's Generate button, photographed and not pressed
 * - freezeCanvas():    The canvas's live/frozen toggle, to frozen
 * - milestone():       Problems empty, the editor build current, the frame not stale
 *
 * Tutorial capture (D-1 WO3 and WO5, docs/tutorials/README.md):
 * - TUTORIAL_SHOTS_FLAG: The environment variable that turns the capture on
 * - TUTORIAL_VIGNETTES_FLAG: The environment variable that keeps every step vignette, not only those shown
 * - TUTORIAL_IMAGES:   Where the shots are written, one folder per scenario
 * - ShotRegion:        The part of the window a shot is cropped to
 * - ShotOptions:       Options for {@link tutorialShot}
 * - tutorialShot():    A tutorial step's anchor: its id checked, and its screenshot under the flag
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { REPO, startDesign, type DesignSession } from './design-session';
import { canvasGeometry, documentText, editorBuild, frameIsStale, ONLINE, problems, readFrame, toPbm, unsavedFiles } from './scenario-read';

/** The built CLI. */
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');

/**
 * How long one editor build of the project may take: a cold Emscripten build
 * of a project's editor Wasm is minutes on a CI runner. The wait ends the
 * moment the build is current; this is only the bound.
 */
export const BUILD_TIMEOUT = 400_000;

/** A project being built from nothing: the page, the server, and where it lives. */
export interface Scenario {
  /** The page the designer is open in. */
  readonly page: Page;
  /** The running `u8g2gl design` and its copy of the project, where the UI writes; undefined online, where the project is in the page. */
  readonly session: DesignSession | undefined;
  /** Errors the page threw, in order; a scenario ends with none. */
  readonly pageErrors: readonly string[];
  /** The scenario's name, as `initProject` was given it: its folder and its tutorial images' folder. */
  readonly name: string;
  /** The tutorial anchors taken so far, in order ({@link tutorialShot}). */
  readonly anchors: string[];
  /** Stops the server and removes the project and its scratch folder. */
  stop(): Promise<void>;
}

/** Options for {@link initProject}. */
export interface InitOptions {
  /** Pass `--display <setup>` to init; by default the project has no display, as a first run does. */
  readonly display?: string;
}

/**
 * @brief `u8g2gl init <name>` in a fresh folder under the worktree's tmp/,
 *        then `u8g2gl design` on it with the runner's Emscripten, and the
 *        designer open once its Explorer lists the project.
 *
 * The only step outside the designer (S-1 PLAN, rule 1).
 *
 * @param page The test's page.
 * @param name The project's folder, and so its name.
 */
export async function initProject(page: Page, name: string, options: InitOptions = {}): Promise<Scenario> {
  if (ONLINE) return openEmptyProject(page, name);

  // --- Step 1: The project, as the built CLI's init writes it ---
  mkdirSync(join(REPO, 'tmp', 'e2e'), { recursive: true });
  const scratch = mkdtempSync(join(REPO, 'tmp', 'e2e', `scenario-${name}-`));
  const args = [CLI, 'init', name, ...(options.display === undefined ? [] : ['--display', options.display])];
  execFileSync(process.execPath, args, { cwd: scratch, stdio: 'pipe' });

  // --- Step 2: The designer on it, building with the runner's toolchain ---
  const session = await startDesign({ fixture: join(scratch, name), toolchain: true });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(session.url);
  await expect(page.locator('.sidebar .file[data-path="u8g2gl.xml"]')).toBeVisible();
  return {
    page,
    session,
    pageErrors,
    name,
    anchors: [],
    stop: async () => {
      await session.stop();
      rmSync(scratch, { recursive: true, force: true });
    },
  };
}

// openEmptyProject
// The online start (H-1 H9b), as a tutorial's "In your browser" link makes it:
// the hosted demo's empty project, which holds what `u8g2gl init` writes.
//   name — the scenario's name; the project itself is called `my_project`
async function openEmptyProject(page: Page, name: string): Promise<Scenario> {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('./?sample=empty');
  await expect(page.locator('.sidebar .file[data-path="u8g2gl.xml"]')).toBeVisible();
  return { page, session: undefined, pageErrors, name, anchors: [], stop: async () => undefined };
}

/**
 * @brief Chooses the target's display from the canvas's "Choose a display…",
 *        as a first run does: searched for, picked, and used.
 *
 * @param search What the author types into the picker's search.
 * @param setup  The U8G2 setup to pick from the results.
 */
export async function chooseDisplay(page: Page, search: string, setup: string): Promise<void> {
  const prompt = page.locator('.canvas-no-display');
  await expect(prompt).toBeVisible();
  await clickShown(prompt.getByRole('button', { name: 'Choose a display…' }), regionLocator(page, 'canvas'));
  const form = page.locator('.project-form[data-form-file="u8g2gl.xml"]');
  const picker = form.locator('.display-picker').first();
  const searchBox = picker.getByRole('textbox', { name: 'Search the setup name' });
  await searchBox.fill(search);
  await vignette(searchBox, picker);
  await clickShown(picker.locator(`.display-option[data-setup="${setup}"]`), picker);
  await clickShown(page.getByRole('button', { name: 'Use this display' }), form);
  await expect.poll(() => documentText(page, 'u8g2gl.xml')).toContain(`setup="${setup}"`);
}

// showView
// Brings a side-bar view to the sidebar, if it is not there already.
//   view — the side bar button's name: Project, Add, Data or Fonts
async function showView(page: Page, view: string): Promise<Locator> {
  const region = page.getByRole('complementary', { name: view, exact: true });
  if (!(await region.isVisible())) {
    await clickShown(page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: view, exact: true }));
  }
  await expect(region).toBeVisible();
  return region;
}

/** @brief Shows a screen on the canvas: its file clicked in the Explorer. */
export async function openScreen(page: Page, screen: string): Promise<void> {
  await showView(page, 'Project');
  await clickShown(page.locator(`.sidebar .file[data-path="screens/screen_${screen}.xml"]`), regionLocator(page, 'sidebar'));
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText(screen);
}

// insidePixel
// A whole screen pixel inside device pixel `device`'s span on the canvas.
// A drag event's position is whole screen pixels, and the canvas maps a point
// to the device pixel floor((p − edge) / scale), so the centre rounded can
// land on the neighbour at 1×; take the whole pixel nearest the centre that
// lies inside the span (shell.ts's dropTag, which reasons the same way).
//   start  — the canvas's edge on this axis, in screen pixels
//   scale  — screen pixels per device pixel
//   device — the device pixel
function insidePixel(start: number, scale: number, device: number): number {
  const from = start + device * scale;
  const below = Math.floor(from + scale / 2);
  return below >= from && below < from + scale ? below : Math.ceil(from);
}

// shownFile
// The file the canvas shows, from its toolbar's name: `widget <name>` in
// widget context, a screen's name otherwise.
function shownFile(shown: string): string {
  const widget = /^widget (.+)$/.exec(shown);
  return widget === null ? `screens/screen_${shown}.xml` : `widgets/${widget[1]}/${widget[1]}.xml`;
}

/**
 * @brief Drags a Palette tile onto device pixel (x, y) of the canvas (a
 *        screen, or a widget in widget context) with the
 *        mouse, which Chromium turns into the browser's own HTML5 drag and
 *        drop: the Palette's `dragstart` and the canvas's `drop` are the only
 *        path by which a tile inserts anything.
 *
 * @param tag The tile's element, e.g. `u8g2gl_label`.
 * @return The inserted element's name, as the Properties panel shows it once
 *         the drop has selected it.
 */
export async function drop(page: Page, tag: string, x: number, y: number): Promise<string> {
  // --- Step 1: The tile, in view: a drag cannot start off screen ---
  const palette = await showView(page, 'Add');
  const tile = palette.locator(`.palette-tag[data-tag="${tag}"]`);
  await tile.scrollIntoViewIfNeeded();
  await vignette(tile, palette);
  const source = await tile.boundingBox();
  if (source === null) throw new Error(`<${tag}> is not in the Palette`);

  // --- Step 2: Down on the tile, across to the device pixel, up ---
  const path = shownFile((await page.locator('.canvas-toolbar .screen-name').textContent()) ?? '');
  const before = await documentText(page, path);
  // The canvas sizes itself once the screen's first frame is drawn, which can
  // land just after the step that opened the screen: wait for it rather than
  // measure a canvas that is not laid out yet.
  await expect
    .poll(async () => canvasGeometry(page).then(() => true, () => false), {
      timeout: BUILD_TIMEOUT,
      message: 'the frame canvas is laid out',
    })
    .toBe(true);
  const canvas = await canvasGeometry(page);
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    insidePixel(canvas.x, canvas.width / canvas.deviceWidth, x),
    insidePixel(canvas.y, canvas.height / canvas.deviceHeight, y),
    { steps: 5 },
  );
  await page.mouse.up();

  // --- Step 3: It landed: the screen changed and the new element is selected ---
  await expect.poll(() => documentText(page, path)).not.toBe(before);
  const properties = page.getByRole('complementary', { name: 'Properties' });
  await expect(properties.locator('.panel-title')).toContainText(tag);
  const name = (await properties.locator('.panel-subtitle').textContent()) ?? '';
  expect(name, 'the dropped element is selected').not.toBe('');
  return name;
}

/**
 * @brief Drags on the canvas from one device pixel to another, as a hand
 *        does: a handle of the selection, or the element under the press.
 *
 * The press and the release are at the pixels' middles, so the drag moves by
 * whole device pixels exactly, whatever the zoom: an arc's end handle measures
 * its angle from where the pointer ends, and a fraction of a pixel there is a
 * degree or more on a small arc.
 *
 * @param from The device pixel pressed, e.g. a handle's.
 * @param to   The device pixel released on.
 */
export async function dragOnCanvas(page: Page, from: readonly [number, number], to: readonly [number, number]): Promise<void> {
  // --- Step 1: Where the two pixels' middles are on the page ---
  const path = shownFile((await page.locator('.canvas-toolbar .screen-name').textContent()) ?? '');
  const before = await documentText(page, path);
  const canvas = await canvasGeometry(page);
  const at = ([x, y]: readonly [number, number]): [number, number] => [
    canvas.x + ((x + 0.5) * canvas.width) / canvas.deviceWidth,
    canvas.y + ((y + 0.5) * canvas.height) / canvas.deviceHeight,
  ];

  // --- Step 2: Down, across in steps, up ---
  const [fromX, fromY] = at(from);
  const [toX, toY] = at(to);
  await vignette({ page, x: fromX, y: fromY }, page.locator('.canvas-stage'));
  await page.mouse.move(fromX, fromY);
  await page.mouse.down();
  await page.mouse.move(toX, toY, { steps: 8 });
  await page.mouse.up();

  // --- Step 3: It took: the shown document changed ---
  await expect.poll(() => documentText(page, path)).not.toBe(before);
}

/** @brief Selects an element by name: its row clicked in the Explorer's element tree. */
export async function select(page: Page, name: string): Promise<void> {
  const explorer = await showView(page, 'Project');
  await clickShown(explorer.getByRole('treeitem', { name, exact: true }).locator('.element-row').first(), explorer);
  await expect(page.getByRole('complementary', { name: 'Properties' }).locator('.panel-subtitle')).toHaveText(name);
}

// field
// A property's field in the Properties panel, by its attribute name.
function field(page: Page, key: string): Locator {
  return page.getByRole('complementary', { name: 'Properties' }).locator(`.field[data-field="${key}"]`);
}

/**
 * @brief Sets a property of the selection in the Properties panel, with
 *        whichever control the field has: typed and committed with Enter, a
 *        dropdown chosen, a toggle clicked to the value, or a segment pressed.
 *
 * @param key   The property, as the panel names it (its attribute).
 * @param value The value, as the author types or chooses it.
 */
export async function setField(page: Page, key: string, value: string): Promise<void> {
  const row = field(page, key);
  await expect(row).toBeVisible();
  await setControl(row, key, value, properties(page));
}

// setControl
// Sets the control named `key` inside `scope` to `value`, with whichever
// control it is: typed and committed with Enter, a dropdown chosen, a toggle
// clicked to the value, or a segment pressed.
//   scope — the row or cell holding the control
//   key   — the control's accessible name
//   value — the value, as the author types or chooses it
//   context — what its vignette's crop stays inside
async function setControl(scope: Locator, key: string, value: string, context: Locator): Promise<void> {
  const text = scope.getByRole('textbox', { name: key, exact: true });
  const choice = scope.getByRole('combobox', { name: key, exact: true });
  const toggle = scope.getByRole('switch', { name: key, exact: true });
  const segments = scope.getByRole('group', { name: key, exact: true });
  if ((await text.count()) > 0) {
    await text.fill(value);
    await vignette(text, context);
    await text.press('Enter');
    await expect(text).toHaveValue(value);
  } else if ((await choice.count()) > 0) {
    await choice.selectOption(value);
    await expect(choice).toHaveValue(value);
    await vignette(choice, context);
  } else if ((await toggle.count()) > 0) {
    if ((await toggle.getAttribute('aria-checked')) !== value) await clickShown(toggle, context);
    await expect(toggle).toHaveAttribute('aria-checked', value);
  } else if ((await segments.count()) > 0) {
    await clickShown(segments.getByRole('button', { name: value, exact: true }), context);
    await expect(segments.getByRole('button', { name: value, exact: true })).toHaveAttribute('aria-pressed', 'true');
  } else {
    throw new Error(`the ${key} field has no control this step knows`);
  }
}

/**
 * @brief Declares a subject from a binding's control and binds to it
 *        ("Declare a subject…", [FD-5]): the button when no subject fits yet,
 *        else the dropdown's last entry.
 *
 * @param binding The binding field, e.g. `bind_text`.
 * @param name    The subject's name; the form's suggestion if omitted.
 * @param type    The subject's type: chosen, or checked where the binding
 *                takes only one; the form's first if omitted.
 * @param maxLen  A string subject's max_len, typed into the form; its default if omitted.
 * @return The declared subject's name.
 */
export async function declareSubject(page: Page, binding: string, name?: string, type?: string, maxLen?: string): Promise<string> {
  // --- Step 1: Open the form from wherever the binding offers it ---
  const row = field(page, binding);
  await expect(row).toBeVisible();
  const choice = row.getByRole('combobox', { name: binding, exact: true });
  if ((await choice.count()) > 0) {
    // Choosing scrolls nothing, and a person has to reach it.
    await choice.scrollIntoViewIfNeeded();
    await vignette(choice, properties(page));
    await choice.selectOption({ label: 'Declare a subject…' });
  } else await clickShown(row.getByRole('button', { name: `${binding}: Declare a subject…` }), properties(page));
  const form = row.getByRole('form', { name: 'Declare a subject' });
  await expect(form).toBeVisible();

  // --- Step 2: Name and type, then Declare ---
  if (name !== undefined) await form.getByLabel('Subject name').fill(name);
  if (type !== undefined) {
    // A binding that takes one type shows it, fixed, in place of the dropdown.
    const types = form.getByLabel('Subject type');
    if ((await types.count()) > 0) await types.selectOption(type);
    else await expect(form.locator('code').first(), 'the one type the binding takes').toHaveText(type);
  }
  // The name's vignette once the type is chosen too, so it shows the subject as declared.
  if (name !== undefined) await vignette(form.getByLabel('Subject name'), form);
  if (maxLen !== undefined) {
    await form.getByLabel('max_len').fill(maxLen);
    await vignette(form.getByLabel('max_len'), form);
  }
  const declared = await form.getByLabel('Subject name').inputValue();
  await clickShown(form.getByRole('button', { name: 'Declare' }), form);
  await expect(form).toBeHidden();
  await expect(row.getByRole('combobox', { name: binding, exact: true })).toHaveValue(declared);
  return declared;
}

/** @brief "New screen…" from the Explorer: named, created, and shown on the canvas. */
export async function newScreen(page: Page, name: string): Promise<void> {
  await showView(page, 'Project');
  await clickShown(page.getByRole('button', { name: 'New screen…' }), regionLocator(page, 'sidebar'));
  const form = page.getByRole('form', { name: 'New screen' });
  await form.getByLabel('Screen name').fill(name);
  await vignette(form.getByLabel('Screen name'), form);
  await clickShown(form.getByRole('button', { name: 'Create' }), form);
  await expect(form).toBeHidden();
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText(name);
}

/**
 * @brief "New widget…" from the Explorer: its kind chosen, named, created, and
 *        shown on the canvas in widget context.
 *
 * @param kind As the form's radio names it: `Layout`, `Layout + C++` (its
 *             default) or `C++`.
 */
export async function newWidget(page: Page, name: string, kind: 'Layout' | 'Layout + C++' | 'C++' = 'Layout + C++'): Promise<void> {
  await showView(page, 'Project');
  await clickShown(page.getByRole('button', { name: 'New widget…' }), regionLocator(page, 'sidebar'));
  const form = page.getByRole('form', { name: 'New widget' });
  await form.getByRole('radio', { name: kind, exact: true }).check();
  await vignette(form.getByRole('radio', { name: kind, exact: true }), form);
  await form.getByLabel('Widget name').fill(name);
  await vignette(form.getByLabel('Widget name'), form);
  await clickShown(form.getByRole('button', { name: 'Create' }), form);
  await expect(form).toBeHidden();
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText(`widget ${name}`);
}

/**
 * @brief Places a project widget on a screen: the screen opened from the
 *        Explorer, then the widget's Palette tile dropped at (x, y).
 *
 * @return The placed instance's name.
 */
export async function placeWidget(page: Page, widget: string, screen: string, x: number, y: number): Promise<string> {
  await openScreen(page, screen);
  return drop(page, widget, x, y);
}

/**
 * @brief Sets a placed widget's prop in the Properties panel. A prop is a
 *        field of the instance like any attribute, so this is
 *        {@link setField}, named as the author would say it.
 */
export async function setProp(page: Page, prop: string, value: string): Promise<void> {
  await setField(page, prop, value);
}

/**
 * @brief Resets a property of the selection with its field's Reset, which
 *        removes the attribute so the default, or a style, applies.
 */
export async function resetField(page: Page, key: string): Promise<void> {
  const row = field(page, key);
  await clickShown(row.getByRole('button', { name: `Reset ${key}`, exact: true }), properties(page));
  await expect(row.getByRole('button', { name: `Reset ${key}`, exact: true })).toHaveCount(0);
}

/**
 * @brief Adds a prop to the widget open in widget context, from its props
 *        table (nothing selected): Add prop, its type chosen, then renamed
 *        from the name the table gives it, confirming the rename if asked.
 *
 * @param name The prop's name.
 * @param type Its type, as the table's dropdown names it, e.g. `subject`.
 */
export async function addProp(page: Page, name: string, type: string): Promise<void> {
  // --- Step 1: Nothing selected, so the panel shows the props table ---
  await page.keyboard.press('Escape');
  const table = page.getByRole('complementary', { name: 'Properties' }).locator('.widget-api');
  await expect(table).toBeVisible();
  const before = await table.locator('.api-row').count();

  // --- Step 2: Add prop; the new row is the last ---
  await clickShown(table.getByRole('button', { name: 'Add prop' }), properties(page));
  await expect(table.locator('.api-row')).toHaveCount(before + 1);
  const added = table.locator('.api-row').last();
  const given = (await added.getAttribute('data-prop')) ?? '';

  // --- Step 3: Its type, then its name ---
  await added.getByRole('combobox', { name: `${given} type`, exact: true }).selectOption(type);
  await vignette(added.getByRole('combobox', { name: `${given} type`, exact: true }), properties(page));
  await expect(table.locator(`.api-row[data-prop="${given}"]`).getByRole('combobox', { name: `${given} type`, exact: true })).toHaveValue(type);
  const naming = table.locator(`.api-row[data-prop="${given}"]`).getByRole('textbox', { name: `${given} name`, exact: true });
  await naming.fill(name);
  await vignette(naming, properties(page));
  await naming.press('Enter');
  const confirm = page.getByRole('dialog', { name: `Rename prop ${given} to ${name}` });
  await expect(confirm.or(table.locator(`.api-row[data-prop="${name}"]`))).toBeVisible();
  if ((await confirm.count()) > 0) await confirm.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(table.locator(`.api-row[data-prop="${name}"]`)).toBeVisible();
}

/**
 * @brief In widget context, takes a field of the selection from one of the
 *        widget's props: the field's "from prop" dropdown, the prop chosen.
 */
export async function fromProp(page: Page, key: string, prop: string): Promise<void> {
  const row = field(page, key);
  await row.getByRole('combobox', { name: `${key} from prop`, exact: true }).selectOption(prop);
  await expect(row.locator('.from-prop-value')).toContainText(`from prop ${prop}`);
  await vignette(row.locator('.from-prop-value'), properties(page));
}

/**
 * @brief Adds a style in globals.xml's form: the file opened from the
 *        Explorer, + Style, named, and each property set in the style's card.
 *
 * @param name   The style's name.
 * @param values Each property, as its field in the card is named, and its value.
 */
export async function addStyle(page: Page, name: string, values: Readonly<Record<string, string>>): Promise<void> {
  // --- Step 1: globals.xml's form, + Style; the new card is the last ---
  await showView(page, 'Project');
  await clickShown(page.locator('.sidebar .file[data-path="globals.xml"]'), regionLocator(page, 'sidebar'));
  const form = page.locator('.project-form[data-form-file="globals.xml"]');
  await expect(form).toBeVisible();
  const cards = form.locator('.form-item[data-element="style"]');
  const before = await cards.count();
  await clickShown(form.getByRole('button', { name: '+ Style', exact: true }), form);
  await expect(cards).toHaveCount(before + 1);
  const card = cards.last();

  // --- Step 2: Its name, then each property, through the card's own controls ---
  const naming = card.locator('.form-field[data-field="style/name"]').getByRole('textbox', { name: 'name', exact: true });
  await naming.fill(name);
  await vignette(naming, card);
  await naming.press('Enter');
  await expect(naming).toHaveValue(name);
  for (const [key, value] of Object.entries(values)) {
    const row = card.locator(`.form-field[data-field="style/${key}"]`);
    const text = row.getByRole('textbox', { name: key, exact: true });
    const choice = row.getByRole('combobox', { name: key, exact: true });
    const toggle = row.getByRole('switch', { name: key, exact: true });
    const segments = row.getByRole('group', { name: key, exact: true });
    if ((await choice.count()) > 0) {
      await choice.selectOption(value);
      await expect(choice).toHaveValue(value);
      await vignette(choice, card);
    } else if ((await toggle.count()) > 0) {
      if ((await toggle.getAttribute('aria-checked')) !== value) await clickShown(toggle, card);
      await expect(toggle).toHaveAttribute('aria-checked', value);
    } else if ((await segments.count()) > 0) {
      await clickShown(segments.getByRole('button', { name: value, exact: true }), card);
      await expect(segments.getByRole('button', { name: value, exact: true })).toHaveAttribute('aria-pressed', 'true');
    } else {
      await text.fill(value);
      await vignette(text, card);
      await text.press('Enter');
      await expect(text).toHaveValue(value);
    }
  }
}

// globalsForm
// globals.xml's form, opened from the Explorer.
async function globalsForm(page: Page): Promise<Locator> {
  await showView(page, 'Project');
  await clickShown(page.locator('.sidebar .file[data-path="globals.xml"]'), regionLocator(page, 'sidebar'));
  const form = page.locator('.project-form[data-form-file="globals.xml"]');
  await expect(form).toBeVisible();
  return form;
}

// typeInto
// Types a value into a form's text field and commits it with Enter, its
// vignette taken once the value is in.
//   context — what the vignette's crop stays inside
async function typeInto(text: Locator, value: string, context?: Locator): Promise<void> {
  await text.fill(value);
  await vignette(text, context);
  await text.press('Enter');
  await expect(text).toHaveValue(value);
}

/**
 * @brief Adds an int constant in globals.xml's form: + Int constant, then
 *        its name and value typed into its card. Any field refers to it as
 *        `#name`.
 */
export async function addConstant(page: Page, name: string, value: string): Promise<void> {
  const form = await globalsForm(page);
  const cards = form.locator('.form-item[data-element="const-int"]');
  const before = await cards.count();
  await clickShown(form.getByRole('button', { name: '+ Int constant', exact: true }), form);
  await expect(cards).toHaveCount(before + 1);
  const card = cards.last();
  await typeInto(card.locator('.form-field[data-field="const-int/name"]').getByRole('textbox', { name: 'name', exact: true }), name, card);
  await typeInto(card.locator('.form-field[data-field="const-int/value"]').getByRole('textbox', { name: 'value', exact: true }), value, card);
}

/**
 * @brief Adds an enum subject in globals.xml's subjects table: + Enum
 *        subject, then its name, its values and its initial value set in its
 *        row. The panel's Declare a subject… never offers an enum (it would
 *        need the values), so this table is the author's path to one.
 *
 * @param values  The values, in order, as the row's field takes them.
 * @param initial The value it boots with, chosen from them.
 */
export async function addEnumSubject(page: Page, name: string, values: readonly string[], initial: string): Promise<void> {
  // --- Step 1: + Enum subject; the new row is the last enum ---
  const form = await globalsForm(page);
  const rows = form.locator('table.subjects-table tr[data-element="subject-enum"]');
  const before = await rows.count();
  await clickShown(form.getByRole('button', { name: '+ Enum subject', exact: true }), form);
  await expect(rows).toHaveCount(before + 1);
  const given = (await rows.last().getAttribute('data-subject')) ?? '';

  // --- Step 2: Its name, then its values, then its initial value ---
  // The row is keyed by the name, so once renamed it is found by the new one.
  const naming = form.locator(`tr[data-subject="${given}"] [data-column="name"]`).getByRole('textbox', { name: 'name', exact: true });
  // Clicked, as an author does, which also takes the pointer off the button:
  // the new row pushes it down, and leaves the pointer on a field's ⓘ.
  await naming.click();
  await naming.fill(name);
  await vignette(naming, form);
  await naming.press('Enter');
  const row = form.locator(`tr[data-subject="${name}"]`);
  await expect(row.locator('[data-column="name"]').getByRole('textbox', { name: 'name', exact: true })).toHaveValue(name);
  await typeInto(row.locator('.subject-values').getByRole('textbox', { name: 'values', exact: true }), values.join(','), form);
  const cell = row.locator('[data-column="value"]');
  const segments = cell.getByRole('group', { name: 'value', exact: true });
  if ((await segments.count()) > 0) {
    await clickShown(segments.getByRole('button', { name: initial, exact: true }), form);
    await expect(segments.getByRole('button', { name: initial, exact: true })).toHaveAttribute('aria-pressed', 'true');
  } else {
    const choice = cell.getByRole('combobox', { name: 'value', exact: true });
    await choice.selectOption(initial);
    await expect(choice).toHaveValue(initial);
    await vignette(choice, form);
  }
}

/**
 * @brief Swaps a declared `<builtin>` for another U8G2 font: its name field's
 *        Change font…, the font searched and chosen in the picker, then
 *        Rename everywhere, so every element that used it uses the new one.
 *
 * @param from The font declared now.
 * @param to   The U8G2 font to declare instead.
 */
export async function changeBuiltinFont(page: Page, from: string, to: string): Promise<void> {
  // --- Step 1: The <builtin> whose name is `from`, and its picker ---
  const form = await globalsForm(page);
  const fields = form.locator('.form-field[data-field="font-builtin/name"]');
  const count = await fields.count();
  let field: Locator | undefined;
  for (let i = 0; i < count; i += 1) {
    if ((await fields.nth(i).getByRole('textbox', { name: 'name', exact: true }).inputValue()) === from) field = fields.nth(i);
  }
  if (field === undefined) throw new Error(`globals.xml declares no <builtin> ${from}`);
  await field.getByRole('button', { name: 'Change font…' }).click();
  const picker = field.getByRole('group', { name: 'Change font' });

  // --- Step 2: Searched, chosen, and renamed in every file that uses it ---
  await picker.getByRole('textbox', { name: 'Search fonts' }).fill(to.replace(/^u8g2_font_/, ''));
  await picker.locator(`.font-option[data-font="${to}"]`).click();
  const question = page.getByRole('dialog', { name: `You're renaming ${from}. Rename it in the files that reference it too?` });
  await question.getByRole('button', { name: 'Rename everywhere' }).click();
  await expect(question).toHaveCount(0);
  await expect(field.getByRole('textbox', { name: 'name', exact: true })).toHaveValue(to);
}

/**
 * @brief Replaces text in a sample set's own tab, as an author edits the
 *        set's JSON: the set's file opened from the Explorer, then the text
 *        editor's Find and Replace (Ctrl+F, then its replace row), the
 *        text found, its replacement typed, and Replace All. The find row
 *        takes the text literally, so a `\n` typed there stays the two
 *        characters JSON reads as a newline.
 *
 * @param set     The set's name: `samples/<set>.json`.
 * @param find    The text to find, exactly once in the file.
 * @param replace What to put in its place.
 */
export async function replaceInSetText(page: Page, set: string, find: string, replace: string): Promise<void> {
  // --- Step 1: The set's file, in its tab ---
  const path = `samples/${set}.json`;
  await showView(page, 'Project');
  await page.locator(`.sidebar .file[data-path="${path}"]`).click();
  const editor = page.locator(`.editor-host[data-editor-path="${path}"] .monaco-editor`);
  await expect(editor).toBeVisible();
  await expect.poll(() => documentText(page, path)).toContain(find);

  // --- Step 2: Find, then its replace row, from the keyboard and the widget ---
  // Ctrl+F, not ⌘F, on every host: Monaco keys its bindings to the browser's
  // platform, and the scenarios' browser is Desktop Chrome, a Windows one.
  await editor.locator('.view-lines').click();
  await page.keyboard.press('Control+f');
  const widget = editor.locator('.find-widget');
  const findField = widget.getByRole('textbox', { name: 'Find', exact: true });
  await expect(findField).toBeVisible();
  const replaceField = widget.getByRole('textbox', { name: 'Replace', exact: true });
  if (!(await replaceField.isVisible())) await widget.getByRole('button', { name: 'Toggle Replace' }).click();
  await findField.fill(find);
  await replaceField.fill(replace);
  await widget.getByRole('button', { name: /^Replace All/ }).click();
  await expect.poll(() => documentText(page, path)).toContain(replace);
  await page.keyboard.press('Escape');
}

// properties
// The Properties panel.
function properties(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Properties' });
}

/**
 * @brief Selects nothing, as the tutorials tell an author to: a click on the
 *        dark area round the display, near the stage's bottom left corner.
 */
export async function selectNothing(page: Page): Promise<void> {
  const stage = await page.locator('.canvas-stage').boundingBox();
  if (stage === null) throw new Error('the canvas is not on screen');
  await page.mouse.click(stage.x + 24, stage.y + stage.height - 24);
  await expect(properties(page).locator('[data-section="input"]')).toHaveCount(0);
}

/**
 * @brief Checks the shown screen's focus ring, which each control joined when
 *        it was dropped, and leaves it on show.
 *
 * @param names The members expected, in order.
 */
export async function checkFocusRing(page: Page, names: readonly string[]): Promise<void> {
  await selectNothing(page);
  const ring = properties(page).locator('[data-section="focus-ring"]');
  await expect(ring.locator('[data-member]')).toHaveCount(names.length);
  for (const [index, name] of names.entries()) await expect(ring.locator('[data-member]').nth(index)).toHaveAttribute('data-member', name);
  await vignette(ring.locator(`[data-member="${names.at(-1) ?? ''}"]`), properties(page));
}

/**
 * @brief Names the function the shown screen calls when it opens or closes,
 *        in the screen's own properties: nothing is selected first.
 *
 * @param moment   The field, as the panel names it.
 * @param callback The function's name.
 */
export async function setScreenCallback(page: Page, moment: 'When it opens' | 'When it closes', callback: string): Promise<void> {
  await selectNothing(page);
  const section = properties(page).locator('[data-section="screen-callbacks"]');
  await typeInto(section.getByRole('textbox', { name: moment, exact: true }), callback, properties(page));
}

/** What an event does, as the Input section's New event dropdown names it. */
export type EventAction = 'Load screen' | 'Back' | 'Callback';

/**
 * @brief Adds an event to the selection from its Input section: the action
 *        chosen, Add event, and its target set: the screen a load goes to,
 *        or the callback's name. The trigger is the form's, a press.
 *
 * @param target The screen for Load screen, the function for Callback; none for Back.
 */
export async function addEvent(page: Page, action: EventAction, target?: string): Promise<void> {
  const input = properties(page).locator('[data-section="input"]');
  const events = input.locator('.event-row');
  const before = await events.count();
  await input.getByRole('combobox', { name: 'New event' }).selectOption({ label: action });
  await vignette(input.getByRole('combobox', { name: 'New event' }), properties(page));
  await clickShown(input.getByRole('button', { name: 'Add event' }), properties(page));
  await expect(events).toHaveCount(before + 1);
  const label = `Event ${before + 1}`;
  if (action === 'Load screen' && target !== undefined) {
    const screen = input.getByRole('combobox', { name: `${label} screen`, exact: true });
    await screen.selectOption(target);
    await expect(screen).toHaveValue(target);
    await vignette(screen, properties(page));
  } else if (action === 'Callback' && target !== undefined) {
    await typeInto(input.getByRole('textbox', { name: `${label} callback`, exact: true }), target, properties(page));
  }
}

/** A flag condition, as the Conditions table's row sets it. */
export interface Condition {
  readonly subject: string;
  readonly variant: 'eq' | 'not_eq' | 'gt' | 'lt';
  readonly ref: string;
  readonly flag: 'hidden' | 'disabled';
}

/**
 * @brief Adds a flag condition to the selection from its Conditions table:
 *        Add condition, then the row's subject, variant, reference and flag.
 */
export async function addCondition(page: Page, condition: Condition): Promise<void> {
  // --- Step 1: Add condition; the new row is the last ---
  const table = properties(page).locator('[data-section="flags"]');
  const rows = table.locator('.flag-row');
  const before = await rows.count();
  await clickShown(table.getByRole('button', { name: 'Add condition' }), properties(page));
  await expect(rows).toHaveCount(before + 1);
  const label = `Condition ${before + 1}`;

  // --- Step 2: Subject first, since it resets what fits it; then the rest ---
  const choose = async (part: string, value: string): Promise<void> => {
    const control = table.getByRole('combobox', { name: `${label} ${part}`, exact: true });
    await control.selectOption(value);
    await expect(control).toHaveValue(value);
    await vignette(control, properties(page));
  };
  await choose('subject', condition.subject);
  await choose('variant', condition.variant);
  const named = table.getByRole('combobox', { name: `${label} ref_value`, exact: true });
  if ((await named.count()) > 0) await choose('ref_value', condition.ref);
  else await typeInto(table.getByRole('textbox', { name: `${label} ref_value`, exact: true }), condition.ref, properties(page));
  await choose('flag', condition.flag);
}

/** What the input preview shows: the screen, and the element with focus. */
export interface PreviewState {
  readonly screen: string;
  readonly focused: string;
}

// previewState
// The input preview's screen and focus, from its toolbar state.
async function previewState(page: Page): Promise<PreviewState> {
  const state = page.locator('.input-preview-state');
  return { screen: (await state.getAttribute('data-screen')) ?? '', focused: (await state.getAttribute('data-focused')) ?? '' };
}

/**
 * @brief Starts the canvas's input preview with its toolbar toggle, which
 *        activates the shown screen as the device does.
 *
 * @return The screen and its first focus.
 */
export async function startInputPreview(page: Page): Promise<PreviewState> {
  await page.keyboard.press('Escape');
  await clickShown(page.getByRole('button', { name: '◎ Preview input' }), page.locator('.canvas-toolbar'));
  await expect(page.locator('.input-preview-state')).toBeVisible();
  return previewState(page);
}

/**
 * @brief One of the input preview's step buttons, pressed, and the preview's
 *        state once it shows the result expected of it.
 *
 * @param button As the toolbar names it: Next, Previous, Press, Long press or Back.
 * @param expect The screen and focus the step should lead to.
 */
export async function previewStep(page: Page, button: 'Next' | 'Previous' | 'Press' | 'Long press' | 'Back', expected: PreviewState): Promise<void> {
  await clickShown(page.getByRole('group', { name: 'Input preview' }).getByRole('button', { name: button, exact: true }), page.locator('.canvas-toolbar'));
  const state = page.locator('.input-preview-state');
  await expect(state).toHaveAttribute('data-screen', expected.screen);
  await expect(state).toHaveAttribute('data-focused', expected.focused);
  await expect(page.locator('.canvas-toolbar .screen-name')).toHaveText(expected.screen);
}

/** @brief Stops the input preview with its toolbar toggle: the editing canvas is back. */
export async function stopInputPreview(page: Page): Promise<void> {
  await clickShown(page.getByRole('button', { name: '◎ Stop preview' }), page.locator('.canvas-toolbar'));
  await expect(page.getByRole('button', { name: '◎ Preview input' })).toBeVisible();
}

/**
 * @brief Creates a sample set in the Sample data view, which makes it active,
 *        and types each subject's value into the set's column.
 *
 * @param name   The set's name: `samples/<name>.json`.
 * @param values Each subject's value, as typed.
 */
export async function addSampleSet(page: Page, name: string, values: Readonly<Record<string, string>>): Promise<void> {
  // --- Step 1: New…, named, created: it is the active set ---
  const view = await showView(page, 'Data');
  await clickShown(view.getByRole('button', { name: 'New…' }), view);
  await view.getByRole('form', { name: 'New set' }).getByRole('textbox').fill(name);
  await vignette(view.getByRole('form', { name: 'New set' }).getByRole('textbox'), view);
  await clickShown(view.getByRole('button', { name: 'Create', exact: true }), view);
  await expect(view.getByRole('radio', { name })).toHaveAttribute('aria-checked', 'true');

  // --- Step 2: Each value typed into the set's column, and written ---
  for (const [subject, value] of Object.entries(values)) {
    const row = view.locator(`tr[data-subject="${subject}"]`);
    // A string is typed in a text field, a number or a time in a number
    // field; an enum's value is chosen by name, and a bool is a checkbox.
    const label = `${subject} in ${name}`;
    const choice = row.getByRole('combobox', { name: label });
    const check = row.getByRole('checkbox', { name: label });
    const input = row.getByRole('textbox', { name: label }).or(row.getByRole('spinbutton', { name: label }));
    // The new set's column is drawn just after its radio is checked, and
    // `count()` does not wait: which control it is can be asked only once one is there.
    await expect(choice.or(check).or(input)).toBeVisible();
    if ((await choice.count()) > 0) {
      await choice.selectOption(value);
      await vignette(choice, view);
    } else if ((await check.count()) > 0) {
      // An inherited bool already showing the value is written by ticking
      // it twice, as an author makes the set say it outright.
      const on = value === 'true';
      if ((await check.isChecked()) === on) {
        await check.click();
        await expect(check).toBeChecked({ checked: !on });
      }
      await clickShown(check, view);
      await expect(check).toBeChecked({ checked: on });
    } else {
      await input.fill(value);
      await vignette(input, view);
      await input.press('Enter');
    }
    await expect(row.locator(`td[data-set="${name}"] .sample-value`)).toHaveAttribute('data-inherited', 'false');
  }
}

/** A widget's `<data>` field, as its row in the Data section sets it. */
export interface DataField {
  readonly name: string;
  readonly type: string;
  /** A string field's max_len, typed into its cell; its default if omitted. */
  readonly maxLen?: string;
}

/** A `<data>` block, as Add data… declares it. */
export interface DataBlock {
  readonly name: string;
  /** The default of the new int prop Add data… makes its capacity; the form's if omitted. */
  readonly capacity?: string;
  readonly fields: readonly DataField[];
}

// widgetApi
// The Properties panel in widget context with nothing selected: the
// widget's `<api>` editor, its props, data and static-child sections.
async function widgetApi(page: Page): Promise<Locator> {
  await selectNothing(page);
  const panel = properties(page);
  await expect(panel.locator('.widget-api')).toBeVisible();
  return panel;
}

// commitCell
// Types a value into one of the `<api>` editor's text cells and commits it
// with Enter.
//   panel — the Properties panel
//   label — the cell's accessible name
//   value — the value
async function commitCell(panel: Locator, label: string, value: string): Promise<void> {
  const cell = panel.getByRole('textbox', { name: label, exact: true });
  await cell.fill(value);
  await vignette(cell, panel);
  await cell.press('Enter');
}

/**
 * @brief Declares a `<data>` block on the widget open in widget context, from
 *        its `<api>` editor's Data section: Add data…, named, its access as
 *        suggested and its capacity a new int prop (the form's offer on a
 *        layout + C++ widget), then each field added, named, typed and, for a
 *        string, given its max_len.
 */
export async function addData(page: Page, block: DataBlock): Promise<void> {
  // --- Step 1: Add data…, named, its capacity a new prop ---
  const panel = await widgetApi(page);
  await clickShown(panel.getByRole('button', { name: 'Add data…' }), panel);
  const form = panel.getByRole('form', { name: 'Add data' });
  await form.getByLabel('Data name').fill(block.name);
  await vignette(form.getByLabel('Data name'), form);
  await expect(form.getByLabel('Data capacity', { exact: true })).toHaveValue('+new');
  if (block.capacity !== undefined) await form.getByLabel('Data capacity new prop default').fill(block.capacity);
  await clickShown(form.getByRole('button', { name: 'Add', exact: true }), form);
  await expect(form).toBeHidden();
  await expect(panel.getByRole('button', { name: `Add field to ${block.name}`, exact: true })).toBeVisible();

  // --- Step 2: Each field: Add field, then its name, type and max_len ---
  for (const [index, wanted] of block.fields.entries()) {
    const given = `field_${index + 1}`;
    await clickShown(panel.getByRole('button', { name: `Add field to ${block.name}`, exact: true }), panel);
    await expect(panel.getByRole('textbox', { name: `${block.name} ${given} name`, exact: true })).toBeVisible();
    await commitCell(panel, `${block.name} ${given} name`, wanted.name);
    const type = panel.getByRole('combobox', { name: `${block.name} ${wanted.name} type`, exact: true });
    await expect(type).toBeVisible();
    if ((await type.inputValue()) !== wanted.type) await type.selectOption(wanted.type);
    await expect(type).toHaveValue(wanted.type);
    await vignette(type, panel);
    if (wanted.maxLen !== undefined) {
      await commitCell(panel, `${block.name} ${wanted.name} max_len`, wanted.maxLen);
      await expect(panel.getByRole('textbox', { name: `${block.name} ${wanted.name} max_len`, exact: true })).toHaveValue(wanted.maxLen);
    }
  }
}

/** A static child's argument, as its row in the Static children section sets it. */
export interface StaticChildArg {
  readonly name: string;
  readonly type: string;
  /** An enum's values, comma-separated. */
  readonly values?: string;
  /** An enum's C++ spelling, e.g. `U8G2GL_ALIGN_{VALUE^^}`. */
  readonly emit?: string;
}

/**
 * @brief Declares a static-child type on the widget open in widget context,
 *        from its `<api>` editor: Add static child…, named, its access as
 *        suggested, then each argument added, named, typed and, for an enum,
 *        given its values and C++ spelling.
 */
export async function addStaticChild(page: Page, name: string, args: readonly StaticChildArg[]): Promise<void> {
  // --- Step 1: Add static child…, named ---
  const panel = await widgetApi(page);
  await clickShown(panel.getByRole('button', { name: 'Add static child…' }), panel);
  const form = panel.getByRole('form', { name: 'Add static child' });
  await form.getByLabel('Static child name').fill(name);
  await vignette(form.getByLabel('Static child name'), form);
  await clickShown(form.getByRole('button', { name: 'Add', exact: true }), form);
  await expect(form).toBeHidden();
  await expect(panel.getByRole('button', { name: `Add arg to ${name}`, exact: true })).toBeVisible();

  // --- Step 2: Each argument: Add arg, then its name, type, values and emit ---
  for (const [index, wanted] of args.entries()) {
    const given = `arg_${index + 1}`;
    await clickShown(panel.getByRole('button', { name: `Add arg to ${name}`, exact: true }), panel);
    await expect(panel.getByRole('textbox', { name: `${name} ${given} name`, exact: true })).toBeVisible();
    await commitCell(panel, `${name} ${given} name`, wanted.name);
    const type = panel.getByRole('combobox', { name: `${name} ${wanted.name} type`, exact: true });
    await expect(type).toBeVisible();
    if ((await type.inputValue()) !== wanted.type) await type.selectOption(wanted.type);
    await expect(type).toHaveValue(wanted.type);
    await vignette(type, panel);
    if (wanted.values !== undefined) {
      await commitCell(panel, `${name} ${wanted.name} values`, wanted.values);
      await expect(panel.getByRole('textbox', { name: `${name} ${wanted.name} values`, exact: true })).toHaveValue(wanted.values);
    }
    if (wanted.emit !== undefined) {
      await commitCell(panel, `${name} ${wanted.name} emit`, wanted.emit);
      await expect(panel.getByRole('textbox', { name: `${name} ${wanted.name} emit`, exact: true })).toHaveValue(wanted.emit);
    }
  }
}

/**
 * @brief Adds a static child to the selected instance from its table in the
 *        Properties panel: Add <tag>, then each argument set in the new row.
 *
 * @param tag    The static child's element, e.g. `column`.
 * @param values Each argument's value, as its cell takes it.
 */
export async function addStaticChildRow(page: Page, tag: string, values: Readonly<Record<string, string>>): Promise<void> {
  const table = properties(page).locator(`[data-static-tag="${tag}"]`);
  const rows = table.locator('tbody tr');
  const before = await rows.count();
  await clickShown(table.getByRole('button', { name: `Add <${tag}>`, exact: true }), properties(page));
  await expect(rows).toHaveCount(before + 1);
  const row = rows.nth(before);
  for (const [arg, value] of Object.entries(values)) await setControl(row.locator(`[data-arg="${arg}"]`), arg, value, properties(page));
}

/** The two files of a widget's class, as its author writes them. */
export interface WidgetClassSource {
  readonly hpp: string;
  readonly cpp: string;
}

/** What a widget's name may be (design_spec §13.4), so its files' paths are its folder's. */
const WIDGET_NAME = /^[a-z_][a-z0-9_]*$/;

/**
 * @brief The author's own editor, after Open in editor: the widget's class
 *        written into `widgets/<widget>/<widget>.hpp` and `.cpp`, and nothing
 *        else.
 *
 * The designer does not edit C++ (ui_spec §14): Open in editor hands the file
 * to the author's editor, which a test must never launch. This step stands in
 * for it, the one step besides `initProject` that is not the designer's (S-1
 * WO4 amendment). `scripts/check-scenario-ui-only.mjs` allows file writes in
 * this function only, and only to these two paths. The designer sees the
 * change on disk as it sees an editor's; the caller waits for the rebuild
 * with a {@link milestone}.
 *
 * @param widget The widget, as its folder and files are named.
 * @param source Its header and its source.
 */
export async function editInAuthorsEditor(scenario: Scenario, widget: string, source: WidgetClassSource): Promise<void> {
  if (!WIDGET_NAME.test(widget)) throw new Error(`'${widget}' is not a widget name`);
  if (scenario.session === undefined) throw new Error('the online designer has no files for an editor to write');
  const dir = join(scenario.session.project, 'widgets', widget);
  writeFileSync(join(dir, `${widget}.hpp`), source.hpp);
  writeFileSync(join(dir, `${widget}.cpp`), source.cpp);
}

/**
 * @brief Types a collection's rows into a sample set, in the Sample data
 *        view: the set chosen, the instance's grid opened, and each row added
 *        with + Row and its fields typed in.
 *
 * @param set      The set, which must exist.
 * @param instance The instance whose rows they are.
 * @param rows     Each row's fields, as typed.
 */
export async function addSampleRows(page: Page, set: string, instance: string, rows: readonly Readonly<Record<string, string>>[]): Promise<void> {
  // --- Step 1: The set active, the instance's grid open ---
  const view = await showView(page, 'Data');
  const radio = view.getByRole('radio', { name: set });
  if ((await radio.getAttribute('aria-checked')) !== 'true') await clickShown(radio, view);
  await expect(radio).toHaveAttribute('aria-checked', 'true');
  const collection = view.locator(`.sample-collection[data-collection="${instance}"]`);
  const head = collection.locator('.sample-collection-head');
  if ((await head.getAttribute('aria-expanded')) !== 'true') await clickShown(head, view);
  await expect(head).toHaveAttribute('aria-expanded', 'true');

  // --- Step 2: Each row: + Row, then each field typed and committed ---
  const grid = collection.locator('table.sample-grid');
  for (const [index, row] of rows.entries()) {
    await clickShown(collection.getByRole('button', { name: '+ Row' }), view);
    for (const [key, value] of Object.entries(row)) {
      const cell = grid.getByRole('textbox', { name: `${key} of row ${index + 1}`, exact: true });
      await cell.fill(value);
      await vignette(cell, view);
      await cell.press('Enter');
      await expect(cell).toHaveValue(value);
    }
  }
}

/**
 * @brief The canvas's Layout only toggle, set: on, each layout + C++ widget
 *        is drawn as its `<view>` alone; off, with its class running. Returns
 *        once the canvas shows the frame the toggle asked for: not stale, and
 *        not the frame shown before, waited for in one poll. A toggle redraws
 *        a moment after it is pressed, so a milestone straight after it can
 *        pass on the frame from before (S-1 WO4): this wait is what makes the
 *        milestone that follows about the new view. Use it where the class
 *        changes what is drawn, as the toggle shows nothing new otherwise.
 */
export async function setLayoutOnly(page: Page, on: boolean): Promise<void> {
  const toggle = page.locator('.layout-only-toggle');
  if ((await toggle.getAttribute('aria-pressed')) === String(on)) return;
  const before = toPbm(await readFrame(page));
  await clickShown(toggle, page.locator('.canvas-toolbar'));
  await expect(toggle).toHaveAttribute('aria-pressed', String(on));
  await expect
    .poll(
      async () => {
        const stale = await frameIsStale(page);
        const frame = toPbm(await readFrame(page));
        return { stale, changed: frame !== before };
      },
      { timeout: BUILD_TIMEOUT, message: `Layout only ${on ? 'on' : 'off'}: the canvas shows a new frame, not stale` },
    )
    .toEqual({ stale: false, changed: true });
}

/** A choice in the canvas toolbar's Zoom dropdown, as it reads: `fit`, or a whole factor. */
export type CanvasZoom = 'fit' | '1×' | '2×' | '3×' | '4×' | '6×' | '8×';

/**
 * @brief Chooses the canvas's zoom from its toolbar's Zoom dropdown, and
 *        waits until the canvas is drawn at it: each device pixel that many
 *        screen pixels wide.
 *
 * A view choice only: it writes nothing to the project, so it changes no
 * file, no frame and no end state. A tutorial uses it so a small panel is
 * legible in its shots (D-1 WO4).
 *
 * @param zoom The choice, as the dropdown shows it.
 */
export async function setZoom(page: Page, zoom: CanvasZoom): Promise<void> {
  // --- Step 1: The choice, made in the toolbar's dropdown ---
  const choice = page.locator('.canvas-toolbar').getByRole('combobox', { name: 'Zoom', exact: true });
  await choice.selectOption({ label: zoom });
  await expect(choice.locator('option:checked')).toHaveText(zoom);
  await vignette(choice, page.locator('.canvas-toolbar'));

  // --- Step 2: The canvas redrawn at it; `fit` is whatever factor fits ---
  if (zoom === 'fit') return;
  const factor = Number(zoom.slice(0, -1));
  await expect
    .poll(async () => {
      const canvas = await canvasGeometry(page);
      return Math.round(canvas.width / canvas.deviceWidth);
    }, { message: `the canvas is drawn at ${zoom}` })
    .toBe(factor);
}

/**
 * @brief Saves every unsaved file as an author does, with ⌘⌥S (Ctrl-Alt-S on
 *        other platforms; the designer takes either), and waits until nothing
 *        is unsaved. Online that also opens the box that offers the download,
 *        which Escape closes, as the tutorials say.
 */
export async function saveAll(page: Page): Promise<void> {
  expect(await unsavedFiles(page), 'something to save').not.toEqual([]);
  await page.keyboard.press('ControlOrMeta+Alt+KeyS');
  if (ONLINE) {
    const box = page.getByRole('dialog', { name: 'Save your project' });
    await expect(box).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
  } else {
    await expect(page.locator('.status-item.unsaved-save')).toHaveCount(0);
  }
  expect(await unsavedFiles(page)).toEqual([]);
}

/**
 * @brief Photographs the side bar's Generate button for the tutorial. It is not
 *        pressed: the end state has already generated with the command, and
 *        what the button writes is generate.spec.ts's. Online the button
 *        opens the box instead, and there is no picture to take.
 */
export async function showGenerate(page: Page): Promise<void> {
  const button = page.locator('.activity-bar').getByRole('button', { name: 'Generate', exact: true });
  await expect(button).toBeEnabled();
  await vignette(button, page.locator('.shell'));
}

/**
 * @brief Freezes the canvas with its live/frozen toggle, so every render is
 *        at t = 0 and the frame is stable to compare.
 */
export async function freezeCanvas(page: Page): Promise<void> {
  const live = page.getByRole('button', { name: /live/ });
  if ((await live.count()) > 0) await clickShown(live, page.locator('.canvas-toolbar'));
  await expect(page.getByRole('button', { name: /frozen/ })).toBeVisible();
}

/**
 * @brief Sets the canvas running with its live/frozen toggle, so time passes
 *        and each frame is rendered at the page's clock.
 */
export async function playCanvas(page: Page): Promise<void> {
  const frozen = page.getByRole('button', { name: /frozen/ });
  if ((await frozen.count()) > 0) await clickShown(frozen, page.locator('.canvas-toolbar'));
  await expect(page.getByRole('button', { name: /live/ })).toBeVisible();
}

/**
 * @brief A milestone (S-1 PLAN, rule 3): Problems is empty, the project's
 *        editor build is current, and the canvas is not stale, all at once,
 *        waited for up to {@link BUILD_TIMEOUT}.
 *
 * One poll for all three, not three in turn: straight after a save the status
 * can still read `current` for the *old* build while the rebuild the save asked
 * for has not started, and the canvas stays stale until the new build loads.
 * Waiting for each condition separately let the first pass on the old build and
 * left the last only the default 5 s for the rebuild, which a CI runner exceeds.
 */
export async function milestone(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        const build = await editorBuild(page);
        const issues = await problems(page);
        const stale = await frameIsStale(page);
        return { build, problems: issues, stale };
      },
      { timeout: BUILD_TIMEOUT, message: 'the editor build is current, Problems is empty and the canvas is not stale' },
    )
    // Online nothing is built: the built-in renderer draws, whose status is `none`.
    .toEqual({ build: ONLINE ? 'none' : 'current', problems: [], stale: false });
}

/** The environment variable that turns tutorial capture on: `1` saves each anchor's shot, anything else saves none. */
export const TUTORIAL_SHOTS_FLAG = 'U8G2GL_TUTORIAL_SHOTS';

/**
 * The environment variable that, set to `all` beside the shots flag, keeps
 * every step vignette a run takes rather than only those a tutorial shows:
 * for choosing them while a tutorial is written.
 */
export const TUTORIAL_VIGNETTES_FLAG = 'U8G2GL_TUTORIAL_VIGNETTES';

/** The tutorials, whose references say which vignettes a run keeps. */
const TUTORIALS = join(REPO, 'docs', 'tutorials');

/** Where tutorial shots are written: `docs/tutorials/img/<scenario>/<nn>-<anchor>.png`. */
export const TUTORIAL_IMAGES = join(REPO, 'docs', 'tutorials', 'img');

/** An anchor id: lowercase words and digits joined by hyphens, as it appears in a tutorial's marker. */
const ANCHOR_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The window every shot is taken at, in CSS pixels: the suite's viewport. */
const SHOT_VIEWPORT = { width: 1400, height: 820 } as const;

/**
 * The part of the window a shot is cropped to. A tutorial shows the whole
 * window where the window says something, and the part that changed where the
 * rest would only repeat the last shot:
 * - `window`:     the whole designer
 * - `canvas`:     the canvas panel, its toolbar included
 * - `sidebar`:    the view beside the side bar (Project, Add, Data, Fonts)
 * - `properties`: the Properties panel
 * - `editor`:     the editor area: the canvas and the panels docked with it
 * - `problems`:   the panel group holding Problems
 * - `status`:     the status bar along the bottom
 */
export type ShotRegion = 'window' | 'canvas' | 'sidebar' | 'properties' | 'editor' | 'problems' | 'status';

/** Options for {@link tutorialShot}. */
export interface ShotOptions {
  /**
   * The region, or several, whose bounding box the shot is cropped to: two
   * regions take the box round both. The whole window by default.
   */
  readonly region?: ShotRegion | readonly ShotRegion[];
}

// regionLocator
// The element a shot region is, on the page.
//   region — the region's name; never `window`, which is the page itself
function regionLocator(page: Page, region: Exclude<ShotRegion, 'window'>): Locator {
  switch (region) {
    case 'canvas':
      return page.locator('.canvas-panel');
    case 'sidebar':
      // The shell lays out the side bar, then whichever view it shows.
      return page.locator('.shell > .activity-bar + *');
    case 'properties':
      return properties(page);
    case 'editor':
      return page.locator('main.editor-area');
    case 'problems':
      // Dockview's group, found by its Problems tab.
      return page.locator('.dv-groupview').filter({ has: page.locator('.dv-tab', { hasText: 'Problems' }) });
    case 'status':
      return page.locator('footer.status-bar');
  }
}

// shotClip
// The rectangle a shot is cropped to, in CSS pixels: the box round every
// region named, or undefined for the whole window.
//   regions — the regions named
async function shotClip(page: Page, regions: readonly ShotRegion[]): Promise<{ x: number; y: number; width: number; height: number } | undefined> {
  if (regions.length === 0 || regions.includes('window')) return undefined;
  const boxes = [];
  for (const region of regions as readonly Exclude<ShotRegion, 'window'>[]) {
    const box = await regionLocator(page, region).boundingBox();
    if (box === null) throw new Error(`tutorialShot: the ${region} region is not on the page`);
    boxes.push(box);
  }
  // Whole pixels, so the crop cannot fall on a fraction that rounds differently between runs.
  const left = Math.floor(Math.min(...boxes.map((b) => b.x)));
  const top = Math.floor(Math.min(...boxes.map((b) => b.y)));
  const right = Math.ceil(Math.max(...boxes.map((b) => b.x + b.width)));
  const bottom = Math.ceil(Math.max(...boxes.map((b) => b.y + b.height)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * CSS applied only while a shot is taken: what would otherwise differ
 * between two runs of the same step. Monaco draws its own cursor and blinks
 * it with a timer, which `caret: 'hide'` cannot reach; every transition is
 * cut so a hover or a panel's fade is shown finished.
 */
const SHOT_STYLE = ['.monaco-editor .cursors-layer { visibility: hidden !important; }', '*, *::before, *::after { transition: none !important; }'].join('\n');

/** A vignette's nominal width in CSS pixels, and so in image pixels: the width a tutorial shows it at. */
const VIGNETTE_WIDTH = 240;

/** How far a vignette reaches above and below its control: enough to show the neighbours that place it. */
const VIGNETTE_MARGIN = 40;

/** A point on the page, in CSS pixels: what a vignette outlines when a step presses the canvas. */
interface PagePoint {
  readonly page: Page;
  readonly x: number;
  readonly y: number;
}

/** How far a point's outline reaches from it: round a handle on the canvas, with a little room. */
const POINT_REACH = 7;

/**
 * Where the mouse is parked for a shot: the window's bottom right corner, the
 * end of the status bar, where there is no control to hover.
 */
const PARKED = { x: SHOT_VIEWPORT.width - 1, y: SHOT_VIEWPORT.height - 1 } as const;

/** How long a vignette may take to settle: it waits on nothing but its own two screenshots agreeing. */
const VIGNETTE_TIMEOUT = 30_000;

/**
 * Vignettes taken since the page's last anchor, in order. They show the
 * controls used to reach the next anchor's result, so {@link tutorialShot}
 * writes them under that anchor; any left after the last anchor are dropped.
 */
const pendingVignettes = new WeakMap<Page, Buffer[]>();

// clickShown
// Clicks a control, its vignette taken first under the tutorial flag. The
// control is scrolled into view before the vignette, as the click itself
// would scroll it, so the run takes the same steps with the flag on or off.
//   target  — the control
//   context — what the vignette's crop stays inside
async function clickShown(target: Locator, context?: Locator): Promise<void> {
  if (process.env[TUTORIAL_SHOTS_FLAG] === '1') {
    await target.scrollIntoViewIfNeeded();
    await vignette(target, context);
  }
  await target.click();
}

/** A vignette's file: `<anchor>.v<N>.png`, N from 1 in the order taken. */
const VIGNETTE_FILE = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.v([1-9][0-9]*)\.png$/;

// vignette
// A step's vignette (D-1 WO5 amendment): under the tutorial flag only, the
// control a step is about to use, photographed in its panel's context with an
// outline drawn round it, and held until the next anchor writes it. With the
// flag off it does nothing, so a normal run takes exactly the same steps.
//
// The outline is CSS passed to this one screenshot (Playwright applies it for
// the capture and removes it after), so nothing the page shows or a later
// shot sees is touched. The crop is VIGNETTE_WIDTH wide, wider only for a
// control that is wider itself, and is kept inside `context`, the panel or
// toolbar the control sits in, so it never shows what lies past it.
//   target  — the control, after any value has been typed or chosen into it; or
//             the point about to be pressed, for what the canvas draws itself,
//             such as a handle, which is no element of the page
//   context — what the crop stays inside; the window if omitted
async function vignette(target: Locator | PagePoint, context?: Locator): Promise<void> {
  if (process.env[TUTORIAL_SHOTS_FLAG] !== '1') return;
  const page = 'x' in target ? target.page : target.page();

  // --- Step 1: The fixed conditions, as a shot's ---
  expect(page.viewportSize(), 'tutorial vignettes are taken at the suite’s 1400×820 viewport').toEqual(SHOT_VIEWPORT);
  await page.emulateMedia({ colorScheme: 'light' });
  const area = context === undefined ? null : await context.boundingBox();
  const bounds = area ?? { x: 0, y: 0, width: SHOT_VIEWPORT.width, height: SHOT_VIEWPORT.height };
  // A control used without a click (a dropdown chosen, a field filled) may
  // sit outside its panel's visible part. Scrolling it in would move the
  // panel for every later shot (D-1 WO5 saw three heroes change), so such a
  // control gets no vignette; a clicked one was scrolled in by clickShown(),
  // as the click itself scrolls it.
  const box = 'x' in target ? { x: target.x - POINT_REACH, y: target.y - POINT_REACH, width: 2 * POINT_REACH, height: 2 * POINT_REACH } : await target.boundingBox();
  if (box === null) throw new Error('vignette: the control is not on the page');
  // A pixel's grace: one scrolled exactly to the edge overlaps it by a fraction.
  if (box.y < Math.max(0, bounds.y) - 1 || box.y + box.height > Math.min(SHOT_VIEWPORT.height, bounds.y + bounds.height) + 1) return;

  // --- Step 2: The crop: whole pixels, centred on the control, inside its context and the window ---
  const left = Math.max(0, Math.ceil(bounds.x));
  const top = Math.max(0, Math.ceil(bounds.y));
  const right = Math.min(SHOT_VIEWPORT.width, Math.floor(bounds.x + bounds.width));
  const bottom = Math.min(SHOT_VIEWPORT.height, Math.floor(bounds.y + bounds.height));
  const width = Math.min(Math.max(VIGNETTE_WIDTH, Math.ceil(box.width) + 24), right - left);
  const height = Math.min(Math.ceil(box.height) + 2 * VIGNETTE_MARGIN, bottom - top);
  const within = (centre: number, size: number, from: number, to: number): number => Math.min(Math.max(Math.round(centre - size / 2), from), to - size);
  const clip = {
    x: within(box.x + box.width / 2, width, left, right),
    y: within(box.y + box.height / 2, height, top, bottom),
    width,
    height,
  };

  // --- Step 3: The outline, as CSS for this capture only ---
  const outline = [
    `html::after { content: ''; position: fixed; pointer-events: none; z-index: 2147483647; box-sizing: border-box;`,
    `left: ${Math.round(box.x) - 3}px; top: ${Math.round(box.y) - 3}px; width: ${Math.round(box.width) + 6}px; height: ${Math.round(box.height) + 6}px;`,
    `border: 2px solid #f5a623; border-radius: 4px; }`,
  ].join(' ');

  // --- Step 4: Taken until two in a row agree, then held for the next anchor ---
  let image: Buffer | undefined;
  let previous: Buffer | undefined;
  await expect
    .poll(
      async () => {
        previous = image;
        image = await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: `${SHOT_STYLE}\n${outline}`, clip });
        return previous !== undefined && image.equals(previous);
      },
      { timeout: VIGNETTE_TIMEOUT, message: 'tutorial vignette: two screenshots in a row are the same' },
    )
    .toBe(true);
  if (image === undefined) throw new Error('vignette: no screenshot taken');
  const held = pendingVignettes.get(page) ?? [];
  held.push(image);
  pendingVignettes.set(page, held);
}

/**
 * @brief A tutorial step's anchor: the scenario has just shown this step's
 *        result, and a tutorial illustrates it (docs/tutorials/README.md).
 *
 * The anchor id is checked on every run: it must be a lowercase,
 * hyphenated id, unique in the scenario, so a duplicate fails the run with
 * the capture on or off. Only under {@link TUTORIAL_SHOTS_FLAG}`=1` does
 * the anchor take its shot, saving `docs/tutorials/img/<scenario>/<nn>-<anchor>.png`,
 * `nn` its place among the scenario's anchors from 01; otherwise it reads
 * and writes nothing.
 *
 * With the flag on it also writes the step's vignettes: the controls the
 * steps since the last anchor used, as `<anchor>.v<N>.png`, N in the order
 * taken. It first removes the anchor's old ones, then keeps only those a
 * tutorial references (`img/<scenario>/<anchor>.v<N>.png`), or every one under
 * {@link TUTORIAL_VIGNETTES_FLAG}`=all`, for choosing them while writing.
 *
 * A shot is taken the same way every time, so that two runs of a scenario
 * save the same bytes: the suite's 1400×820 viewport at one image pixel per CSS
 * pixel, the light colour scheme, CSS animations finished,
 * no text caret, Monaco's cursor hidden and transitions cut; and only once
 * the designer has settled, no editor build in flight and the canvas not
 * stale, so the status bar and canvas show a finished state, not a moment
 * of one; and the shot is kept only once two taken in a row agree.
 * (Byte-identical shots across runs also need Chromium's rasteriser made
 * deterministic at launch, which is the Playwright configuration's to do:
 * docs/tutorials/README.md.) The mouse is parked in the window's corner first, so no
 * tooltip or hover look is caught. Parking presses nothing and settling only
 * reads the page, so a run with shots edits exactly as one without.
 *
 * @param scenario The scenario, as `initProject` returned it.
 * @param anchor   The anchor's id, as a tutorial's marker names it.
 * @param options  The region the shot is cropped to.
 * @throws Error if the id is malformed or already taken in this scenario.
 */
export async function tutorialShot(scenario: Scenario, anchor: string, options: ShotOptions = {}): Promise<void> {
  // --- Step 1: The anchor id, checked whether or not shots are on ---
  if (!ANCHOR_ID.test(anchor)) throw new Error(`tutorialShot: '${anchor}' is not an anchor id (lowercase words and digits joined by hyphens)`);
  if (scenario.anchors.includes(anchor)) throw new Error(`tutorialShot: '${anchor}' is anchored twice in the ${scenario.name} scenario; anchor ids are unique per scenario`);
  scenario.anchors.push(anchor);
  if (process.env[TUTORIAL_SHOTS_FLAG] !== '1') return;

  // --- Step 2: The fixed conditions every shot is taken in ---
  const { page } = scenario;
  expect(page.viewportSize(), 'tutorial shots are taken at the suite’s 1400×820 viewport').toEqual(SHOT_VIEWPORT);
  // Light is Playwright's default as well, so pinning it changes nothing a
  // later step sees; it is pinned so no runner's own setting can reach a shot.
  // (The designer itself is dark throughout, ui_spec §8, and ignores it.)
  await page.emulateMedia({ colorScheme: 'light' });
  // The mouse is still where the last step left it, and a control that has
  // appeared under it would show its tooltip or hover look in the shot.
  await page.mouse.move(PARKED.x, PARKED.y);

  // --- Step 3: The designer settled: no build in flight, the canvas not stale ---
  await expect
    .poll(
      async () => {
        const build = await editorBuild(page);
        const frame = page.locator('.canvas-frame');
        const stale = (await frame.count()) > 0 && (await frame.isVisible()) ? await frameIsStale(page) : false;
        return { building: build === 'loading' || build === 'building' || build === 'stale', stale };
      },
      { timeout: BUILD_TIMEOUT, message: `tutorial shot ${anchor}: no editor build in flight and the canvas not stale` },
    )
    .toEqual({ building: false, stale: false });

  // --- Step 4: The shot, cropped, saved under its place among the anchors ---
  const regions = options.region === undefined ? [] : typeof options.region === 'string' ? [options.region] : options.region;
  const clip = await shotClip(page, regions);
  // Taken until two in a row agree, as Playwright's own toHaveScreenshot
  // does: a frame caught while the page is still painting a change never
  // becomes the shot.
  let image: Buffer | undefined;
  let previous: Buffer | undefined;
  await expect
    .poll(
      async () => {
        previous = image;
        image = await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: SHOT_STYLE, ...(clip === undefined ? {} : { clip }) });
        return previous !== undefined && image.equals(previous);
      },
      { timeout: BUILD_TIMEOUT, message: `tutorial shot ${anchor}: two screenshots in a row are the same` },
    )
    .toBe(true);
  if (image === undefined) throw new Error(`tutorialShot: ${anchor} took no screenshot`);
  const dir = join(TUTORIAL_IMAGES, scenario.name);
  const file = `${String(scenario.anchors.length).padStart(2, '0')}-${anchor}.png`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), image);

  // --- Step 5: The step's vignettes a tutorial shows, written under this anchor; its old ones removed first ---
  // Every helper takes one, so most are never shown: only those a tutorial
  // references are kept, unless U8G2GL_TUTORIAL_VIGNETTES=all asks for every
  // one, to choose from while writing.
  const all = process.env[TUTORIAL_VIGNETTES_FLAG] === 'all';
  const shown = shownVignettes(scenario.name);
  for (const stale of readdirSync(dir).filter((name) => VIGNETTE_FILE.exec(name)?.[1] === anchor)) unlinkSync(join(dir, stale));
  for (const [index, vignetteImage] of (pendingVignettes.get(page) ?? []).entries()) {
    if (all || shown.has(`${anchor}.v${index + 1}.png`)) writeFileSync(join(dir, `${anchor}.v${index + 1}.png`), vignetteImage);
  }
  pendingVignettes.set(page, []);
}

// shownVignettes
// The vignette files of a scenario that the tutorials reference, read from
// docs/tutorials/*.md: `img/<scenario>/<anchor>.v<N>.png`, as `<anchor>.v<N>.png`.
//   name — the scenario's name
function shownVignettes(name: string): Set<string> {
  const shown = new Set<string>();
  for (const file of readdirSync(TUTORIALS).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(join(TUTORIALS, file), 'utf8');
    for (const match of text.matchAll(/img\/([a-z0-9-]+)\/([a-z0-9]+(?:-[a-z0-9]+)*\.v[1-9][0-9]*\.png)/g)) {
      if (match[1] === name && match[2] !== undefined) shown.add(match[2]);
    }
  }
  return shown;
}
