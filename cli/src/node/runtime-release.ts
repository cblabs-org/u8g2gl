/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/runtime-release.ts
 * Purpose: The runtime release a published CLI was packed beside, so the
 *          project `init --platformio` writes fetches that runtime rather than
 *          whatever the repository's `main` holds that day.
 * Description: Packing writes the runtime's release tag into the packed
 *              `package.json`, as `u8g2gl.runtimeTag`
 *              (cli/scripts/stage-package.mjs), the way it writes the CLI's own
 *              full version. The committed `package.json` has no such field,
 *              so a CLI run from a checkout knows no release, and its projects
 *              follow the repository.
 *
 * Exports:
 * - packedRuntimeTag():  The runtime's release tag, or undefined from a checkout
 * - documentsRef():      Where this CLI's own documents are: its tag, or main from a checkout
 */

import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { MAIN, releaseRef } from '../core/version/documents.js';
import { getGeneratorVersion, type FileReader } from './generator-version.js';

/** A runtime release tag (.agents/rules/03-versioning.md), the only thing ever put after `#`. */
const RUNTIME_TAG = /^runtime-v\d+\.\d+\.\d+(-(dev|beta|rc)\.\d+)?$/;

/**
 * @brief The runtime release this CLI was packed beside.
 *
 * @param read Optional file reader, for tests. Defaults to `node:fs`.
 * @return The tag, such as `runtime-v0.29.10-beta.1`; undefined when the CLI's
 *         `package.json` names none, as in a checkout.
 * @throws Error if the field is there but is not a runtime release tag: a
 *         project pinned to it could not be fetched.
 */
export function packedRuntimeTag(read: FileReader = (path) => readFileSync(path, 'utf8')): string | undefined {
  // Two levels up from src/node/ and dist/node/ alike (generator-version.ts).
  const path = fileURLToPath(new URL('../../package.json', import.meta.url));
  const tag = (JSON.parse(read(path)) as { u8g2gl?: { runtimeTag?: unknown } }).u8g2gl?.runtimeTag;
  if (tag === undefined) {
    return undefined;
  }
  if (typeof tag !== 'string' || !RUNTIME_TAG.test(tag)) {
    throw new Error(`'${path}' names '${String(tag)}' as the runtime's release, which is not a release tag. Reinstall the CLI.`);
  }
  return tag;
}

/**
 * @brief The ref of the repository that holds this CLI's own documents.
 *
 * @param read Optional file reader, for tests. Defaults to `node:fs`.
 * @return The tag it was packed as, or `main` from a checkout, whose version is
 *         only the next one's.
 */
export function documentsRef(read?: FileReader): string {
  return packedRuntimeTag(read) === undefined ? MAIN : releaseRef(getGeneratorVersion(read));
}
