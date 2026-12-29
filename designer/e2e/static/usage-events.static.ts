/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/usage-events.static.ts
 * Purpose: The hosted demo's usage events (H-1 H4b) as a visit makes them, in
 *          all three engines, from the very build that ships: each event is
 *          sent once, when it should be, and the events service would accept
 *          it; the visit makes no other new request and none off its origin;
 *          and the demo works the same with the service missing, slow or
 *          refusing to connect. A copy at any other address sends nothing.
 * Description: The build sends only from its hosted address, and has no hook
 *              to change that. So the tests open that address: every request
 *              the browser makes is answered here, from the static server,
 *              under the designer's shipped headers, and one link stands in
 *              for the landing page. Nothing reaches the real
 *              site, or any other: a request to anywhere else is refused and
 *              fails the test.
 *
 * Exports: none; Playwright tests.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type Page, type Request } from '@playwright/test';
import { validateEvent } from '../../../services/events/src/validate';
import { writeZip } from '../../src/static/zip-writer';
import { openScreen, select, setField } from '../support/scenario-steps';
import { chooseFromMenu } from '../support/side-bar';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const VERSION = (JSON.parse(readFileSync(join(REPO, 'cli', 'package.json'), 'utf8')) as { version: string }).version;

/** The hosted designer's address, answered by these tests and never contacted. */
const HOSTED = 'https://design.u8g2gl.com';
const EVENTS_URL = `${HOSTED}/api/events`;

/** The landing site's address, answered with one link to the designer. */
const LANDING = 'https://u8g2gl.com';
const FROM_LANDING = '/?utm_source=u8g2gl.com&utm_medium=landing&utm_campaign=try-it-now&utm_content=hero&sample=smoke';

/** The project a zip is made of. */
const FIRST_EXAMPLE = join(REPO, 'examples', '01_FirstScreen', 'src', 'u8g2gl');
/** The project the hand-off is tested with: the hybrid scenario's, with C++ widgets. */
const CPP_PROJECT = join(REPO, 'test', 'scenarios', 'hybrid', 'project');

/** How the pretend events service behaves. */
type Service = 'ok' | 'missing' | 'failing' | 'slow' | 'unreachable';

/** What one visit sent. */
interface Visit {
  /** Each event's body, in order. */
  readonly events: Array<Record<string, string>>;
  /** The requests they came in. */
  readonly requests: Request[];
  /** Paths asked for on the designer's own origin, events apart. */
  readonly paths: Set<string>;
  /** Requests to anywhere else, and errors the page threw. */
  readonly problems: string[];
}

/** The headers Hosting sends on every designer path. */
let headers: Record<string, string> = {};
test.beforeAll(async () => {
  const script = (await import(pathToFileURL(join(REPO, 'scripts', 'hosting', 'generate-firebase-json.mjs')).href)) as {
    designerHeaders(): ReadonlyArray<{ source: string; headers: ReadonlyArray<{ key: string; value: string }> }>;
  };
  headers = Object.fromEntries((script.designerHeaders().find((rule) => rule.source === '**')?.headers ?? []).map(({ key, value }) => [key, value]));
});

// A test may end while the page still fetches its editor; a request cut off
// then is the test's end, not a failure of the page.
test.afterEach(async ({ page }) => {
  await page.context().unrouteAll({ behavior: 'ignoreErrors' });
});

