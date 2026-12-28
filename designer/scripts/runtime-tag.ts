/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/runtime-tag.ts
 * Purpose: Finds the runtime's release for the static designer to pin, by the
 *          rule packing the CLI follows (cli/scripts/stage-package.mjs), so
 *          the hosted designer and the `u8g2gl` of the same release start the
 *          same project.
 * Description: Both ask scripts/release-version.mjs. A build whose commit has
 *              no `cli-v*` tag is no release and pins nothing. So does one
 *              whose tag has no runtime release beside it, with a warning:
 *              packing refuses that, and a hosted release checks the package
 *              first.
 *
 * Exports:
 * - runtimeTagOfBuild(): The tag, or undefined
 */

import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** What is used of scripts/release-version.mjs. */
interface ReleaseVersion {
  readonly releaseTagsAtHead: (component: string, options: { readonly cwd: string }) => readonly string[];
  readonly runtimeTagBeside: (cliTag: string, options: { readonly cwd: string }) => { readonly tag: string | null; readonly refusals: readonly string[] };
}

/**
 * @brief The runtime release a build of this commit pins.
 * @param repo The repository's root.
 * @param warn Told why a tagged build pins nothing.
 * @return The tag, or undefined when the build is no release.
 */
export async function runtimeTagOfBuild(repo: string, warn: (message: string) => void): Promise<string | undefined> {
  const release = (await import(pathToFileURL(join(repo, 'scripts', 'release-version.mjs')).href)) as ReleaseVersion;
  let cliTag: string | undefined;
  try {
    cliTag = release.releaseTagsAtHead('cli', { cwd: repo }).at(-1);
  } catch {
    // Not a git checkout, so nothing says which release this is.
  }
  if (cliTag === undefined) return undefined;
  const { tag, refusals } = release.runtimeTagBeside(cliTag, { cwd: repo });
  if (tag === null) warn(`new projects will not pin the runtime, although this is ${cliTag}: ${refusals.join('; ')}`);
  return tag ?? undefined;
}
