/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/widget-frame-picker.tsx
 * Purpose: The frame a widget is previewed in (ui_spec §7.2),
 *          chosen on the canvas toolbar: each place the project uses the
 *          widget, at that usage's size and with its arguments, each saved
 *          frame, or a free frame the author sizes. A widget's layout is
 *          measured against its container, so it can be right at one width
 *          and wrong at every other; switching frames is how that is seen,
 *          and saving one keeps a size worth checking again.
 * Description: `WidgetFramePicker` is a dropdown of the usages
 *              (*screen › element · W×H*), then the saved frames
 *              (*name · W×H*), then *Free frame*; on the free frame, width and
 *              height steppers and **Save frame…**, which asks for a name; on
 *              a saved frame, **Rename…**, **Delete** (asked first) and
 *              **Update** from the free frame. `FrameResizeHandle` is the
 *              handle on the free frame's corner: dragging it resizes the
 *              frame in device pixels at the canvas's zoom. Choosing and
 *              resizing write the choice to `WidgetFrames`, a view setting of
 *              this browser, so they never write the project; only the saved
 *              frames' actions write, through `SavedFrames`, and say why when
 *              they cannot. Each renders only in widget context, and only on
 *              a new frame.
 *
 * Exports:
 * - WidgetFramePicker:  The toolbar's frame dropdown, steppers and saved-frame actions
 * - FrameResizeHandle:  The free frame's corner handle
 */

import { useEffect, useRef, useState } from 'react';
import { clampFrame } from '@u8g2gl/core/preview/index.js';
import type { WidgetContext } from '../pipeline/live-pipeline';
import { usageKey } from '../project/widget-frames';
import { propTypesOf, seedRequired, type FrameContent } from '../samples/saved-frames';
import type { Workspace } from '../workspace';
import { focusSelected } from './select-name';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';

/** The dropdown value standing for the free frame; no usage key holds a newline. */
const FREE = '\n(free)';

/** The prefix of the dropdown value standing for a saved frame; its name follows. */
const SAVED = '\n(saved)';

/** What the frame actions are asking for, while one is open. */
type Asking = 'save' | 'rename' | 'delete' | undefined;

