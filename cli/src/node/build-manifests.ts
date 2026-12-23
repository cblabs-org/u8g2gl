#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/build-manifests.ts
 * Purpose: Bundles the framework's own element manifests (every *.xml under
 *          the runtime's src/) into src/data/manifests.json so the CLI —
 *          installed from npm, or running in the designer's browser, where
 *          neither can see the runtime — knows every built-in element ([D-17]).
 *          Before this existed the framework manifests never reached the CLI at
 *          all, and a project using <u8g2gl_label> validated only if the author
 *          had copied the manifest in by hand.
 * Description: Finds every .xml file under src/, recursively, and writes each
 *              one's path relative to src/ and its raw XML text, in code-unit
 *              order of file name, so the order never depends on folders. The
 *              path is kept because it is where the element's class header is
 *              too ([D-23], frameworkHeader()).
 *              Raw text, not a parsed model, so parseWidgetManifestFile stays
 *              the one manifest parser; the bundle is data, and the drift guard
 *              in test/manifests/manifest-bundle.test.ts fails if it lags the
 *              headers. Follows the build-catalogue.ts precedent.
 *
 * Usage:
 *   npm run build:manifests
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ManifestText } from '../core/manifest/framework-manifests.js';

// manifestPaths
// Every *.xml under the runtime's src/, as paths relative to it with forward
// slashes. A manifest sits beside the class it declares ([D-23]), so they are
// spread across src/<area>/ and src/widgets/<name>/ rather than in one folder.
//   srcDir — the runtime's src/
//   folder — the folder being walked, relative to srcDir ('' at the top)
function manifestPaths(srcDir: string, folder = ''): string[] {
  return readdirSync(resolve(srcDir, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
    if (entry.isDirectory()) {
      return manifestPaths(srcDir, path);
    }
    return entry.name.endsWith('.xml') ? [path] : [];
  });
}

// fileName
// The last part of a `/`-separated path.
//   path — a path relative to src/
function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

// compareCodeUnits
// Code-unit order, as the default sort uses: locale-independent, so the bundle
// is byte-identical on every machine (§13.9).
//   a, b — the strings to compare
function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * @brief Builds manifests.json from every manifest under the runtime's src/.
 *
 * @throws Error if src/ holds no .xml files — writing an empty bundle would
 *         silently strip every built-in element from the CLI.
 */
function main(): void {
  // --- Step 1: Locate the framework manifests relative to this script ---
  // src/node/ -> cli/ -> repository root. Resolved from import.meta.url rather
  // than process.cwd() so the script works from any working directory.
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const srcDir = resolve(scriptDir, '..', '..', '..', 'src');
  const outputPath = resolve(scriptDir, '..', 'data', 'manifests.json');

  // --- Step 2: Enumerate in a deterministic order ---
  // compareCodeUnits orders by UTF-16 code units, locale-independent, so the
  // bundle is byte-identical on every machine (§13.9).
  // Ordered by file name, not path: the bundle's order is the registry's, and so
  // the order generated code lists classes in. Sorting by path would make
  // generated output depend on which folder a manifest sits in, and moving a
  // file must never change it (§13.9). File names are unique, each carrying its
  // element's name.
  const paths = manifestPaths(srcDir).sort((a, b) => compareCodeUnits(fileName(a), fileName(b)));
  if (paths.length === 0) {
    throw new Error(`No manifests found under ${srcDir}; refusing to write an empty bundle.`);
  }

  // --- Step 3: Read raw text and write the bundle ---
  const bundle: ManifestText[] = paths.map((path) => ({
    path,
    xml: readFileSync(resolve(srcDir, path), 'utf8'),
  }));
  writeFileSync(outputPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');

  console.log(`[u8g2gl] Bundled ${bundle.length} framework manifests from ${srcDir}`);
  console.log(`  - ${outputPath}`);
}

main();
