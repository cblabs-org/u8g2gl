/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/build-id.ts
 * Purpose: Finds which build of the designer is being made, so that the page
 *          can say it (Help's About, and what a bug report is given). The
 *          committed version alone cannot: a release's channel is only in its
 *          tag (.agents/rules/03-versioning.md), and every merge between two
 *          releases may carry the same version.
 * Description: Read from git, so no workflow has to pass anything. The release
 *              is the `cli-v*` tag at the commit. When several are, a build
 *              GitHub Actions started for one of them is that one, and any
 *              other build is the highest, as packing the CLI has it
 *              (cli/scripts/stage-package.mjs).
 *
 * Exports:
 * - BuildId:       The release and the commit
 * - releaseOf():   The release, of the tags at the commit
 * - buildIdOf():   Both, for a checkout
 */

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** What a CLI release's tag has before its version. */
const TAG_PREFIX = 'cli-v';

/** The characters of a commit's hash shown to people. */
const COMMIT_LENGTH = 8;

/** Which build this is; each is absent when git does not say. */
export interface BuildId {
  /** The release's full version, `0.47.44-beta.1`; absent when the commit has no tag. */
  readonly release?: string;
  /** The commit, shortened. */
  readonly commit?: string;
}

/**
 * @brief The release a build is.
 * @param tags The CLI's release tags at the commit, lowest first.
 * @param env  The build's environment, for the tag GitHub Actions is building.
 * @return The full version, or undefined for a build that is no release.
 */
export function releaseOf(tags: readonly string[], env: Readonly<Record<string, string | undefined>>): string | undefined {
  const asked = env.GITHUB_REF_TYPE === 'tag' ? env.GITHUB_REF_NAME : undefined;
  const tag = asked !== undefined && tags.includes(asked) ? asked : tags.at(-1);
  return tag?.slice(TAG_PREFIX.length);
}

/**
 * @brief Which build a checkout makes.
 * @param repo The repository's root.
 * @return The release and the commit; neither outside a git checkout.
 */
export async function buildIdOf(repo: string): Promise<BuildId> {
  const { releaseTagsAtHead } = (await import(pathToFileURL(join(repo, 'scripts', 'release-version.mjs')).href)) as {
    readonly releaseTagsAtHead: (component: string, options: { readonly cwd: string }) => readonly string[];
  };
  try {
    const commit = execFileSync('git', ['rev-parse', `--short=${COMMIT_LENGTH}`, 'HEAD'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return { release: releaseOf(releaseTagsAtHead('cli', { cwd: repo }), process.env), commit };
  } catch {
    // Not a git checkout: the page has the committed version alone.
    return {};
  }
}