/** @brief The frame dropdown and, on the free frame, its width and height steppers. */
export function WidgetFramePicker(): React.JSX.Element | null {
  countRender('WidgetFramePicker');
  const workspace = useWorkspace();
  const context = useObservable(workspace.loop.widget);
  if (context === undefined) return null;
  const resize = (width: number, height: number): void => chooseFree(workspace.widgetFrames, context, width, height);
  const value = context.usage ?? (context.savedFrame !== undefined ? `${SAVED}${context.savedFrame}` : FREE);
  return (
    <span className="widget-frame" data-widget={context.tag} data-frame-kind={context.usage !== undefined ? 'usage' : context.savedFrame !== undefined ? 'saved' : 'free'}>
      <label>
        Frame{' '}
        <select
          aria-label="Frame"
          value={value}
          onChange={(event) => {
            const chosen = event.target.value;
            if (chosen === FREE) resize(context.free.width, context.free.height);
            else if (chosen.startsWith(SAVED)) workspace.widgetFrames.choose(context.tag, { kind: 'saved', name: chosen.slice(SAVED.length) });
            else workspace.widgetFrames.choose(context.tag, { kind: 'usage', key: chosen });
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
          {context.saved.map((frame) => (
            <option key={`${SAVED}${frame.name}`} value={`${SAVED}${frame.name}`}>
              {`${frame.name} · ${frame.width}×${frame.height}`}
            </option>
          ))}
          <option value={FREE}>Free frame</option>
        </select>
      </label>
      {context.usage === undefined && context.savedFrame === undefined && (
        <>
          <FrameStepper label="Frame width" value={context.frame.width} max={context.cap.width} onChange={(width) => resize(width, latestFree(workspace.widgetFrames, context).height)} />
          <span className="dim">×</span>
          <FrameStepper label="Frame height" value={context.frame.height} max={context.cap.height} onChange={(height) => resize(latestFree(workspace.widgetFrames, context).width, height)} />
        </>
      )}
      <SavedFrameActions workspace={workspace} context={context} />
    </span>
  );
}

/**
 * @brief The saved frames' actions for the frame shown: Save frame… on the
 *        free frame; Rename…, Delete and Update on a saved frame; none on a
 *        usage. A name is asked for inline, a delete is asked first, and a
 *        refusal says why beside them.
 */
function SavedFrameActions({ workspace, context }: { readonly workspace: Workspace; readonly context: WidgetContext }): React.JSX.Element | null {
  const [asking, setAsking] = useState<Asking>(undefined);
  const [name, setName] = useState('');
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const shown = context.savedFrame;
  // Another widget, or another frame, closes what was being asked and its refusal.
  const key = `${context.tag}\n${context.usage ?? ''}\n${shown ?? ''}`;
  useEffect(() => {
    setAsking(undefined);
    setRefusal(undefined);
  }, [key]);
  if (context.usage !== undefined) return null;

  // act
  // Runs one write; on success closes the question, else says why.
  //   write — the write, resolving to its refusal or undefined
  //   then  — what follows a success (the choice following the frame)
  const act = (write: Promise<string | undefined>, then: () => void): void => {
    void write.then((refused) => {
      setRefusal(refused);
      if (refused === undefined) {
        setAsking(undefined);
        then();
      }
    });
  };
  const ask = (what: Asking, initial: string): void => {
    setAsking(what);
    setName(initial);
    setRefusal(undefined);
  };

  return (
    <span className="frame-actions">
      {asking === 'save' || asking === 'rename' ? (
        <form
          className="frame-name"
          onSubmit={(event) => {
            event.preventDefault();
            const typed = name.trim();
            if (asking === 'save') {
              act(workspace.savedFrames.save(context.tag, typed, freeContent(workspace, context)), () =>
                workspace.widgetFrames.choose(context.tag, { kind: 'saved', name: typed }),
              );
            } else if (shown !== undefined) {
              act(workspace.savedFrames.rename(context.tag, shown, typed), () =>
                workspace.widgetFrames.choose(context.tag, {
                  kind: 'saved',
                  name: typed,
                  ...(Object.keys(context.edits).length > 0 ? { edits: context.edits } : {}),
                  ...(Object.keys(context.rowEdits).length > 0 ? { rowEdits: context.rowEdits } : {}),
                }),
              );
            }
          }}
        >
          <input aria-label="Frame name" ref={focusSelected} value={name} placeholder="frame name" onChange={(event) => setName(event.target.value)} />
          <button type="submit" disabled={name.trim() === ''}>
            {asking === 'save' ? 'Save' : 'Rename'}
          </button>
          <button type="button" onClick={() => setAsking(undefined)}>
            Cancel
          </button>
        </form>
      ) : asking === 'delete' && shown !== undefined ? (
        <span className="frame-confirm" role="group" aria-label="Delete the saved frame">
          {`Delete frame '${shown}'?`}
          <button type="button" onClick={() => act(workspace.savedFrames.remove(context.tag, shown), () => workspace.widgetFrames.choose(context.tag, { kind: 'free', ...context.free }))}>
            Delete
          </button>
          <button type="button" onClick={() => setAsking(undefined)}>
            Cancel
          </button>
        </span>
      ) : shown === undefined ? (
        <button type="button" title="Save this size and these prop values as a named frame in samples/widget-previews.json" onClick={() => ask('save', '')}>
          Save frame…
        </button>
      ) : (
        <>
          <button type="button" title="Rename this saved frame" onClick={() => ask('rename', shown)}>
            Rename…
          </button>
          <button type="button" title="Delete this saved frame from samples/widget-previews.json" onClick={() => ask('delete', '')}>
            Delete
          </button>
          <button
            type="button"
            title={`Give this saved frame the free frame's size and values (${context.free.width}×${context.free.height})`}
            onClick={() => act(workspace.savedFrames.update(context.tag, shown, freeContent(workspace, context)), () => undefined)}
          >
            Update from free frame
          </button>
        </>
      )}
      {refusal !== undefined && (
        <span className="field-problem warning" role="alert">
          {refusal}
        </span>
      )}
    </span>
  );
}

// freeContent
// The free frame as a saved frame's content: its size, prop values and rows, with
// each declared prop's type, which decides how the file writes the value. A
// required prop with no default the free frame leaves out is seeded from the
// first usage, so a saved frame can be drawn and run (seedRequired()).
//   workspace — the session, for the model's manifests
//   context   — the widget shown
function freeContent(workspace: Workspace, context: WidgetContext): FrameContent {
  const model = workspace.loop.lastRun.get()?.result.model;
  return {
    width: context.free.width,
    height: context.free.height,
    values: seedRequired(context.free.values, model?.manifests.get(context.tag)?.declared.api.props ?? [], context.usages),
    rows: context.free.rows ?? {},
    types: propTypesOf(model, context.tag),
  };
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
  if (context === undefined || context.usage !== undefined || context.savedFrame !== undefined) return null;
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
// Shows the free frame at a size, held to the cap, keeping its prop values and rows.
//   frames  — the browser's frame choices
//   context — the widget shown
//   width, height — the size asked for
function chooseFree(frames: ReturnType<typeof useWorkspace>['widgetFrames'], context: WidgetContext, width: number, height: number): void {
  const choice = frames.choiceOf(context.tag);
  const values = choice?.kind === 'free' ? choice.values : context.free.values;
  const rows = choice?.kind === 'free' ? choice.rows : context.free.rows;
  frames.choose(context.tag, { kind: 'free', ...clampFrame({ width, height }, context.cap), values, ...(rows !== undefined ? { rows } : {}) });
}
