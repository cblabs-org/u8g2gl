/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/canvas-view.ts
 * Purpose: Draws the editor Wasm's frame onto the page, outside React's
 *          reconciler: the frame changes up to sixty times a second and must
 *          never wait for, or cause, a component render (typescript.md §8).
 *          1-bit pixels stay crisp at every zoom (ui_spec §8: never smoothed,
 *          because a blurred pixel misrepresents the display).
 * Description: Two stacked canvases. The frame canvas is the display's own
 *              size, filled by `putImageData` — the blit — and scaled by CSS
 *              with `image-rendering: pixelated`, so a zoom costs the browser
 *              nothing per frame. The overlay canvas carries what is drawn
 *              *about* the frame rather than in it: each selected element's
 *              outline, eight handles and an `x, y, w×h` badge (dashed, with
 *              no handles, for one hidden in the designer); a round handle
 *              on each vertex of a single selected line or triangle, or on
 *              each end of an hline or vline, in place of a line's box
 *              handles; the marquee while one is dragged; the alignment
 *              guides a drag has snapped to; the outlines of placeholder
 *              widgets; a dashed box round every drawn element while the
 *              Outlines toggle is on; the hatching over an element an error
 *              is in (§3.8: the frame stays live, and the problem is marked
 *              over it, not in it); and a test run's differing pixels.
 *              It is never part of the framebuffer, so nothing it draws can be
 *              mistaken for a pixel the display would light.
 *
 *              The overlay extends {@link OVERLAY_MARGIN} CSS pixels past the
 *              frame on every side, so an element at the display's edge still
 *              shows its outline, handles and badge; and its backing store is
 *              the CSS size times the device pixel ratio, so lines and text are
 *              crisp on a high-density screen at every zoom.
 *
 *              Between the two lie the pixel and tile grids (`canvas-grid.ts`),
 *              which change only with the zoom and their switches.
 *
 * Exports:
 * - OVERLAY_MARGIN: CSS pixels the overlay extends past the frame
 * - HANDLE_SIZE:   A selection handle's side, in CSS pixels
 * - VERTEX_SIZE:   A vertex handle's diameter, in CSS pixels
 * - EDGE_HANDLE_SIZE: The same for a handle on a shape's edge
 * - ShapeCorners:  What a shape's list of corners shows besides its vertices
 * - OverlayRect:  A rectangle to draw on the overlay, and how
 * - overlayOrder(): The overlay's rectangles in the order they are drawn
 * - GuideLine:    An alignment guide to draw
 * - CanvasView:   The two canvases
 *
 *     - draw():        Blit a frame
 *     - setZoom():     Change the scale
 *     - setGrids():    Choose the grids drawn over the frame
 *     - setOverlay():  Replace what the overlay shows
 *     - setMarquee():  Show or hide the marquee being dragged
 *     - setGuides():   Show the alignment guides a drag lies on
 *     - setVertices(): Show the round handles: a line's or triangle's vertices, an hline's or vline's ends
 *     - setDiff():     Mark a test run's differing pixels
 *     - setStale():    Dim the frame while the document has an error
 *     - dispose():     Take what it added off the page
 */

import { blitFrame } from '@u8g2gl/core/canvas/framebuffer.js';
import { edgeHandles } from '../editing/corners';
import { CanvasGrid, PIXEL_GRID_FROM, TILE_GRID_FROM, type GridChoice } from './canvas-grid';
import { drawnScale } from './canvas-zoom';

/**
 * A rectangle, in whichever pixels its use says: device pixels for what is
 * drawn about, CSS pixels for where on the overlay it is drawn. A local alias
 * rather than the pipeline's `Rect`, so the canvas does not depend on the pipeline.
 */
