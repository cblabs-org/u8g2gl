/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/clipboard-events.ts
 * Purpose: The browser's own copy, cut and paste, as canvas commands, while the
 *          canvas or an element tree has the keyboard. The events are used
 *          rather than the keys or `navigator.clipboard` because they reach
 *          the system clipboard with no permission prompt in every engine, and
 *          the browser's Edit menu sends them too.
 * Description: One listener on the document, which acts by what has the focus
 *              and not by the event's target: with text left selected elsewhere
 *              on the page, a browser aims the event at that text. An element
 *              whose keys are the canvas's carries {@link CANVAS_KEYS}. Every
 *              other copy, cut and paste is left to the browser.
 *
 * Exports:
 * - CANVAS_KEYS:           The attribute that marks where the canvas's keys work
 * - ClipboardCommands:     The commands the events run
 * - listenForClipboard():  Start listening
 */

/** Marks an element inside which copy, cut and paste are the canvas's. */
export const CANVAS_KEYS = 'data-canvas-keys';

/** The commands the events run. */
export interface ClipboardCommands {
  /** The selected elements as XML; undefined when there is nothing to copy. */
  copy(): string | undefined;
  /** The same, deleting them; undefined when nothing was cut. */
  cut(): string | undefined;
  /** Pastes a text; false when pasting is not the canvas's to do now. */
  paste(text: string): boolean;
}

/**
 * @brief Runs the canvas's commands on the page's clipboard events.
 *
 * @param commands What to run.
 * @param busy     Whether a drag is in progress, when nothing is run.
 * @return Stops listening.
 */
export function listenForClipboard(commands: ClipboardCommands, busy: () => boolean): () => void {
  const listener = (event: ClipboardEvent): void => {
    if (event.clipboardData === null || !(document.activeElement?.closest(`[${CANVAS_KEYS}]`) ?? false)) return;
    if (busy()) {
      event.preventDefault();
      return;
    }
    if (event.type === 'paste') {
      if (commands.paste(event.clipboardData.getData('text/plain'))) event.preventDefault();
      return;
    }
    const xml = event.type === 'cut' ? commands.cut() : commands.copy();
    if (xml === undefined) return;
    event.clipboardData.setData('text/plain', xml);
    event.preventDefault();
  };
  const types = ['copy', 'cut', 'paste'] as const;
  for (const type of types) document.addEventListener(type, listener);
  return () => {
    for (const type of types) document.removeEventListener(type, listener);
  };
}
