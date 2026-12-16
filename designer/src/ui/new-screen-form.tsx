/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-screen-form.tsx
 * Purpose: **New screen…** in the Explorer (ui_spec §7.1), beside New
 *          widget… and in its style: asks for a name, writes
 *          `screens/screen_<name>.xml` with an empty `<view>`, and opens it
 *          on the canvas, ready for the Palette.
 * Description: The plan is `new-screen.ts`'s, recomputed as the name changes,
 *              so a refusal shows before anything is written and Create stays
 *              disabled. Creating writes the file at once, as New widget…
 *              does (`ProjectDocuments.create`), never over a file that
 *              exists, then opens it, which makes it the screen the canvas
 *              draws.
 *
 * Exports:
 * - NewScreenButton:  The Explorer's button, and the form it opens
 */

import { useState } from 'react';
import { planNewScreen, screenNamesOf } from './new-screen';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The Explorer's New screen… button, and its form while open. */
export function NewScreenButton(): React.JSX.Element {
  const workspace = useWorkspace();
  const files = useObservable(workspace.documents.files);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState<string | undefined>(undefined);
  if (!open) {
    return (
      <button type="button" className="action new-screen" onClick={() => setOpen(true)}>
        New screen…
      </button>
    );
  }
  // Read when the form renders, never subscribed: a keystroke elsewhere must
  // not re-render the Explorer's button. Typing in the form re-renders it.
  const plan = planNewScreen(name, screenNamesOf(workspace.documents.texts()), files);
  const close = (): void => {
    setOpen(false);
    setName('');
    setFailed(undefined);
  };
  const create = async (): Promise<void> => {
    if (!plan.ok) return;
    if ((await workspace.documents.create(plan.path, plan.text)) !== 'saved') {
      setFailed(`${plan.path} was not created: see Output.`);
      return;
    }
    workspace.openFile({ path: plan.path });
    close();
  };
  return (
    <form
      className="new-widget-form"
      aria-label="New screen"
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <label>
        Name{' '}
        <input type="text" aria-label="Screen name" value={name} placeholder="home" spellCheck={false} autoFocus onChange={(event) => setName(event.target.value)} />
      </label>
      <p className="field-reason">{`The screen's name, without screen_: it is written to screens/screen_${name.trim() === '' ? '<name>' : name.trim()}.xml with an empty <view>.`}</p>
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
