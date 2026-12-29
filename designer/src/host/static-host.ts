/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/host/static-host.ts
 * Purpose: The host a static build of the designer runs on: plain files on a
 *          web server, with no design server behind them (hosting_design §3).
 *          It has the framework editor Wasm and every built-in font, both as
 *          files beside the page, and nothing that needs the author's own
 *          machine: no project Wasm build, no Run, no toolchain, no Open or
 *          Reveal. The UI hides those, and hands a project that needs one
 *          off to the local designer (§4).
 * Description: Built-in fonts are fetched from `fonts/builtin/<name>.bin`,
 *              which the static build writes from the same `u8g2_fonts.c` the
 *              design server reads (`designer/scripts/static-assets.ts`), so
 *              the canvas draws the bytes the device draws. The name is
 *              checked before any request, as the server checks it, so a
 *              request can only ever name a file of that directory.
 *
 *              Sample-set removal is the one service it keeps. A project in
 *              the author's folder deletes its own, and hands this the way. A
 *              project in memory needs no server to delete from: it checks the version, as the server's conditional
 *              removal does, then removes the file through the in-memory file
 *              system's external-change path, which emits the `removed` event
 *              the server's watcher would.
 *
 * Exports:
 * - STATIC_FONT_DIR:    Where the built-in fonts are, relative to the page
 * - staticFontPath():   One built-in font's file, relative to the page
 * - StaticHost:         The host
 */

import type { InMemoryProjectFileSystem } from '@u8g2gl/core/project-fs/in-memory-project-file-system.js';
import { HOSTED_BUILD, type DesignerBuild } from './build-facts';
import {
  BUNDLED_FRAMEWORK_WASM,
  capabilitiesOf,
  type BuiltinFontAnswer,
  type DesignerHost,
  type HostCapabilities,
  type SampleSetRemover,
  type UsageRecorder,
  type WasmLocation,
} from './designer-host';

/** Where the static build writes the built-in fonts, relative to the page. */
export const STATIC_FONT_DIR = './fonts/builtin';

/** A U8G2 built-in font's name, as `<builtin name>` spells it: checked before any request. */
const BUILTIN_FONT_NAME = /^u8g2_font_\w+$/;

/** @brief One built-in font's file, relative to the page: `fonts/builtin/<name>.bin`. */
export function staticFontPath(name: string): string {
  return `${STATIC_FONT_DIR}/${name}.bin`;
}

/** A static site as the designer's host: fonts and the framework Wasm as files, nothing else. */
export class StaticHost implements DesignerHost {
  readonly capabilities: HostCapabilities;
  readonly build: DesignerBuild = HOSTED_BUILD;
  readonly frameworkWasm: WasmLocation = BUNDLED_FRAMEWORK_WASM;
  readonly builds = undefined;
  readonly generator = undefined;
  readonly testRunReports = undefined;
  readonly toolchain = undefined;
  readonly files = undefined;
  readonly connection = undefined;
  readonly usage: UsageRecorder | undefined;
  readonly removeSampleSet: SampleSetRemover;

  /**
   * @param fs    The in-memory project the static designer edits, or, for
   *              any other, how its sample sets are deleted.
   * @param usage Where usage events go: only the hosted demo has one (`usage-events.ts`).
   */
  constructor(fs: InMemoryProjectFileSystem | SampleSetRemover, usage?: UsageRecorder) {
    this.usage = usage;
    this.removeSampleSet = typeof fs === 'function' ? fs : removeFromMemory(fs);
    this.capabilities = capabilitiesOf(this);
  }

  /** {@inheritDoc DesignerHost.builtinFont} */
  async builtinFont(name: string): Promise<BuiltinFontAnswer> {
    if (!BUILTIN_FONT_NAME.test(name)) return { ok: false, kind: 'refused', reason: 'name must be a U8G2 font name, u8g2_font_…' };
    try {
      const response = await fetch(staticFontPath(name));
      if (response.status === 404) return { ok: false, kind: 'refused', reason: `U8G2 has no built-in font '${name}'` };
      if (!response.ok) return { ok: false, kind: 'refused', reason: `answered ${response.status}` };
      return { ok: true, bytes: new Uint8Array(await response.arrayBuffer()) };
    } catch (error) {
      return { ok: false, kind: 'unreachable', reason: error instanceof Error ? error.message : String(error) };
    }
  }
}

// removeFromMemory
// Deletes a file of an in-memory project at the version last read.
//   fs — the project
function removeFromMemory(fs: InMemoryProjectFileSystem): SampleSetRemover {
  return async (path, version) => {
    const current = await fs.readBytes(path);
    if (!current.ok) return { ok: false, message: current.message };
    if (current.version !== version) return { ok: false, message: `${path} changed since it was read` };
    fs.simulateExternalRemove(path);
    return { ok: true };
  };
}
