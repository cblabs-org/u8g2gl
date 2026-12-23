/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/runtime-manifests.mjs
 * Purpose: The one place the repository scripts find the runtime's element
 *          manifests. A manifest sits beside the class it declares, in
 *          src/<area>/ or src/widgets/<name>/ ([D-23]), so "the manifests" is a
 *          walk of src/ rather than one folder, and a script that listed a
 *          folder itself would silently miss every widget the day one moved.
 * Description: Walks src/ for *.xml, returning paths relative to src/ with `/`
 *              separators, in code-unit order of file name: one order on every
 *              machine, and one that no folder move can change. The CLI's own bundler
 *              (cli/src/node/build-manifests.ts) walks the same way, and the
 *              bundle's drift test compares the two.
 *
 * Exports:
 * - RUNTIME_SRC:       The runtime's src/ directory
 * - manifestPaths():   Every manifest under src/, relative to it, by file name
 */

import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The runtime's src/ directory. */
export const RUNTIME_SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');

/**
 * @brief Every *.xml under the runtime's src/.
 *
 * @param srcDir The directory to walk; the runtime's src/ by default.
 * @return Paths relative to srcDir, `/`-separated, in code-unit order of file name.
 */
export function manifestPaths(srcDir = RUNTIME_SRC) {
  const walk = (folder) =>
    readdirSync(join(srcDir, folder), { withFileTypes: true }).flatMap((entry) => {
      const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) return walk(path);
      return entry.name.endsWith('.xml') ? [path] : [];
    });
  // Code units, not locale (§13.9); by file name, as the CLI's bundle is ordered.
  const name = (path) => path.slice(path.lastIndexOf('/') + 1);
  return walk('').sort((a, b) => (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0));
}
