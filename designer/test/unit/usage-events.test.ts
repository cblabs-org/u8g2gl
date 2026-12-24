/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/usage-events.test.ts
 * Purpose: The hosted demo's usage events (H-1 H4b): what the client sends is
 *          what the events service accepts, checked with the service's own
 *          validator; only the two hosted addresses send; a failure is
 *          silent; and the local designer has nothing to send with, neither
 *          in its host nor anywhere in its built application.
 * Description: `fetch` is replaced and put back. The local designer's proof is
 *              a real production build, in memory, searched for the sender.
 */

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { BROWSERS, EVENTS, type EventName, type UsageEvent } from '../../../services/events/src/event-list';
import { validateEvent } from '../../../services/events/src/validate';
import { STATIC_SAMPLES } from '../../scripts/static-assets';
import { ServedHost } from '../../src/host/served-host';
import { browserFamily, EVENTS_ROUTE, hostedUsage, referringHost, screenBand, type PageFacts } from '../../src/host/usage-events';
import { CHOSEN, openingEvent } from '../../src/static/demo-usage';
import { EMPTY_PROJECT } from '../../src/static/static-start';

const DESIGNER = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const PAGE: PageFacts = {
  href: 'https://design.u8g2gl.com/?utm_source=u8g2gl.com&utm_medium=landing&utm_campaign=try-it-now&utm_content=hero&sample=settings',
  referrer: 'https://u8g2gl.com/some/page?q=private',
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0',
  screenWidth: 1512,
};

/** Every event with every value of its own field. */
const ALL_EVENTS = (Object.keys(EVENTS) as EventName[]).flatMap((event): UsageEvent[] => {
  const fields = Object.entries(EVENTS[event] as Record<string, readonly string[]>);
  return (fields.length === 0 ? [{ event }] : fields.flatMap(([field, values]) => values.map((value) => ({ event, [field]: value })))) as UsageEvent[];
});

/** The requests made, and the real fetch, put back after each test. */
let sent: Array<{ url: string; init: RequestInit }> = [];
const realFetch = globalThis.fetch;
test.beforeEach(() => {
  sent = [];
  // Vite defines this in the application (vite.config.ts).
  (globalThis as Record<string, unknown>).__U8G2GL_CLI_VERSION__ = '0.47.7';
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), init: init ?? {} });
    return new Response(null, { status: 204 });
  }) as typeof fetch;
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

test('the service accepts every event the client can send, as sent', () => {
  const usage = hostedUsage(PAGE);
  for (const event of ALL_EVENTS) usage?.record(event);
  expect(sent).toHaveLength(ALL_EVENTS.length);
  sent.forEach(({ url, init }, i) => {
    expect(url).toBe(EVENTS_ROUTE);
    const row = validateEvent(JSON.parse(String(init.body)), new Date());
    expect(row, String(init.body)).toMatchObject({
      ...ALL_EVENTS[i],
      version: '0.47.7',
      browser: 'firefox',
      screen: 'large',
      referrer_host: 'u8g2gl.com',
      utm_source: 'u8g2gl.com',
      utm_medium: 'landing',
      utm_campaign: 'try-it-now',
      utm_content: 'hero',
    });
  });
});

test('a request carries no credentials, no referrer, and nothing of the page but the coarse values', () => {
  hostedUsage(PAGE)?.record({ event: 'first_edit' });
  const init = sent[0]?.init ?? {};
  expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, headers: { 'Content-Type': 'application/json' } });
  expect(Object.keys(JSON.parse(String(init.body)) as object).sort()).toEqual([
    'browser', 'event', 'referrer', 'screen', 'utm_campaign', 'utm_content', 'utm_medium', 'utm_source', 'version',
  ]);
  expect(String(init.body)).not.toMatch(/private|Mozilla|1512|settings/);
});

