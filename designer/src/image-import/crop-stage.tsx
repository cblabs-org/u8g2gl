/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/crop-stage.tsx
 * Purpose: The picture being imported, with its crop box to drag and resize,
 *          and the crop's four numbers, which are the keyboard's way to do the
 *          same.
 * Description: The working copy is painted once at its own size and scaled by
 *              CSS. The box and its eight handles are placed over it; a drag is
 *              turned back into the picture's pixels by `dragCrop()`.
 *
 * Exports:
 * - CropStage:  The picture, the crop box and the numbers
 */

import { useEffect, useRef } from 'react';
import { NumberField } from './fields';
import { dragCrop, type CropHandle, type PictureModel } from './import-model';

/** The room the picture has, in CSS pixels. */
const STAGE_WIDTH = 340;
const STAGE_HEIGHT = 300;

/** The box's handles: its edges and corners. */
const HANDLES: readonly CropHandle[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];

/** A drag under way. */
interface Drag {
  /** What was taken hold of. */
  readonly handle: CropHandle;
  /** Where the pointer went down, in screen pixels. */
  readonly x: number;
  readonly y: number;
  /** The crop at that moment. */
  readonly crop: PictureModel['settings']['crop'];
}

/** @brief The picture with its crop. */
export function CropStage({ model }: { readonly model: PictureModel }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const { copy } = model;
  const { crop } = model.settings;
  const scale = Math.min(STAGE_WIDTH / copy.width, STAGE_HEIGHT / copy.height);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    context?.putImageData(new ImageData(new Uint8ClampedArray(copy.rgba), copy.width, copy.height), 0, 0);
  }, [copy]);

  // start
  // Begins a drag of part of the box.
  const start = (handle: CropHandle) => (event: React.PointerEvent<HTMLElement>): void => {
    if (event.button !== 0) return;
    // The focus stays where it was, and nothing is selected by dragging.
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { handle, x: event.clientX, y: event.clientY, crop };
  };
  const move = (event: React.PointerEvent): void => {
    const from = drag.current;
    if (from === undefined) return;
    const dx = Math.round((event.clientX - from.x) / scale);
    const dy = Math.round((event.clientY - from.y) / scale);
    model.setCrop(dragCrop(from.crop, from.handle, dx, dy, copy.width, copy.height));
  };
  const end = (): void => {
    drag.current = undefined;
  };

  return (
    <fieldset className="ii-crop">
      <legend>Crop</legend>
      <div className="ii-stage" style={{ width: copy.width * scale, height: copy.height * scale }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <canvas ref={canvas} width={copy.width} height={copy.height} className={scale > 1 ? 'ii-pixels' : undefined} aria-label="The picture" role="img" />
        <div
          className="ii-box"
          style={{ left: crop.x * scale, top: crop.y * scale, width: crop.width * scale, height: crop.height * scale }}
          onPointerDown={start('move')}
        >
          {HANDLES.map((handle) => (
            <div key={handle} className={`ii-handle ii-handle-${handle}`} data-handle={handle} onPointerDown={start(handle)} />
          ))}
        </div>
      </div>
      <div className="ii-crop-numbers">
        <NumberField label="Left" value={crop.x} min={0} max={copy.width - 1} onSet={(x) => model.setCrop({ ...crop, x })} />
        <NumberField label="Top" value={crop.y} min={0} max={copy.height - 1} onSet={(y) => model.setCrop({ ...crop, y })} />
        <NumberField label="Crop width" value={crop.width} min={1} max={copy.width - crop.x} onSet={(width) => model.setCrop({ ...crop, width })} />
        <NumberField label="Crop height" value={crop.height} min={1} max={copy.height - crop.y} onSet={(height) => model.setCrop({ ...crop, height })} />
      </div>
    </fieldset>
  );
}
