/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/build-check.ts
 * Purpose: Stops a CLI built from an older checkout generating code. `dist/`
 *          is not committed, so after a pull it can be older than the sources
 *          beside it; it then writes the old code and the old runtime floor
 *          under the new version, which is read from the committed
 *          `package.json` (generator-version.ts), and nothing says so.
 * Description: Compares two pairs of versions: the CLI's, from the record
 *              `npm run build` leaves (scripts/record-build.mjs) and from
 *              `package.json`; and the runtime's, from the stamp in
 *              `dist/data/` and the one in `src/data/`. Four small reads and
 *              no writes, so it runs on every command. An edit that changes
 *              neither version is not noticed. Only a source checkout has a
 *              `src/` beside its `dist/`, so an installed package is never
 *              checked, and neither is a run from `src/` itself.
 *
 * Exports:
 * - staleBuildMessage(): What is out of date and how to rebuild, or undefined
 */

import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// readJson
// A JSON file's object, or undefined when it is missing or unreadable, which
// the comparison then counts as a difference.
function readJson(path: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

// versionIn
// The `version` of a package.json or a build record.
function versionIn(path: string): string | undefined {
  const version = readJson(path)?.version;
  return typeof version === 'string' ? version : undefined;
}

// runtimeIn
// The runtime version a `runtime-version.json` stamp holds, as `0.29.8`.
function runtimeIn(path: string): string | undefined {
  const stamp = readJson(path);
  return stamp === undefined ? undefined : `${String(stamp.major)}.${String(stamp.minor)}.${String(stamp.patch)}`;
}

/**
 * @brief Whether this CLI was built from another version of the checkout it is in.
 *
 * @param nodeDir The directory of the running CLI's modules; tests point it at
 *                a stand-in. `dist/node` in a built CLI.
 * @return What differs and the command that puts it right, or undefined when
 *         the build matches, or there is no checkout to match.
 */
export function staleBuildMessage(nodeDir: string = dirname(fileURLToPath(import.meta.url))): string | undefined {
  // --- Step 1: Only a build with its sources beside it ---
  const dist = resolve(nodeDir, '..');
  const root = resolve(dist, '..');
  if (basename(dist) !== 'dist' || !existsSync(join(root, 'src'))) {
    return undefined;
  }

  // --- Step 2: What it was built from, against what is here now ---
  const built = {
    cli: versionIn(join(dist, 'build-record.json')),
    runtime: runtimeIn(join(dist, 'data', 'runtime-version.json')),
  };
  const here = {
    cli: versionIn(join(root, 'package.json')),
    runtime: runtimeIn(join(root, 'src', 'data', 'runtime-version.json')),
  };
  if (built.cli !== undefined && built.cli === here.cli && built.runtime === here.runtime) {
    return undefined;
  }
  const name = (version: string | undefined): string => version ?? '(not recorded)';
  return (
    `this build of u8g2gl is out of date. It was built from CLI ${name(built.cli)} and runtime ${name(built.runtime)}; ` +
    `this checkout has CLI ${name(here.cli)} and runtime ${name(here.runtime)}. Run 'npm run build' in '${root}'.`
  );
}
