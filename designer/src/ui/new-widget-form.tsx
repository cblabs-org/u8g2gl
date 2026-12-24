/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-widget-form.tsx
 * Purpose: **New widget…** in the Explorer (ui_spec §7.2): asks for a
 *          name and a kind — Layout, Layout + C++ (the default) or C++ —
 *          writes the manifest and, for a C++ kind, its class's stubs, and
 *          opens it in widget context on its free frame at the frame cap,
 *          ready to lay out and, at once, to place on a screen from the
 *          Palette.
 * Description: The plan is `new-widget.ts`'s, recomputed as the name and kind
 *              change, so a refusal shows before anything is written and
 *              Create stays disabled. Creating writes each file at once, as
 *              creating a sample set does (`ProjectDocuments.create`), never
 *              over a file that exists: the C++ first, so the build the
 *              manifest starts finds its class, and the manifest last, so a
 *              refused stub leaves no widget behind. It opens on the free
 *              frame at the cap, a view setting of this browser, which grows
 *              to fit what is laid out past its edge.
 *
 * Exports:
 * - NewWidgetButton:  The Explorer's button, and the form it opens
 */

import { useState } from 'react';
import { previewFrameCap } from '@u8g2gl/core/preview/index.js';
import { outputDirOf } from '@u8g2gl/core/schema/project-layout.js';
import { DEFAULT_NEW_WIDGET_KIND, NEW_WIDGET_KINDS, planNewWidget, type NewWidgetKind } from './new-widget';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** What each kind writes, said under the choice. */
const KIND_REASON: Readonly<Record<NewWidgetKind, string>> = {
  layout: 'A <view> you lay out here, and no C++.',
  hybrid: "A <view> you lay out here, and a class that moves, hides and changes its elements at run time: <name>.hpp and <name>.cpp are written once, and are yours from then on.",
  cpp: 'A class that draws the widget itself, and no <view>: <name>.hpp and <name>.cpp are written once, and are yours from then on.',
};

/** @brief The Explorer's New widget… button, and its form while open. */
export function NewWidgetButton(): React.JSX.Element {
  const workspace = useWorkspace();
  const files = useObservable(workspace.documents.files);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<NewWidgetKind>(DEFAULT_NEW_WIDGET_KIND);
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
  const plan = planNewWidget(name, model.manifests, files, kind, outputDirOf(model.project));
  const close = (): void => {
    setOpen(false);
    setName('');
    setKind(DEFAULT_NEW_WIDGET_KIND);
    setFailed(undefined);
  };
  const create = async (): Promise<void> => {
    if (!plan.ok) return;
    for (const file of plan.files) {
      if ((await workspace.documents.create(file.path, file.text)) !== 'saved') {
        setFailed(`${file.path} was not created: see Output.`);
        return;
      }
    }
    workspace.widgetFrames.choose(plan.name, { kind: 'free', ...previewFrameCap(model), values: {} });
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
      <fieldset className="new-widget-kind">
        <legend>Kind</legend>
        {NEW_WIDGET_KINDS.map((choice) => (
          <label key={choice.kind}>
            <input type="radio" name="new-widget-kind" value={choice.kind} checked={kind === choice.kind} onChange={() => setKind(choice.kind)} /> {choice.label}
          </label>
        ))}
      </fieldset>
      <p className="field-reason">{KIND_REASON[kind]}</p>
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
      <p className="field-reason">It opens on a free frame as large as the project's largest display. Shrink it with its handle, and it grows back to fit what you lay out past its edge.</p>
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
