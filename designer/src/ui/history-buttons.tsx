/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/history-buttons.tsx
 * Purpose: The canvas toolbar's Undo and Redo (ui_spec §8), so taking a change
 *          back depends on knowing no shortcut and never needs a click into
 *          the XML. They step the history of the document the canvas shows,
 *          and are disabled when there is nothing to step to.
 * Description: Whether there is anything to undo is read from the document's
 *              Monaco model after each change to any open document, and React
 *              re-renders only when the answer changes, so a drag costs a
 *              comparison per frame. Pressing a button leaves the keyboard
 *              where it was, so the canvas still answers its keys after.
 *
 * Exports:
 * - HistoryButtons:  The component
 */

import { memo, useCallback, useSyncExternalStore } from 'react';
import { Icon } from '../icons/icon';
import { countRender } from '../perf/render-count';
import { useWorkspace } from './workspace-context';

/** @brief Undo and Redo, for the document the canvas shows. */
export const HistoryButtons = memo(function HistoryButtons(): React.JSX.Element {
  countRender('HistoryButtons');
  const workspace = useWorkspace();
  const subscribe = useCallback(
    (onChange: () => void) => {
      const offs = [
        workspace.canvasFile.subscribe(onChange),
        // Closing a tab can dispose the model, and its history with it.
        workspace.activeFile.subscribe(onChange),
        workspace.loop.preview.subscribe(onChange),
        workspace.documents.onDidOpen(onChange),
        workspace.documents.onDidChangeContent(onChange),
      ];
      return () => {
        for (const off of offs) off();
      };
    },
    [workspace],
  );
  // can
  // Whether the shown document's history has a step in one direction.
  const can = (direction: 'canUndo' | 'canRedo') => (): boolean => {
    const file = workspace.canvasFile.get();
    if (file === undefined || workspace.loop.preview.get() !== undefined) return false;
    return workspace.documents.modelOf(file)?.[direction]() === true;
  };
  const canUndo = useSyncExternalStore(subscribe, can('canUndo'));
  const canRedo = useSyncExternalStore(subscribe, can('canRedo'));
  // Kept from taking the focus, so a second ⌘Z goes where the first would.
  const keepFocus = (event: React.MouseEvent): void => event.preventDefault();
  return (
    <span className="history-buttons" role="group" aria-label="History" onMouseDown={keepFocus}>
      <button type="button" className="align-button" title="Undo (⌘Z / Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={() => workspace.commands.undo()}>
        <Icon name="undo-2" size={14} />
      </button>
      <button type="button" className="align-button" title="Redo (⌘⇧Z / Ctrl+Y)" aria-label="Redo" disabled={!canRedo} onClick={() => workspace.commands.redo()}>
        <Icon name="redo-2" size={14} />
      </button>
    </span>
  );
});
