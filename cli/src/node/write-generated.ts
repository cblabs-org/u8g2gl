/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/write-generated.ts
 * Purpose: The only code that puts generated files on disk. Generation writes
 *          only to the configured output directory ([D-11], §13.10), and a
 *          generator that deleted a hand-written file, or wrote through `..` or
 *          a symlink into the application's own sources, would destroy work
 *          nobody can regenerate. So this module owns three guarantees: nothing is
 *          written outside the output directory; nothing is deleted unless it
 *          carries the GENERATED marker; nothing is written at all for a result
 *          with errors.
 * Description: The rules are the write plan's (`src/core/generator/write-plan.ts`),
 *              which the designer shares; this is its disk half, with the
 *              symlink check only a real filesystem can make.
 *              Planning and writing are separate. `planGeneratedWrite()` reads
 *              the output directory and says what each file would do — created,
 *              updated, unchanged, or a stale generated file deleted — writing
 *              nothing; `generate --check` is exactly that plan (§16's CI check).
 *              `writeGenerated()` checks every path first and only then writes,
 *              so a rejected path leaves the directory untouched. Files whose
 *              bytes are already right are not rewritten.
 *
 *              A directory the writer empties is removed with its last generated
 *              file; one that was already empty is not the writer's to remove
 *              (PR-04 WO5b carry, WO12).
 *
 * Exports:
 * - FileAction:             'created' | 'updated' | 'unchanged' | 'deleted'
 * - FileChange:             One output path and what happens to it
 * - confinedPath():         A file's destination, refused if it could leave the output directory
 * - planGeneratedWrite():   What writing would do, writing nothing
 * - authorFilesInTheWay():  The files writing would replace that U8G2GL did not generate
 * - editedFilesReplaced():  The generated files somebody has edited that writing would replace or delete
 * - writeGenerated():       Write a generation result into the output directory
 */

import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import type { GeneratedFile, GenerateResult } from '../core/generator/index.js';
import {
  authorFilesReplaced,
  editedFiles,
  emptiedCandidates,
  planOutput,
  requireOutputPath,
  type EditedFile,
  type FileAction,
  type FileChange,
} from '../core/generator/write-plan.js';
import { compareCodeUnits } from '../core/order.js';

export type { FileAction, FileChange };

/** Whether `candidate` is `root` itself or lies beneath it. */
function isWithin(root: string, candidate: string): boolean {
  return candidate === root || candidate.startsWith(root + sep);
}

/**
 * @brief The absolute destination of a file this CLI writes into a folder, or a
 *        thrown error if it could land outside it.
 *
 * Checked lexically (no absolute path, no `..`/`.`/empty segment, no backslash)
 * *and* physically (the nearest existing ancestor resolves, through symlinks,
 * inside the real folder, and the file itself is not a symlink).
 *
 * @param outDir Absolute output directory.
 * @param path   The file's path in it.
 * @throws Error for a path that could leave the folder.
 */
export function confinedPath(outDir: string, path: string): string {
  // --- Step 1: Lexical — reject anything that is not a plain relative path ---
  requireOutputPath(path);
  // Windows also has absolute paths with no leading slash (`C:/x`).
  if (isAbsolute(path)) {
    throw new Error(`Refusing to write '${path}': generated paths must be relative and stay inside the output directory.`);
  }
  const absolute = resolve(outDir, ...path.split('/'));
  if (!isWithin(outDir, absolute) || absolute === outDir) {
    throw new Error(`Refusing to write '${path}': it resolves outside the output directory.`);
  }

  // --- Step 2: Physical — a symlink inside the directory must not lead out ---
  let ancestor = dirname(absolute);
  while (!existsSync(ancestor) && isWithin(outDir, ancestor) && ancestor !== outDir) {
    ancestor = dirname(ancestor);
  }
  if (existsSync(outDir)) {
    const realOut = realpathSync(outDir);
    if (existsSync(ancestor) && !isWithin(realOut, realpathSync(ancestor))) {
      throw new Error(`Refusing to write '${path}': a symlink leads outside the output directory.`);
    }
  }
  // Asked of the link itself: existsSync() follows it, and calls one whose target
  // is missing absent, yet writing would create that target.
  if (lstatSync(absolute, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
    throw new Error(`Refusing to write '${path}': the destination is a symlink.`);
  }
  return absolute;
}

// listFiles
// Every regular file under a directory, output-relative, sorted through
// core/order.ts's compareCodeUnits so the plan's order is the same on every
// platform. Symlinks are not followed and not listed: the writer never deletes
// through one.
//   root     — absolute directory to list
//   relative — prefix for recursion; '' at the top
function listFiles(root: string, relative = ''): string[] {
  const here = relative === '' ? root : join(root, ...relative.split('/'));
  const found: string[] = [];
  for (const entry of readdirSync(here, { withFileTypes: true })) {
    const rel = relative === '' ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) {
      found.push(...listFiles(root, rel));
    } else if (entry.isFile()) {
      found.push(rel);
    }
  }
  return found.sort(compareCodeUnits);
}

/**
 * @brief Says what writing `files` into `outDir` would do, writing nothing.
 *
 * A file already in `outDir` that is not in `files` is `deleted` only if it
 * starts with the GENERATED marker; any other file is not listed and never
 * touched.
 *
 * @param outDir Output directory; need not exist (every file is then `created`).
 * @param files  Generated files, in emission order.
 * @return One change per generated file in emission order, then the stale
 *         generated files to delete, sorted.
 * @throws Error if any path could land outside `outDir` (see confinedPath).
 */
export function planGeneratedWrite(outDir: string, files: readonly GeneratedFile[]): readonly FileChange[] {
  const root = resolve(outDir);
  // Every path is confined before anything is read, so one that would leave
  // the directory is refused whatever the directory holds.
  const destinations = new Map(files.map((file) => [file.path, confinedPath(root, file.path)]));
  return planOutput(files, {
    files: () => (existsSync(root) ? listFiles(root) : []),
    textOf: (path) => {
      const absolute = destinations.get(path) ?? join(root, ...path.split('/'));
      return existsSync(absolute) ? readFileSync(absolute, 'utf-8') : undefined;
    },
  });
}

/**
 * @brief The files writing `files` into `outDir` would replace that U8G2GL did
 *        not generate, for a caller that must not replace them.
 *
 * @param outDir Output directory; need not exist.
 * @param files  Generated files.
 * @return Their output-relative paths; empty when nothing of the author's is in the way.
 * @throws Error if any path could land outside `outDir`, as {@link planGeneratedWrite}.
 */
export function authorFilesInTheWay(outDir: string, files: readonly GeneratedFile[]): readonly string[] {
  const root = resolve(outDir);
  return authorFilesReplaced(planGeneratedWrite(root, files), (path) => textAt(root, path));
}

/**
 * @brief The generated files writing `files` into `outDir` would replace or
 *        delete that somebody has edited since, for a caller that asks first
 *        or says so. Once they are written this can no longer be told.
 *
 * @param outDir Output directory; need not exist.
 * @param files  Generated files.
 * @return The files, in the plan's order; empty when no edit would be lost.
 * @throws Error if any path could land outside `outDir`, as {@link planGeneratedWrite}.
 */
export function editedFilesReplaced(outDir: string, files: readonly GeneratedFile[]): readonly EditedFile[] {
  const root = resolve(outDir);
  return editedFiles(planGeneratedWrite(root, files), files, (path) => textAt(root, path));
}

// textAt
// A file's text as the plan reads it, or undefined when it is not there.
//   root — absolute output directory
//   path — output-relative
function textAt(root: string, path: string): string | undefined {
  const absolute = join(root, ...path.split('/'));
  return existsSync(absolute) ? readFileSync(absolute, 'utf-8') : undefined;
}

/**
 * @brief Writes a generation result into the output directory.
 *
 * Every path is checked before anything is written. Unchanged files are not
 * rewritten; stale files carrying the GENERATED marker are deleted; everything
 * else in the directory is left alone.
 *
 * A subdirectory the run empties — its last generated file deleted, as happens
 * when a screen is renamed out of it — is removed with it. A directory that was
 * already empty is left alone: it is not this run's to remove.
 *
 * @param outDir Output directory, created if absent.
 * @param result A generation result. It must have no errors.
 * @return The changes made, in {@link planGeneratedWrite}'s order. Directories
 *         are not listed: a `FileChange` is about a file, and `--check` asks
 *         whether any *file* would change (§16).
 * @throws Error, writing nothing, if `result.errors` is non-zero or any path
 *         could land outside `outDir`. Both are programmer errors: the CLI
 *         never calls this for a refused build, and core never emits such a path.
 */
export function writeGenerated(outDir: string, result: GenerateResult): readonly FileChange[] {
  // --- Step 1: Refuse a result validation did not pass ---
  if (result.errors > 0) {
    throw new Error(`Refusing to write generated files: validation reported ${result.errors} error(s).`);
  }

  // --- Step 2: Plan, which confines every path before any write ---
  const root = resolve(outDir);
  const changes = planGeneratedWrite(root, result.files);
  const contentByPath = new Map(result.files.map((f) => [f.path, f.content]));

  // --- Step 3: Apply ---
  for (const change of changes) {
    const destination = join(root, ...change.path.split('/'));
    if (change.action === 'deleted') {
      unlinkSync(destination);
    } else if (change.action !== 'unchanged') {
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, contentByPath.get(change.path) ?? '', 'utf-8');
    }
  }

  // --- Step 4: Remove the directories this run emptied, and only those ---
  for (const directory of emptiedCandidates(changes)) {
    const absolute = join(root, ...directory.split('/'));
    if (readdirSync(absolute).length === 0) {
      rmdirSync(absolute);
    }
  }
  return changes;
}
