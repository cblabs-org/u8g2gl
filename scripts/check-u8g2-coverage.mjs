/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-u8g2-coverage.mjs
 * Purpose: Keeps the answer to "can a design draw everything U8g2 can?" true.
 *          Every public drawing routine of the U8g2 this repository pins is in
 *          the list below: covered, and by what, or left out, and why. Moving
 *          to a later U8g2 that adds one fails CI until somebody decides.
 * Description: Reads the routines from U8g2's own two public headers, the C one
 *              (`csrc/u8g2.h`: `u8g2_Draw…`, and the polygon calls) and the C++
 *              one (`cppsrc/U8g2lib.h`: `draw…`), with the settings that change
 *              how they draw. Fails (exit 1) on a routine the list lacks, on an
 *              entry U8g2 no longer has, and on an entry naming an element this
 *              runtime has no manifest for.
 *              Usage: node scripts/check-u8g2-coverage.mjs
 *
 * Exports:
 * - COVERAGE:        The list
 * - drawingNames():  The drawing routines a header declares
 * - problemsWith():  What is wrong between a set of routines and the list
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * Every routine, by its C++ name; one only C has takes its C name without
 * `u8g2_` and with a small first letter. `by` names the elements or attributes
 * that draw with it, and `not` says why nothing does.
 */
export const COVERAGE = {
  // --- Shapes ---
  drawArc: { by: '<u8g2gl_arc>' },
  drawBox: { by: '<u8g2gl_box>' },
  drawCircle: { by: '<u8g2gl_circle filled="false">' },
  drawDisc: { by: '<u8g2gl_circle>' },
  drawEllipse: { by: '<u8g2gl_ellipse filled="false">' },
  drawFilledEllipse: { by: '<u8g2gl_ellipse>' },
  drawFrame: { by: '<u8g2gl_box filled="false">' },
  drawHLine: { by: '<u8g2gl_hline>' },
  drawHVLine: { not: 'a line by direction number: <u8g2gl_hline> and <u8g2gl_vline> draw the same lines' },
  drawLine: { by: '<u8g2gl_line>' },
  drawPixel: { by: '<u8g2gl_pixel>' },
  drawPolygon: { by: '<u8g2gl_polygon>' },
  addPolygonXY: { not: 'part of drawPolygon' },
  clearPolygonXY: { not: 'part of drawPolygon' },
  drawRBox: { by: '<u8g2gl_box radius="…">' },
  drawRFrame: { by: '<u8g2gl_box filled="false" radius="…">' },
  drawTriangle: { by: '<u8g2gl_triangle>' },
  drawVLine: { by: '<u8g2gl_vline>' },

  // --- Text ---
  drawExtUTF8: { not: 'right-to-left and hand-kerned text: no design has asked for it' },
  drawExtendedUTF8: { not: 'the C name of drawExtUTF8' },
  drawGlyph: { by: '<u8g2gl_glyph>' },
  drawGlyphX2: { by: '<u8g2gl_glyph scale="2">, drawn by our own code' },
  drawStr: { not: 'drawUTF8 draws the same text, and more' },
  drawStrX2: { not: 'drawUTF8X2 draws the same text, and more' },
  drawUTF8: { by: '<u8g2gl_label>' },
  drawUTF8X2: { by: '<u8g2gl_label scale="2">, drawn by our own code' },
  drawUTF8Line: { not: 'one line of U8g2’s own menus: labels and styles replace them' },
  drawUTF8Lines: { by: '<u8g2gl_label long_mode="wrap">, which also breaks between words' },
  drawHB: { not: 'text shaped beforehand by HarfBuzz, which no build step here does' },

  // --- Pictures ---
  drawBitmap: { not: 'U8g2’s older picture format: <u8g2gl_xbm> draws every imported image' },
  drawHorizontalBitmap: { not: 'one row of drawBitmap' },
  drawXBM: { not: 'a picture held in RAM: <u8g2gl_xbm> draws from flash, by drawXBMP' },
  drawXBMP: { by: '<u8g2gl_xbm>' },

  // --- Whole widgets ---
  drawButtonFrame: { by: '<u8g2gl_button shadow="…">, drawn by our own code: U8g2’s cannot round its corners' },
  drawButtonUTF8: { by: '<u8g2gl_button>, drawn by our own code' },
  drawLog: { by: '<u8g2gl_log>, drawn by our own code' },

  // --- Around the buffer ---
  drawTile: { not: 'writes to the display past the buffer, where the next frame would not know of it' },

  // --- How the routines draw ---
  setBitmapMode: { by: '<u8g2gl_xbm bitmap_mode="…">' },
  setDrawColor: { by: 'draw_color, on every shape and in a style' },
  setFont: { by: 'font' },
  setFontDirection: { by: 'rotation, on a label or a glyph, drawn by our own code' },
  setFontMode: { by: 'font_mode, in a style' },
  setFontPosBaseline: { not: 'how text is placed is the framework’s to set: a label’s valign places it' },
  setFontPosBottom: { not: 'as setFontPosBaseline' },
  setFontPosCenter: { not: 'as setFontPosBaseline' },
  setFontPosTop: { not: 'as setFontPosBaseline' },
  setFontRefHeightAll: { not: 'as setFontPosBaseline' },
  setFontRefHeightExtendedText: { not: 'as setFontPosBaseline' },
  setFontRefHeightText: { not: 'as setFontPosBaseline' },
};

