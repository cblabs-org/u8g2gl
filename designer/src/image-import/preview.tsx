/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/preview.tsx
 * Purpose: The finished image as the display will show it, lit on dark:
 *          enlarged by a whole number, and beside that one image pixel to one
 *          screen pixel. Under it, what it costs in flash.
 * Description: Painted in the canvas's two colours (core's framebuffer). The
 *              image is recomputed at most once a frame however fast the
 *              controls change. The size and cost are announced only once they
 *              have stopped changing.
 *
 * Exports:
 * - useFrameImage():  The model's image, refreshed at most once a frame
 * - Preview:          The two views and the cost
 */

import { useEffect, useRef, useState } from 'react';
import { LIT, UNLIT } from '@u8g2gl/core/canvas/framebuffer.js';
import type { XbmImage } from '@u8g2gl/core/images/index.js';
import type { DisplaySize } from './guess';
import type { ImportModel } from './import-model';
import { flashBytes } from './import-settings';

/** The room the enlarged view has, in CSS pixels. */
const ENLARGED_WIDTH = 384;
const ENLARGED_HEIGHT = 224;
/** How long the cost must stand still before it is announced. */
const ANNOUNCE_MS = 600;

/** @brief `model.image()`, brought up to date on the frame after a change. */
export function useFrameImage<M extends ImportModel>(model: M): ReturnType<M['image']> {
  const [image, setImage] = useState(() => model.image() as ReturnType<M['image']>);
  useEffect(() => {
    let frame = 0;
    const refresh = (): void => {
      frame = 0;
      setImage(model.image() as ReturnType<M['image']>);
    };
    const unsubscribe = model.version.subscribe(() => {
      frame ||= requestAnimationFrame(refresh);
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [model]);
  return image;
}

// Pixels
// One canvas holding the image at one canvas pixel a bit, shown at `zoom`.
//   image — what to paint
//   zoom  — CSS pixels for each of the image's
//   label — what it is, for a screen reader
//   view  — which of the two it is
function Pixels({ image, zoom, label, view }: { image: XbmImage; zoom: number; label: string; view: 'enlarged' | 'actual' }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height, bytes } = image;
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const picture = context.createImageData(width, height);
    const words = new Uint32Array(picture.data.buffer);
    const stride = Math.ceil(width / 8);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        words[y * width + x] = ((bytes[y * stride + (x >> 3)] as number) >> (x & 7)) & 1 ? LIT : UNLIT;
      }
    }
    context.putImageData(picture, 0, 0);
  }, [width, height, bytes]);
  return (
    <canvas ref={canvas} width={width} height={height} style={{ width: width * zoom, height: height * zoom }} className="ii-pixels" role="img" aria-label={label} data-view={view} />
  );
}

// useSettled
// A text once it has stopped changing.
//   text — as it is now
function useSettled(text: string): string {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), ANNOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

/** @brief The finished image, or the reason there is none. */
export function Preview({ image, display }: { readonly image: XbmImage | { readonly reason: string }; readonly display: DisplaySize }): React.JSX.Element {
  const made = 'reason' in image ? undefined : image;
  const cost = made === undefined ? '' : `${made.width}×${made.height}, ${flashBytes(made.width, made.height)} bytes of flash`;
  const announced = useSettled(cost);
  if (made === undefined) {
    return (
      <p className="ii-problem" role="alert">
        {'reason' in image ? `This cannot be drawn: ${image.reason}.` : null}
      </p>
    );
  }
  const zoom = Math.max(1, Math.floor(Math.min(ENLARGED_WIDTH / made.width, ENLARGED_HEIGHT / made.height)));
  const over = made.width > display.width || made.height > display.height;
  return (
    <div className="ii-preview">
      <div className="ii-views">
        <div className="ii-view ii-view-enlarged">
          <Pixels image={made} zoom={zoom} label="The image, enlarged" view="enlarged" />
        </div>
        <div className="ii-view ii-view-actual">
          <Pixels image={made} zoom={1 / window.devicePixelRatio} label="The image at actual pixels" view="actual" />
        </div>
      </div>
      <p className="ii-cost">{cost}</p>
      <p className="visually-hidden" aria-live="polite">
        {announced}
      </p>
      {over ? (
        <p className="ii-note">
          Larger than the {display.width}×{display.height} display, so only part of it can show at once.
        </p>
      ) : null}
    </div>
  );
}
