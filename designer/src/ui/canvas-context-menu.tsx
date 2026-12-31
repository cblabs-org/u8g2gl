/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/canvas-context-menu.tsx
 * Purpose: The canvas's right-click menu (ui_spec §8), where it was asked for.
 * Description: It reads the request for itself, so opening one re-renders
 *              neither the canvas nor its toolbar. The entries are
 *              `edit-menu-items.ts`'s, made as the menu opens. Chosen or
 *              dismissed from the keyboard, the canvas keeps the keyboard.
 *
 * Exports:
 * - CanvasContextMenu:  The component
 */

import { memo, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { countRender } from '../perf/render-count';
import type { MenuRequest } from '../selection/canvas-menu';
import type { Observable } from '../state/observable';
import { ContextMenu } from './context-menu';
import { canvasMenu } from './edit-menu-items';
import { IS_MAC } from './platform';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/**
 * @brief The menu, while one is asked for.
 *
 * @param request  Where, and on what; set to undefined when the menu closes.
 * @param onChosen Gives the canvas the keyboard.
 */
export const CanvasContextMenu = memo(function CanvasContextMenu({ request, onChosen }: {
  readonly request: Observable<MenuRequest | undefined>;
  readonly onChosen: () => void;
}): React.JSX.Element | null {
  countRender('CanvasContextMenu');
  const { commands, align } = useWorkspace();
  const at = useObservable(request);
  const items = useMemo(() => (at === undefined ? [] : canvasMenu({ commands, align, mac: IS_MAC, onChosen }, at.empty)), [at, commands, align, onChosen]);
  const close = useCallback(
    (refocus: boolean): void => {
      request.set(undefined);
      if (refocus) onChosen();
    },
    [request, onChosen],
  );
  if (at === undefined) return null;
  return createPortal(<ContextMenu key={`${at.x},${at.y}`} label="Canvas" items={items} x={at.x} y={at.y} onClose={close} />, document.body);
});
