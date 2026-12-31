/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/zoom-select.tsx
 * Purpose: The canvas toolbar's Zoom dropdown (ui_spec §8).
 * Description: It reads the zoom for itself, so a zoom re-renders neither the
 *              canvas panel nor the rest of its toolbar.
 *
 * Exports:
 * - ZoomSelect:  The component
 */

import { memo } from 'react';
import { FIT, ZOOMS } from '../canvas/canvas-zoom';
import { countRender } from '../perf/render-count';
import { useObservable } from './use-observable';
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
