/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/widget-gallery.tsx
 * Purpose: The gallery on the canvas (ui_spec §7.2): in widget context, a
 *          toolbar toggle that shows every saved frame and every usage of the
 *          widget at once, each tile drawn through the single view's own
 *          synthetic-screen preview, so a layout is checked at every size
 *          that matters in one look.
 * Description: `GalleryToggle` is the toolbar button; `WidgetGallery` covers
 *              the canvas stage while it is on. Tiles are read-only and
 *              labelled with their frame's name and size; a click makes that
 *              frame the current one and leaves the gallery. The tiles are
 *              drawn when the gallery shows and again whenever what they would
 *              draw changes (an edit in the XML tab, a frame saved), never on
 *              a run that changes nothing: drawing them applies their scenes
 *              to the canvas's module, after which the loop applies its own
 *              afresh, and that run must not draw the tiles again. They are
 *              laid out to fit the stage: one integer zoom for all, the
 *              largest at which the widest tile fits, up to 4×.
 *
 * Exports:
 * - GalleryToggle:  The toolbar's Gallery button, in widget context
 * - WidgetGallery:  The tiles, over the stage while the gallery is on
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { PREVIEW_SCREEN_NAME } from '@u8g2gl/core/preview/index.js';
import { blitFrame, countLit } from '@u8g2gl/core/canvas/framebuffer.js';
import { galleryTiles, renderTiles, type GalleryTile, type TileFrame } from '../pipeline/gallery';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';

/** The largest zoom a tile is drawn at. */
const MAX_ZOOM = 4;

/** The gallery's padding on each side, in CSS pixels: `.widget-gallery`'s in styles.css, which must agree. */
const GALLERY_PADDING = 16;

/** @brief The Gallery toggle, shown only in widget context. */
export function GalleryToggle(): React.JSX.Element | null {
  const workspace = useWorkspace();
  const widget = useObservable(workspace.loop.widget);
  const on = useObservable(workspace.loop.gallery);
  if (widget === undefined) return null;
  return (
    <button
      type="button"
      className="gallery-toggle"
      aria-pressed={on}
      onClick={() => workspace.loop.gallery.set(!on)}
      title="Show every saved frame and every usage of this widget at once"
    >
      ▦ Gallery
    </button>
  );
}

/**
 * @brief The gallery, over the canvas stage while it is on in widget context.
 *        Renders nothing otherwise, and subscribes to the runs only while
 *        shown, so a keystroke with the gallery off re-renders none of it.
 */
export function WidgetGallery(): React.JSX.Element | null {
  const workspace = useWorkspace();
  const widget = useObservable(workspace.loop.widget);
  const on = useObservable(workspace.loop.gallery);
  return on && widget !== undefined ? <GalleryTiles tag={widget.tag} /> : null;
}

// GalleryTiles
// The tiles of one widget, drawn once per change of what they show.
function GalleryTiles({ tag }: { readonly tag: string }): React.JSX.Element {
  countRender('WidgetGallery');
  const workspace = useWorkspace();
  const loop = workspace.loop;
  const run = useObservable(loop.lastRun);
  const module = useObservable(workspace.wasm.module);
  const tiles = useMemo(() => (run !== undefined ? galleryTiles(run.result, run.assets) : []), [run]);
  // What the tiles would draw, so a run that changes none of it draws nothing.
  const key = tiles.map((tile) => `${tile.key}\n${tile.scene ?? ''}\n${tile.values}\n${tile.rows ?? ''}`).join('\n\n');
  const [frames, setFrames] = useState<{ readonly key: string; readonly module: unknown; readonly frames: readonly TileFrame[] }>({ key: '', module: undefined, frames: [] });
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // --- Step 1: Draw the tiles once per change of what they show, then restore the canvas ---
  useEffect(() => {
    if (module === undefined || (key === frames.key && module === frames.module)) return;
    const drawn = renderTiles(module, tiles, PREVIEW_SCREEN_NAME);
    setFrames({ key, module, frames: drawn });
    loop.restoreAfterTestRun();
  }, [module, key, frames.key, frames.module, tiles, loop]);

  // --- Step 2: The stage's width, for the zoom ---
  useEffect(() => {
    const element = container.current;
    if (element === null) return undefined;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    setWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  const widest = Math.max(1, ...tiles.map((tile) => tile.frame.width));
  const zoom = Math.max(1, Math.min(MAX_ZOOM, Math.floor((width - 2 * GALLERY_PADDING) / widest)));
  const current = frames.key === key && frames.module === module;
  return (
    <div className="widget-gallery" ref={container} role="list" aria-label={`Gallery of ${tag}`} data-drawn={current}>
      {tiles.length === 0 && <p className="gallery-empty">No saved frame and no usage yet: Save frame… on the free frame keeps one.</p>}
      {tiles.map((tile, index) => (
        <Tile
          key={tile.key}
          tile={tile}
          frame={current ? frames.frames[index] : undefined}
          zoom={zoom}
          onChoose={() => {
            workspace.widgetFrames.choose(tag, tile.choice);
            loop.gallery.set(false);
          }}
        />
      ))}
    </div>
  );
}

// Tile
// One frame: its pixels at the gallery's zoom and its label; a click chooses it.
function Tile({
  tile,
  frame,
  zoom,
  onChoose,
}: {
  readonly tile: GalleryTile;
  readonly frame: TileFrame | undefined;
  readonly zoom: number;
  readonly onChoose: () => void;
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Blit the tile's 1-bit frame into its canvas, a device pixel per canvas pixel.
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (element === null || context === null || context === undefined || frame === undefined || !frame.ok) return;
    element.width = frame.width;
    element.height = frame.height;
    const image = context.createImageData(frame.width, frame.height);
    blitFrame(frame.buffer, frame.width, frame.height, new Uint32Array(image.data.buffer));
    context.putImageData(image, 0, 0);
  }, [frame]);
  const size = `${tile.frame.width}×${tile.frame.height}`;
  return (
    <button
      type="button"
      role="listitem"
      className="gallery-tile"
      data-key={tile.key}
      data-kind={tile.kind}
      data-lit={frame?.ok === true ? countLit(frame.buffer) : ''}
      title={`Show ${tile.label} (${size}) in the single view`}
      onClick={onChoose}
    >
      <canvas ref={canvas} width={tile.frame.width} height={tile.frame.height} style={{ width: tile.frame.width * zoom, height: tile.frame.height * zoom }} aria-hidden="true" />
      <span className="gallery-label">
        {tile.label} · {size}
      </span>
      {frame !== undefined && !frame.ok && <span className="field-problem warning">{frame.reason}</span>}
    </button>
  );
}