type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** A rectangle on the overlay, in device pixels. */
export interface OverlayRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /**
   * `selection` a selected element; `placeholder` a widget the Wasm cannot
   * draw; `problem` an element an error is in, hatched (EDITOR-DESIGN §3.8);
   * `warning` the part of an element past the panel's far edge, hatched in
   * the warning colour (`U8G2GL_OFF_PANEL`, ui_spec §15); `outline` any drawn
   * element's box, while the Outlines toggle is on.
   */
  readonly kind: 'selection' | 'placeholder' | 'problem' | 'warning' | 'outline';
  /**
   * A selection only: whether its eight box handles are drawn. False for a
   * single selected line, whose handles are its two ends (`setVertices`);
   * true when absent.
   */
  readonly handles?: boolean;
  /**
   * A selection only: drawn dashed, because the element is hidden in the
   * designer and so not in the frame. Solid when absent.
   */
  readonly dashed?: boolean;
}

/**
 * The overlay's colour for each kind. The outline is amber, the placeholder's
 * family, because both say "an element is here"; it stays apart from the
 * selection's blue, the hatch's red, the guides' magenta and the diff's cyan.
 */
const OVERLAY_COLOUR: Readonly<Record<OverlayRect['kind'], string>> = {
  selection: '#4f8cff',
  placeholder: 'rgba(230, 180, 80, 0.7)',
  problem: '#ff5a5f',
  warning: 'rgba(255, 191, 0, 0.9)',
  outline: 'rgba(255, 191, 0, 0.8)',
};

/** The outline's fill: faint, so the frame's pixels read through it. */
const OUTLINE_FILL = 'rgba(255, 191, 0, 0.1)';

/** A selected element hidden in the designer: dashed, longer than the placeholder's. */
const HIDDEN_SELECTION_DASH = [5, 3];

/** The outline's dash, in CSS pixels: shorter than the placeholder's, so the two read apart. */
const OUTLINE_DASH = [2, 2];

/**
 * The order kinds are drawn in: hatching under, then outlines, then
 * placeholders, and the selection on top, so a selected element's box is
 * never covered by its own outline.
 */
const OVERLAY_ORDER: Readonly<Record<OverlayRect['kind'], number>> = { problem: 0, warning: 0, outline: 1, placeholder: 2, selection: 3 };

/**
 * @brief The overlay's rectangles in the order they are drawn: by kind, as
 *        {@link OVERLAY_ORDER} ranks them, and in their given order within a
 *        kind. Returns a new array; `rects` is untouched.
 */
export function overlayOrder(rects: readonly OverlayRect[]): OverlayRect[] {
  // Array.prototype.sort is stable, so each kind keeps its given order.
  return [...rects].sort((a, b) => OVERLAY_ORDER[a.kind] - OVERLAY_ORDER[b.kind]);
}

/** An alignment guide: a vertical line at device x, or a horizontal one at device y. */
export interface GuideLine {
  readonly axis: 'vertical' | 'horizontal';
  readonly at: number;
}

/**
 * A differing pixel's mark: a filled square over the pixel and a ring around
 * it, so one pixel is findable at 1×. Apart from every other overlay colour.
 */
const DIFF_COLOUR = '#00e5ff';
const DIFF_RING = 4;

/** The guides' colour: apart from the selection's blue and the hatch's red. */
const GUIDE_COLOUR = '#ff4fd8';

/** The hatch's line spacing, in CSS pixels, whatever the zoom. */
const HATCH_SPACING = 6;

/**
 * CSS pixels the overlay extends past the frame on each side: room for an edge
 * element's handles and badge. It matches the frame's padding (styles.css), so
 * the overlay never reaches past the frame's own box.
 */
export const OVERLAY_MARGIN = 10;

/** A selection handle's side, in CSS pixels, whatever the zoom. */
export const HANDLE_SIZE = 6;

/**
 * A vertex handle's diameter, in CSS pixels, whatever the zoom. Round and
 * filled, unlike the box's white squares, so the two kinds read apart where a
 * vertex sits on the box's corner.
 */
export const VERTEX_SIZE = 7;

/** The diameter of a handle on a shape's edge, which adds a corner: smaller, and hollow. */
export const EDGE_HANDLE_SIZE = 5;

/** What a shape's list of corners shows besides its vertices. */
export interface ShapeCorners {
  /** The corner chosen, for Delete and the arrow keys; undefined for none. */
  readonly chosen: number | undefined;
}

/** The badge's font and height, in CSS pixels. */
const BADGE_FONT = '10px ui-monospace, Menlo, monospace';
const BADGE_HEIGHT = 14;