// hosted
// Answers the hosted address from the static server, and everything else with
// a refusal, recording what is asked for.
//   page    — the test's page
//   baseURL — the static server
//   service — how the events service behaves
async function hosted(page: Page, baseURL: string, service: Service = 'ok'): Promise<Visit> {
  const visit: Visit = { events: [], requests: [], paths: new Set(), problems: [] };
  page.on('pageerror', (error) => {
    // Monaco cancels its own work when the page goes; that is not a failure.
    if (!error.message.startsWith('Canceled')) visit.problems.push(`page error: ${error.message}`);
  });
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (request.url() === `${LANDING}/`) return route.fulfill({ contentType: 'text/html', body: `<a href="${HOSTED}${FROM_LANDING}">Try it now</a>` });
    if (url.origin !== HOSTED) {
      visit.problems.push(`off origin: ${request.url()}`);
      return route.abort();
    }
    if (request.url() === EVENTS_URL) {
      visit.requests.push(request);
      visit.events.push(JSON.parse(request.postData() ?? 'null') as Record<string, string>);
      if (service === 'unreachable') return route.abort('connectionrefused');
      if (service === 'slow') return; // never answered
      return route.fulfill({ status: service === 'ok' ? 204 : service === 'missing' ? 404 : 500 });
    }
    visit.paths.add(url.pathname);
    if (url.pathname === '/samples/hybrid.json') return route.fulfill({ json: { files: projectFiles(CPP_PROJECT) } });
    // Firefox passes the hosted name on as Host, which the static server refuses.
    const local = new URL(baseURL);
    const response = await route.fetch({ url: `${local.origin}${url.pathname}${url.search}`, headers: { ...request.headers(), host: local.host } });
    return route.fulfill({ response, headers: { ...response.headers(), ...headers } });
  });
  return visit;
}

