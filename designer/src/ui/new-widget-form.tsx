/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-widget-form.tsx
 * Purpose: **New widget…** in the Explorer (ui_spec §7.2, E-4 Q3a): asks for a
 *          name and a starting size, writes the manifest, and opens it in
 *          widget context on its free frame at that size, ready to lay out
 *          and, at once, to place on a screen from the Palette.
 * Description: The plan is `new-widget.ts`'s, recomputed as the name and
 *              size are typed, so a refusal shows before anything is written
 *              and Create stays disabled. Creating writes the file at once,
 *              as creating a sample set does (`ProjectDocuments.create`), never
 *              over a file that exists; the size is the free frame, a view
 *              setting of this browser.
 *
 * Exports:
 * - NewWidgetButton:  The Explorer's button, and the form it opens
 */

import { useState } from 'react';
import { previewFrameCap } from '@u8g2gl/core/preview/index.js';
import { planNewWidget } from './new-widget';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The Explorer's New widget… button, and its form while open. */
export function NewWidgetButton(): React.JSX.Element {
  const workspace = useWorkspace();
  const files = useObservable(workspace.documents.files);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [width, setWidth] = useState('64');
  const [height, setHeight] = useState('16');
  const [failed, setFailed] = useState<string | undefined>(undefined);
  // Read when the form renders, never subscribed: a keystroke elsewhere must
  // not re-render the Explorer's button. Typing in the form re-renders it.
  const model = workspace.loop.lastRun.get()?.result.model;
  if (!open || model === undefined) {
    return (
      <button type="button" className="action new-widget" onClick={() => setOpen(true)}>
        New widget…
      </button>
    );
  }
  const cap = previewFrameCap(model);
  const plan = planNewWidget(name, { width: Number(width), height: Number(height) }, model.manifests, files, cap);
  const close = (): void => {
    setOpen(false);
    setName('');
    setFailed(undefined);
  };
  const create = async (): Promise<void> => {
    if (!plan.ok) return;
    const outcome = await workspace.documents.create(plan.path, plan.text);
    if (outcome !== 'saved') {
      setFailed(`${plan.path} was not created: see Output.`);
      return;
    }
    workspace.widgetFrames.choose(plan.name, { kind: 'free', ...plan.frame, values: {} });
    workspace.openFile({ path: plan.path });
    close();
  };
  return (
    <form
      className="new-widget-form"
      aria-label="New widget"
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <label>
        Name{' '}
        <input type="text" aria-label="Widget name" value={name} placeholder="wd_name" spellCheck={false} autoFocus onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Size{' '}
        <input type="number" aria-label="Widget width" min={1} max={cap.width} value={width} onChange={(event) => setWidth(event.target.value)} />
        ×
        <input type="number" aria-label="Widget height" min={1} max={cap.height} value={height} onChange={(event) => setHeight(event.target.value)} />
      </label>
      {name.trim() !== '' && !plan.ok && (
        <p className="field-problem error" role="alert">
          {plan.reason}
        </p>
      )}
      {failed !== undefined && (
        <p className="field-problem error" role="alert">
          {failed}
        </p>
      )}
      <p className="field-reason">The size is the free frame it opens in; a widget has no size of its own until a screen places it.</p>
      <div className="rename-actions">
        <button type="submit" className="action primary" disabled={!plan.ok}>
          Create
        </button>
        <button type="button" className="action" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
