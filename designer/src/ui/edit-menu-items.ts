/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/edit-menu-items.ts
 * Purpose: The entries of every menu that acts on the canvas's elements (ui_spec
 *          §6, §8): the menu bar's Edit and Arrange, and the canvas's right-click
 *          menu. One table names each command, its keys and what it runs, so no
 *          two menus can disagree. Apart from the components, so a test can
 *          check that no command is missing.
 * Description: The entries are made when the menu opens, so each says whether
 *              it applies then; one that does not keeps its place, disabled.
 *              Delete keeps its place without a modifier, and its key is the
 *              platform's own name for it. Edit acts on an XML editor instead
 *              when one had the keyboard last (`text-editing.ts`).
 *
 * Exports:
 * - MenuCommands:  What the entries run
 * - editMenu():    The menu bar's Edit
 * - textMenu():    The same, for an XML editor
 * - arrangeMenu(): The menu bar's Arrange
 * - canvasMenu():  The canvas's right-click menu
 */

import { ALIGN_COMMANDS, alignLabel } from '../editing/align';
import type { AlignCommands } from '../editing/align-commands';
import type { CanvasCommand, CanvasCommands } from '../editing/canvas-commands';
import type { TextCommand, TextEditing } from '../editing/text-editing';
import type { MenuItem } from './menu-item';

/** What the canvas's entries run, and how. */
export interface MenuCommands {
  readonly commands: CanvasCommands;
  readonly align: Pick<AlignCommands, 'offer' | 'run'>;
  /** Whether to name a Mac's keys rather than Windows's and Linux's. */
  readonly mac: boolean;
  /** Called first, to give the canvas the keyboard. */
  readonly onChosen: () => void;
}

/** One command: its label, its keys on a Mac and elsewhere, and what it runs. */
interface Entry {
  readonly label: string;
  readonly keys?: readonly [mac: string, other: string];
  readonly run: (commands: CanvasCommands) => void;
}

/** Every command there is on what the canvas shows. */
const ENTRIES: Readonly<Record<CanvasCommand, Entry>> = {
  undo: { label: 'Undo', keys: ['⌘Z', 'Ctrl+Z'], run: (commands) => commands.run('undo') },
  redo: { label: 'Redo', keys: ['⌘⇧Z', 'Ctrl+Y'], run: (commands) => commands.run('redo') },
  cut: { label: 'Cut', keys: ['⌘X', 'Ctrl+X'], run: (commands) => void commands.cutByMenu() },
  copy: { label: 'Copy', keys: ['⌘C', 'Ctrl+C'], run: (commands) => void commands.copyByMenu() },
  paste: { label: 'Paste', keys: ['⌘V', 'Ctrl+V'], run: (commands) => void commands.pasteByMenu() },
  duplicate: { label: 'Duplicate', keys: ['⌘D', 'Ctrl+D'], run: (commands) => commands.run('duplicate') },
  remove: { label: 'Delete', keys: ['⌫', 'Delete'], run: (commands) => commands.remove() },
  selectAll: { label: 'Select all', keys: ['⌘A', 'Ctrl+A'], run: (commands) => commands.run('selectAll') },
  forward: { label: 'Bring forward', keys: [']', ']'], run: (commands) => commands.run('forward') },
  backward: { label: 'Send backward', keys: ['[', '['], run: (commands) => commands.run('backward') },
  front: { label: 'Bring to front', keys: ['⇧]', 'Shift+]'], run: (commands) => commands.run('front') },
  back: { label: 'Send to back', keys: ['⇧[', 'Shift+['], run: (commands) => commands.run('back') },
  group: { label: 'Group', keys: ['⌘G', 'Ctrl+G'], run: (commands) => commands.run('group') },
  ungroup: { label: 'Ungroup', keys: ['⌘⇧G', 'Ctrl+Shift+G'], run: (commands) => commands.run('ungroup') },
  lock: { label: 'Lock', run: (commands) => commands.lock() },
  unlock: { label: 'Unlock', run: (commands) => commands.unlock() },
};

/** The menu bar's Edit, in its groups. */
const EDIT: readonly (readonly CanvasCommand[])[] = [['undo', 'redo'], ['cut', 'copy', 'paste', 'duplicate', 'remove'], ['selectAll']];