test('only the two hosted addresses send', () => {
  expect(hostedUsage({ ...PAGE, href: 'https://design.dev.u8g2gl.com/beta/' })).toBeDefined();
  for (const href of [
    'http://127.0.0.1:5440/', 'http://localhost:5173/', 'https://someone.github.io/u8g2gl/', 'https://u8g2gl-prod-designer.web.app/',
    'https://u8g2gl.com/', 'https://design.u8g2gl.com.example.net/', 'https://notdesign.u8g2gl.com/',
  ]) {
    expect(hostedUsage({ ...PAGE, href }), href).toBeUndefined();
  }
});

test('a failure is silent: the network down, or fetch itself throwing', async () => {
  const usage = hostedUsage(PAGE);
  globalThis.fetch = (async () => {
    throw new TypeError('offline');
  }) as typeof fetch;
  expect(() => usage?.record({ event: 'first_edit' })).not.toThrow();
  globalThis.fetch = (() => {
    throw new TypeError('no such option');
  }) as typeof fetch;
  expect(() => usage?.record({ event: 'first_edit' })).not.toThrow();
  await new Promise((done) => setTimeout(done, 0)); // an unhandled rejection would fail the test here
});

test('every bundled sample, and the empty project, is on the list', () => {
  expect([...EVENTS.demo_opened.sample]).toEqual(expect.arrayContaining([...STATIC_SAMPLES.map((sample) => sample.id), EMPTY_PROJECT]));
});

test('a page reached from the sample chooser is a sample chosen; any other is the demo opened', () => {
  expect(openingEvent('settings', CHOSEN)).toEqual({ event: 'sample_opened', sample: 'settings' });
  expect(openingEvent('settings', '')).toEqual({ event: 'demo_opened', sample: 'settings' });
});

test('the browser family, screen band and referring host are coarse', () => {
  const agents: ReadonlyArray<readonly [string, (typeof BROWSERS)[number]]> = [
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36', 'chrome'],
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36 Edg/143.0', 'edge'],
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36 OPR/120.0', 'opera'],
    ['Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 SamsungBrowser/29.0 Chrome/136.0 Mobile Safari/537.36', 'samsung'],
    ['Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 'safari'],
    ['Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile Safari/604.1', 'chrome'],
    ['curl/8.0', 'other'],
  ];
  for (const [agent, family] of agents) expect(browserFamily(agent), agent).toBe(family);
  expect([375, 767, 768, 1279, 1280, 1919, 1920, 3840].map(screenBand)).toEqual([
    'small', 'small', 'medium', 'medium', 'large', 'large', 'extra_large', 'extra_large',
  ]);
  expect(['', 'about:blank', 'https://github.com/cblabs-org?q=x'].map(referringHost)).toEqual([undefined, undefined, 'github.com']);
});

test('the local designer never sends: its host has no recorder, and its built application no sender', async () => {
  test.setTimeout(120_000);
  expect(new ServedHost({ origin: 'http://127.0.0.1:5475', token: 'a'.repeat(64) }).usage).toBeUndefined();
  const output = (await build({ root: DESIGNER, configFile: resolve(DESIGNER, 'vite.config.ts'), mode: 'production', logLevel: 'silent', build: { write: false } })) as Rollup.RollupOutput;
  const chunks = output.output.filter((file) => file.type === 'chunk');
  const naming = (text: string): string[] => chunks.filter((chunk) => chunk.code.includes(text)).map((chunk) => chunk.fileName);
  // The search finds a route the local designer does have, so it is reading the right text.
  expect(naming('/api/font/builtin')).not.toEqual([]);
  // Not by the route: the design server's own file-change stream has the same path.
  for (const text of ['design.dev.u8g2gl.com', ...Object.keys(EVENTS), 'utm_source']) {
    // These two are recorded where their buttons are, by a recorder the local designer lacks.
    if (text === 'command_copied' || text === 'join_beta_clicked') continue;
    expect(naming(text), text).toEqual([]);
  }
});
