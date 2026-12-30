/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/test/accessibility.test.mjs
 *
 * Purpose: The accessibility checks that need no checker dependency, on every
 *          page, in light and dark, at phone and desktop widths: language and
 *          title, landmarks, one h1 and no skipped heading level, names on
 *          every control and image, keyboard reach with visible focus, text
 *          contrast of at least 4.5:1, and no sideways scrolling.
 *
 * Description: It is not a full audit: no screen reader is driven, and only
 *              these rules are held.
 *              Run: node --test landing/test/*.test.mjs
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { loadPlaywright, startServer } from './server.mjs';

const { [process.env.BROWSER ?? 'chromium']: engine } = loadPlaywright();

const PAGES = ['index.html', 'agents.html', 'privacy.html', 'terms.html'];
const SCHEMES = ['light', 'dark'];
const WIDTHS = [320, 1280];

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

// visit
// A page at a width and colour scheme; the consent banner shows on the landing
// page, so it is checked with the rest.
async function visit(path, { scheme = 'light', width = 1280 } = {}) {
  // Reduced motion, so that no colour is read part-way through its easing.
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${server.origin}/${path}`);
  // Set after the load: Firefox drops a context's colour scheme when the
  // page's Cross-Origin-Opener-Policy moves it to a new process.
  await page.emulateMedia({ colorScheme: scheme });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), scheme === 'dark');
  return { context, page };
}

// contrastFailures
// Every visible text run whose colour is under 4.5:1 against what is behind it.
function contrastFailures() {
  const channels = (colour) => colour.match(/[\d.]+/g).map(Number);
  const luminance = ([r, g, b]) => {
    const linear = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  };
  // The nearest ancestor with an opaque background.
  const behind = (element) => {
    for (let node = element; node !== null; node = node.parentElement) {
      const colour = channels(getComputedStyle(node).backgroundColor);
      if (colour.length === 3 || colour[3] === 1) return colour;
    }
    return channels(getComputedStyle(document.body).backgroundColor);
  };
  const failures = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    const element = text.parentElement;
    if (text.textContent.trim() === '' || !element.checkVisibility() || element.closest('.skip')) continue;
    const [a, b] = [channels(getComputedStyle(element).color), behind(element)].map(luminance);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) failures.push(`${text.textContent.trim().slice(0, 40)}: ${ratio.toFixed(2)}`);
  }
  return failures;
}

for (const path of PAGES) {
  test(`${path}: language, title, landmarks, headings and names`, async () => {
    const { context, page } = await visit(path);
    const found = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      title: document.title,
      mains: document.querySelectorAll('main').length,
      headers: document.querySelectorAll('body > header').length,
      footers: document.querySelectorAll('body > footer').length,
      // The banner comes before the page's h1 in the document, on purpose, so
      // the outline is the main content's.
      levels: [...document.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6)')].map((h) => Number(h.tagName[1])),
      unnamedImages: [...document.images].filter((image) => !image.alt.trim()).length,
    }));
    assert.equal(found.lang, 'en-GB');
    assert.ok(found.title.includes('U8G2GL'));
    assert.deepEqual([found.mains, found.headers, found.footers], [1, 1, 1]);
    assert.equal(found.levels[0], 1);
    assert.equal(found.levels.filter((level) => level === 1).length, 1);
    found.levels.forEach((level, i) => assert.ok(i === 0 || level <= found.levels[i - 1] + 1, `heading ${i} skips a level`));
    assert.equal(found.unnamedImages, 0);

    // Accessible names as the browser computes them.
    for (const role of ['link', 'button']) {
      const all = await page.getByRole(role).count();
      const named = await page.getByRole(role, { name: /\S/ }).count();
      assert.equal(named, all, `${role} without a name`);
    }
    await context.close();
  });

  test(`${path}: every control is reached by keyboard and shows focus`, async () => {
    const { context, page } = await visit(path);
    const expected = await page.evaluate(() => [...document.querySelectorAll('a[href], button:not(:disabled), [tabindex="0"]')]
      .filter((e) => e.checkVisibility())
      .map((e, i) => { e.dataset.reach = String(i); return String(i); }));
    const reached = new Set();
    // WebKit reaches links with Alt+Tab, as Safari does by default.
    const tab = (process.env.BROWSER === 'webkit') ? 'Alt+Tab' : 'Tab';
    for (let i = 0; i < expected.length + 5; i += 1) {
      await page.keyboard.press(tab);
      const focus = await page.evaluate(() => {
        const element = document.activeElement;
        const style = getComputedStyle(element);
        return { id: element.dataset.reach, outline: style.outlineStyle, width: parseFloat(style.outlineWidth) };
      });
      if (focus.id === undefined) continue;
      reached.add(focus.id);
      assert.ok(focus.outline !== 'none' && focus.width >= 2, `no visible focus on control ${focus.id}`);
    }
    assert.deepEqual(expected.filter((id) => !reached.has(id)), []);
    await context.close();
  });

  for (const scheme of SCHEMES) {
    test(`${path}: text contrast in ${scheme}`, async () => {
      const { context, page } = await visit(path, { scheme });
      assert.deepEqual(await page.evaluate(contrastFailures), []);
      await context.close();
    });
  }

  for (const width of WIDTHS) {
    test(`${path}: no sideways scrolling at ${width}px`, async () => {
      const { context, page } = await visit(path, { width });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, `${overflow}px too wide`);
      await context.close();
    });
  }
}

test('each picture in "How" and "Learn" follows the heading it belongs to', async () => {
  // In one column a picture above its heading reads as the one before's.
  const { context, page } = await visit('', { width: 390 });
  const wrong = await page.evaluate(() => [...document.querySelectorAll('.how > div, .tut')].flatMap((block) => {
    const heading = block.querySelector('h3');
    const picture = block.querySelector('.bezel, pre');
    return heading.getBoundingClientRect().bottom <= picture.getBoundingClientRect().top ? [] : [heading.textContent];
  }));
  assert.deepEqual(wrong, []);
  await context.close();
});
