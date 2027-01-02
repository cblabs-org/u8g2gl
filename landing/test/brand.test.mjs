/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/test/brand.test.mjs
 *
 * Purpose: Holds the landing site to the brand (docs/brand/): its values and
 *          logo files are the brand's own, displays are scaled by whole
 *          numbers, the page stays readable without light-dark(), nothing moves
 *          for someone who asks for that, links into the designer are tagged
 *          with the button used, and the copyright line is the brand's.
 *
 * Description: Run: node --test landing/test/*.test.mjs
 *              BROWSER=firefox or webkit picks another engine.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { LANDING, REPO, loadPlaywright, startServer } from './server.mjs';

const { [process.env.BROWSER ?? 'chromium']: engine } = loadPlaywright();

const read = (...path) => readFileSync(join(...path), 'utf8');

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

// declarations
// Every custom property in a stylesheet, in order, with its value.
function declarations(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
}

test('tokens.css has the values of docs/brand/tokens.css', () => {
  assert.deepEqual(declarations(read(LANDING, 'tokens.css')), declarations(read(REPO, 'docs', 'brand', 'tokens.css')));
});

test('the fallback colours are the light and dark values of tokens.css', () => {
  const pairs = declarations(read(LANDING, 'tokens.css'))
    .map(([name, value]) => [name, value.match(/^light-dark\((#\w+), (#\w+)\)$/)])
    .filter(([, match]) => match);
  const style = read(LANDING, 'style.css');
  const fallback = declarations(style).filter(([, value]) => value.startsWith('#'));
  assert.deepEqual(fallback, [
    ...pairs.map(([name, match]) => [name, match[1]]),
    ...pairs.map(([name, match]) => [name, match[2]]),
  ]);
});

test('the logo files are copies of the brand’s', () => {
  for (const name of readdirSync(join(LANDING, 'logo')).filter((file) => file.endsWith('.svg'))) {
    assert.equal(read(LANDING, 'logo', name), read(REPO, 'docs', 'brand', 'logo', name), name);
  }
});

test('every display is drawn at a whole-number scale, in its bezel', async () => {
  const page = await browser.newPage();
  for (const width of [320, 390, 768, 960, 1024, 1180, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${server.origin}/`);
    // Lazy pictures have a size from their attributes before they load.
    const wrong = await page.evaluate(() => [...document.querySelectorAll('.bezel img')].flatMap((image) => {
      const box = image.getBoundingClientRect();
      const bezel = image.parentElement.getBoundingClientRect();
      const scale = box.width / Number(image.getAttribute('width'));
      const whole = Math.abs(scale - Math.round(scale)) < 0.001 && scale >= 1;
      const inside = box.left >= bezel.left && box.right <= bezel.right && box.top >= bezel.top && box.bottom <= bezel.bottom;
      return whole && inside ? [] : [`${image.getAttribute('src')}: ${scale}${inside ? '' : ', outside its bezel'}`];
    }));
    assert.deepEqual(wrong, [], `at ${width}px`);
  }
  await page.close();
});

test('without light-dark() the banner and the page keep their colours', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext();
    // A browser that lacks the function: every use of it becomes one nobody has.
    await context.route('**/*.css', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll('light-dark(', 'no-such(') });
    });
    const page = await context.newPage();
    await page.goto(`${server.origin}/`);
    // Set after the load, as in accessibility.test.mjs.
    await page.emulateMedia({ colorScheme });
    const colours = await page.evaluate(() => [
      getComputedStyle(document.body).backgroundColor,
      getComputedStyle(document.getElementById('consent')).backgroundColor,
    ]);
    assert.deepEqual(colours, colorScheme === 'light'
      ? ['rgb(245, 243, 238)', 'rgb(255, 255, 255)']
      : ['rgb(17, 18, 20)', 'rgb(26, 28, 32)']);
    await context.close();
  }
});

test('with reduced motion nothing animates or eases', async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${server.origin}/`);
  const moving = await page.evaluate(() => [...document.querySelectorAll('*')].filter((element) => {
    const style = getComputedStyle(element);
    return style.animationName !== 'none' || style.transitionDuration.split(', ').some((d) => d !== '0s');
  }).length);
  assert.equal(moving, 0);
  await context.close();
});

test('each link into the designer says which button it is', () => {
  const tags = [...read(LANDING, 'index.html').matchAll(/https:\/\/design\.u8g2gl\.com\/\?[^"]*/g)]
    .map((match) => new URL(match[0].replace(/&amp;/g, '&')).searchParams.get('utm_content'));
  assert.deepEqual(tags, ['hero', 'gallery-charts', 'gallery-gauges', 'gallery-icons', 'gallery-sliders', 'gallery-alarm', 'ways-in', 'beta', 'tutorial-1', 'tutorial-2', 'tutorial-3']);
});

test('each Copy button copies its own command, and says so beside it', async () => {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied.push(text); } } });
  });
  for (const path of ['', 'agents.html']) {
    await page.goto(`${server.origin}/${path}`);
    const wrong = await page.evaluate(async () => {
      const bad = [];
      for (const button of document.querySelectorAll('button[data-copy]')) {
        for (const status of document.querySelectorAll('main [role="status"]')) status.textContent = '';
        button.click();
        await new Promise((done) => { setTimeout(done, 20); });
        const said = [...document.querySelectorAll('main [role="status"]')].filter((status) => status.textContent === 'Copied.');
        const own = said.length === 1 && said[0].closest('article, .prompt').contains(button);
        if (!own || window.copied.pop() !== document.getElementById(button.dataset.copy).textContent) bad.push(button.dataset.copy);
      }
      return bad;
    });
    assert.deepEqual(wrong, [], path);
  }
  await page.close();
});

test('the link-preview image is 1200 by 630 and in the site', () => {
  const tag = read(LANDING, 'index.html').match(/property="og:image" content="https:\/\/u8g2gl\.com\/([^"]+)"/);
  const image = readFileSync(join(LANDING, tag[1]));
  assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630]);
});

test('the owner is named by handle, with the full name once, in the privacy notice; no page claims a trading name', () => {
  for (const page of ['index.html', 'agents.html', 'privacy.html', 'terms.html']) {
    const html = read(LANDING, page).replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(html.includes('© 2026 <a href="https://github.com/matthewmcneill">@matthewmcneill</a>.'), page);
    assert.equal(html.split('McNeill').length - 1, page === 'privacy.html' ? 1 : 0, page);
    assert.doesNotMatch(html, /trading as/, page);
  }
});
