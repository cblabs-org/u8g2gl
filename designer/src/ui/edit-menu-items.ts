/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/edit-menu-items.ts
 * Purpose: What the canvas toolbar's Edit menu holds (ui_spec §8): every
 *          command on what the canvas shows, each with its keys, so nothing
 *          depends on knowing a shortcut. Apart from the component, so a test
 *          can check that no command is missing.
 * Description: The entries are made when the menu opens, so each says whether
 *              it applies then. Delete keeps its place without a modifier, and
 *              its key is the platform's own name for it.
 *
 * Exports:
 * - editMenu():  The menu's entries
 */

import type { CanvasCommand, CanvasCommands } from '../editing/canvas-commands';
import type { MenuItem } from './menu-item';

/**
 * @brief The Edit menu's entries as they apply now.
 *
 * @param commands The commands they run.
 * @param mac      Whether to name a Mac's keys rather than Windows's and Linux's.
 * @param onChosen Called first, to give the canvas the keyboard.
 */
export function editMenu(commands: CanvasCommands, mac: boolean, onChosen: () => void): MenuItem[] {
  // entry
  // One command's entry.
  const entry = (id: CanvasCommand, label: string, keys: readonly [mac: string, other: string], run: () => void, startsGroup = false): MenuItem => ({
    id,
    label,
    keys: keys[mac ? 0 : 1],
    disabled: !commands.can(id),
    startsGroup,
    onSelect: () => {
      onChosen();
      run();
    },
  });
  return [
    entry('undo', 'Undo', ['⌘Z', 'Ctrl+Z'], () => commands.run('undo')),
    entry('redo', 'Redo', ['⌘⇧Z', 'Ctrl+Y'], () => commands.run('redo')),
    entry('cut', 'Cut', ['⌘X', 'Ctrl+X'], () => void commands.cutByMenu(), true),
    entry('copy', 'Copy', ['⌘C', 'Ctrl+C'], () => void commands.copyByMenu()),
    entry('paste', 'Paste', ['⌘V', 'Ctrl+V'], () => void commands.pasteByMenu()),
    entry('duplicate', 'Duplicate', ['⌘D', 'Ctrl+D'], () => commands.run('duplicate')),
    entry('remove', 'Delete', ['⌫', 'Delete'], () => commands.remove()),
    entry('selectAll', 'Select all', ['⌘A', 'Ctrl+A'], () => commands.run('selectAll'), true),
  ];
}
