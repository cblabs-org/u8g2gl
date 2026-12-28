/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/use-modal.ts
 * Purpose: The keyboard of a box that must be answered before going on: it
 *          stays in the box, Escape leaves it, and what had the focus before
 *          has it again after. The demo's box and the account's share it.
 * Description: The focus is moved here rather than left to the browser,
 *              because Safari neither focuses a clicked button nor stops at
 *              one with Tab.
 *
 * Exports:
 * - useModal():  Give a box that keyboard
 */

import { useEffect, type RefObject } from 'react';

/** What Tab stops at. */
const STOPS = 'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled)';

/**
 * @brief Keeps the keyboard in a box while it shows.
 * @param box     The box.
 * @param view    What the box shows: when it changes, the focus goes to the new content.
 * @param onClose Escape.
 */
export function useModal(box: RefObject<HTMLElement | null>, view: string, onClose: () => void): void {
  // --- Back to where the focus was, once the box goes ---
  useEffect(() => {
    const before = document.activeElement;
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  // --- In, to the main thing in what is shown, or the first ---
  useEffect(() => {
    const main = box.current?.querySelector<HTMLElement>('[data-first-focus], .primary') ?? box.current?.querySelector<HTMLElement>(STOPS);
    main?.focus();
  }, [box, view]);

  // --- Escape closes; Tab goes round inside ---
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const stops = [...(box.current?.querySelectorAll<HTMLElement>(STOPS) ?? [])];
      const at = stops.findIndex((stop) => stop === document.activeElement);
      const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
      event.preventDefault();
      stops[next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [box, onClose]);
}
