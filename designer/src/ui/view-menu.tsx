/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/view-menu.tsx
 * Purpose: The canvas toolbar's zoom: the dropdown, and the View button with
 *          its menu (ui_spec §8), so everything the keys do has a place to be
 *          found.
 * Description: Each reads the zoom for itself, so a zoom re-renders neither the
 *              canvas panel nor the rest of its toolbar. The menu's entries are
 *              `view-menu-items.ts`'s, made as it opens.
 *
 * Exports:
 * - ZoomSelect:  The Zoom dropdown
 * - ViewMenu:    The View button and its menu
 */

import { memo, useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FIT, ZOOMS } from '../canvas/canvas-zoom';
import { framePng } from '../canvas/frame-png';
import { countRender } from '../perf/render-count';
import { ContextMenu } from './context-menu';
import type { MenuItem } from './menu-item';
import { IS_MAC } from './platform';
import { saveDownload } from './save-download';
import { useObservable } from './use-observable';
import { viewMenu, viewNote } from './view-menu-items';
import { useWorkspace } from './workspace-context';

/** @brief The Zoom dropdown: fit, or a whole factor. */
export const ZoomSelect = memo(function ZoomSelect(): React.JSX.Element {
  countRender('ZoomSelect');
  const { view } = useWorkspace();
  const zoom = useObservable(view.zoom);
  return (
    <label>
      Zoom{' '}
      <select aria-label="Zoom" value={zoom} onChange={(event) => view.zoom.set(Number(event.target.value))}>
        {ZOOMS.map((z) => (
          <option key={z} value={z}>
            {z === FIT ? 'fit' : `${z}×`}
          </option>
        ))}
      </select>
    </label>
  );
});

/**
 * @brief The View button. Memoised: the canvas panel re-renders for every
 *        frame it shows.
 *
 * @param onChosen Gives the canvas the keyboard.
 */
export const ViewMenu = memo(function ViewMenu({ onChosen }: { readonly onChosen: () => void }): React.JSX.Element {
  countRender('ViewMenu');
  const { view, loop } = useWorkspace();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{ readonly x: number; readonly y: number; readonly items: readonly MenuItem[] } | undefined>(undefined);
  const close = useCallback((refocus: boolean): void => {
    setOpen(undefined);
    if (refocus) button.current?.focus();
  }, []);
  const toggle = (): void => {
    const shown = loop.frameState.get();
    const picture = {
      size: shown.stale ? undefined : shown.display,
      hiding: loop.hiding,
      save: (scale: number): void => {
        const frame = loop.picture();
        if (frame !== undefined) void framePng(frame, scale).then((bytes) => saveDownload(`${frame.name}.png`, bytes, 'image/png'));
      },
    };
    const box = button.current?.getBoundingClientRect();
    setOpen(open !== undefined || box === undefined ? undefined : { x: box.left, y: box.bottom + 2, items: viewMenu(view, picture, onChosen) });
  };
  return (
    <>
      <button ref={button} type="button" className="align-button view-menu-button" title="How the canvas is shown" aria-haspopup="menu" aria-expanded={open !== undefined} onClick={toggle}>
        View
      </button>
      {/* Outside the toolbar, whose buttons' style the entries would take. */}
      {open !== undefined && createPortal(<ContextMenu label="View" items={open.items} note={viewNote(IS_MAC)} x={open.x} y={open.y} opener={button} onClose={close} />, document.body)}
    </>
  );
});
