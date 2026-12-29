/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/images/image-sizes.ts
 * Purpose: How large each declared image is, before any image is produced, so
 *          `validate` can hold an element's box to its image.
 * Description: A `<convert>`'s size is what it declares, which its result is
 *              held to. An `<xbm>`'s is in its file. An image whose size cannot
 *              be told is left out: its own diagnostic says why, and a size
 *              guessed here would only report the same fault again at each use.
 *
 * Exports:
 * - ImageSize:    An image's width and height in pixels
 * - ImageSizes:   Sizes by image name
 * - imageSizes(): Every declared image's size
 */

import type { Globals } from '../schema/globals.js';
import { parseXbm } from './xbm.js';

/** An image's size in pixels. */
export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

/** Sizes by an image's declared name; one not known has no entry. */
export type ImageSizes = ReadonlyMap<string, ImageSize>;

/**
 * @brief The size of every declared image that has one.
 *
 * @param globals The declarations.
 * @param assets  Asset bytes by `src`, as `compileProjectAssets()` takes them.
 * @return Sizes by name.
 */
export function imageSizes(globals: Pick<Globals, 'images'>, assets: ReadonlyMap<string, Uint8Array>): ImageSizes {
  const sizes = new Map<string, ImageSize>();
  for (const image of globals.images) {
    if (image.kind === 'convert') {
      if (image.width >= 1 && image.height >= 1) sizes.set(image.name, { width: image.width, height: image.height });
      continue;
    }
    const bytes = assets.get(image.src);
    const parsed = bytes === undefined ? undefined : parseXbm(new TextDecoder('utf-8').decode(bytes));
    if (parsed !== undefined && !('reason' in parsed)) sizes.set(image.name, { width: parsed.width, height: parsed.height });
  }
  return sizes;
}
