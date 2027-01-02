/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/scripts/build-images.mjs
 *
 * Purpose: Draws the landing page's pictures, so each can be made again: the
 *          tutorials' finished screens, one image pixel per display pixel, the
 *          samples in "What you can build" and the link-preview image. And the
 *          same samples for the README's gallery, in docs/brand/screens/. The output is committed; deploying needs no
 *          build.
 *
 * Description: A screen is the final frame the runtime drew in the tutorial's
 *              scenario test (test/scenarios/<name>/final*.pbm), coloured as
 *              the designer colours it. The departures board is the exception:
 *              tutorial 2 ends with a message too long for the board, caught
 *              mid-scroll, so departures-board.pbm beside this script is that
 *              project's frame with the message cut to "Platform 3 is closed
 *              this morning" and align="left" on its label (a scrolling label
 *              whose text fits is otherwise centred). It was read from the
 *              designer's canvas, frozen, with `u8g2gl design` on a copy of
 *              test/scenarios/departures/project. The link preview is drawn
 *              with the designer's installed Playwright (npm ci in designer/).
 *              To add a sample to the gallery, add it to GALLERY here, then to
 *              index.html and README.md beside the others. Its picture is the
 *              one the designer's chooser shows, which a test keeps true.
 *              Usage: node landing/scripts/build-images.mjs
 */

import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const REPO = new URL('../../', import.meta.url);
const IMG = new URL('../img/', import.meta.url);
const README_SCREENS = new URL('docs/brand/screens/', REPO);

/** The display's colours, as --unlit and --lit in tokens.css. */
const PALETTE = Buffer.from([0x14, 0x14, 0x14, 0xff, 0xd8, 0x4f]);

/** Which frame each picture is, from the repository root. */
const SCREENS = {
  'first-screen.png': 'test/scenarios/smoke/final.pbm',
  'departures-board.png': 'landing/scripts/departures-board.pbm',
  'settings-menu.png': 'test/scenarios/settings/final-main.pbm',
  'greenhouse-panel.png': 'test/scenarios/hybrid/final-main.pbm',
};

/**
 * The samples in the gallery, by folder in test/samples/, and how wide the
 * README shows each: a large one fills the column, and two small ones share it.
 */
const GALLERY = { charts: 'large', gauges: 'small', icons: 'small', sliders: 'small', alarm: 'small' };

/** A README picture's bezel, in image pixels: twice its size in the README, or four times for a small one. */
const README_BEZEL = { large: { padding: 64, radius: 24 }, small: { padding: 52, radius: 48 } };

// readPbm
// A plain (P1) PBM as its size and rows of 0 and 1.
function readPbm(url) {
  const [magic, width, height, ...rest] = readFileSync(url, 'ascii').replace(/#.*$/gm, '').trim().split(/\s+/);
  const bits = rest.join('');
  if (magic !== 'P1' || bits.length !== width * height) throw new Error(`not a plain PBM: ${url.pathname}`);
  return {
    width: Number(width),
    height: Number(height),
    rows: Array.from({ length: Number(height) }, (_, y) => [...bits.slice(y * width, (y + 1) * width)].map(Number)),
  };
}

// chunk
// One PNG chunk: length, type and data, and their checksum.
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

// png
// A two-colour, one-bit PNG of a frame.
function png({ width, height, rows }) {
  // Step 1: pack each row into bits behind its filter byte.
  const stride = Math.ceil(width / 8);
  const raw = Buffer.alloc((stride + 1) * height);
  rows.forEach((row, y) => row.forEach((bit, x) => {
    if (bit) raw[y * (stride + 1) + 1 + (x >> 3)] |= 0x80 >> (x % 8);
  }));
  // Step 2: the header says one bit per pixel, indexed into the palette.
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([1, 3, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('PLTE', PALETTE),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// readmePicture
// A sample's screen at 6 times in its bezel, on no background, as
// readme-board.png is: GitHub can't scale a picture `pixelated`.
//   browser — an open browser
//   id      — the sample
//   size    — large or small
async function readmePicture(browser, id, size) {
  const { padding, radius } = README_BEZEL[size];
  const viewport = { width: 256 * 6 + 2 * padding, height: 64 * 6 + 2 * padding };
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const screen = readFileSync(new URL(`${id}.png`, IMG)).toString('base64');
  await page.setContent(`<!doctype html>
    <body style="margin:0;background:transparent">
      <div style="background:#0a0a0b;border-radius:${radius}px;padding:${padding}px">
        <img src="data:image/png;base64,${screen}" width="1536" height="384" style="display:block;image-rendering:pixelated">
      </div>
    </body>`);
  await page.screenshot({ path: fileURLToPath(new URL(`readme-${id}.png`, README_SCREENS)), omitBackground: true });
  await page.close();
}

// linkPreview
// 1200x630: the wordmark over the board on #111214 (brand plan, change 6). The
// board is at 4 times, a whole number, in its bezel.
//   browser — an open browser
async function linkPreview(browser) {
  const dataUrl = (type, url) => `data:${type};base64,${readFileSync(url).toString('base64')}`;
  const wordmark = dataUrl('image/svg+xml', new URL('../logo/u8g2gl-wordmark-dark.svg', import.meta.url));
  const board = dataUrl('image/png', new URL('departures-board.png', IMG));
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html>
    <body style="margin:0;width:1200px;height:630px;background:#111214;display:grid;place-content:center;gap:64px">
      <img src="${wordmark}" width="500" height="100" style="display:block">
      <div style="background:#0a0a0b;border-radius:16px;box-shadow:0 0 0 1px #ffffff14;padding:32px">
        <img src="${board}" width="1024" height="256" style="display:block;image-rendering:pixelated">
      </div>
    </body>`);
  await page.screenshot({ path: fileURLToPath(new URL('link-preview.png', IMG)) });
  await page.close();
}

for (const [name, frame] of Object.entries(SCREENS)) {
  writeFileSync(new URL(name, IMG), png(readPbm(new URL(frame, REPO))));
}
for (const id of Object.keys(GALLERY)) copyFileSync(new URL(`test/samples/${id}/picture.png`, REPO), new URL(`${id}.png`, IMG));

const { chromium } = createRequire(new URL('designer/package.json', REPO))('@playwright/test');
const browser = await chromium.launch();
for (const [id, size] of Object.entries(GALLERY)) await readmePicture(browser, id, size);
await linkPreview(browser);
await browser.close();
