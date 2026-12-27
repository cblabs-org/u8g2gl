/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/cpp-widgets.ts
 * Purpose: Whether anything in the project is drawn by the author's own C++,
 *          which only a project build can draw. Where nothing is, a missing
 *          toolchain costs the canvas nothing, and the designer says so
 *          instead of warning (ui_spec §6, *The toolchain*).
 * Description: C++ source in a widget's folder, or a placeholder on the canvas:
 *              a widget whose class is missing is still one a build must draw.
 *
 * Exports:
 * - hasCppWidgets():  Whether there is any now
 */

import type { Workspace } from '../workspace';
import { projectNeedsLocalBuild } from './hand-off';

/** @brief Whether the project has anything only a project build can draw. */
export function hasCppWidgets(workspace: Pick<Workspace, 'documents' | 'loop'>): boolean {
  return projectNeedsLocalBuild(workspace.documents.files.get()) || workspace.loop.frameState.get().placeholders.length > 0;
}
