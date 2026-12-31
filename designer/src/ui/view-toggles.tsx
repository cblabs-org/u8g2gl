/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/view-toggles.tsx
 * Purpose: The canvas toolbar's quick view buttons (ui_spec §4.5, §8):
 *          Outlines, Grid and Rulers, each an icon that stays pressed while it
 *          is on. The View menu has the same switches.
 * Description: Grid is one button for the two grids the View menu keeps apart:
 *              pressed while either is on, it turns both off, or both on. The
 *              settings are the menu's own, so each shows what the other did.
 *
 * Exports:
 * - ViewToggles:  The component
 */

import { memo } from 'react';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** Each button's drawing, on a 16-unit square. */
const ICONS = {
  outlines: <rect x="2.5" y="3.5" width="11" height="9" strokeDasharray="2 1.6" />,
  grid: <path d="M2.5 2.5h11v11h-11zM6.2 2.5v11M9.8 2.5v11M2.5 6.2h11M2.5 9.8h11" />,
  rulers: <path d="M2.5 13.5v-11h11v4h-7v7zM6.5 2.5v2M10 2.5v2M2.5 6.5h2M2.5 10h2" />,
} as const;

/**
 * @brief The Outlines, Grid and Rulers buttons.
 *
 * Memoised, as the align buttons are: the canvas panel re-renders for every
 * frame it shows, and these depend on none of it.
 */
export const ViewToggles = memo(function ViewToggles(): React.JSX.Element {
  const { loop, view } = useWorkspace();
  const outlines = useObservable(loop.outlines);
  const pixelGrid = useObservable(view.pixelGrid);
  const tileGrid = useObservable(view.tileGrid);
  const rulers = useObservable(view.rulers);
  const grid = pixelGrid || tileGrid;
  const setGrids = (on: boolean): void => {
    view.pixelGrid.set(on);
    view.tileGrid.set(on);
  };
  return (
    <span className="view-toggles" role="group" aria-label="Show on the canvas">
      <Toggle icon="outlines" label="Outlines" title="Show every element's box" on={outlines} set={(on) => loop.outlines.set(on)} />
      <Toggle icon="grid" label="Grid" title="Show the tile grid from 3× zoom, and the pixel grid from 4×" on={grid} set={setGrids} />
      <Toggle icon="rulers" label="Rulers" title="Show the rulers" on={rulers} set={(on) => view.rulers.set(on)} />
    </span>
  );
});

/** What one button shows and switches. */
interface ToggleProps {
  readonly icon: keyof typeof ICONS;
  readonly label: string;
  readonly title: string;
  readonly on: boolean;
  readonly set: (on: boolean) => void;
}

// Toggle
// One icon button, pressed while its setting is on.
function Toggle({ icon, label, title, on, set }: ToggleProps): React.JSX.Element {
  return (
    <button type="button" className="view-toggle" aria-label={label} aria-pressed={on} title={title} onClick={() => set(!on)}>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
        {ICONS[icon]}
      </svg>
    </button>
  );
}
