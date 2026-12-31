/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/canvas-grid.ts
 * Purpose: The canvas's two grids (ui_spec §8): a line at every pixel of the
 *          display from 4×, and a stronger one at every 8-pixel tile from 3×,
 *          which is what partial refresh works in. Drawn over the frame, never in it.
 * Description: Two canvases, one a single row high and one a single column
 *              wide, which CSS stretches across the frame: the lines cost a few
 *              hundred bytes at any zoom, where a canvas the frame's size would
 *              be as large as the overlay's. They stand apart from the overlay,
 *              so a drag redraws none of it. A line is one screen pixel, the
 *              first of the display pixel it starts, which is exact because the
 *              frame is drawn at whole screen pixels (`drawnScale()`).
 *
 * Exports:
 * - PIXEL_GRID_FROM:  The zoom the pixel grid shows from
 * - TILE_GRID_FROM:   The zoom the tile grid shows from
 * - TILE:             A tile's side, in device pixels
 * - GridChoice:       Which grids are on
 * - GridLine:         One line
 * - gridLines():      The lines along one axis
 * - CanvasGrid:       The grids over one frame
 *
 *     - draw():          Draw them for a display, a zoom and a density
 *     - remove():        Take them off the page
 */

/** The zoom the pixel grid shows from: below it the lines would hide the pixels. */
export const PIXEL_GRID_FROM = 4;

/** The zoom the tile grid shows from: below it the lines crowd small text. */
export const TILE_GRID_FROM = 3;

/** A tile's side, in device pixels. */
export const TILE = 8;

/** Which grids are on. */
export interface GridChoice {
  readonly pixels: boolean;
  readonly tiles: boolean;
}

/** One line: the screen pixel it is on, from the display's edge, and whether a tile starts there. */
export interface GridLine {
  readonly at: number;
  readonly tile: boolean;
}

/** Mid grey, half clear: it shows over a lit pixel and an unlit one, and hides neither. */
const PIXEL_COLOUR = 'rgba(128, 128, 128, 0.45)';
/** Stronger, and apart from the selection's blue and the guides' magenta. */
const TILE_COLOUR = 'rgba(64, 200, 160, 0.75)';

/**
 * @brief The lines along one axis, without one at the display's own edges.
 *
 * @param pixels The display's size on that axis, in device pixels.
 * @param scale  Screen pixels per device pixel, a whole number.
 * @param grids  Which grids show.
 */
export function gridLines(pixels: number, scale: number, grids: GridChoice): GridLine[] {
  const lines: GridLine[] = [];
  for (let pixel = 1; pixel < pixels; pixel += 1) {
    const tile = grids.tiles && pixel % TILE === 0;
    if (tile || grids.pixels) lines.push({ at: Math.round(pixel * scale), tile });
  }
  return lines;
}

/** The grids over one frame. */
export class CanvasGrid {
  private readonly columns: HTMLCanvasElement;
  private readonly rows: HTMLCanvasElement;

  /**
   * @param frame The frame canvas; the grids are added after it, so under the overlay.
   */
  constructor(frame: HTMLCanvasElement) {
    this.columns = document.createElement('canvas');
    this.rows = document.createElement('canvas');
    this.columns.className = 'grid columns';
    this.rows.className = 'grid rows';
    frame.after(this.columns, this.rows);
  }

  /**
   * @brief Draws the grids.
   *
   * @param width  The display's width, in device pixels.
   * @param height Its height.
   * @param zoom   CSS pixels per device pixel.
   * @param ratio  Screen pixels per CSS pixel.
   * @param grids  Which grids show.
   */
  draw(width: number, height: number, zoom: number, ratio: number, grids: GridChoice): void {
    const scale = zoom * ratio;
    for (const [canvas, pixels, across] of [
      [this.columns, width, true],
      [this.rows, height, false],
    ] as const) {
      // --- Step 1: Out of the way when there is nothing to draw ---
      const lines = gridLines(pixels, scale, grids);
      canvas.hidden = lines.length === 0;
      if (canvas.hidden) continue;

      // --- Step 2: One screen pixel thick along the axis, stretched over the other ---
      const length = Math.round(pixels * scale);
      canvas.width = across ? length : 1;
      canvas.height = across ? 1 : length;
      canvas.style.width = `${width * zoom}px`;
      canvas.style.height = `${height * zoom}px`;
      const context = canvas.getContext('2d');
      if (context === null) return;
      for (const line of lines) {
        context.fillStyle = line.tile ? TILE_COLOUR : PIXEL_COLOUR;
        context.fillRect(across ? line.at : 0, across ? 0 : line.at, 1, 1);
      }
    }
  }

  /** @brief Takes the grids off the page. */
  remove(): void {
    this.columns.remove();
    this.rows.remove();
  }
}
