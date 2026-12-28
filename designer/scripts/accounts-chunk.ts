/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/accounts-chunk.ts
 * Purpose: Fails a build that puts the sign-in library where it must not be
 *          (H-1 B3). The served designer, which is the one the npm package
 *          holds, has no accounts, so it has none of it. The static designer
 *          has it in chunks that are fetched only when somebody signs in, so a
 *          visitor to the demo downloads none of it and contacts nobody.
 * Description: A Vite plugin, in every build (vite.config.ts), so no build
 *              skips the check: the npm package's and the hosted sites' among
 *              them. It reads which modules each finished chunk was made of
 *              rather than searching its text, which minifying changes.
 *
 * Exports:
 * - BuiltChunk:        What the check reads of a chunk
 * - libraryProblems(): What is wrong with where the library is
 * - accountsChunk():   The plugin
 */

import type { Plugin } from 'vite';

/** A module of the library, by its path. */
const LIBRARY = /[\\/]node_modules[\\/](?:firebase|@firebase)[\\/]/;

/** The one file that imports it. */
const PROVIDER = /[\\/]src[\\/]accounts[\\/]firebase-provider\.ts$/;

/** What the check reads of a finished chunk. */
export interface BuiltChunk {
  readonly fileName: string;
  /** Whether a page loads it by itself. */
  readonly isEntry: boolean;
  /** The chunks fetched whenever it is. */
  readonly imports: readonly string[];
  /** The modules it was made of. */
  readonly moduleIds: readonly string[];
}

/**
 * @brief What is wrong with where the library is in a build.
 *
 * @param chunks      The build's chunks.
 * @param hasAccounts Whether this build has accounts: the static ones do.
 * @return One sentence for each fault; empty when all is well.
 */
export function libraryProblems(chunks: readonly BuiltChunk[], hasAccounts: boolean): string[] {
  const holds = (chunk: BuiltChunk): boolean => chunk.moduleIds.some((id) => LIBRARY.test(id) || PROVIDER.test(id));
  const holders = chunks.filter(holds);
  if (!hasAccounts) return holders.map((chunk) => `${chunk.fileName} has the sign-in library, and this build has no accounts`);
  // A check that finds nothing because the library moved would pass for ever.
  if (holders.length === 0) return ['no chunk has the sign-in library, so there is nothing to sign in with'];

  // --- Everything a page fetches by itself, the entry's own imports followed ---
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const first = new Set<string>();
  const follow = (chunk: BuiltChunk): void => {
    if (first.has(chunk.fileName)) return;
    first.add(chunk.fileName);
    for (const name of chunk.imports) {
      const next = byName.get(name);
      if (next !== undefined) follow(next);
    }
  };
  chunks.filter((chunk) => chunk.isEntry).forEach(follow);
  return holders.filter((chunk) => first.has(chunk.fileName)).map((chunk) => `${chunk.fileName} has the sign-in library, and every visitor fetches it`);
}

/**
 * @brief The plugin: fails the build, saying why.
 * @param hasAccounts Whether this build has accounts.
 */
export function accountsChunk(hasAccounts: boolean): Plugin {
  return {
    name: 'u8g2gl-accounts-chunk',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).flatMap((output): BuiltChunk[] => (output.type === 'chunk' ? [output] : []));
      const problems = libraryProblems(chunks, hasAccounts);
      if (problems.length > 0) this.error(`accounts: ${problems.join('; ')}`);
    },
  };
}