/** The frame and overlay canvases of one canvas panel. */
export class CanvasView {
  private readonly frame: HTMLCanvasElement;
  private readonly overlay: HTMLCanvasElement;
  private readonly container: HTMLElement;
  /** The grids; none until they are asked for, so a view that only draws frames adds nothing to the page. */
  private grid: CanvasGrid | undefined;
  private grids: GridChoice = { pixels: false, tiles: false };
  private readonly context: CanvasRenderingContext2D;
  private image: ImageData | undefined;
  private pixels: Uint32Array | undefined;
  /** The zoom asked for: a whole factor. */
  private factor = 4;
  /** CSS pixels per device pixel as drawn: {@link factor}, to whole screen pixels. */
  private zoom = 4;
  /** Backing-store pixels per CSS pixel on the overlay, as last sized. */
  private ratio = 1;
  private overlayRects: readonly OverlayRect[] = [];
  private marquee: Box | undefined;
  private guides: readonly GuideLine[] = [];
  private vertices: readonly { readonly x: number; readonly y: number }[] = [];
  /** Which vertices are a shape's own list of corners, which takes more; undefined when they are not. */
  private shape: ShapeCorners | undefined;
  private diff: readonly Box[] = [];

  /**
   * @param frame     The frame canvas.
   * @param overlay   The overlay canvas, stacked over it.
   * @param container Their common parent, which carries the `stale` class.
   */
  constructor(frame: HTMLCanvasElement, overlay: HTMLCanvasElement, container: HTMLElement) {
    this.frame = frame;
    this.overlay = overlay;
    this.container = container;
    const context = frame.getContext('2d');
    if (context === null) throw new Error('no 2D canvas context');
    this.context = context;
  }

  /** @brief Takes what the view added off the page. */
  dispose(): void {
    this.grid?.remove();
    this.grid = undefined;
  }

  /**
   * @brief Blits a U8G2 frame: the last step of the edit loop.
   *
   * @param buffer The editor Wasm's tile buffer.
   * @param width  Display width.
   * @param height Display height.
   */
  draw(buffer: Uint8Array, width: number, height: number): void {
    // --- Step 1: Size, once per display, and the reused pixel buffer ---
    if (this.image === undefined || this.image.width !== width || this.image.height !== height) {
      this.frame.width = width;
      this.frame.height = height;
      this.image = this.context.createImageData(width, height);
      this.pixels = new Uint32Array(this.image.data.buffer);
      this.applyZoom();
    }
    // --- Step 2: Convert and blit ---
    blitFrame(buffer, width, height, this.pixels as Uint32Array);
    this.context.putImageData(this.image, 0, 0);
  }

  /** @brief Sets the zoom: CSS pixels per frame pixel, drawn to whole screen pixels. */
  setZoom(zoom: number): void {
    this.factor = zoom;
    this.applyZoom();
  }

  /** @brief Chooses the grids drawn over the frame. */
  setGrids(grids: GridChoice): void {
    this.grids = grids;
    this.grid ??= new CanvasGrid(this.frame);
    this.drawGrids();
  }

  /** @brief Replaces the overlay's rectangles and redraws it. */
  setOverlay(rects: readonly OverlayRect[]): void {
    this.overlayRects = rects;
    this.drawOverlay();
  }

  /**
   * @brief Shows the marquee being dragged, in device pixels; undefined hides it.
   *        Drawn on the overlay only: a marquee selects, it never draws.
   */
  setMarquee(rect: Box | undefined): void {
    if (rect === undefined && this.marquee === undefined) return;
    this.marquee = rect;
    this.drawOverlay();
  }

  /**
   * @brief Shows the alignment guides a drag lies on, in device pixels; an
   *        empty list hides them. Drawn across the whole frame, on the overlay.
   */
  setGuides(lines: readonly GuideLine[]): void {
    if (lines.length === 0 && this.guides.length === 0) return;
    if (lines.length === this.guides.length && lines.every((line, i) => line.axis === this.guides[i]?.axis && line.at === this.guides[i]?.at)) return;
    this.guides = lines;
    this.drawOverlay();
  }

