/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/folder.static.ts
 * Purpose: "Open a folder" (H-1 B1) as an author meets it, held above all to
 *          one thing: no file of theirs is lost or replaced unseen. Opening a
 *          project or a sketch, saving, another program's changes with and
 *          without unsaved edits, a permission refused or withdrawn, a newer
 *          schema, reopening and forgetting, and Generate, whose folder is
 *          `u8g2gl generate`'s byte for byte. And where folders are not
 *          offered, or the browser has none, nothing on the page pretends.
 * Description: The browser's picker cannot be driven, so it is stubbed to
 *              give a folder in the page's private storage
 *              (`navigator.storage`): a real handle on the real API, and never
 *              a real folder of anybody's. "Another program" is the test,
 *              writing through a handle of its own. A withdrawn permission is
 *              the handles' own calls refusing as Chromium's do. Folder tests
 *              run in Chromium, the only engine of the three that opens
 *              folders; the other two show what their visitors see.
 *
 * Exports: none; Playwright tests.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ANN_IS_MEMBER, fakeAccounts } from '../support/fake-accounts';
import { openScreen, select, setField } from '../support/scenario-steps';
import { chooseFromMenu, generateButton, openProjectMenu } from '../support/side-bar';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');

/** An Arduino sketch with its project in `src/u8g2gl/`, and that project. */
const SKETCH = join(REPO, 'examples', '01_FirstScreen');
const PROJECT = join(SKETCH, 'src', 'u8g2gl');
/** The CLI's project with <bdf> fonts and an <xbm> image. */
const ASSET_PROJECT = join(REPO, 'cli', 'test', 'integration', 'fixtures', 'valid-project');

const SCREEN = 'screens/screen_main.xml';
/** How the generator marks a file as its own: the first line of a generated one. */
const MARKER = readFileSync(join(PROJECT, 'generated', 'ui.cpp'), 'utf8').split('\n', 1)[0] ?? '';

/** Files by path, as text. */
type Files = Readonly<Record<string, string>>;

/** What the stub leaves on the page for a test to turn. */
interface StubWindow {
  /** The picker fails as when the author closes it or refuses permission. */
  refusePicker: boolean;
  /** Every handle refuses, as when permission is withdrawn. */
  denied: boolean;
  /** What asking again answers. */
  answer: PermissionState;
}

/** Requests that left the page's origin, and any to a service, per test. */
let requests: string[] = [];

test.beforeEach(async ({ page, baseURL }) => {
  requests = [];
  const own = new URL(baseURL ?? '').origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return;
    if (url.origin !== own || request.method() !== 'GET') requests.push(`${request.method()} ${request.url()}`);
  });
});

test.afterEach(() => {
  expect(requests, 'nothing of the project is sent anywhere (hosting_design §11.1)').toEqual([]);
});

// stubPicker
// Gives every page of the test a picker that answers with the folder
// `sketch` in private storage, and handles whose permission a test controls;
// and a member signed in, because a folder takes an account (accounts.static.ts).
async function stubPicker(page: Page): Promise<void> {
  await fakeAccounts(page, ANN_IS_MEMBER);
  await page.addInitScript(() => {
    const state = window as unknown as StubWindow & { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> };
    state.refusePicker = false;
    state.denied = false;
    state.answer = 'granted';
    state.showDirectoryPicker = async () => {
      if (state.refusePicker) throw new DOMException('The user aborted a request.', 'AbortError');
      return (await navigator.storage.getDirectory()).getDirectoryHandle('sketch', { create: true });
    };
    const guard = (type: { prototype: object }, names: readonly string[]): void => {
      for (const name of names) {
        const methods = type.prototype as Record<string, (...args: unknown[]) => unknown>;
        const original = methods[name];
        if (original === undefined) throw new Error(`no ${name} to stub`);
        methods[name] = function (this: unknown, ...args: unknown[]) {
          // `entries` answers with an iterator, whose first step refuses.
          if (state.denied) {
            const refusal = new DOMException('The request is not allowed.', 'NotAllowedError');
            return name === 'entries' ? { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(refusal) }) } : Promise.reject(refusal);
          }
          return original.apply(this, args);
        };
      }
    };
    guard(FileSystemFileHandle, ['getFile', 'createWritable']);
    guard(FileSystemDirectoryHandle, ['entries', 'getDirectoryHandle', 'getFileHandle', 'removeEntry']);
    Object.assign(FileSystemHandle.prototype, {
      queryPermission: async () => (state.denied ? 'prompt' : 'granted'),
      requestPermission: async () => {
        if (state.answer === 'granted') state.denied = false;
        return state.answer;
      },
    });
  });
}

