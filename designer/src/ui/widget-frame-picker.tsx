/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/widget-frame-picker.tsx
 * Purpose: The frame a widget is previewed in (ui_spec §7.2),
 *          chosen on the canvas toolbar: each place the project uses the
 *          widget, at that usage's size and with its arguments, or a free
 *          frame the author sizes. A widget's layout is measured against its
 *          container, so it can be right at one width and wrong at every
 *          other; switching frames is how that is seen.
 * Description: `WidgetFramePicker` is a dropdown of the usages
 *              (*screen › element · W×H*) and *Free frame*, and, on the free
 *              frame, width and height steppers. `FrameResizeHandle` is the
 *              handle on the free frame's corner: dragging it resizes the
 *              frame in device pixels at the canvas's zoom. Both write the
 *              choice to `WidgetFrames`, a view setting of this browser, so
 *              changing the frame never writes the project. Each renders only
 *              in widget context, and only on a new frame.
 *
 * Exports:
 * - WidgetFramePicker:  The toolbar's frame dropdown and steppers
 * - FrameResizeHandle:  The free frame's corner handle
 */

import { useRef } from 'react';
import { clampFrame } from '@u8g2gl/core/preview/index.js';
import type { WidgetContext } from '../pipeline/live-pipeline';
import { usageKey } from '../project/widget-frames';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';

/** The dropdown value standing for the free frame; no usage key holds a newline. */
const FREE = '\n(free)';

/** @brief The frame dropdown and, on the free frame, its width and height steppers. */
export function WidgetFramePicker(): React.JSX.Element | null {
  countRender('WidgetFramePicker');
  const workspace = useWorkspace();
  const context = useObservable(workspace.loop.widget);
  if (context === undefined) return null;
  const resize = (width: number, height: number): void => chooseFree(workspace.widgetFrames, context, width, height);
  return (
    <span className="widget-frame" data-widget={context.tag}>
      <label>
        Frame{' '}
        <select
          aria-label="Frame"
          value={context.usage ?? FREE}
          onChange={(event) => {
            const value = event.target.value;
            if (value === FREE) resize(context.free.width, context.free.height);
            else workspace.widgetFrames.choose(context.tag, { kind: 'usage', key: value });
          }}
        >
          {context.usages.map((usage) => {
            const key = usageKey(usage);
            const sized = usage.width !== undefined && usage.height !== undefined;
            return (
              <option key={key} value={key} disabled={!sized}>
                {`${usage.screen} › ${usage.chain.join(' › ')} · ${sized ? `${usage.width}×${usage.height}` : 'size set at run time'}`}
              </option>
            );
          })}
          <option value={FREE}>Free frame</option>
        </select>
      </label>
      {context.usage === undefined && (
        <>
          <FrameStepper label="Frame width" value={context.frame.width} max={context.cap.width} onChange={(width) => resize(width, latestFree(workspace.widgetFrames, context).height)} />
          <span className="dim">×</span>
          <FrameStepper label="Frame height" value={context.frame.height} max={context.cap.height} onChange={(height) => resize(latestFree(workspace.widgetFrames, context).width, height)} />
        </>
      )}
    </span>
  );
}

/** @brief One of the free frame's sizes: a number field with − and + steppers. */
function FrameStepper({
  label,
  value,
  max,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}): React.JSX.Element {
  return (
    <span className="frame-stepper">
      <button type="button" className="stepper" aria-label={`${label} − 1`} disabled={value <= 1} onClick={() => onChange(value - 1)}>
        −
      </button>
      <input
        type="number"
        aria-label={label}
        min={1}
        max={max}
        value={value}
        title={`At most ${max}: the largest display the project's targets declare`}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (event.target.value !== '' && Number.isFinite(next)) onChange(next);
        }}
      />
      <button type="button" className="stepper" aria-label={`${label} + 1`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}

/**
 * @brief The handle on the free frame's bottom-right corner: a drag resizes
 *        the frame, a device pixel per zoomed pixel. Rendered beside the
 *        canvas frame, never inside it, so the canvas's own gestures never
 *        see the drag.
 *
 * @param props.frame The canvas element the frame is drawn in, for the zoom.
 */
export function FrameResizeHandle({ frame }: { readonly frame: React.RefObject<HTMLCanvasElement | null> }): React.JSX.Element | null {
  const workspace = useWorkspace();
  const context = useObservable(workspace.loop.widget);
  const drag = useRef<{ readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly zoom: number } | undefined>(undefined);
  if (context === undefined || context.usage !== undefined) return null;
  return (
    <div
      className="frame-resize-handle"
      role="separator"
      aria-label="Resize the free frame"
      title={`Drag to resize the free frame (${context.frame.width}×${context.frame.height})`}
      data-width={context.frame.width}
      data-height={context.frame.height}
      // Down: remember where the drag started and the zoom then; move: the
      // size is the start's plus the pointer's travel in device pixels;
      // up or cancel: done. The pointer is captured, so the drag survives
      // leaving the handle.
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const shown = frame.current?.getBoundingClientRect().width ?? 0;
        const zoom = shown > 0 ? shown / context.frame.width : 1;
        drag.current = { x: event.clientX, y: event.clientY, width: context.frame.width, height: context.frame.height, zoom };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start === undefined) return;
        const width = start.width + Math.round((event.clientX - start.x) / start.zoom);
        const height = start.height + Math.round((event.clientY - start.y) / start.zoom);
        if (width !== context.frame.width || height !== context.frame.height) chooseFree(workspace.widgetFrames, context, width, height);
      }}
      onPointerUp={(event) => {
        drag.current = undefined;
        event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = undefined;
      }}
    />
  );
}

// latestFree
// The free frame's size as last chosen, which a stepper keeps on the axis it
// does not change: the rendered frame can be a run behind a change just made
// to the other axis.
//   frames  — the browser's frame choices
//   context — the widget shown
function latestFree(frames: ReturnType<typeof useWorkspace>['widgetFrames'], context: WidgetContext): { readonly width: number; readonly height: number } {
  const choice = frames.choiceOf(context.tag);
  return choice?.kind === 'free' ? choice : context.free;
}

// chooseFree
// Shows the free frame at a size, held to the cap, keeping its prop values.
//   frames  — the browser's frame choices
//   context — the widget shown
//   width, height — the size asked for
function chooseFree(frames: ReturnType<typeof useWorkspace>['widgetFrames'], context: WidgetContext, width: number, height: number): void {
  const choice = frames.choiceOf(context.tag);
  const values = choice?.kind === 'free' ? choice.values : context.free.values;
  frames.choose(context.tag, { kind: 'free', ...clampFrame({ width, height }, context.cap), values });
}