  /**
   * @brief Shows a round handle on each point, in device pixels, centred on
   *        its pixel: each vertex of a line or triangle, or each end of an
   *        hline or vline. An empty list hides them; unchanged points redraw nothing.
   *
   * @param points The points.
   * @param shape  Given when they are a shape's list of corners: its edges
   *               then have handles too, and one corner may be chosen.
   */
  setVertices(points: readonly { readonly x: number; readonly y: number }[], shape?: ShapeCorners): void {
    const same = (this.shape === undefined) === (shape === undefined) && this.shape?.chosen === shape?.chosen;
    if (same && points.length === this.vertices.length && points.every((point, i) => point.x === this.vertices[i]?.x && point.y === this.vertices[i]?.y)) return;
    this.vertices = points;
    this.shape = shape;
    this.drawOverlay();
  }

  /**
   * @brief Marks a test run's differing pixels, in device pixels; undefined or
   *        empty clears them. Drawn over everything else on the overlay.
   */
  setDiff(pixels: readonly { readonly x: number; readonly y: number }[] | undefined): void {
    if ((pixels === undefined || pixels.length === 0) && this.diff.length === 0) return;
    this.diff = (pixels ?? []).map(({ x, y }) => ({ x, y, width: 1, height: 1 }));
    this.drawOverlay();
  }

  /** @brief Dims the frame: the last good one, shown while the document cannot render. */
  setStale(stale: boolean): void {
    this.container.classList.toggle('stale', stale);
  }

  // applyZoom
  // Scales the frame by CSS and resizes the overlay to match: the frame's size
  // plus the margin on each side, its backing store at the device pixel ratio.
  private applyZoom(): void {
    const ratio = window.devicePixelRatio || 1;
    this.ratio = ratio;
    this.zoom = drawnScale(this.factor, ratio);
    const width = this.frame.width * this.zoom;
    const height = this.frame.height * this.zoom;
    this.frame.style.width = `${width}px`;
    this.frame.style.height = `${height}px`;
    const cssWidth = width + 2 * OVERLAY_MARGIN;
    const cssHeight = height + 2 * OVERLAY_MARGIN;
    this.overlay.width = Math.round(cssWidth * ratio);
    this.overlay.height = Math.round(cssHeight * ratio);
    this.overlay.style.width = `${cssWidth}px`;
    this.overlay.style.height = `${cssHeight}px`;
    this.drawGrids();
    this.drawOverlay();
  }

  // drawGrids
  // The grids, at the size and density the frame was last drawn at.
  private drawGrids(): void {
    this.grid?.draw(this.frame.width, this.frame.height, this.zoom, this.ratio, {
      pixels: this.grids.pixels && this.factor >= PIXEL_GRID_FROM,
      tiles: this.grids.tiles && this.factor >= TILE_GRID_FROM,
    });
  }

  // drawOverlay
  // Everything drawn about the frame, in CSS pixels with the frame's top left
  // at (OVERLAY_MARGIN, OVERLAY_MARGIN). Outlines sit on the pixel boundary
  // outside the element, so they never cover one of its pixels.
  private drawOverlay(): void {
    const context = this.overlay.getContext('2d');
    if (context === null) return;

    // --- Step 1: Clear, and draw in CSS pixels from the frame's corner ---
    const ratio = this.ratio;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.overlay.width, this.overlay.height);
    context.setTransform(ratio, 0, 0, ratio, OVERLAY_MARGIN * ratio, OVERLAY_MARGIN * ratio);

    // --- Step 2: Hatching, element outlines and placeholders under, selections over ---
    for (const rect of overlayOrder(this.overlayRects)) {
      const box = this.screenBox(rect);
      if (rect.kind === 'problem' || rect.kind === 'warning') {
        this.drawHatch(context, box, rect.kind);
        continue;
      }
      if (rect.kind === 'outline') {
        this.drawOutline(context, box);
        continue;
      }
      context.strokeStyle = OVERLAY_COLOUR[rect.kind];
      context.lineWidth = rect.kind === 'selection' ? 2 : 1;
      context.setLineDash(rect.kind === 'placeholder' ? [3, 3] : rect.dashed === true ? HIDDEN_SELECTION_DASH : []);
      context.strokeRect(box.x, box.y, box.width, box.height);
      if (rect.kind === 'selection') {
        if (rect.handles !== false) this.drawHandles(context, box);
        this.drawBadge(context, rect, box);
      }
    }

