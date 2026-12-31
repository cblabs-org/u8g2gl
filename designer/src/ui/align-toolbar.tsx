/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/align-toolbar.tsx
 * Purpose: The canvas toolbar's align and distribute buttons (ui_spec §8),
 *          acting on the selection through the canvas's one edit path, each
 *          command one undo stop: several elements line up with each other,
 *          and one with its container or the display, which the buttons' labels
 *          name. A button is enabled only when enough of the selection can
 *          move on its axis, and after a command the toolbar says which
 *          elements stayed and why.
 * Description: Which buttons are enabled depends on the selection, the text
 *              and the drawn frame, so it is worked out outside React and the
 *              component re-renders only when the answer changes. On a
 *              selection change it is worked out at once; after a pipeline run
 *              it is worked out once runs have paused for
 *              {@link SETTLE_MS}, because during a drag a run lands every frame
 *              and the answer cannot change mid-gesture — so a drag costs this
 *              toolbar a timer reset per frame and nothing else.
 *
 * Exports:
 * - SETTLE_MS:      How long runs must pause before availability is rechecked
 * - AlignToolbar:   The component
 */

import { memo, useEffect, useMemo } from 'react';
import { ALIGN_COMMANDS, alignLabel } from '../editing/align';
import { countRender } from '../perf/render-count';
import { Observable } from '../state/observable';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** Milliseconds without a pipeline run before the buttons' availability is rechecked. */
export const SETTLE_MS = 120;

/**
 * @brief The align and distribute buttons.
 *
 * Memoised: the canvas panel re-renders for every frame it shows, and these
 * buttons depend on none of it.
 */
export const AlignToolbar = memo(function AlignToolbar(): React.JSX.Element {
  countRender('AlignToolbar');
  const workspace = useWorkspace();
  const { align, loop } = workspace;
  // The enabled commands, and on the next line what a single selected element
  // would line up with, in words: one string, so an unchanged answer is not
  // news and a changed one is one render.
  const available = useMemo(() => new Observable<string>('\n'), []);
  const [enabled = '', target = ''] = useObservable(available).split('\n');
  const note = useObservable(align.left);

  // --- Availability: now on a selection change, after runs settle otherwise ---
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = (): void => {
      const { commands, around } = align.offer();
      available.set(`${commands.join(' ')}\n${around ?? ''}`);
    };
    const settle = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(check, SETTLE_MS);
    };
    check();
    const offs = [workspace.selection.current.subscribe(check), loop.lastRun.subscribe(settle), workspace.designLocked.marked.subscribe(check)];
    return () => {
      for (const off of offs) off();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [workspace, align, loop, available]);

  const on = new Set(enabled.split(' '));
  return (
    <span className="align-toolbar" role="group" aria-label="Align">
      {ALIGN_COMMANDS.map(({ command, glyph }) => ({ command, glyph, label: alignLabel(command, target === '' ? undefined : target) })).map(({ command, label, glyph }) => (
        <button key={command} type="button" className="align-button" title={label} aria-label={label} disabled={!on.has(command)} onClick={() => align.run(command)}>
          {glyph}
        </button>
      ))}
      {note !== '' && (
        <span className="align-note" role="status" title={note}>
          {note}
        </span>
      )}
    </span>
  );
});
