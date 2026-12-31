/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/menu-bar.tsx
 * Purpose: The menu bar across the top of the window (ui_spec §6): File, Edit,
 *          View, Arrange and Help. Every command has one familiar place, so
 *          nothing depends on finding a small button or knowing a key.
 * Description: It behaves as a desktop's does. A click opens a menu and, with
 *              one open, pointing at another name switches to it; ← and → do
 *              the same from the keyboard, and F10 puts the keyboard on the
 *              bar. What each menu holds is made as it is shown, from the
 *              modules that hold the entries, so each entry says whether it
 *              applies then.
 *
 *              File, View and Arrange act on the project and the canvas. Edit
 *              acts on the canvas or on an XML editor, whichever had the
 *              keyboard last (`Workspace.textEditing`), and says so when it is
 *              the XML. A canvas command gives the canvas the keyboard. After
 *              any other the keyboard goes back to where it was before the
 *              bar, so choosing Save all while typing does not end the typing.
 *
 * Exports:
 * - MenuBar:  The component
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { framePng } from '../canvas/frame-png';
import { buildFacts, documentsRef } from '../host/build-facts';
import { countRender } from '../perf/render-count';
import type { Workspace } from '../workspace';
import { AboutBox } from './about-box';
import { ACTIVITY_VIEWS, type SidebarView } from './activity-views';
import { ContextMenu } from './context-menu';
import { arrangeMenu, editMenu, textMenu, type MenuCommands } from './edit-menu-items';
import { FEEDBACK_NOTE } from './feedback-menu';
import { helpMenu } from './help-menu';
import type { MenuItem } from './menu-item';
import { IS_MAC } from './platform';
import { projectMenu } from './project-menu';
import { saveDownload } from './save-download';
import type { SideBarState } from './side-bar-state';
import { useShownOffer } from './use-project-offer';
import { pictureEntry, viewMenu, viewNote, type PictureSaver } from './view-menu-items';
import { useWorkspace } from './workspace-context';

/** The menus, left to right. */
const MENUS = ['File', 'Edit', 'View', 'Arrange', 'Help'] as const;
type MenuName = (typeof MENUS)[number];

/** What a menu holds while it is open. */
interface MenuContents {
  readonly items: readonly MenuItem[];
  readonly note?: string;
}

// pictureOf
// How a picture of the screen the canvas shows is saved.
function pictureOf({ loop }: Workspace): PictureSaver {
  const shown = loop.frameState.get();
  return {
    size: shown.stale ? undefined : shown.display,
    hiding: loop.hiding,
    save: (scale) => {
      const frame = loop.picture();
      if (frame !== undefined) void framePng(frame, scale).then((bytes) => saveDownload(`${frame.name}.png`, bytes, 'image/png'));
    },
  };
}

/**
 * @brief The menu bar.
 *
 * @param sideBar       The side panel shown, which View ticks.
 * @param onPressPanel  Called with the panel chosen in View.
 * @param onResetLayout Called for View's Reset layout.
 */
