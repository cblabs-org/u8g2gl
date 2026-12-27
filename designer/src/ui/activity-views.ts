/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/activity-views.ts
 * Purpose: The views the side bar offers (ui_spec §6), as data: each view's
 *          name, the Lucide icon that stands for it, and what it is for. Kept
 *          apart from the component so a unit test can check every icon name
 *          resolves without a bundler, and so a view's name is written once,
 *          for its button and its panel alike.
 * Description: A static, ordered list: the bar's order, top to bottom. A view
 *              is listed once it is built, never before.
 *
 * Exports:
 * - SidebarView:     The views the primary sidebar can show
 * - ActivityView:    One entry of the bar
 * - ACTIVITY_VIEWS:  Every entry, in the bar's order
 * - VIEW_NAME:       Each view's name, which its button and its panel show
 */

/** The views the primary sidebar can show. */
export type SidebarView = 'explorer' | 'palette' | 'samples' | 'fonts';

/** One entry of the side bar. */
export interface ActivityView {
  readonly id: SidebarView;
  /** The name under the icon, the button's accessible name, and the panel's title. */
  readonly label: string;
  /** A Lucide name, drawn by `<Icon>`. */
  readonly icon: string;
  /** The button's tooltip: what the view is for. */
  readonly hint: string;
}

/** Each view's name, which its button and its panel show. */
export const VIEW_NAME: Readonly<Record<SidebarView, string>> = {
  explorer: 'Project',
  palette: 'Add',
  samples: 'Data',
  fonts: 'Fonts',
};

/** The views ui_spec §6 lists, in the bar's order. */
export const ACTIVITY_VIEWS: readonly ActivityView[] = [
  { id: 'explorer', label: VIEW_NAME.explorer, icon: 'folder-tree', hint: 'The project’s screens, widgets and files' },
  { id: 'palette', label: VIEW_NAME.palette, icon: 'square-plus', hint: 'Elements to drag onto the canvas' },
  { id: 'samples', label: VIEW_NAME.samples, icon: 'table', hint: 'Sample values for the canvas to draw with' },
  { id: 'fonts', label: VIEW_NAME.fonts, icon: 'type', hint: 'The project’s fonts, and every font U8g2 has' },
];
