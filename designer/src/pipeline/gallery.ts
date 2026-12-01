/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/pipeline/gallery.ts
 * Purpose: The widget gallery (ui_spec §7.2): every saved frame and every
 *          usage of a widget drawn at once, so an anchor that holds at one
 *          width and breaks at another is seen without switching frames. A
 *          tile is not a second renderer: each is the same synthetic-screen
 *          preview the single view draws (`previewWidget()`), applied to the
 *          same editor Wasm, so a tile shows exactly what choosing its frame
 *          would show.
 * Description: `galleryTiles()` is pure: from a run's model and target, one
 *              tile per frame, usages first in document order, then the saved
 *              frames in the file's order, each with the scene and the subject
 *              values the single view would draw it with. `renderTiles()`
 *              applies each tile's scene to a module and renders it at t = 0,
 *              so a tile is a stable picture; the caller then has the loop
 *              apply its own scene afresh, as after a test run.
 *
 * Exports:
 * - GalleryTile:     One frame of the gallery, ready to draw
 * - galleryTiles():  The tiles for the widget a run shows
 * - TileFrame:       One tile's pixels
 * - renderTiles():   Draw the tiles on a module
 */

import { previewWidget, type WidgetFrame } from '@u8g2gl/core/preview/index.js';
import type { EditorModule } from '../wasm/editor-module';
import { usageKey, type FrameChoice } from '../project/widget-frames';
import { savedFrameLabel, type CompiledAssets, type TextPipelineResult } from './live-pipeline';

/** One frame of the gallery: what to draw, and what choosing it shows. */
export interface GalleryTile {
  /** Unique among the tiles: the usage's key, or the saved frame's name, by kind. */
  readonly key: string;
  readonly kind: 'usage' | 'saved';
  /** The frame as the picker names it, without its size. */
  readonly label: string;
  readonly frame: WidgetFrame;
  /** The choice that shows this frame in the single view. */
  readonly choice: FrameChoice;
  /** The preview's scene as JSON; undefined when it cannot be described. */
  readonly scene: string | undefined;
  /** The subject values it is drawn with, as `applySampleData` takes them. */
  readonly values: string;
}

/** One tile's pixels, or why there are none. */
export type TileFrame =
  | { readonly ok: true; readonly buffer: Uint8Array; readonly width: number; readonly height: number }
  | { readonly ok: false; readonly reason: string };

/**
 * @brief The gallery's tiles for the widget a run shows.
 *
 * @param result The run, in widget context.
 * @param assets The compiled fonts and images it ran with.
 * @return A tile per usage with a resolved size, then per saved frame; none
 *         outside widget context.
 */
export function galleryTiles(result: TextPipelineResult, assets: CompiledAssets | undefined): GalleryTile[] {
  const widget = result.widget;
  if (widget === undefined) return [];
  const props = result.model.manifests.get(widget.tag)?.declared.api.props ?? [];
  const tiles: GalleryTile[] = [];

  // sceneOf
  // One frame's scene, through the single view's preview with the same inputs.
  //   frame, values — the frame and its prop values
  //   frameLabel    — the frame as an overflow names it, for a saved frame
  const sceneOf = (frame: WidgetFrame, values: ReadonlyMap<string, string>, frameLabel?: string): string | undefined => {
    const preview = previewWidget({
      model: result.model,
      widget: widget.tag,
      frame,
      values,
      target: result.target,
      assets,
      generator: 'designer',
      ...(frameLabel !== undefined ? { frameLabel } : {}),
    });
    return preview.scene === undefined ? undefined : JSON.stringify(preview.scene);
  };

  // --- Step 1: Each usage with a resolved size, at its size and with its arguments ---
  for (const usage of widget.usages) {
    if (usage.width === undefined || usage.height === undefined) continue;
    const frame = { width: usage.width, height: usage.height };
    const key = usageKey(usage);
    tiles.push({
      key: `usage:${key}`,
      kind: 'usage',
      label: `${usage.screen} › ${usage.chain.join(' › ')}`,
      frame,
      choice: { kind: 'usage', key },
      scene: sceneOf(frame, usage.values),
      values: result.sampleValues,
    });
  }

  // --- Step 2: Each saved frame, with its values over the defaults ---
  for (const saved of widget.saved) {
    const values = new Map<string, string>();
    for (const prop of props) {
      const value = saved.values[prop.name] ?? prop.default;
      if (value !== undefined && value !== '') values.set(prop.name, value);
    }
    const frame = { width: saved.width, height: saved.height };
    tiles.push({
      key: `saved:${saved.name}`,
      kind: 'saved',
      label: saved.name,
      frame,
      choice: { kind: 'saved', name: saved.name },
      scene: sceneOf(frame, values, savedFrameLabel(widget.tag, saved.name, frame)),
      values: result.sampleValues,
    });
  }
  return tiles;
}

/**
 * @brief Draws each tile on a module, at t = 0, from a fresh apply.
 *
 * Leaves the module holding the last tile's scene: the caller has the loop
 * apply its own afresh (`EditLoop.restoreAfterTestRun()`).
 *
 * @param module The editor Wasm the canvas draws with.
 * @param tiles  The tiles.
 * @param screen The synthetic screen's name, which every tile's scene holds.
 * @return Each tile's pixels (a copy, since the module reuses its buffer), in order.
 */
export function renderTiles(module: EditorModule, tiles: readonly GalleryTile[], screen: string): TileFrame[] {
  return tiles.map((tile): TileFrame => {
    if (tile.scene === undefined) return { ok: false, reason: 'the preview has errors that leave nothing to draw' };
    const applied = module.applyScene(tile.scene) && module.selectScreen(screen) && module.applySampleData(tile.values);
    const buffer = applied ? module.renderFrame(0) : undefined;
    if (buffer === undefined) return { ok: false, reason: module.lastError() };
    const { width, height } = module.displaySize();
    return { ok: true, buffer: buffer.slice(), width, height };
  });
}
