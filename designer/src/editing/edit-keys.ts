/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/edit-keys.ts
 * Purpose: Which canvas command a key press asks for (ui_spec §8), said once,
 *          so the canvas and the Explorer's element tree answer the same keys.
 * Description: Either modifier works, ⌘ or Ctrl, as it does for Save: a
 *              browser can report another platform than the keyboard's. A
 *              letter is matched by the character it types, so ⌘Z follows the
 *              keyboard's layout; on a layout that types no Latin letters, by
 *              the key's place instead. Alt never takes part, because AltGr
 *              reports itself as Ctrl+Alt on Windows.
 *
 *              The brackets that change the order take no modifier, and are
 *              matched by the character alone: another layout has another key
 *              in their place, and types them with AltGr or Option.
 *
 * Exports:
 * - EditKey:      A command with a key of its own
 * - EditKeyEvent: What of a key press decides it
 * - editKeyOf():  The command a key press asks for, if any
 */

/** A canvas command with a key of its own. */
export type EditKey = 'undo' | 'redo' | 'selectAll' | 'duplicate' | 'forward' | 'backward' | 'front' | 'back' | 'group' | 'ungroup';

/** The commands on the brackets, by the character typed; Shift types the braces. */
const BRACKETS: Readonly<Record<string, EditKey>> = { ']': 'forward', '[': 'backward', '}': 'front', '{': 'back' };

/** The part of a `KeyboardEvent` that decides the command; React's event is one too. */
export interface EditKeyEvent {
  readonly key: string;
  readonly code: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

/**
 * @brief The canvas command a key press asks for.
 *
 * @param event The key press.
 * @return The command, or undefined when the press is none of them.
 */
export function editKeyOf(event: EditKeyEvent): EditKey | undefined {
  // Ctrl and Alt together are AltGr, which types a bracket on many layouts.
  if (!event.metaKey && (!event.ctrlKey || event.altKey)) return BRACKETS[event.key];
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return undefined;
  const typed = event.key.toLowerCase();
  const letter = /^[a-z]$/.test(typed) ? typed : /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : '';
  if (letter === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (letter === 'a' && !event.shiftKey) return 'selectAll';
  if (letter === 'g') return event.shiftKey ? 'ungroup' : 'group';
  if (letter === 'd' && !event.shiftKey) return 'duplicate';
  // Ctrl+Y is Windows's redo; ⌘Y is the browser's on a Mac.
  if (letter === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) return 'redo';
  return undefined;
}
