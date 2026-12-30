/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/design-locked-badge.tsx
 * Purpose: The canvas toolbar's `N locked · Unlock all` badge (ui_spec §8). A
 *          locked element ignores the canvas on purpose, which looks like a
 *          fault to anyone who has forgotten the lock, so while there is one the
 *          toolbar says so and offers the way back.
 * Description: Shown while the drawn screen has an element the author locked
 *              (`design-locked.ts`); N counts the rows locked, not what is
 *              nested under them. It reads the drawn screen's file and that
 *              file's locks only, so neither a frame, a keystroke nor a drag
 *              re-renders it.
 *
 * Exports:
 * - DesignLockedBadge:  The component
 */

import { memo, useSyncExternalStore } from 'react';
import { countRender } from '../perf/render-count';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief The badge, or nothing while the drawn screen has no lock. */
export const DesignLockedBadge = memo(function DesignLockedBadge(): React.JSX.Element | null {
  countRender('DesignLockedBadge');
  const workspace = useWorkspace();
  const file = useObservable(workspace.canvasFile);
  const locked = workspace.designLocked;
  const count = useSyncExternalStore(
    (onChange) => locked.marked.subscribe(onChange),
    () => (file === undefined ? 0 : locked.namesIn(file).size),
  );
  if (file === undefined || count === 0) return null;
  return (
    <span className="design-locked-badge" role="status" title="Locked elements: the canvas passes over them and does not change them">
      {count} locked ·{' '}
      <button type="button" onClick={() => locked.unmarkAll(file)}>
        Unlock all
      </button>
    </span>
  );
});