/** The four that change what is drawn over what. */
const ORDER: readonly CanvasCommand[] = ['forward', 'backward', 'front', 'back'];

// entries
// Some commands' entries, as they apply now.
//   ids — the commands
//   on  — what they run
function entries(ids: readonly CanvasCommand[], on: MenuCommands): MenuItem[] {
  return ids.map((id) => {
    const { label, keys, run } = ENTRIES[id];
    return {
      id,
      label,
      ...(keys === undefined ? {} : { keys: keys[on.mac ? 0 : 1] }),
      disabled: !on.commands.can(id),
      onSelect: () => {
        on.onChosen();
        run(on.commands);
      },
    };
  });
}

// grouped
// Groups of entries as one list, each group after the first with a line above it.
function grouped(groups: readonly (readonly MenuItem[])[]): MenuItem[] {
  return groups.flatMap((group, at) => group.map((item, index) => (at > 0 && index === 0 ? { ...item, startsGroup: true } : item)));
}

// alignEntries
// The align and distribute commands, as they apply now.
function alignEntries(on: MenuCommands): { readonly align: MenuItem; readonly distribute: MenuItem[] } {
  const { commands, around } = on.align.offer();
  const items = ALIGN_COMMANDS.map(({ command }): MenuItem => ({
    id: `align-${command}`,
    label: alignLabel(command, around),
    disabled: !commands.includes(command),
    onSelect: () => {
      on.onChosen();
      on.align.run(command);
    },
  }));
  const distributes = (item: MenuItem): boolean => item.id?.startsWith('align-distribute') === true;
  return { align: { id: 'align', label: 'Align', items: items.filter((item) => !distributes(item)) }, distribute: items.filter(distributes) };
}

/** @brief The menu bar's Edit, for the canvas. */
export function editMenu(on: MenuCommands): MenuItem[] {
  return grouped(EDIT.map((ids) => entries(ids, on)));
}

/**
 * @brief The menu bar's Edit, for an XML editor: the same entries in the same
 *        places. Duplicate is the canvas's alone.
 *
 * @param text The editor's commands.
 * @param mac  Whether to name a Mac's keys rather than Windows's and Linux's.
 */
export function textMenu(text: Pick<TextEditing, 'can' | 'run' | 'focus'>, mac: boolean): MenuItem[] {
  const entry = (id: CanvasCommand): MenuItem => {
    const { label, keys } = ENTRIES[id];
    if (id === 'duplicate') return { id, label, disabled: true };
    const command = id as TextCommand;
    return {
      id,
      label,
      ...(keys === undefined ? {} : { keys: keys[mac ? 0 : 1] }),
      disabled: !text.can(command),
      onSelect: () => {
        text.focus();
        void text.run(command);
      },
    };
  };
  return grouped(EDIT.map((ids) => ids.map(entry)));
}

/**
 * @brief The menu bar's Arrange: what is over what, containers, locks and lining up.
 *
 * @param on        What the entries run.
 * @param unlockAll Unlocks everything on the drawn screen; undefined when nothing is locked.
 */
export function arrangeMenu(on: MenuCommands, unlockAll: (() => void) | undefined): MenuItem[] {
  const { align, distribute } = alignEntries(on);
  const all: MenuItem = {
    id: 'unlockAll',
    label: 'Unlock all',
    disabled: unlockAll === undefined,
    onSelect: () => {
      on.onChosen();
      unlockAll?.();
    },
  };
  return grouped([entries(ORDER, on), entries(['group', 'ungroup'], on), [...entries(['lock', 'unlock'], on), all], [align, ...distribute]]);
}

/**
 * @brief The canvas's right-click menu, for the selection or, on empty canvas,
 *        for the screen.
 *
 * @param on    What the entries run.
 * @param empty Whether it opened with nothing under the pointer.
 */
export function canvasMenu(on: MenuCommands, empty: boolean): MenuItem[] {
  if (empty) return entries(['paste', 'selectAll'], on);
  const { align, distribute } = alignEntries(on);
  return grouped([
    entries(['cut', 'copy', 'paste', 'duplicate', 'remove'], on),
    [{ id: 'order', label: 'Order', items: entries(ORDER, on) }, ...entries(['group', 'ungroup'], on)],
    entries(['lock', 'unlock'], on),
    [{ ...align, items: grouped([align.items ?? [], distribute]) }],
  ]);
}
