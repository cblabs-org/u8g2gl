/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/test/consent.test.mjs
 *
 * Purpose: Proves the consent rule in a real browser, under the landing
 *          policy: before a choice and after Reject, no request leaves the
 *          origin and nothing is stored but the choice; Analytics loads only
 *          after Accept; withdrawing stops it. Also the small behaviour of
 *          site.js (campaign tags, the dev domain, the copy button).
 *
 * Description: Google is never contacted: every outside request is recorded
 *              and answered by a stand-in for gtag.js, which sets the cookie
 *              and sends the hit the real one does, so the run is the same
 *              offline and the policy is still exercised. The real endpoints
 *              were measured by hand (landing/README.md).
 *              Run: node --test landing/test/*.test.mjs
 *              BROWSER=firefox or webkit picks another engine.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { loadPlaywright, productionHeaders, readSiteFile, startServer } from './server.mjs';

const { [process.env.BROWSER ?? 'chromium']: engine } = loadPlaywright();

const ID = 'G-TEST123456';
const FAKE_GTAG = `
  document.cookie = '_ga=stand-in; path=/';
  document.cookie = '_ga_TEST123456=stand-in; path=/';
  fetch('https://region1.google-analytics.com/g/collect', { method: 'POST', mode: 'no-cors', body: 'x' });
  window.standInLoaded = true;
`;

let browser;
let server;

before(async () => {
  server = await startServer();
  browser = await engine.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// open
// A fresh browser context on the landing page, with every outside request and
// every policy violation recorded.
async function open(url = `${server.origin}/`, viewport = { width: 1280, height: 720 }, { useShippedSettings = false } = {}) {
  const context = await browser.newContext({ viewport });
  const outside = [];
  const violations = [];
  await context.exposeBinding('reportViolation', (source, text) => violations.push(text));
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => window.reportViolation(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await context.route('**/*', (route) => {
    const request = route.request();
    const target = new URL(request.url());
    if (target.origin === server.origin) {
      if (!useShippedSettings && target.pathname === '/settings.js') {
        const body = readSiteFile('/settings.js').body.toString('utf8').replaceAll('G-XXXXXXXXXX', ID);
        return route.fulfill({ contentType: 'text/javascript', body, headers: productionHeaders() });
      }
      return route.continue();
    }
    outside.push(`${target.origin}${target.pathname}`);
    if (target.hostname === 'www.googletagmanager.com') {
      return route.fulfill({ contentType: 'text/javascript', body: FAKE_GTAG });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  return { context, page, outside, violations };
}

// stored
// Everything the page has put on the device.
async function stored({ context, page }) {
  return {
    cookies: (await context.cookies()).map((c) => c.name).sort(),
    local: await page.evaluate(() => ({ ...localStorage })),
    session: await page.evaluate(() => sessionStorage.length),
  };
}

const NOTHING = { cookies: [], local: {}, session: 0 };
const banner = (page) => page.getByRole('region', { name: 'Analytics cookies' });

test('with the shipped placeholder measurement ID: no banner, no footer toggle, no outside request', async () => {
  const visit = await open(undefined, undefined, { useShippedSettings: true });
  assert.ok(await banner(visit.page).isHidden());
  assert.ok(await visit.page.locator('#consent-change').isHidden());
  assert.deepEqual(visit.outside, []);
  assert.deepEqual(await stored(visit), NOTHING);
  assert.deepEqual(visit.violations, []);
  await visit.context.close();
});

test('before a choice: a banner, no outside request, nothing stored', async () => {
  const visit = await open();
  assert.ok(await banner(visit.page).isVisible());
  // Scrolling and reading the notice are not consent.
  await visit.page.mouse.wheel(0, 5000);
  await visit.page.goto(`${server.origin}/privacy.html`);
  await visit.page.goto(`${server.origin}/`);
  await visit.page.waitForLoadState('networkidle');
  assert.deepEqual(visit.outside, []);
  assert.deepEqual(await stored(visit), NOTHING);
  assert.deepEqual(visit.violations, []);
  await visit.context.close();
});

test('Accept and Reject are equally prominent, and nothing is pre-ticked', async () => {
  const visit = await open();
  const look = (id) => visit.page.locator(id).evaluate((button) => {
    const style = getComputedStyle(button);
    const box = button.getBoundingClientRect();
    return [box.width, box.height, style.backgroundColor, style.color, style.borderColor, style.fontSize, style.fontWeight];
  });
  assert.deepEqual(await look('#consent-accept'), await look('#consent-reject'));
  assert.equal(await visit.page.locator('input').count(), 0);
  await visit.context.close();
});

test('after Reject: nothing loads, only the choice is stored, and it is remembered', async () => {
  const visit = await open();
  await visit.page.getByRole('button', { name: 'Reject' }).click();
  await visit.page.reload();
  await visit.page.waitForLoadState('networkidle');
  assert.ok(await banner(visit.page).isHidden());
  assert.deepEqual(visit.outside, []);
  assert.deepEqual(await stored(visit), { ...NOTHING, local: { 'u8g2gl-consent': 'denied' } });
  await visit.context.close();
});

