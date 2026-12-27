/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/use-cpp-widgets.ts
 * Purpose: `hasCppWidgets()` for a component, which must change what it says
 *          about the toolchain when the first C++ widget arrives.
 * Description: The answer alone is watched, so the component re-renders when it
 *              changes and not with every frame.
 *
 * Exports:
 * - useCppWidgets():  Whether there is any, watched
 */

import { useSyncExternalStore } from 'react';
import { hasCppWidgets } from './cpp-widgets';
import { useWorkspace } from './workspace-context';

/** @brief Whether the project has anything only a project build can draw; re-renders when that changes. */
export function useCppWidgets(): boolean {
  const workspace = useWorkspace();
  return useSyncExternalStore(
    (onChange) => {
      const offFiles = workspace.documents.files.subscribe(onChange);
      const offFrame = workspace.loop.frameState.subscribe(onChange);
      return () => {
        offFiles();
        offFrame();
      };
    },
    () => hasCppWidgets(workspace),
  );
}
