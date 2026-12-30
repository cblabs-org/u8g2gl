/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/edit-menu.tsx
 * Purpose: The canvas toolbar's Edit button and its menu (ui_spec §8), so every
 *          command has a place to be found as well as a key.
 * Description: The entries are `edit-menu-items.ts`'s, made as the menu opens.
 *              Choosing one gives the canvas the keyboard, so its keys carry on
 *              from there; dismissing the menu gives it back to the button.
 *
 * Exports:
 * - EditMenu:  The component
 */

import { memo, useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { countRender } from '../perf/render-count';
import { ContextMenu } from './context-menu';
import { editMenu } from './edit-menu-items';
import { IS_MAC } from './platform';
import type { MenuItem } from './menu-item';
import { useWorkspace } from './workspace-context';

/**
 * @brief The Edit button. Memoised: the canvas panel re-renders for every
 *        frame it shows.
 *
 * @param onChosen Gives the canvas the keyboard.
 */
export const EditMenu = memo(function EditMenu({ onChosen }: { readonly onChosen: () => void }): React.JSX.Element {
  countRender('EditMenu');
  const { commands } = useWorkspace();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{ readonly x: number; readonly y: number; readonly items: readonly MenuItem[] } | undefined>(undefined);
  const close = useCallback((refocus: boolean): void => {
    setOpen(undefined);
    if (refocus) button.current?.focus();
  }, []);
  const toggle = (): void => {
    const box = button.current?.getBoundingClientRect();
    setOpen(open !== undefined || box === undefined ? undefined : { x: box.left, y: box.bottom + 2, items: editMenu(commands, IS_MAC, onChosen) });
  };
  return (
    <>
      <button ref={button} type="button" className="align-button edit-menu-button" title="Every canvas command, with its keys" aria-haspopup="menu" aria-expanded={open !== undefined} onClick={toggle}>
        Edit
      </button>
      {/* Outside the toolbar, whose buttons' style the entries would take. */}
      {open !== undefined && createPortal(<ContextMenu label="Edit" items={open.items} x={open.x} y={open.y} opener={button} onClose={close} />, document.body)}
    </>
  );
});