    // --- Step 3: Vertex handles, over the selection's box ---
    if (this.vertices.length > 0) this.drawVertices(context);

    // --- Step 4: The guides a drag lies on, across the frame, on the pixel boundary ---
    if (this.guides.length > 0) {
      const width = this.frame.width * this.zoom;
      const height = this.frame.height * this.zoom;
      context.setLineDash([]);
      context.lineWidth = 1;
      context.strokeStyle = GUIDE_COLOUR;
      context.beginPath();
      for (const guide of this.guides) {
        const at = Math.round(guide.at * this.zoom) - 0.5;
        if (guide.axis === 'vertical') {
          context.moveTo(at, -OVERLAY_MARGIN);
          context.lineTo(at, height + OVERLAY_MARGIN);
        } else {
          context.moveTo(-OVERLAY_MARGIN, at);
          context.lineTo(width + OVERLAY_MARGIN, at);
        }
      }
      context.stroke();
    }

    // --- Step 5: A test run's differing pixels, over everything but the marquee ---
    if (this.diff.length > 0) {
      context.setLineDash([]);
      context.lineWidth = 1;
      context.fillStyle = DIFF_COLOUR;
      context.strokeStyle = DIFF_COLOUR;
      for (const pixel of this.diff) {
        context.fillRect(pixel.x * this.zoom, pixel.y * this.zoom, this.zoom, this.zoom);
        context.strokeRect(
          pixel.x * this.zoom - DIFF_RING + 0.5,
          pixel.y * this.zoom - DIFF_RING + 0.5,
          this.zoom + 2 * DIFF_RING - 1,
          this.zoom + 2 * DIFF_RING - 1,
        );
      }
    }

