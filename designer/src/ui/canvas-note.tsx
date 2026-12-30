/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/canvas-note.tsx
 * Purpose: What the last canvas command has to say, over the canvas (ui_spec
 *          §8): the problems a paste brought, or why it was refused. A key has
 *          no pointer to put a tip beside, so it is said here.
 * Description: Announced politely (`role="status"`). It goes when dismissed,
 *              and with the next command, selection or edit
 *              (`editing/canvas-commands.ts`). Its own subscription, so the
 *              canvas panel does not re-render.
 *
 * Exports:
 * - CanvasNote:  The component
 */

import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The last command's note, if it has one. */
export function CanvasNote(): React.JSX.Element {
  const { commands } = useWorkspace();
  const note = useObservable(commands.note);
  // The live region stays mounted: one added with its text is often not read out.
  return (
    <div className="canvas-note-region" role="status">
      {note !== undefined && (
        <div className="canvas-note">
          <span>{note}</span>
          {/* Its press must not take the canvas's keyboard. */}
          <button type="button" aria-label="Dismiss" onMouseDown={(event) => event.preventDefault()} onClick={() => commands.note.set(undefined)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
