/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/add-view-command.ts
 * Purpose: "Add `<view>`" as Problems and the canvas run it (ui_spec §7.1):
 *          it must work on a screen nobody has opened yet, which is the usual
 *          case on a first load. A document's model is Monaco's, and Monaco
 *          loads only with the first editor tab, so before this a click on a
 *          fresh load found no model and silently wrote nothing.
 * Description: Waits for Monaco, opens the screen in its editor tab (so the
 *              author sees the change, and the model exists), then writes
 *              `addViewEdits()` through the canvas's edit path as one undo
 *              stop of that screen. A click that changes nothing (the screen
 *              has its `<view>` by then) says so in Output.
 *
 * Exports:
 * - runAddView():  Add an empty `<view>` to a screen, opening it as needed
 */

import { loadMonaco } from '../monaco/monaco';
import type { Workspace } from '../workspace';
import { addViewEdits } from './add-view';
import { CanvasEditor } from './canvas-editor';

/**
 * @brief Adds an empty `<view>` to a screen as one undo stop, loading Monaco
 *        and opening the screen's tab first if they are not already.
 *
 * @param workspace The session.
 * @param file      The screen's project path.
 * @return Whether the screen's text changed; a click that changed nothing is
 *         logged in Output.
 */
export async function runAddView(workspace: Workspace, file: string): Promise<boolean> {
  await loadMonaco();
  workspace.openFile({ path: file });
  const changed = new CanvasEditor((path) => workspace.documents.open(path)).apply(file, (text) => addViewEdits(text, file));
  if (!changed) workspace.log(`Add <view>: ${file} was not changed (it has a <view>, or could not be read)`);
  return changed;
}