    // --- Step 6: The marquee, while one is dragged ---
    if (this.marquee !== undefined) {
      const box = this.screenBox(this.marquee);
      context.setLineDash([4, 3]);
      context.lineWidth = 1;
      context.strokeStyle = OVERLAY_COLOUR.selection;
      context.fillStyle = 'rgba(79, 140, 255, 0.12)';
      context.fillRect(box.x, box.y, box.width, box.height);
      context.strokeRect(box.x + 0.5, box.y + 0.5, box.width - 1, box.height - 1);
    }
    context.setLineDash([]);
  }

  // screenBox
  // A device-pixel rectangle as the CSS-pixel box just outside it: one CSS
  // pixel past each edge, so a 2-pixel stroke centred on it clears the element.
  private screenBox(rect: Box): Box {
    return { x: rect.x * this.zoom - 1, y: rect.y * this.zoom - 1, width: rect.width * this.zoom + 2, height: rect.height * this.zoom + 2 };
  }

  // drawHatch
  // Diagonal lines across the element's box, clipped to it, and its outline:
  // the frame's pixels show through between the lines. Red for an error,
  // amber for a warning (the off-panel part of an element).
  private drawHatch(context: CanvasRenderingContext2D, box: Box, kind: 'problem' | 'warning'): void {
    context.save();
    context.beginPath();
    context.rect(box.x, box.y, box.width, box.height);
    context.clip();
    context.setLineDash([]);
    context.lineWidth = 1;
    context.strokeStyle = kind === 'problem' ? 'rgba(255, 90, 95, 0.75)' : 'rgba(255, 191, 0, 0.75)';
    context.beginPath();
    for (let offset = -box.height; offset < box.width; offset += HATCH_SPACING) {
      context.moveTo(box.x + offset, box.y + box.height);
      context.lineTo(box.x + offset + box.height, box.y);
    }
    context.stroke();
    context.restore();
    context.strokeStyle = OVERLAY_COLOUR[kind];
    context.strokeRect(box.x + 0.5, box.y + 0.5, box.width - 1, box.height - 1);
  }

  // drawOutline
  // An element's box while the Outlines toggle is on: a faint fill and a 1-pixel
  // dashed border, drawn on the pixel boundary just outside the element.
  private drawOutline(context: CanvasRenderingContext2D, box: Box): void {
    context.fillStyle = OUTLINE_FILL;
    context.fillRect(box.x, box.y, box.width, box.height);
    context.setLineDash(OUTLINE_DASH);
    context.lineWidth = 1;
    context.strokeStyle = OVERLAY_COLOUR.outline;
    context.strokeRect(box.x + 0.5, box.y + 0.5, box.width - 1, box.height - 1);
  }

  // drawHandles
  // Eight handles — the corners and the edges' midpoints — the same size at
  // every zoom, so they stay grabbable at 1× and small at 8×.
  private drawHandles(context: CanvasRenderingContext2D, box: Box): void {
    const half = HANDLE_SIZE / 2;
    context.setLineDash([]);
    context.lineWidth = 1;
    context.fillStyle = '#ffffff';
    context.strokeStyle = OVERLAY_COLOUR.selection;
    for (const fx of [0, 0.5, 1]) {
      for (const fy of [0, 0.5, 1]) {
        if (fx === 0.5 && fy === 0.5) continue;
        const x = Math.round(box.x + fx * box.width - half);
        const y = Math.round(box.y + fy * box.height - half);
        context.fillRect(x, y, HANDLE_SIZE, HANDLE_SIZE);
        context.strokeRect(x + 0.5, y + 0.5, HANDLE_SIZE - 1, HANDLE_SIZE - 1);
      }
    }
  }

  // drawVertices
  // A filled circle on each vertex's pixel centre, ringed in white so it reads
  // over lit and unlit pixels alike.
  private drawVertices(context: CanvasRenderingContext2D): void {
    context.setLineDash([]);
    context.lineWidth = 1.5;
    context.fillStyle = OVERLAY_COLOUR.selection;
    context.strokeStyle = '#ffffff';
    const dot = (point: { readonly x: number; readonly y: number }, size: number): void => {
      context.beginPath();
      context.arc((point.x + 0.5) * this.zoom, (point.y + 0.5) * this.zoom, size / 2, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
    };
    for (const vertex of this.vertices) dot(vertex, VERTEX_SIZE);
    if (this.shape === undefined) return;

    // --- A list of corners: a hollow circle on each edge adds one; the chosen one is larger, its colours swapped ---
    context.lineWidth = 1.5;
    context.fillStyle = '#ffffff';
    context.strokeStyle = OVERLAY_COLOUR.selection;
    for (const edge of edgeHandles(this.vertices, this.zoom)) dot(edge, EDGE_HANDLE_SIZE);
    const chosen = this.shape.chosen === undefined ? undefined : this.vertices[this.shape.chosen];
    if (chosen !== undefined) {
      context.lineWidth = 2.5;
      dot(chosen, VERTEX_SIZE + 2);
    }
  }

  // drawBadge
  // The element's `x, y, w×h` in device pixels, above its top-left corner, or
  // below its bottom edge when there is no room above, kept inside the overlay.
  private drawBadge(
    context: CanvasRenderingContext2D,
    rect: OverlayRect,
    box: Box,
  ): void {
    const text = `${rect.x}, ${rect.y}, ${rect.width}×${rect.height}`;
    context.font = BADGE_FONT;
    const width = Math.ceil(context.measureText(text).width) + 8;
    const limitX = this.frame.width * this.zoom + OVERLAY_MARGIN - width;
    const limitY = this.frame.height * this.zoom + OVERLAY_MARGIN - BADGE_HEIGHT;
    const x = Math.max(-OVERLAY_MARGIN, Math.min(limitX, Math.round(box.x)));
    const above = Math.round(box.y) - BADGE_HEIGHT - HANDLE_SIZE / 2;
    const y = above >= -OVERLAY_MARGIN ? above : Math.min(limitY, Math.round(box.y + box.height + HANDLE_SIZE / 2));
    context.fillStyle = OVERLAY_COLOUR.selection;
    context.fillRect(x, y, width, BADGE_HEIGHT);
    context.fillStyle = '#ffffff';
    context.textBaseline = 'middle';
    context.fillText(text, x + 4, y + BADGE_HEIGHT / 2 + 0.5);
  }
}
