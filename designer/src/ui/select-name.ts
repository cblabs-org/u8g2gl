/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/select-name.ts
 * Purpose: A name the designer suggests is there to be replaced, so its text
 *          is selected where the author meets it: typing replaces it instead
 *          of being added to its end (U-2).
 * Description: Two behaviours, shared by every name field:
 *              - `focusSelected`, a ref for the field a form opens focused:
 *                in place of `autoFocus`, which leaves the caret at an end.
 *              - `useSelectOnEntry()`, for a name already stored: the click
 *                that brings focus selects it all. Tab needs nothing, because
 *                browsers select a text field's content on Tab themselves.
 *              Selection waits for the click rather than the focus, for two
 *              reasons: the browser places the caret between the two, which
 *              would undo it; and a window coming back to the front focuses
 *              its field again, which must not lose the author's caret. A
 *              click in a field that already has focus is left alone, so it
 *              places the caret, and so is a drag that selected some text.
 *
 * Exports:
 * - focusSelected():      A ref: focuses a field as it mounts, its text selected
 * - SelectOnEntry:        The handlers a name field spreads
 * - useSelectOnEntry():   Those handlers, which select the text on the click that enters the field
 */

import { useMemo, type MouseEvent } from 'react';

/**
 * @brief A ref for the field a form opens on: focused as it mounts, with its
 *        suggested text selected. One function for every render, so React
 *        calls it on mounting only, never as the author types.
 */
export function focusSelected(input: HTMLInputElement | null): void {
  input?.focus();
  input?.select();
}

/** The handlers a name field spreads onto its `<input>`. */
export interface SelectOnEntry {
  readonly onMouseDown: (event: MouseEvent<HTMLInputElement>) => void;
  readonly onClick: (event: MouseEvent<HTMLInputElement>) => void;
}

/**
 * @brief Handlers that select a field's whole text on the click that brings
 *        it focus, and leave every later click to place the caret.
 */
export function useSelectOnEntry(): SelectOnEntry {
  return useMemo(() => {
    let entering = false;
    return {
      // Before the press moves focus: whether this click is the one that does.
      onMouseDown: ({ currentTarget }) => {
        entering = document.activeElement !== currentTarget;
      },
      onClick: ({ currentTarget }) => {
        const dragged = currentTarget.selectionStart !== currentTarget.selectionEnd;
        if (entering && !dragged) currentTarget.select();
        entering = false;
      },
    };
  }, []);
}
