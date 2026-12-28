/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/scenario-read.ts
 * Purpose: Everything a scenario test reads, in one module, so the UI-only
 *          rule has one place to hold (S-1 PLAN, rule 2): a scenario may read
 *          the page's state but never act through the test hook. This is the
 *          only scenario module that reaches the hook, and only for the reads
 *          `scripts/check-scenario-ui-only.mjs` allows (Problems, a document's
 *          text, the unsaved documents); everything else is read from the
 *          page's own DOM or the project's files on disk.
 * Description: Read functions only: none clicks, types or writes. The canvas
 *              frame is read from the frame canvas's backing store, which the
 *              designer fills one canvas pixel per device pixel with the
 *              editor Wasm's 1-bit frame (`canvas/framebuffer.ts` in core), so it is
 *              the editor's frame at native resolution, not the CSS-scaled
 *              picture. A pixel in any colour but the two the blit writes is
 *              refused, so a change in how the frame is drawn cannot pass as
 *              a change in what it shows.
 *
 * Exports:
 * - Problem:             One Problems row
 * - Frame:               A 1-bit frame at native resolution
 * - CanvasGeometry:      Where the frame canvas is, and its device size
 * - problems():          The Problems rows
 * - documentText():      A document's current text, buffer or disk
 * - unsavedFiles():      The documents with unsaved changes
 * - editorBuild():       The editor build's state, as the status bar shows it
 * - frameIsStale():      Whether the canvas shows a stale frame
 * - canvasGeometry():    The frame canvas's box and device size
 * - readFrame():         The canvas's 1-bit frame
 * - toPbm():             A frame as a plain PBM (P1)
 * - fromPbm():           A plain PBM back into a frame
 * - projectFiles():      A project's files on disk, by project path
 * - toolchainReady():    Whether the runner has the Emscripten a scenario's builds need
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Page } from '@playwright/test';
import { toolchainAvailable } from './design-session';

/** One Problems row, as the designer lists it. */
export interface Problem {
  readonly severity: string;
  readonly code: string;
  readonly file: string;
  readonly message: string;
}

/** A 1-bit frame at the display's native resolution, row-major, 1 = lit. */
export interface Frame {
  readonly width: number;
  readonly height: number;
  readonly bits: readonly number[];
}

/** Where the frame canvas is on the page, and its size in device pixels. */
export interface CanvasGeometry {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly deviceWidth: number;
  readonly deviceHeight: number;
}

/**
 * The part of the test hook this module reads, and nothing else: the hook
 * publishes the whole workspace, so this narrower type is what the code here
 * is written against, and the lint holds every reach to these members.
 */
interface ReadOnlyWorkspace {
  readonly problems: { get(): readonly Problem[] };
  readonly documents: { textOf(path: string): string | undefined; readonly dirty: { get(): Iterable<string> } };
}

/** The window as the test build extends it, seen through {@link ReadOnlyWorkspace}. */
interface HookedWindow {
  readonly __u8g2gl: ReadOnlyWorkspace;
}

/** The frame canvas. */
const FRAME_CANVAS = '.canvas-frame canvas.frame';

/** @brief The Problems rows the session holds, in the designer's order. */
export async function problems(page: Page): Promise<Problem[]> {
  return page.evaluate(() =>
    (window as unknown as HookedWindow).__u8g2gl.problems.get().map((row) => ({
      severity: row.severity,
      code: row.code,
      file: row.file,
      message: row.message,
    })),
  );
}

/** @brief A document's current text: its open buffer, else as loaded; undefined if it is not a document. */
export async function documentText(page: Page, path: string): Promise<string | undefined> {
  return page.evaluate(
    (p) => (window as unknown as HookedWindow).__u8g2gl.documents.textOf(p),
    path,
  );
}

/** @brief The documents with unsaved changes, sorted. */
export async function unsavedFiles(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...(window as unknown as HookedWindow).__u8g2gl.documents.dirty.get()].sort(),
  );
}

/** @brief The editor build's state as the status bar's Wasm item publishes it (`current`, `building`, `waiting`, …). */
export async function editorBuild(page: Page): Promise<string | null> {
  return page.locator('.status-item.wasm').getAttribute('data-wasm');
}

/** @brief Whether the canvas shows a stale frame (an error, or a build catching up). */
export async function frameIsStale(page: Page): Promise<boolean> {
  return (await page.locator('.canvas-frame').getAttribute('data-stale')) === 'true';
}