test('after Accept: Analytics loads, with no violation of the policy', async () => {
  const visit = await open();
  assert.deepEqual(visit.outside, []);
  await visit.page.getByRole('button', { name: 'Accept' }).click();
  await visit.page.waitForFunction(() => window.standInLoaded === true);
  await visit.page.waitForLoadState('networkidle');
  assert.deepEqual(visit.outside, [
    'https://www.googletagmanager.com/gtag/js',
    'https://region1.google-analytics.com/g/collect',
  ]);
  assert.deepEqual(visit.violations, []);
  assert.deepEqual((await stored(visit)).local, { 'u8g2gl-consent': 'granted' });

  // What consent.js asked of Analytics: host-only cookies, no advertising.
  const calls = await visit.page.evaluate(() => window.dataLayer.map((entry) => Array.from(entry)));
  assert.deepEqual(calls.find((c) => c[0] === 'config'), ['config', ID, {
    cookie_domain: 'none',
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  }]);
  assert.equal(calls[0][2].ad_storage, 'denied');

  // Remembered on the next visit, without asking again.
  visit.outside.length = 0;
  await visit.page.reload();
  await visit.page.waitForFunction(() => window.standInLoaded === true);
  assert.ok(await banner(visit.page).isHidden());
  assert.equal(visit.outside[0], 'https://www.googletagmanager.com/gtag/js');
  await visit.context.close();
});

test('withdrawing from the footer stops Analytics and deletes its cookies', async () => {
  const visit = await open();
  await visit.page.getByRole('button', { name: 'Accept' }).click();
  await visit.page.waitForFunction(() => window.standInLoaded === true);
  await visit.page.waitForLoadState('networkidle');
  assert.deepEqual((await stored(visit)).cookies, ['_ga', '_ga_TEST123456']);

  await visit.page.getByRole('button', { name: 'Change your analytics choice' }).click();
  assert.match(await banner(visit.page).innerText(), /Your choice now: accepted\./);
  visit.outside.length = 0;
  const reloaded = visit.page.waitForEvent('load');
  await visit.page.getByRole('button', { name: 'Reject' }).click();
  await reloaded;
  await visit.page.waitForLoadState('networkidle');

  assert.deepEqual(visit.outside, []);
  assert.deepEqual(await stored(visit), { ...NOTHING, local: { 'u8g2gl-consent': 'denied' } });
  assert.ok(await banner(visit.page).isHidden());
  await visit.context.close();
});

test('a choice changed from Reject to Accept loads Analytics, and focus returns to the footer', async () => {
  const visit = await open();
  await visit.page.getByRole('button', { name: 'Reject' }).click();
  const change = visit.page.getByRole('button', { name: 'Change your analytics choice' });
  await change.click();
  await visit.page.getByRole('button', { name: 'Accept' }).click();
  await visit.page.waitForFunction(() => window.standInLoaded === true);
  assert.ok(await change.evaluate((button) => button === document.activeElement));
  await visit.context.close();
});

test('the banner covers neither the footer nor the focused element', async () => {
  for (const viewport of [{ width: 360, height: 640 }, { width: 1280, height: 800 }]) {
    const visit = await open(undefined, viewport);
    await visit.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const footerBottom = await visit.page.locator('footer').evaluate((f) => f.getBoundingClientRect().bottom);
    const bannerTop = await banner(visit.page).evaluate((b) => b.getBoundingClientRect().top);
    assert.ok(footerBottom <= bannerTop + 1, `${viewport.width}: footer ${footerBottom}, banner ${bannerTop}`);
    await visit.context.close();
  }
});

test('the designer links carry campaign tags, and pass a visitor’s own on', async () => {
  const hrefs = (page) => page.getByRole('link', { name: 'Try it now' }).evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  const designer = (source, content) => `https://design.u8g2gl.com/?utm_source=${source}&utm_medium=landing&utm_campaign=try-it-now&utm_content=${content}`;
  const plain = await open();
  assert.deepEqual(await hrefs(plain.page), [designer('u8g2gl.com', 'hero'), designer('u8g2gl.com', 'ways-in')]);
  // Joining asks for a folder, which is what the designer opens its sign-in box for.
  const join = (page) => page.getByRole('link', { name: 'Create a free account', exact: true }).getAttribute('href');
  const beta = (source) => designer(source, 'beta').replace('/?', '/?open=folder&');
  assert.equal(await join(plain.page), beta('u8g2gl.com'));
  await plain.context.close();

  const tagged = await open(`${server.origin}/?utm_source=forum&utm_campaign=%3Cscript%3E&utm_content=theirs&email=a%40b.c`);
  assert.deepEqual(await hrefs(tagged.page), [designer('forum', 'hero'), designer('forum', 'ways-in')]);
  assert.equal(await join(tagged.page), beta('forum'));
  await tagged.context.close();
});

test('on the dev domain the links point at the dev designer', async () => {
  const context = await browser.newContext();
  await context.route('**/*', (route) => {
    const found = readSiteFile(new URL(route.request().url()).pathname);
    if (found === null) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: found.body, contentType: found.type, headers: productionHeaders() });
  });
  const page = await context.newPage();
  await page.goto('https://dev.u8g2gl.com/');
  const hosts = await page.getByRole('link', { name: /^(Try it now|Create a free account)$/ }).evaluateAll((all) => all.map((a) => new URL(a.href).hostname));
  assert.deepEqual(hosts, ['design.dev.u8g2gl.com', 'design.dev.u8g2gl.com', 'design.dev.u8g2gl.com']);
  await page.goto('https://u8g2gl-dev-landing.web.app/');
  const webAppHosts = await page.getByRole('link', { name: 'Try it now' }).evaluateAll((all) => all.map((a) => new URL(a.href).hostname));
  assert.deepEqual(webAppHosts, ['design.dev.u8g2gl.com', 'design.dev.u8g2gl.com']);
  await context.close();
});

test('the copy button copies the command', async () => {
  const visit = await open();
  await visit.page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (text) => { window.copied = text; return Promise.resolve(); } },
    });
  });
  await visit.page.getByRole('button', { name: 'Copy the command' }).click();
  await visit.page.getByRole('status').filter({ hasText: 'Copied.' }).waitFor();
  assert.equal(await visit.page.evaluate(() => window.copied), 'npm install -g u8g2gl\nu8g2gl init my-display\nu8g2gl design my-display');
  await visit.context.close();
});
