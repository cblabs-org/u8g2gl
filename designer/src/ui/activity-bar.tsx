/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/activity-bar.tsx
 * Purpose: The side bar of ui_spec §6, down the left edge: the project's menu,
 *          Generate, the views the panel beside it can show, Feedback and
 *          Help. Every button has its name under its icon, because an icon
 *          alone is a guess.
 * Description: The shell owns which view is shown and whether its panel is
 *              open, and passes both in; a click on a view reports it, and the
 *              shell decides what that does (`side-bar-state.ts`). The
 *              menus open to the right of their buttons. The project menu's
 *              contents, and Generate, come from the bar above the shell, which publishes
 *              what it offers (`project-menu.ts`); where there is no such bar,
 *              in the local designer, Save all and Generate are what work.
 *              Reset layout is about the window, so the shell passes it in.
 *
 * Exports:
 * - ActivityBar:  The component
 */

import { useCallback, useContext, useRef, useState } from 'react';
import { Icon } from '../icons/icon';
import { buildFacts } from '../host/build-facts';
import { countRender } from '../perf/render-count';
import { Observable } from '../state/observable';
import { AboutBox } from './about-box';
import { ACTIVITY_VIEWS, type SidebarView } from './activity-views';
import { ContextMenu } from './context-menu';
import { FEEDBACK_NOTE, feedbackMenu } from './feedback-menu';
import { helpMenu } from './help-menu';
import type { MenuItem } from './menu-item';
import { GENERATE_HINT, generateButton, PROJECT_MENU, projectMenu, ProjectOfferContext, type ProjectOffer } from './project-menu';
import type { SideBarState } from './side-bar-state';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** The icon's size in CSS pixels, above its name. */
const ICON_SIZE = 22;

/** Stands in for a Generate that is never running, where the host has none. */
const NEVER_BUSY = new Observable(false);

/** Stands in for a bar's offer where there is no bar. */
const NO_OFFER = new Observable<ProjectOffer | undefined>(undefined);

/**
 * @brief The side bar.
 *
 * @param state   The view the panel shows, and whether it is open.
 * @param onPress Called with the view whose button was pressed.
 * @param onResetLayout Called for the menu's Reset layout.
 */
export function ActivityBar({ state, onPress, onResetLayout }: {
  readonly state: SideBarState;
  readonly onPress: (view: SidebarView) => void;
  readonly onResetLayout: () => void;
}): React.JSX.Element {
  countRender('ActivityBar');
  return (
    <div className="activity-bar">
      <ProjectMenuButton onResetLayout={onResetLayout} />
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
      {/* What is about the author and the designer, not the project, stands apart at the foot; an account belongs here too. */}
      <div className="activity-foot">
        <FootButtons />
      </div>
    </div>
  );
}

// FootButtons
// Feedback and Help, and the box Help's About opens. The box is here, outside
// the menu, because the menu goes as soon as an entry is chosen.
function FootButtons(): React.JSX.Element {
  const facts = buildFacts(useWorkspace().host.build, navigator.userAgent);
  const [about, setAbout] = useState(false);
  const closeAbout = useCallback(() => setAbout(false), []);
  return (
    <>
      <MenuButton name="Feedback" icon="message-square" hint="Report a bug or suggest a feature" menu="Feedback" items={feedbackMenu(facts)} note={FEEDBACK_NOTE} />
      <MenuButton name="Help" icon="circle-question-mark" hint="The manual, and which version this is" menu="Help" items={helpMenu(() => setAbout(true))} />
      {about && <AboutBox facts={facts} onClose={closeAbout} />}
    </>
  );
}

// useOffer
// What the project's place offers: what the bar above the shell published, or,
// where there is no such bar, the local designer's own. Read by the two
// components that show it, so an edit that makes a file unsaved re-renders
// them and not the bar.
function useOffer(): ProjectOffer {
  const workspace = useWorkspace();
  const offer = useObservable(useContext(ProjectOfferContext) ?? NO_OFFER);
  const unsaved = useObservable(workspace.documents.dirty).size > 0;
  const { generate } = workspace;
  const busy = useObservable(generate?.busy ?? NEVER_BUSY);
  return (
    offer ?? {
      place: 'local',
      unsaved,
      saveAll: () => void workspace.saveAll(),
      generate: generate && (busy ? { state: 'busy' } : { state: 'ready', run: () => void generate.run() }),
    }
  );
}

// ProjectMenuButton
// The project menu, for what the project's place offers.
//   onResetLayout — puts the panels back
function ProjectMenuButton({ onResetLayout }: { readonly onResetLayout: () => void }): React.JSX.Element {
  return <MenuButton name="Menu" icon="menu" hint="Open, save and export the project" menu={PROJECT_MENU.name} items={projectMenu(useOffer(), onResetLayout)} />;
}

// GenerateButton
// The menu's Generate, one press away, or in the demo the box that says what
// can be done instead; nothing where the host cannot generate. While
// it can't run it is aria-disabled rather than disabled, so that it keeps the
// keyboard's focus through a run and its tooltip can be reached to say why.
function GenerateButton(): React.JSX.Element | null {
  const shown = generateButton(useOffer());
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

// MenuButton
// A button of the bar that opens a menu beside it; pressing it again closes it.
//   name  — the name under the icon
//   icon  — its Lucide name
//   hint  — its tooltip
//   menu  — the menu's own accessible name
//   items — what the menu holds
//   note  — said under them, if anything
function MenuButton(props: {
  readonly name: string;
  readonly icon: string;
  readonly hint: string;
  readonly menu: string;
  readonly items: readonly MenuItem[];
  readonly note?: string;
}): React.JSX.Element {
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ readonly x: number; readonly y: number } | undefined>(undefined);
  const close = useCallback((refocus: boolean): void => {
    setAt(undefined);
    if (refocus) button.current?.focus();
  }, []);

  const toggle = (): void => {
    const box = button.current?.getBoundingClientRect();
    setAt(at !== undefined || box === undefined ? undefined : { x: box.right + 2, y: box.top + 2 });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={at !== undefined ? 'activity menu-open' : 'activity'}
        title={props.hint}
        aria-haspopup="menu"
        aria-expanded={at !== undefined}
        onClick={toggle}
      >
        <Icon name={props.icon} size={ICON_SIZE} />
        {props.name}
      </button>
      {at !== undefined && <ContextMenu label={props.menu} items={props.items} note={props.note} x={at.x} y={at.y} opener={button} onClose={close} />}
    </>
  );
}