// projectFiles
// Every file of a project folder, by project-relative POSIX path.
//   root — the folder
function projectFiles(root: string): Record<string, string> {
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

// firstFrame
// Waits for the designer's first live frame.
async function firstFrame(page: Page): Promise<void> {
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// names
// The events so far, by name and their own field.
function names(visit: Visit): string[] {
  return visit.events.map((event) => [event.event, event.sample ?? event.result ?? event.reason].filter(Boolean).join(' '));
}

// download
// Presses the demo bar's download, and waits for the file when one is expected.
async function download(page: Page): Promise<void> {
  const file = page.waitForEvent('download');
  await page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download .zip with generated code' }).click();
  await file;
}

test('a visit sends each event once, as the service accepts them, and nothing else new @cross-browser', async ({ page, baseURL, browserName }) => {
  const visit = await hosted(page, baseURL ?? '');
  await page.addInitScript(() => {
    // A headless browser may refuse the real clipboard; Copy and Monaco only need one that works.
    Object.defineProperty(navigator, 'clipboard', { value: { write: async () => undefined, writeText: async () => undefined } });
  });

  // --- Arriving from the landing page, and looking round without an edit ---
  await page.goto(`${LANDING}/`);
  await page.getByRole('link').click();
  await firstFrame(page);
  await openScreen(page, 'main');
  await select(page, 'label_1');
  expect(names(visit)).toEqual(['demo_opened smoke']);

  // --- Two edits, one event; a download; an edit after it, no second one ---
  await setField(page, 'y', '2');
  await setField(page, 'y', '3');
  await download(page);
  await setField(page, 'y', '4');
  await download(page);
  expect(names(visit).slice(1)).toEqual(['first_edit', 'project_downloaded ok', 'project_downloaded ok']);

  // --- Run's hand-off, its command and its own download ---
  await page.getByRole('button', { name: '▶ Run…' }).click();
  const handOff = page.getByRole('dialog', { name: 'Run needs the local designer' });
  await handOff.getByRole('button', { name: 'Copy' }).click();
  await expect(handOff.getByRole('button', { name: 'Copied' })).toBeVisible();
  const file = page.waitForEvent('download');
  await handOff.getByRole('button', { name: 'Download project' }).click();
  await file;
  await handOff.getByRole('button', { name: 'Continue in the browser' }).click();
  expect(names(visit).slice(4)).toEqual(['handoff_shown run', 'command_copied', 'project_downloaded ok']);

  // --- Create a free account is recorded; the sign-in box it opens, and Sign in itself, are not ---
  await page.getByRole('button', { name: 'Keep this project' }).click();
  await page.getByRole('button', { name: 'Create a free account', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.keyboard.press('Escape');
  expect(names(visit).slice(7)).toEqual(['join_beta_clicked']);

  // --- The empty project, from the menu; the generator refuses it ---
  await chooseFromMenu(page, 'New');
  await expect(page).toHaveURL(/sample=empty$/); // the choice's mark is gone
  await expect(page.locator('.sidebar .file').first()).toBeVisible();
  const bar = page.getByRole('region', { name: 'Demo' });
  await bar.getByRole('button', { name: 'Download .zip with generated code' }).click();
  await expect(bar.getByRole('alert')).toBeVisible();
  await expect.poll(() => names(visit).slice(8)).toEqual(['sample_opened empty', 'project_downloaded refused']);

  // --- What was sent: the service takes every one, and no request says who ---
  const family = { chromium: 'chrome', firefox: 'firefox', webkit: 'safari' }[browserName];
  // Firefox gives a page Playwright answers itself no referrer; a page from a
  // real server has one there too (test/unit/usage-events.test.ts has the rest).
  const site = browserName === 'firefox' ? null : 'u8g2gl.com';
  visit.events.forEach((event, i) => {
    expect(validateEvent(event, new Date()), JSON.stringify(event)).toMatchObject({
      version: VERSION, browser: family, utm_source: 'u8g2gl.com', utm_medium: 'landing', utm_campaign: 'try-it-now', utm_content: 'hero',
      referrer_host: i < 8 ? site : null,
    });
  });
  for (const request of visit.requests) {
    expect(request.method()).toBe('POST');
    const sent = await request.allHeaders();
    expect(Object.keys(sent).filter((name) => ['cookie', 'authorization', 'referer'].includes(name))).toEqual([]);
  }
  expect([...visit.paths].filter((path) => path.startsWith('/api/'))).toEqual([]);
  expect(visit.problems).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("opening a zip of the visitor's own records that it was refused or opened, and nothing of it @cross-browser", async ({ page, baseURL }) => {
  const visit = await hosted(page, baseURL ?? '');
  await page.goto(`${HOSTED}/?open=zip`);
  const zip = writeZip(Object.entries(projectFiles(FIRST_EXAMPLE)).map(([path, text]) => ({ path: `my-secret-name/${path}`, bytes: new TextEncoder().encode(text) })));
  for (const [name, buffer] of [['notes.zip', Buffer.from('no zip')], ['my-secret-name.zip', Buffer.from(zip)]] as const) {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose a zip…' }).click();
    await (await chooser).setFiles({ name, mimeType: 'application/zip', buffer });
    if (name === 'notes.zip') await expect(page.getByRole('alert')).toBeVisible();
  }
  await firstFrame(page);
  await expect.poll(() => names(visit)).toEqual(['project_opened refused', 'project_opened ok']);
  for (const event of visit.events) expect(validateEvent(event, new Date()), JSON.stringify(event)).toMatchObject({ event: 'project_opened', sample: null });
  expect(JSON.stringify(visit.events)).not.toContain('secret');
  expect(visit.problems).toEqual([]);
});

test('a project with C++ widgets records its hand-off @cross-browser', async ({ page, baseURL }) => {
  const visit = await hosted(page, baseURL ?? '');
  await page.goto(`${HOSTED}/?sample=hybrid`);
  await expect(page.getByRole('dialog', { name: 'This project needs the local designer' })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => names(visit)).toEqual(['demo_opened hybrid', 'handoff_shown cpp_widget']);
  expect(visit.problems).toEqual([]);
});

for (const service of ['missing', 'failing', 'slow', 'unreachable'] as const) {
  test(`with the events service ${service}, the demo opens, edits and downloads as ever @cross-browser`, async ({ page, baseURL }) => {
    const visit = await hosted(page, baseURL ?? '', service);
    await page.goto(`${HOSTED}/?sample=settings`);
    await firstFrame(page);
    await openScreen(page, 'main');
    await select(page, 'label_1');
    await setField(page, 'y', '2');
    await download(page);
    await expect(page.getByRole('region', { name: 'Demo' }).getByRole('alert')).toHaveCount(0);
    // One request per event: nothing is tried again.
    expect(names(visit)).toEqual(['demo_opened settings', 'first_edit', 'project_downloaded ok']);
    expect(visit.problems).toEqual([]);
  });
}

test('the same build at any other address sends nothing @cross-browser', async ({ page }) => {
  const events: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) events.push(request.url());
  });
  await page.goto('./?sample=smoke');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  await openScreen(page, 'main');
  await select(page, 'label_1');
  await setField(page, 'y', '2');
  await download(page);
  expect(events).toEqual([]);
});
