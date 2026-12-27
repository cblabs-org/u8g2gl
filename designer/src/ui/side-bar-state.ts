/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/side-bar-state.ts
 * Purpose: Which view the side bar shows and whether its panel is open
 *          (ui_spec §6), remembered in this browser, so an author who closed
 *          the panel to give the canvas its room finds it closed next time.
 * Description: One localStorage entry for every project: it is about the
 *              window, not a project. Storage that is missing, refuses, or
 *              holds something this release did not write opens the Project
 *              view, as a first visit does.
 *
 * Exports:
 * - SIDE_BAR_KEY:     The storage key
 * - SideBarState:     The view, and whether its panel is open
 * - pressView():      What pressing a view's button does
 * - readSideBar():    The remembered state
 * - writeSideBar():   Remember a state
 */

import { browserStorage, type SettingStorage } from '../state/setting-storage';
import { VIEW_NAME, type SidebarView } from './activity-views';

/** The storage key. */
export const SIDE_BAR_KEY = 'u8g2gl.side-bar';

/** The view the side bar shows, and whether its panel is open. */
export interface SideBarState {
  readonly view: SidebarView;
  readonly open: boolean;
}

/** What a first visit shows. */
const FIRST_VISIT: SideBarState = { view: 'explorer', open: true };

/**
 * @brief What pressing a view's button does: the open view's closes the panel,
 *        any other opens its own.
 *
 * @param state The side bar now.
 * @param view  The view whose button was pressed.
 */
export function pressView(state: SideBarState, view: SidebarView): SideBarState {
  return { view, open: !(state.open && state.view === view) };
}

/**
 * @brief The remembered state, or a first visit's.
 * @param storage Where it is kept; the browser's `localStorage` by default.
 */
export function readSideBar(storage: SettingStorage = browserStorage()): SideBarState {
  try {
    const kept: unknown = JSON.parse(storage?.getItem(SIDE_BAR_KEY) ?? 'null');
    if (typeof kept !== 'object' || kept === null) return FIRST_VISIT;
    const { view, open } = kept as { readonly view?: unknown; readonly open?: unknown };
    if (typeof view !== 'string' || !Object.hasOwn(VIEW_NAME, view) || typeof open !== 'boolean') return FIRST_VISIT;
    return { view: view as SidebarView, open };
  } catch {
    return FIRST_VISIT;
  }
}

/**
 * @brief Remembers a state; storage that refuses it only loses the memory.
 * @param state   The state.
 * @param storage Where it is kept; the browser's `localStorage` by default.
 */
export function writeSideBar(state: SideBarState, storage: SettingStorage = browserStorage()): void {
  try {
    storage?.setItem(SIDE_BAR_KEY, JSON.stringify(state));
  } catch {
    // Not remembered: the choice lasts the page.
  }
}