/** @brief The frame canvas's box on the page and its size in device pixels. */
export async function canvasGeometry(page: Page): Promise<CanvasGeometry> {
  const canvas = page.locator(FRAME_CANVAS);
  const box = await canvas.boundingBox();
  const size = await canvas.evaluate((element: HTMLCanvasElement) => ({ width: element.width, height: element.height }));
  if (box === null || size.width === 0) throw new Error('the frame canvas is not laid out');
  return { ...box, deviceWidth: size.width, deviceHeight: size.height };
}

/**
 * @brief The canvas's 1-bit frame, read from the frame canvas's backing store.
 *
 * @throws Error if a pixel is neither of the two colours the blit writes.
 */
export async function readFrame(page: Page): Promise<Frame> {
  const read = await page.locator(FRAME_CANVAS).evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext('2d');
    if (context === null) return { width: 0, height: 0, bits: [] as number[], odd: -1 };
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const bits: number[] = [];
    let odd = -1;
    for (let i = 0; i < data.length; i += 4) {
      // LIT is (255, 216, 79), UNLIT (20, 20, 20), both opaque (framebuffer.ts).
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      const lit = r === 255 && g === 216 && b === 79 && a === 255;
      const unlit = r === 20 && g === 20 && b === 20 && a === 255;
      if (!lit && !unlit && odd < 0) odd = i / 4;
      bits.push(lit ? 1 : 0);
    }
    return { width: canvas.width, height: canvas.height, bits, odd };
  });
  if (read.width === 0) throw new Error('the frame canvas has no 2D context');
  if (read.odd >= 0) {
    throw new Error(`frame pixel (${read.odd % read.width}, ${Math.floor(read.odd / read.width)}) is neither lit nor unlit: the canvas is not the editor's frame`);
  }
  return { width: read.width, height: read.height, bits: read.bits };
}

/**
 * @brief A frame as a plain PBM (P1): one text line per row, `1` lit, so a
 *        reviewer can see the picture in the diff.
 */
export function toPbm(frame: Frame): string {
  const rows: string[] = [];
  for (let y = 0; y < frame.height; y++) rows.push(frame.bits.slice(y * frame.width, (y + 1) * frame.width).join(''));
  return `P1\n${frame.width} ${frame.height}\n${rows.join('\n')}\n`;
}

/**
 * @brief A plain PBM (P1) back into a frame. Comments and any whitespace
 *        between bits are accepted, as the format allows.
 *
 * @throws Error if the text is not a whole P1 image.
 */
export function fromPbm(text: string): Frame {
  const tokens = text.replace(/#[^\n]*/g, '').trim();
  const match = /^P1\s+(\d+)\s+(\d+)\s+([01\s]*)$/.exec(tokens);
  if (match === null) throw new Error('not a plain PBM (P1)');
  const width = Number(match[1]);
  const height = Number(match[2]);
  const bits = [...(match[3] ?? '').replace(/\s/g, '')].map(Number);
  if (bits.length !== width * height) throw new Error(`a ${width}×${height} PBM with ${bits.length} pixels`);
  return { width, height, bits };
}

/**
 * @brief A project's files on disk, by project path ('/' separated), sorted.
 *
 * @param dir     The project directory.
 * @param exclude Top-level directories to leave out, such as build output.
 */
export function projectFiles(dir: string, exclude: readonly string[] = []): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (path: string): void => {
    for (const name of readdirSync(path).sort()) {
      const full = join(path, name);
      const projectPath = relative(dir, full).split('\\').join('/');
      if (exclude.includes(projectPath)) continue;
      if (statSync(full).isDirectory()) walk(full);
      else files.set(projectPath, readFileSync(full, 'utf8'));
    }
  };
  if (existsSync(dir)) walk(dir);
  return files;
}

/**
 * Whether the scenarios run against the online designer (the static build,
 * H-1 H9b) and not a design server: playwright.online.config.ts sets it.
 */
export const ONLINE = process.env.U8G2GL_SCENARIO_ONLINE === '1';

/**
 * @brief Whether a scenario can run: the built CLI selects an Emscripten 5.0.3
 *        for the runner, which every scenario's editor build needs and skips
 *        without. The online designer builds nothing, so it needs none.
 */
export function toolchainReady(): boolean {
  return ONLINE || toolchainAvailable();
}
