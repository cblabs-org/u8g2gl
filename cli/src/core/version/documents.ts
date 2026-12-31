/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/version/documents.ts
 * Purpose: Where a build's own documents are, so the manual a person opens is
 *          the one for the version they are using, not `main`'s, which is
 *          ahead of every release (docs/release_strategy.md).
 * Description: Documents travel with the code, so a release's are at its tag.
 *              A build that is no release names its commit, or `main` when it
 *              has none that GitHub is sure to hold.
 *
 * Exports:
 * - REPOSITORY:     The project on GitHub
 * - MAIN:           The branch a build with no release and no commit reads
 * - releaseRef():   A CLI release's tag
 * - documentUrl():  A file of the repository, at a tag, commit or branch
 */

/** The project on GitHub. */
export const REPOSITORY = 'https://github.com/cblabs-org/u8g2gl';

/** What a build with no release and no published commit reads. */
export const MAIN = 'main';

/**
 * @brief A CLI release's tag.
 * @param version Its full version, `1.1.1` or `1.1.1-beta.1`.
 */
export function releaseRef(version: string): string {
  return `cli-v${version}`;
}

/**
 * @brief A file of the repository as GitHub shows it.
 * @param path From the repository's root, with any `#anchor`.
 * @param ref  A tag, a branch, or a commit in full: GitHub refuses some short ones.
 */
export function documentUrl(path: string, ref: string): string {
  return `${REPOSITORY}/blob/${ref}/${path}`;
}