export function MenuBar({ sideBar, onPressPanel, onResetLayout }: {
  readonly sideBar: SideBarState;
  readonly onPressPanel: (view: SidebarView) => void;
  readonly onResetLayout: () => void;
}): React.JSX.Element {
  countRender('MenuBar');
  const workspace = useWorkspace();
  const offer = useShownOffer();
  const facts = buildFacts(workspace.host.build, navigator.userAgent);
  const bar = useRef<HTMLDivElement>(null);
  const names = useRef(new Map<MenuName, HTMLButtonElement>());
  // Where the keyboard was before it came to the bar or its menus.
  const before = useRef<HTMLElement | undefined>(undefined);
  const [open, setOpen] = useState<MenuName | undefined>(undefined);
  // The one name Tab stops at, as a menu bar has.
  const [stop, setStop] = useState<MenuName>('File');
  const [about, setAbout] = useState(false);
  const closeAbout = useCallback(() => setAbout(false), []);

  // goBack
  // Gives the keyboard back to what had it before the bar; false when nothing did.
  const goBack = useCallback((): boolean => {
    const target = before.current;
    if (target === undefined || !target.isConnected) return false;
    target.focus({ preventScroll: true });
    return true;
  }, []);

  // --- F10 puts the keyboard on the bar, and takes it back ---
  // Not from under a box that keeps the keyboard, whose Escape comes first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'F10' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      if (document.querySelector('[aria-modal="true"]') !== null) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(undefined);
      if (bar.current?.parentElement?.contains(document.activeElement) !== true) names.current.get('File')?.focus();
      else if (!goBack()) (document.activeElement as HTMLElement).blur();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [goBack]);

  const close = useCallback(
    (refocus: boolean): void => {
      setOpen(undefined);
      if (refocus && open !== undefined) names.current.get(open)?.focus();
    },
    [open],
  );

  // onChosen
  // An entry was chosen: the keyboard goes back first, and the entry may then
  // put it somewhere of its own.
  const onChosen = (): void => {
    if (!goBack()) close(true);
    else setOpen(undefined);
  };

  // beside
  // The menu next to one, round both ends.
  const beside = (name: MenuName, by: number): MenuName => MENUS[(MENUS.indexOf(name) + by + MENUS.length) % MENUS.length] ?? name;

  // onKeyDown
  // The keys of the names themselves; an open menu handles its own.
  const onKeyDown = (event: React.KeyboardEvent, name: MenuName): void => {
    const go = (to: MenuName): void => names.current.get(to)?.focus();
    if (event.key === 'ArrowRight') go(beside(name, 1));
    else if (event.key === 'ArrowLeft') go(beside(name, -1));
    else if (event.key === 'Home') go(MENUS[0]);
    else if (event.key === 'End') go('Help');
    else if (event.key === 'ArrowDown') setOpen(name);
    else if (event.key !== 'Escape' || !goBack()) return;
    event.preventDefault();
  };

  // contents
  // What a menu holds now.
  const contents = (name: MenuName): MenuContents => {
    const { commands, align, designHidden, designLocked, textEditing, loop, view } = workspace;
    const toCanvas = (): void => workspace.canvasElement.get()?.focus({ preventScroll: true });
    const on: MenuCommands = { commands, align, mac: IS_MAC, onChosen: toCanvas };
    const file = workspace.canvasFile.get();
    switch (name) {
      case 'File':
        return { items: [...projectMenu(offer), pictureEntry(pictureOf(workspace), toCanvas)] };
      case 'Edit': {
        const text = textEditing.get();
        if (text?.shown() !== true) return { items: editMenu(on) };
        return { items: textMenu(text, IS_MAC), note: `Acts on the XML of ${text.file.slice(text.file.lastIndexOf('/') + 1)}` };
      }
      case 'View':
        return {
          items: viewMenu(
            view,
            {
              outlines: loop.outlines,
              showHidden: file !== undefined && designHidden.namesIn(file).size > 0 ? () => designHidden.showAll(file) : undefined,
              panels: ACTIVITY_VIEWS.map(({ id, label }) => ({ id, label, open: sideBar.open && sideBar.view === id, press: () => onPressPanel(id) })),
              resetLayout: onResetLayout,
            },
            toCanvas,
          ),
          note: viewNote(IS_MAC),
        };
      case 'Arrange':
        return { items: arrangeMenu(on, file !== undefined && designLocked.namesIn(file).size > 0 ? () => designLocked.unmarkAll(file) : undefined) };
      case 'Help':
        return { items: helpMenu(facts, documentsRef(workspace.host.build), () => setAbout(true)), note: FEEDBACK_NOTE };
    }
  };

  const box = open === undefined ? undefined : names.current.get(open)?.getBoundingClientRect();
  const shown = open === undefined ? undefined : contents(open);
  return (
    <div
      className="menu-bar"
      onFocus={(event) => {
        const from = event.relatedTarget;
        if (!event.currentTarget.contains(from)) before.current = from instanceof HTMLElement ? from : undefined;
      }}
    >
      <div ref={bar} role="menubar" aria-label="Main menu" className="menu-bar-names">
        {MENUS.map((name) => (
          <button
            key={name}
            ref={(element) => {
              if (element === null) names.current.delete(name);
              else names.current.set(name, element);
            }}
            type="button"
            role="menuitem"
            className="menu-bar-name"
            aria-haspopup="menu"
            aria-expanded={open === name}
            tabIndex={stop === name ? 0 : -1}
            onFocus={() => setStop(name)}
            onClick={() => setOpen(open === name ? undefined : name)}
            // A finger's press comes with an enter of its own, which would open what the press then closes.
            onPointerEnter={(event) => event.pointerType === 'mouse' && open !== undefined && setOpen(name)}
            onKeyDown={(event) => onKeyDown(event, name)}
          >
            {name}
          </button>
        ))}
      </div>
      {open !== undefined && box !== undefined && shown !== undefined && (
        <ContextMenu
          key={open}
          label={open}
          items={shown.items}
          {...(shown.note === undefined ? {} : { note: shown.note })}
          x={box.left}
          y={box.bottom + 1}
          opener={bar}
          onClose={close}
          onChosen={onChosen}
          onSide={(by) => setOpen(beside(open, by))}
        />
      )}
      {/* Outside the menu, which goes as soon as an entry is chosen. */}
      {about && <AboutBox facts={facts} onClose={closeAbout} />}
    </div>
  );
}
