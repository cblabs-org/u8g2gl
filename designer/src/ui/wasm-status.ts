/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/wasm-status.ts
 * Purpose: What the status bar says about the editor Wasm (ui_spec §6): what
 *          draws the canvas, and, where that is less than the project needs,
 *          why and what to do.
 * Description: A pure function from the controller's state to text.
 *
 * Exports:
 * - describeWasm():  The indicator's text for a state
 */

import { NO_PROJECT_BUILD_CODE, type WasmStatus } from '../wasm/editor-wasm-controller';

/**
 * @brief The indicator's text: a glyph, the state, and the hash or reason.
 *
 * @param status       The controller's state.
 * @param placeholders How many elements the canvas shows as placeholders.
 * @param offered      Whether "Install toolchain…" is shown beside it, in
 *                     which case the text need not name the CLI command.
 * @param cppWidgets   Whether anything is drawn by the author's own C++; with
 *                     nothing, a missing toolchain is not worth a mention.
 */
export function describeWasm(status: WasmStatus, placeholders: number, offered = false, cppWidgets = true): string {
  const shown = placeholders > 0 ? ` · ${placeholders} placeholder${placeholders === 1 ? '' : 's'}` : '';
  switch (status.kind) {
    case 'loading':
      return '◌ editor Wasm: loading';
    case 'building':
      return `◐ editor Wasm: building the project renderer${shown}`;
    case 'current':
      return `● editor Wasm: current ${status.hash.slice(0, 8)}${shown}`;
    case 'stale':
      return `◐ editor Wasm: stale ${status.hash.slice(0, 8)}, rebuilding${shown}`;
    case 'none':
      if (!cppWidgets) return '● editor Wasm: built-in renderer, all this project needs';
      if (status.code === NO_PROJECT_BUILD_CODE) return `○ editor Wasm: built-in renderer, C++ widgets are placeholders${shown}`;
      return offered
        ? '○ editor Wasm: no toolchain, project widgets are placeholders'
        : `○ editor Wasm: no toolchain, project widgets are placeholders. Run 'u8g2gl toolchain install'`;
    case 'waiting':
      return `○ editor Wasm: waiting for a display${shown}`;
    case 'failed':
      return `✕ editor Wasm: build failed${status.hash !== undefined ? `, showing ${status.hash.slice(0, 8)}` : ''}${shown}`;
  }
}