/** The routines' names in a header, whichever of U8g2's two it is. */
const C_ROUTINE = /\bu8g2_((?:Draw|SetDraw|SetFont|SetBitmap|AddPolygon|ClearPolygon)\w*)\s*\(/g;
const CPP_ROUTINE = /^\s+(?:void|u8g2_uint_t)\s+((?:draw|setDraw|setFont|setBitmap)\w*)\s*\(/gm;

/**
 * @brief The drawing routines a U8g2 header declares, by C++ name.
 * @param text The header's text.
 * @returns {string[]} Sorted, each once.
 */
export function drawingNames(text) {
  const c = [...text.matchAll(C_ROUTINE)].map(([, name]) => name[0].toLowerCase() + name.slice(1));
  const cpp = [...text.matchAll(CPP_ROUTINE)].map(([, name]) => name);
  return [...new Set([...c, ...cpp])].sort();
}

/**
 * @brief What is wrong between U8g2's routines and the list.
 * @param names    The routines U8g2 has.
 * @param elements The tags this runtime has a manifest for.
 * @param list     The list; a test passes its own.
 * @returns {string[]} One line each; empty when they agree.
 */
export function problemsWith(names, elements, list = COVERAGE) {
  const has = new Set(names);
  return [
    ...names
      .filter((name) => list[name] === undefined)
      .map((name) => `U8g2 has ${name}(), which the list does not: say what draws it, or why nothing does.`),
    ...Object.keys(list)
      .filter((name) => !has.has(name))
      .map((name) => `The list has ${name}(), which U8g2 does not: take it out.`),
    ...Object.entries(list).flatMap(([name, { by = '' }]) =>
      [...by.matchAll(/<(\w+)/g)]
        .filter(([, tag]) => !elements.includes(tag))
        .map(([, tag]) => `${name}() is covered by <${tag}>, which has no manifest.`),
    ),
  ];
}

// main
// Checks the pinned U8g2 against the list. Exit 1 on any problem.
function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const headers = ['csrc/u8g2.h', 'cppsrc/U8g2lib.h'].map((path) => join(root, 'extern', 'u8g2', path));
  const missing = headers.find((path) => !existsSync(path));
  if (missing !== undefined) {
    console.error(`check-u8g2-coverage: ${missing} is not there. Run: git submodule update --init extern/u8g2`);
    process.exit(1);
  }
  const names = [...new Set(headers.flatMap((path) => drawingNames(readFileSync(path, 'utf8'))))].sort();
  const elements = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.xml'))
    .map((path) => basename(path, '.xml'));

  const problems = problemsWith(names, elements);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`check-u8g2-coverage: ${problems.length} to settle, in the list in scripts/check-u8g2-coverage.mjs`);
    process.exit(1);
  }
  const covered = names.filter((name) => COVERAGE[name].by !== undefined).length;
  console.log(`check-u8g2-coverage: ${names.length} routines, ${covered} covered and ${names.length - covered} left out on purpose`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
