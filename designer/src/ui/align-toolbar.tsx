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

import { parseCst } from '@u8g2gl/core/cst/index.js';
import { memo, useCallback, useEffect, useMemo } from 'react';
import { allowed, type Allowed } from '../canvas/design-locked';
import { ancestorsOf, outermost } from '../documents/element-tree';
import { ALIGN_COMMANDS, alignAvailability, alignEdits, alignLabel, type AlignCommand } from '../editing/align';
import type { CanvasEditor } from '../editing/canvas-editor';
import type { Rect } from '../pipeline/live-pipeline';
import { Observable } from '../state/observable';
import { countRender } from '../perf/render-count';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** Milliseconds without a pipeline run before the buttons' availability is rechecked. */
export const SETTLE_MS = 120;

/**
 * @brief The align and distribute buttons; `editor` is the canvas's edit path.
 *
 * Memoised: the canvas panel re-renders for every frame it shows, and these
 * buttons depend on none of it.
 *
 * @param editor The canvas's edit path, shared with its gestures so a command
 *               closes any open nudge group.
 */
export const AlignToolbar = memo(function AlignToolbar({ editor }: { readonly editor: CanvasEditor }): React.JSX.Element {
  countRender('AlignToolbar');
  const workspace = useWorkspace();
  const loop = workspace.loop;
  // The enabled commands, and on the next line what a single selected element
  // would line up with, in words: one string, so an unchanged answer is not
  // news and a changed one is one render.
  const available = useMemo(() => new Observable<string>('\n'), []);
  const [enabled = '', target = ''] = useObservable(available).split('\n');
  // What the last command left, and why. Observable, because React may render once
  // more for a state set to the value it has, and every selection clears this.
  const left = useMemo(() => new Observable<string>(''), []);
  const note = useObservable(left);

  // The selected elements a command may move: none locked, nor inside another.
  const movable = useCallback(
    (file: string, names: readonly string[]): Allowed => {
      const tree = workspace.elementTrees.get().get(file) ?? [];
      return allowed(tree, workspace.lockedIn(file), outermost(tree, names), false);
    },
    [workspace],
  );

  // What a single selected element lines up with: the container it is in, or
  // the display. None for several, though a lock may leave one of them to move.
  const surroundings = useCallback(
    (file: string, names: readonly string[]): { readonly rect: Rect; readonly label: string } | undefined => {
      const tree = workspace.elementTrees.get().get(file) ?? [];
      const [only, ...others] = outermost(tree, names);
      if (only === undefined || others.length > 0) return undefined;
      const container = ancestorsOf(tree, only).at(-1);
      if (container !== undefined) {
        const rect = loop.bounds.get().get(container);
        return rect === undefined ? undefined : { rect, label: `'${container}'` };
      }
      const display = loop.frameState.get().display;
      return display === undefined ? undefined : { rect: { x: 0, y: 0, ...display }, label: 'the display' };
    },
    [workspace, loop],
  );

  // --- Availability: now on a selection change, after runs settle otherwise ---
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = (): void => {
      const { file, names } = workspace.selection.current.get();
      const text = file === undefined ? undefined : workspace.documents.textOf(file);
      const around = file === undefined ? undefined : surroundings(file, names);
      const commands =
        file === undefined || text === undefined || names.length === 0 || !loop.canvasEditing.get()
          ? []
          : alignAvailability(parseCst(text, file).cst, movable(file, names).names, loop.bounds.get(), loop.placements, around?.rect);
      available.set(`${commands.join(' ')}\n${around?.label ?? ''}`);
    };
    const settle = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(check, SETTLE_MS);
    };
    check();
    const offSelection = workspace.selection.current.subscribe(() => {
      // A note from the last command goes.
      left.set('');
      check();
    });
    const offRun = loop.lastRun.subscribe(settle);
    const offLocks = workspace.designLocked.marked.subscribe(check);
    return () => {
      offSelection();
      offRun();
      offLocks();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [workspace, loop, available, movable, surroundings, left]);

  // run
  // One command on the selection, as one undo stop.
  const run = (command: AlignCommand): void => {
    const { file, names: selected } = workspace.selection.current.get();
    if (file === undefined) return;
    const { names, reasons } = movable(file, selected);
    let refusals: readonly string[] = [];
    editor.apply(file, (text) => {
      const outcome = alignEdits(parseCst(text, file).cst, names, loop.bounds.get(), loop.placements, command, surroundings(file, selected)?.rect);
      refusals = outcome.refusals;
      return outcome.edits;
    });
    const told = [...refusals, ...reasons];
    left.set(told.length === 0 ? '' : `Not moved: ${told.join('; ')}`);
  };

  const on = new Set(enabled.split(' '));
  return (
    <span className="align-toolbar" role="group" aria-label="Align">
      {ALIGN_COMMANDS.map(({ command, glyph }) => ({ command, glyph, label: alignLabel(command, target === '' ? undefined : target) })).map(({ command, label, glyph }) => (
        <button key={command} type="button" className="align-button" title={label} aria-label={label} disabled={!on.has(command)} onClick={() => run(command)}>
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
