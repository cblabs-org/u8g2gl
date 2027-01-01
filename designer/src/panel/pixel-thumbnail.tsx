/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/pixel-thumbnail.tsx
 * Purpose: A small picture drawn 1:1, one canvas pixel per pixel of it
 *          (ui_spec §9.1): an image, or a font's character.
 *
 * Exports:
 * - PixelThumbnail: The picture
 */

import { useEffect, useRef } from 'react';

/**
 * A thumbnail's lit and unlit pixels, RGBA: light on near-black, as the canvas
 * presents a monochrome panel (ui_spec §8), so an image reads as it will look.
 */
const LIT_PIXEL = [230, 230, 230, 255];
const UNLIT_PIXEL = [5, 5, 5, 255];

/** @brief Pixels in an XBM's form, drawn 1:1. */
export function PixelThumbnail({
  picture,
  name,
}: {
  readonly picture: { readonly width: number; readonly height: number; readonly bytes: ArrayLike<number> };
  /** What it is a picture of, for `data-image`. */
  readonly name: string;
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context == null || picture.width === 0 || picture.height === 0) return;
    // XBM rows are ceil(width / 8) bytes, least-significant bit leftmost.
    const pixels = context.createImageData(picture.width, picture.height);
    const stride = Math.ceil(picture.width / 8);
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const lit = ((picture.bytes[y * stride + (x >> 3)] ?? 0) >> (x & 7)) & 1;
        const i = (y * picture.width + x) * 4;
        pixels.data.set(lit ? LIT_PIXEL : UNLIT_PIXEL, i);
      }
    }
    context.putImageData(pixels, 0, 0);
  }, [picture]);
  return <canvas ref={canvas} width={Math.max(1, picture.width)} height={Math.max(1, picture.height)} data-image={name} />;
}
