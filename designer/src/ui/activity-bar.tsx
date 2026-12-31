/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/activity-bar.tsx
 * Purpose: The side bar of ui_spec §6, down the left edge: Generate, and the
 *          views the panel beside it can show. Every button has its name under
 *          its icon, because an icon alone is a guess.
 * Description: The shell owns which view is shown and whether its panel is
 *              open, and passes both in; a click on a view reports it, and the
 *              shell decides what that does (`side-bar-state.ts`). Generate is
 *              what the project's place offers (`project-menu.ts`). The menus
 *              are the menu bar's (`menu-bar.tsx`).
 *
 * Exports:
 * - ActivityBar:  The component
 */

import { Icon } from '../icons/icon';
import { countRender } from '../perf/render-count';
import { ACTIVITY_VIEWS, type SidebarView } from './activity-views';
import { GENERATE_HINT, generateButton, PROJECT_MENU } from './project-menu';
import type { SideBarState } from './side-bar-state';
import { useShownOffer } from './use-project-offer';

/** The icon's size in CSS pixels, above its name. */
const ICON_SIZE = 22;

/**
 * @brief The side bar.
 *
 * @param state   The view the panel shows, and whether it is open.
 * @param onPress Called with the view whose button was pressed.
 */
export function ActivityBar({ state, onPress }: {
  readonly state: SideBarState;
  readonly onPress: (view: SidebarView) => void;
}): React.JSX.Element {
  countRender('ActivityBar');
  return (
    <div className="activity-bar">
      <GenerateButton />
      <div className="activity-line" />
      <nav className="activity-group" aria-label="Views">
        {ACTIVITY_VIEWS.map((view) => {
          const open = state.open && state.view === view.id;
          return (
            <button
              key={view.id}
              type="button"
              className={open ? 'activity active' : 'activity'}
              title={view.hint}
              aria-expanded={open}
              data-view={view.id}
              onClick={() => onPress(view.id)}
            >
              <Icon name={view.icon} size={ICON_SIZE} />
              {view.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

// GenerateButton
// The File menu's Generate, one press away, or in the demo the box that says what
// can be done instead; nothing where the host cannot generate. While
// it can't run it is aria-disabled rather than disabled, so that it keeps the
// keyboard's focus through a run and its tooltip can be reached to say why.
function GenerateButton(): React.JSX.Element | null {
  const shown = generateButton(useShownOffer());
  if (shown === undefined) return null;
  const { hint, busy, opensBox, run } = shown;
  return (
    <>
      <button type="button" className="activity generate" title={hint} aria-disabled={run === undefined} aria-busy={busy} aria-haspopup={opensBox ? 'dialog' : undefined} onClick={run}>
        <Icon name={busy ? 'loader-circle' : 'file-code'} size={ICON_SIZE} />
        {PROJECT_MENU.generate}
      </button>
      <span className="visually-hidden" role="status">
        {busy ? GENERATE_HINT.busy : ''}
      </span>
    </>
  );
}
