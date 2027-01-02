/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/menu-item.ts
 * Purpose: The shape of a menu's entries, apart from the component
 *          that draws them, so a module that only says what a menu holds
 *          (`explorer-menu.ts`, `project-menu.ts`) — and its unit test —
 *          need no JSX.
 * Description: One type.
 *
 * Exports:
 * - MenuItem:  One entry: an action, a link, or a submenu
 */

/** One menu entry: chosen with `onSelect`, following `href`, or opening the submenu `items`. */
export interface MenuItem {
  readonly label: string;
  /** What choosing the entry does; the menu closes first. */
  readonly onSelect?: () => void;
  /** A page the entry opens in a new tab, which is told nothing of this one. */
  readonly href?: string;
  /** A submenu, shown beside the entry. */
  readonly items?: readonly MenuItem[];
  /** The keys that do the same, shown beside the entry. */
  readonly keys?: string;
  /** What the entry is for, on a line of its own below the label. */
  readonly hint?: string;
  /** A stable hook for tests and styles, as `data-item`. */
  readonly id?: string;
  /**
   * Shown but not chosen: it keeps its place, and focus can rest on it, so the
   * menu reads the same whether or not it applies now.
   */
  readonly disabled?: boolean;
  /** The entry is a switch: whether it is on. */
  readonly checked?: boolean;
  /** Drawn with a line above it: it starts a group. */
  readonly startsGroup?: boolean;
}
