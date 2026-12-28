/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/first-visit.ts
 * Purpose: Keeps what every visitor to the static designer loads in one chunk.
 *          The pages loaded on demand share modules with it, and left alone
 *          the bundler splits it round each set of modules they share. The
 *          pieces compress worse apart: two small pages (H-1 B4) added 10 KB
 *          to the first visit, whose size is limited
 *          (e2e/static/bundle-size.static.ts), though nobody had opened them.
 * Description: A plugin that follows the entry's static imports once the
 *              module graph is complete, and the chunk group made of them. A
 *              module only imported on demand is not in it, so it stays in a
 *              chunk of its own.
 *
 * Exports:
 * - FirstVisit:   The plugin and the group, which go together
 * - firstVisit(): Both, for one build
 */

import type { Plugin } from 'vite';

/** The plugin and the group, which go together. */
export interface FirstVisit {
  readonly plugin: Plugin;
  /** For `build.rolldownOptions.output.codeSplitting.groups`. */
  readonly group: { readonly name: string; readonly test: (id: string) => boolean };
}

/** @brief The plugin and chunk group of one build. */
export function firstVisit(): FirstVisit {
  const modules = new Set<string>();
  const plugin: Plugin = {
    name: 'u8g2gl-first-visit',
    apply: 'build',
    buildEnd() {
      const follow = (id: string): void => {
        if (modules.has(id)) return;
        modules.add(id);
        this.getModuleInfo(id)?.importedIds.forEach(follow);
      };
      for (const id of this.getModuleIds()) if (this.getModuleInfo(id)?.isEntry === true) follow(id);
    },
  };
  return { plugin, group: { name: 'index', test: (id) => modules.has(id) } };
}