// outside
// Another program writes files in the folder, or deletes those given as null.
async function outside(page: Page, files: Readonly<Record<string, string | null>>): Promise<void> {
  await page.evaluate(async (entries) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('sketch', { create: true });
    for (const [path, text] of Object.entries(entries)) {
      const parts = path.split('/');
      const name = parts.pop() ?? '';
      let directory = root;
      for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true });
      if (text === null) {
        await directory.removeEntry(name);
        continue;
      }
      const writable = await (await directory.getFileHandle(name, { create: true })).createWritable();
      await writable.write(text);
      await writable.close();
    }
  }, files);
}

// folder
// Every file in the folder, read back through a handle of the test's own. The
// browser swaps a saved file into its place, so a file listed may be gone, or no
// longer the one opened, when it is read: then the whole folder is read again.
async function folder(page: Page): Promise<Record<string, string>> {
  return page.evaluate(async () => {
    let files: Record<string, string> = {};
    const walk = async (directory: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
      const entries = (directory as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries();
      for await (const [name, entry] of entries) {
        if (entry.kind === 'directory') await walk(entry as FileSystemDirectoryHandle, `${prefix}${name}/`);
        else files[prefix + name] = await (await (entry as FileSystemFileHandle).getFile()).text();
      }
    };
    for (let left = 20; ; left -= 1) {
      try {
        files = {};
        await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('sketch'), '');
        return files;
      } catch (cause) {
        const swapped = cause instanceof DOMException && (cause.name === 'NotFoundError' || cause.name === 'NotReadableError');
        if (left === 0 || !swapped) throw cause;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }
  });
}

// filesOf
// Every file of a folder on disk, as text, by `/` path relative to it.
function filesOf(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return files;
}

// bar
// The bar of a project open from a folder.
const bar = (page: Page): Locator => page.getByRole('region', { name: 'Folder' });

// choose
// The folder page's "Choose a folder…", pressed.
async function choose(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Choose a folder…' }).click();
}

// openedWith
// The designer with a folder holding `files` open in it, drawn.
async function openedWith(page: Page, files: Files): Promise<void> {
  await stubPicker(page);
  await page.goto('./?open=folder');
  await outside(page, files);
  await choose(page);
  await drawn(page);
}

// drawn
// Waits for the open project's first live frame.
async function drawn(page: Page): Promise<void> {
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// moveLabel
// The author's edit: label_1 of the main screen, moved to a y.
async function moveLabel(page: Page, y: string): Promise<void> {
  await openScreen(page, 'main');
  await select(page, 'label_1');
  await setField(page, 'y', y);
}

// withY
// The example's screen with label_1 at a y: what saving that edit writes.
const withY = (y: string): string => readFileSync(join(PROJECT, SCREEN), 'utf8').replace('y="10"', `y="${y}"`);

const save = (page: Page): Promise<void> => page.keyboard.press('ControlOrMeta+s');

// asksToLeave
// Whether the page asks before it is left.
function asksToLeave(page: Page): Promise<boolean> {
  return page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
}

test.describe('in a browser that opens folders', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium opens folders');

  test('a project opens from the demo, is edited and saved: only the edited file changes, and only by the edit', async ({ page }) => {
    await stubPicker(page);
    await page.goto('./?sample=smoke');
    await drawn(page);
    const files = filesOf(PROJECT);
    await outside(page, files);
    await chooseFromMenu(page, 'Open a folder…');
    await expect(page).toHaveURL(/\?open=folder$/);
    await choose(page);
    await drawn(page);

    // --- What the bar promises, and no longer does ---
    await expect(bar(page)).toContainText('sketch');
    await expect(bar(page)).not.toContainText('src/u8g2gl');
    await expect(bar(page).getByRole('note')).toHaveText('Your project stays in your folder, on your machine.');
    await expect(page.locator('body')).not.toContainText('Nothing is kept');
    await expect(page.getByRole('region', { name: 'Demo' })).toHaveCount(0);

    // --- Edited: nothing written until saved, and leaving asks only while unsaved ---
    expect(await asksToLeave(page)).toBe(false);
    await moveLabel(page, '7');
    expect(await folder(page)).toEqual(files);
    expect(await asksToLeave(page)).toBe(true);
    await save(page);
    await expect.poll(async () => (await folder(page))[SCREEN]).toBe(withY('7'));
    await expect.poll(() => asksToLeave(page)).toBe(false);
    expect(await folder(page)).toEqual({ ...files, [SCREEN]: withY('7') });
    await expect(page.locator('.conflict-bar')).toHaveCount(0);

    // --- And the next save follows on from it ---
    await setField(page, 'y', '8');
    await save(page);
    await expect.poll(async () => (await folder(page))[SCREEN]).toBe(withY('8'));
  });

  test('a sketch opens at its src/u8g2gl, saying so, and is saved there', async ({ page }) => {
    const files = filesOf(SKETCH);
    await openedWith(page, files);
    await expect(bar(page)).toContainText('project in src/u8g2gl');
    await moveLabel(page, '7');
    await save(page);
    const path = `src/u8g2gl/${SCREEN}`;
    await expect.poll(async () => (await folder(page))[path]).toBe(withY('7'));
    expect(await folder(page)).toEqual({ ...files, [path]: withY('7') });
  });

  test('a folder with no project says what was looked for; another can be chosen', async ({ page }) => {
    await stubPicker(page);
    await page.goto('./?open=folder');
    await outside(page, { 'notes.txt': 'mine' });
    await choose(page);
    const refusal = page.getByRole('alert');
    await expect(refusal).toContainText('There is no U8G2GL project in “sketch”.');
    await expect(refusal).toContainText('u8g2gl.xml in that folder and in src/u8g2gl inside it');
    await expect(refusal).toContainText('Choose your sketch’s folder');
    expect(await folder(page)).toEqual({ 'notes.txt': 'mine' });
    // A folder that did not open is not remembered.
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
    await outside(page, filesOf(PROJECT));
    await choose(page);
    await drawn(page);
  });

  for (const observer of [true, false]) {
    test(`another program's change is followed ${observer ? 'by the observer' : 'on coming back to the page'}: a clean file reloads, an unsaved one asks`, async ({ page }) => {
      if (!observer) await page.addInitScript(() => Reflect.deleteProperty(window, 'FileSystemObserver'));
      const files = filesOf(PROJECT);
      await openedWith(page, files);
      const comeBack = async (): Promise<void> => {
        if (!observer) await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      };
      await openScreen(page, 'main');
      await select(page, 'label_1');
      const y = page.getByRole('complementary', { name: 'Properties' }).getByRole('textbox', { name: 'y', exact: true });

      // --- Clean: theirs is taken, with nothing to answer ---
      await outside(page, { [SCREEN]: withY('21') });
      await comeBack();
      await expect(y).toHaveValue('21');
      await expect(page.locator('.conflict-bar')).toHaveCount(0);

      // --- Unsaved: both are kept, and a save replaces nothing ---
      await setField(page, 'y', '7');
      await outside(page, { [SCREEN]: withY('22') });
      await comeBack();
      const conflict = page.locator('.conflict-bar');
      await expect(conflict).toBeVisible();
      await expect(y).toHaveValue('7');
      await save(page);
      await expect(page.locator('.status-bar')).toBeVisible();
      await page.waitForTimeout(300);
      expect((await folder(page))[SCREEN]).toBe(withY('22'));

      // --- The author's choice, and only then their save ---
      await conflict.getByRole('button', { name: 'Keep mine' }).click();
      await save(page);
      await expect.poll(async () => (await folder(page))[SCREEN]).toBe(withY('7'));
    });
  }

  test('a change nobody noticed yet still stops the save', async ({ page }) => {
    // No observer, and the page never left: only the save itself can find it.
    await page.addInitScript(() => Reflect.deleteProperty(window, 'FileSystemObserver'));
    await openedWith(page, filesOf(PROJECT));
    await moveLabel(page, '7');
    await outside(page, { [SCREEN]: withY('22') });
    await save(page);
    await expect(page.locator('.conflict-bar')).toBeVisible();
    expect((await folder(page))[SCREEN]).toBe(withY('22'));
  });

  test('a file deleted by another program keeps the unsaved edit, and saving writes it again', async ({ page }) => {
    await openedWith(page, filesOf(PROJECT));
    await moveLabel(page, '7');
    await outside(page, { [SCREEN]: null });
    await expect(page.locator('.sidebar .file[data-path="screens/screen_main.xml"]')).toHaveCount(0);
    expect(await asksToLeave(page)).toBe(true);
    await page.locator('.dv-tab', { hasText: 'screen_main.xml' }).click();
    await save(page);
    await expect.poll(async () => (await folder(page))[SCREEN]).toBe(withY('7'));
  });

  test('permission refused in the picker, and when reopening, is said; nothing opens', async ({ page }) => {
    await openedWith(page, filesOf(PROJECT));
    await page.goto('./?open=folder');
    await page.evaluate(() => {
      (window as unknown as StubWindow).refusePicker = true;
      (window as unknown as StubWindow).answer = 'denied';
    });
    await choose(page);
    await expect(page.getByRole('alert')).toContainText('No folder was opened.');
    await page.getByRole('button', { name: 'Reopen sketch' }).click();
    await expect(page.getByRole('alert')).toContainText('was not allowed to use the folder “sketch”');
    await expect(bar(page)).toHaveCount(0);
  });

  test('permission lost before a save: the edit stays, the page says so, and it can be allowed again', async ({ page }) => {
    const files = filesOf(PROJECT);
    await openedWith(page, files);
    await moveLabel(page, '7');
    await page.evaluate(() => {
      (window as unknown as StubWindow).denied = true;
    });
    await save(page);
    await expect(bar(page).getByRole('alert')).toContainText("no longer lets the designer use the folder 'sketch'");
    await expect(generateButton(page)).toBeDisabled();
    await expect(generateButton(page)).toHaveAttribute('title', /no longer lets the designer use the folder/);
    await expect(generateButton(page)).toHaveAttribute('aria-busy', 'false');
    expect(await asksToLeave(page), 'the edit is still unsaved').toBe(true);

    await bar(page).getByRole('button', { name: 'Allow the folder again' }).click();
    await expect(bar(page).getByRole('alert')).toHaveCount(0);
    expect(await folder(page)).toEqual(files);
    await expect(page.getByRole('complementary', { name: 'Properties' }).getByRole('textbox', { name: 'y', exact: true })).toHaveValue('7');
    await save(page);
    await expect.poll(async () => (await folder(page))[SCREEN]).toBe(withY('7'));
  });

  test('a newer schema opens read-only, saying why, and nothing can write to it', async ({ page }) => {
    const files = { ...filesOf(PROJECT), 'u8g2gl.xml': readFileSync(join(PROJECT, 'u8g2gl.xml'), 'utf8').replace(/schema="[^"]*"/, 'schema="99.0"') };
    await stubPicker(page);
    await page.goto('./?open=folder');
    await outside(page, files);
    await choose(page);
    await expect(bar(page)).toContainText('This project uses schema 99.0, newer than this designer');
    await expect(bar(page)).toContainText('read-only');
    await expect(generateButton(page)).toBeDisabled();
    await expect(generateButton(page)).toHaveAttribute('title', /^This project uses schema 99\.0/);
    await generateButton(page).click({ force: true });

    // --- Its files open to read, and take no typing ---
    await page.locator(`.sidebar .file[data-path="${SCREEN}"]`).click();
    const source = page.locator(`.editor-host[data-source-path="${SCREEN}"]`);
    await expect(source.locator('.view-lines')).toContainText('label_1');
    await expect(page.locator(`.editor-host[data-editor-path="${SCREEN}"]`)).toHaveCount(0);
    await source.locator('.view-lines').click();
    await page.keyboard.type('x');
    await save(page);
    await page.waitForTimeout(300);
    expect(await folder(page)).toEqual(files);
    expect(await asksToLeave(page)).toBe(false);
  });

  test('a schema that becomes newer while the project is open stops the save', async ({ page }) => {
    const files = filesOf(PROJECT);
    await openedWith(page, files);
    await moveLabel(page, '7');
    const newer = (files['u8g2gl.xml'] ?? '').replace(/schema="[^"]*"/, 'schema="99.0"');
    await outside(page, { 'u8g2gl.xml': newer });
    await save(page);
    await expect(bar(page)).toContainText('open read-only');
    await page.waitForTimeout(300);
    expect(await folder(page)).toEqual({ ...files, 'u8g2gl.xml': newer });
    expect(await asksToLeave(page), 'the edit is still here').toBe(true);
  });

  test('the last folder can be reopened, and forgotten; only its handle is kept', async ({ page }) => {
    await openedWith(page, filesOf(PROJECT));
    await page.goto('./?open=folder');
    // --- What is stored: one database, one entry, the handle ---
    const stored = await page.evaluate(async () => {
      const names = (await indexedDB.databases()).map((database) => database.name ?? '');
      const opening = indexedDB.open(names[0] ?? '');
      const database = await new Promise<IDBDatabase>((resolve) => (opening.onsuccess = () => resolve(opening.result)));
      const stores = Array.from(database.objectStoreNames);
      const reading = database.transaction(stores).objectStore(stores[0] ?? '').getAll();
      const values = await new Promise<unknown[]>((resolve) => (reading.onsuccess = () => resolve(reading.result as unknown[])));
      database.close();
      return { databases: names.length, stores: stores.length, values: values.map((value) => (value instanceof FileSystemDirectoryHandle ? value.name : 'something else')) };
    });
    expect(stored).toEqual({ databases: 1, stores: 1, values: ['sketch'] });
    expect(await page.evaluate(() => [document.cookie, sessionStorage.length])).toEqual(['', 0]);

    // --- Reopened, with permission asked by the click ---
    await page.evaluate(() => {
      (window as unknown as StubWindow).denied = true;
    });
    await page.getByRole('button', { name: 'Reopen sketch' }).click();
    await drawn(page);
    await expect(bar(page)).toContainText('sketch');

    // --- Forgotten: no button, and no database ---
    await chooseFromMenu(page, 'Open a folder…');
    await page.getByRole('button', { name: 'Forget this folder' }).click();
    await expect(page.getByRole('button', { name: 'Reopen sketch' })).toHaveCount(0);
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Choose a folder…' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0);
  });

  test('the menu offers what a folder allows: reopened and forgotten from there, and Generate', async ({ page }) => {
    const files = filesOf(PROJECT);
    await openedWith(page, files);
    const state = bar(page).locator('.project-state');
    await expect(state).toHaveText('Saved');
    await expect(bar(page).getByRole('button')).toHaveText(['A']); // the account, and nothing else
    const entries = ['New', 'Open a sample›', 'Open a zip…', 'Open a folder…', 'Reopen sketch', 'Forget this folder', 'Save all'];
    await expect((await openProjectMenu(page)).getByRole('menuitem')).toHaveText([...entries, 'Generate']);
    await page.keyboard.press('Escape');

    // --- Reopened with an unsaved edit: the folder is read again and the edit stays ---
    await moveLabel(page, '7');
    await expect(state).toHaveText('Unsaved changes');
    await chooseFromMenu(page, 'Reopen sketch');
    await expect(bar(page).getByRole('status')).toContainText('read again');
    await expect(state).toHaveText('Unsaved changes');

    // --- Leaving by the menu asks; staying keeps the edit ---
    const asked = page.waitForEvent('dialog');
    const leaving = chooseFromMenu(page, 'New');
    const dialog = await asked;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
    await leaving;
    await expect(state).toHaveText('Unsaved changes');

    // --- Save all, then Generate ---
    await chooseFromMenu(page, 'Save all');
    await expect(state).toHaveText('Saved');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await folder(page)).toEqual({ ...files, [SCREEN]: withY('7') });
    await chooseFromMenu(page, 'Generate');
    await expect(bar(page).getByRole('status')).toContainText(/^Generated into generated\//, { timeout: 20_000 });

    // --- Forgotten: nothing stored, the entry gone, the project still open ---
    await chooseFromMenu(page, 'Forget this folder');
    await expect(bar(page).getByRole('status')).toContainText('forgotten');
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
    await expect((await openProjectMenu(page)).getByRole('menuitem')).toHaveText([...entries.filter((entry) => !entry.startsWith('Forget')), 'Generate']);
  });

  test('signing out leaves the folder and forgets it; with unsaved changes it asks first', async ({ page }) => {
    const files = filesOf(PROJECT);
    await openedWith(page, files);
    const me = bar(page).getByRole('button', { name: /^Your account/ });
    await moveLabel(page, '7');
    await me.click();
    await page.getByRole('dialog', { name: 'Your account' }).getByRole('button', { name: 'Sign out' }).click();
    const ask = page.getByRole('dialog', { name: 'Sign out?' });
    await expect(ask).toContainText('unsaved changes');

    // --- Not after all: still signed in, the edit still there ---
    await expect(ask.getByRole('button', { name: 'Go back' })).toBeFocused();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(bar(page).locator('.project-state')).toHaveText('Unsaved changes');
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(1);

    // --- Out: the browser does not ask a second time ---
    const asked: string[] = [];
    page.on('dialog', (dialog) => {
      asked.push(dialog.type());
      void dialog.accept();
    });
    await me.click();
    await page.getByRole('dialog', { name: 'Your account' }).getByRole('button', { name: 'Sign out' }).click();
    await ask.getByRole('button', { name: 'Sign out and lose them' }).click();
    const demo = page.getByRole('region', { name: 'Demo' });
    await expect(demo.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    expect(asked).toEqual([]);
    expect(await folder(page), 'nothing in the folder was touched').toEqual(files);
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  });

  test('deleting the account leaves the folder as it was, and goes to the demo', async ({ page }) => {
    const files = filesOf(PROJECT);
    await openedWith(page, files);
    await bar(page).getByRole('button', { name: /^Your account/ }).click();
    await page.getByRole('dialog', { name: 'Your account' }).getByRole('button', { name: 'Delete my account…' }).click();
    await page.getByRole('dialog', { name: 'Delete your account?' }).getByRole('button', { name: 'Delete my account' }).click();
    await expect(page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    expect(await folder(page)).toEqual(files);
  });

  test('a last folder that has gone is said, and is not made again', async ({ page }) => {
    await openedWith(page, filesOf(PROJECT));
    await page.goto('./?open=folder');
    await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('sketch', { recursive: true }));
    await page.getByRole('button', { name: 'Reopen sketch' }).click();
    await expect(page.getByRole('alert')).toContainText('it was moved, renamed or deleted');
    expect(await page.evaluate(async () => {
      const names: string[] = [];
      for await (const name of (await navigator.storage.getDirectory() as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
      return names;
    })).toEqual([]);
  });

  test('a project with C++ widgets hands off to the local designer with nothing to download', async ({ page }) => {
    await stubPicker(page);
    await page.goto('./?open=folder');
    await outside(page, filesOf(join(REPO, 'examples', '04_LayoutCppWidget', 'src', 'u8g2gl')));
    await choose(page);
    const handOff = page.getByRole('dialog', { name: 'This project needs the local designer' });
    await expect(handOff).toContainText('already in a folder on your computer');
    await expect(handOff.getByRole('button', { name: 'Download project' })).toHaveCount(0);
  });

  /** Files in an output directory that Generate must tell apart. */
  const LEFTOVERS: Files = {
    'generated/ui_screen_gone.cpp': `${MARKER}\n// a screen since removed\n`,
    'generated/old/ui_older.cpp': `${MARKER}\n`,
    'generated/hand_written.cpp': '// the author\'s own\n',
    'generated/notes/readme.md': 'kept\n',
  };

  for (const [name, project] of [['the first example', PROJECT], ['a project with <bdf> fonts and an <xbm> image', ASSET_PROJECT]] as const) {
    test(`Generate on ${name}: the folder is what u8g2gl generate leaves, byte for byte`, async ({ page }) => {
      // --- The same start in both: stale and unmarked files beside the project ---
      const source = Object.fromEntries(Object.entries(filesOf(project)).filter(([path]) => !path.startsWith('generated')));
      const start = { ...source, ...LEFTOVERS };
      await openedWith(page, start);

      // --- With an unsaved edit where the project has the example's screen ---
      const edited = project === PROJECT;
      if (edited) await moveLabel(page, '7');
      await generateButton(page).click();
      const status = bar(page).getByRole('status');
      await expect(status).toContainText(/^Generated into generated\/: \d+ created, 0 updated, 0 unchanged, 2 deleted\./, { timeout: 20_000 });

      // --- The CLI, on the same files ---
      const dir = test.info().outputPath('cli');
      rmSync(dir, { recursive: true, force: true });
      for (const [path, text] of Object.entries(edited ? { ...start, [SCREEN]: withY('7') } : start)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
      }
      execFileSync(process.execPath, [CLI, 'generate', dir], { stdio: 'pipe' });
      const expected = filesOf(dir);
      expect(Object.keys(expected)).toContain('generated/ui.cpp');
      expect(Object.keys(expected)).toContain('generated/hand_written.cpp');
      expect(Object.keys(expected)).not.toContain('generated/ui_screen_gone.cpp');
      expect(await folder(page)).toEqual(expected);

      // --- Again: nothing to do ---
      await generateButton(page).click();
      await expect(status).toContainText(/: 0 created, 0 updated, \d+ unchanged, 0 deleted\./);
      expect(await folder(page)).toEqual(expected);
    });
  }

  test('Generate writes nothing at all while an unsaved file is in conflict, or a file of the author\'s is in the way', async ({ page }) => {
    await page.addInitScript(() => Reflect.deleteProperty(window, 'FileSystemObserver'));
    const files = Object.fromEntries(Object.entries(filesOf(PROJECT)).filter(([path]) => !path.startsWith('generated')));
    await openedWith(page, files);

    // --- Changed by another program, unnoticed until Generate looks ---
    await moveLabel(page, '7');
    await outside(page, { [SCREEN]: withY('22') });
    await generateButton(page).click();
    await expect(bar(page).getByRole('alert')).toContainText(`Nothing was written: ${SCREEN} changed`);
    await expect(page.locator('.conflict-bar')).toBeVisible();
    expect(await folder(page)).toEqual({ ...files, [SCREEN]: withY('22') });

    // --- Answered, but the author has a ui.cpp of their own where one would go ---
    await page.locator('.conflict-bar').getByRole('button', { name: 'Take theirs' }).click();
    await outside(page, { 'generated/ui.cpp': '// mine\n' });
    await generateButton(page).click();
    await expect(bar(page).getByRole('alert')).toContainText('generated/ui.cpp, which U8G2GL did not generate');
    expect(await folder(page)).toEqual({ ...files, [SCREEN]: withY('22'), 'generated/ui.cpp': '// mine\n' });
  });

  test('a project the generator refuses writes nothing, and Output says why', async ({ page }) => {
    const files: Record<string, string> = Object.fromEntries(Object.entries(filesOf(PROJECT)).filter(([path]) => !path.startsWith('generated')));
    files[SCREEN] = (files[SCREEN] ?? '').replace('bind_text="greeting"', 'bind_text="nobody"');
    await stubPicker(page);
    await page.goto('./?open=folder');
    await outside(page, files);
    await choose(page);
    await generateButton(page).click();
    await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'Output' })).toBeVisible();
    await expect(bar(page).getByRole('alert')).toContainText(/Generation refused: \d+ error\(s\)\. Nothing was written/);
    expect(await folder(page)).toEqual(files);
  });
});

test('a browser that cannot open folders says which can, and offers the zip and the local designer @cross-browser', async ({ page, browserName }) => {
  if (browserName === 'chromium') await page.addInitScript(() => Reflect.deleteProperty(window, 'showDirectoryPicker'));
  await page.goto('./?open=folder');
  await expect(page.getByRole('heading', { name: 'Open a folder' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Chrome and Edge can');
  await expect(page.locator('main')).toContainText('npx u8g2gl design');
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.getByRole('link', { name: 'Open a zip instead' }).click();
  await expect(page.getByRole('heading', { name: 'Open a zip' })).toBeVisible();
});

test('where folders are not offered the menu has no such entry, and ?open=folder is as if it were not there @cross-browser', async ({ page, baseURL }) => {
  // The public demo's address, answered from the static server and never contacted.
  const hosted = 'https://design.u8g2gl.com';
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== hosted) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 204 });
    const local = new URL(baseURL ?? '');
    const response = await route.fetch({ url: `${local.origin}${url.pathname}${url.search}`, headers: { ...route.request().headers(), host: local.host } });
    return route.fulfill({ response });
  });
  await page.goto(`${hosted}/?open=folder`);
  await drawn(page);
  const demo = page.getByRole('region', { name: 'Demo' });
  await expect(demo.locator('.project-name')).toHaveText('smoke');
  const menu = await openProjectMenu(page);
  await expect(menu.getByRole('menuitem', { name: 'Open a zip…' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Open a folder…' })).toHaveCount(0);
  // This origin is the page's own here, and the demo's visit is recorded as ever.
  requests = requests.filter((request) => !request.includes(`${hosted}/`));
  await page.context().unrouteAll({ behavior: 'ignoreErrors' });
});

test.beforeAll(() => {
  expect(existsSync(CLI), "the built CLI (run 'npm run build' in cli/)").toBe(true);
});
