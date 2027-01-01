/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/policy.static.ts
 * Purpose: The static designer runs under the hosted designer's own response
 *          headers (hosting_design §11.1, demo form), and the canvas draws.
 *          H3 found it did not: the editor Wasm's loader was evaluated with
 *          `new Function`, which the policy forbids. This proves the ES module
 *          loader that replaced it, in all three engines.
 * Description: Every response from the page's origin is sent on with the
 *              designer's headers exactly as `scripts/hosting/
 *              generate-firebase-json.mjs` writes them for Firebase Hosting, so
 *              the policy under test is the one that ships, not a copy. The
 *              page records every `securitypolicyviolation`, and the test
 *              fails on any. It then opens each bundled sample and reads lit
 *              pixels off the canvas, and opens the demo's paths that load
 *              more code: the Fonts view, the XML editor (Monaco and its
 *              worker), and generate-and-download, which runs the generator
 *              in the page, and on a project with a `<bdf>` font, bdfconv's
 *              Wasm too. A Problems row's "Learn more" is followed as well,
 *              the manual's site answered by the test and never fetched.
 *
 * Exports: none; Playwright tests.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { openScreen } from '../support/scenario-steps';
import { viewButton } from '../support/side-bar';

/** The script that writes firebase.json, whose header rules are under test. */
const FIREBASE_JSON_SCRIPT = join(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), 'scripts', 'hosting', 'generate-firebase-json.mjs');

/** One Hosting header rule, as the script writes it. */
interface HeaderRule {
  readonly source: string;
  readonly headers: ReadonlyArray<{ readonly key: string; readonly value: string }>;
}

/** The headers Hosting sends on every designer path (the `**` rule), read in beforeAll. */
let POLICY_HEADERS: Readonly<Record<string, string>> = {};

test.beforeAll(async () => {
  const script = (await import(pathToFileURL(FIREBASE_JSON_SCRIPT).href)) as { designerHeaders(): readonly HeaderRule[] };
  const all = script.designerHeaders().find((rule) => rule.source === '**');
  POLICY_HEADERS = Object.fromEntries((all?.headers ?? []).map(({ key, value }) => [key, value]));
});

/** Violations the page reported, per test. */
declare global {
  interface Window {
    __policyViolations?: string[];
  }
}

// servedUnderPolicy
// Sends every same-origin response on with the designer's headers, and
// records the page's policy violations. One directive is left out in WebKit
// only: `upgrade-insecure-requests` makes WebKit fetch http://127.0.0.1 over
// HTTPS (Chromium and Firefox treat loopback as secure and do not), and the
// test server has no TLS, so nothing would load. The site itself is HTTPS
// only, where the directive changes nothing; every other directive is sent as
// shipped.
//   page        — the test's page
//   baseURL     — the static server
//   browserName — the engine
async function servedUnderPolicy(page: Page, baseURL: string, browserName: string): Promise<void> {
  const own = new URL(baseURL).origin;
  const policy = POLICY_HEADERS['Content-Security-Policy'] ?? '';
  const headers = {
    ...POLICY_HEADERS,
    'Content-Security-Policy': browserName === 'webkit' ? policy.replace(/; upgrade-insecure-requests$/, '') : policy,
  };
  await page.route(
    (url) => url.origin === own,
    async (route) => {
      // The test server may close an idle connection just as this reuses it; only that is retried.
      const response = await route.fetch({ maxRetries: 2 });
      await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
    },
  );
  await page.addInitScript(() => {
    window.__policyViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__policyViolations?.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
}

// litPixels
// How many of the frame canvas's pixels are lit (the amber, full red).
function litPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.canvas-frame canvas.frame');
    const data = canvas?.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    for (let i = 0; data !== undefined && i < data.length; i += 4) if ((data[i] ?? 0) > 200) lit += 1;
    return lit;
  });
}

// A test can end while the page is still fetching (Monaco's chunk, say). Its
// route is taken down here, or that fetch's failure lands on the next test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('the policy is the shipped one, and it forbids eval', () => {
  const policy = POLICY_HEADERS['Content-Security-Policy'] ?? '';
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(policy).not.toContain("'unsafe-eval'");
  // Last, so WebKit's copy can leave it out exactly (servedUnderPolicy).
  expect(policy).toMatch(/; upgrade-insecure-requests$/);
});

test('under the §11.1 policy every sample draws, and nothing is refused @cross-browser', async ({ page, baseURL, browserName }) => {
  await servedUnderPolicy(page, baseURL ?? '', browserName);
  for (const sample of ['smoke', 'settings', 'departures', 'alarm', 'sliders', 'menu', 'gauges', 'charts', 'icons', 'empty']) {
    await test.step(sample, async () => {
      await page.goto(`./?sample=${sample}`);
      await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
      await expect(page.locator('.status-item.wasm')).toHaveText(/built-in renderer/);
      if (sample !== 'empty') {
        await openScreen(page, 'main');
        await expect.poll(() => litPixels(page), { message: `${sample}: the canvas draws` }).toBeGreaterThan(0);
      }
      expect(await page.evaluate(() => window.__policyViolations)).toEqual([]);
    });
  }
});

test('under the §11.1 policy the Fonts view, the XML editor and generate-and-download run @cross-browser', async ({ page, baseURL, browserName }) => {
  await servedUnderPolicy(page, baseURL ?? '', browserName);
  await page.goto('./?sample=departures');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });

  // --- Monaco and its worker ---
  await page.getByRole('complementary', { name: 'Project', exact: true }).locator('.file[data-path="u8g2gl.xml"]').click();
  await expect(page.locator('.editor-host[data-editor-path="u8g2gl.xml"] .monaco-editor')).toBeVisible({ timeout: 20_000 });
  for (const view of ['Fonts', 'Project'] as const) {
    await viewButton(page, view).click();
    await expect(page.getByRole('complementary', { name: view, exact: true })).toBeVisible();
  }

  // --- The generator and bdfconv, in the page ---
  await page.getByRole('button', { name: 'Keep this project' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog', { name: 'Keep this project' }).getByRole('button', { name: 'Download .zip with generated code' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.zip$/);

  expect(await page.evaluate(() => window.__policyViolations)).toEqual([]);
});

test('under the §11.1 policy bdfconv compiles a <bdf> font in the page, and the download goes ahead @cross-browser', async ({ page, baseURL, browserName }) => {
  // The CLI's project with <bdf> fonts and an <xbm> image, served as a sample.
  const root = join(dirname(FIREBASE_JSON_SCRIPT), '..', '..', 'cli', 'test', 'integration', 'fixtures', 'valid-project');
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  await servedUnderPolicy(page, baseURL ?? '', browserName);
  await page.route('**/samples/assets.json', (route) => route.fulfill({ json: { files }, headers: { ...POLICY_HEADERS } }));
  await page.goto('./?sample=assets');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  const download = page.waitForEvent('download');
  await page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download .zip with generated code' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.zip$/);
  expect(await page.evaluate(() => window.__policyViolations)).toEqual([]);
});

test('under the §11.1 policy a Problems row’s Learn more opens the manual in a new tab @cross-browser', async ({ page, context, baseURL, browserName }) => {
  // A project with one fault: its target has no display.
  const files = {
    'u8g2gl.xml': '<u8g2gl schema="1.0" name="n" version="1.0.0">\n    <targets>\n        <target name="host" />\n    </targets>\n</u8g2gl>\n',
    'screens/screen_main.xml': '<screen name="main">\n    <view>\n    </view>\n</screen>\n',
  };
  await servedUnderPolicy(page, baseURL ?? '', browserName);
  await page.route('**/samples/fault.json', (route) => route.fulfill({ json: { files }, headers: { ...POLICY_HEADERS } }));
  await context.route('https://u8g2gl.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>manual</title>' }));
  await page.goto('./?sample=fault');
  const link = page.getByRole('link', { name: /^Learn more about U8G2GL_TARGET_NO_DISPLAY at u8g2gl\.xml:/ });
  await expect(link).toBeVisible({ timeout: 20_000 });
  const opened = context.waitForEvent('page');
  await link.click();
  await expect(await opened).toHaveURL('https://u8g2gl.com/help#target_no_display');
  expect(await page.evaluate(() => window.__policyViolations)).toEqual([]);
});

test('the tab’s icon is there, and the policy lets it be drawn @cross-browser', async ({ page, baseURL, browserName }) => {
  await servedUnderPolicy(page, baseURL ?? '', browserName);
  await page.goto('./');
  const icon = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const image = new Image();
    image.src = link?.href ?? '';
    await image.decode();
    return { type: link?.type, drawn: image.naturalWidth > 0 };
  });
  expect(icon).toEqual({ type: 'image/svg+xml', drawn: true });
});
