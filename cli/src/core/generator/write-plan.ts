/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/write-plan.ts
 * Purpose: What writing a generation result does to an output directory, decided
 *          in one place for both writers: `u8g2gl generate` on disk
 *          (`src/node/write-generated.ts`) and the designer, in a folder the
 *          browser gave it (`src/core/project-fs/directory-project-file-system.ts`).
 *          The rules protect work nobody can regenerate (§13.10): nothing lands
 *          outside the output directory, and nothing is deleted unless it
 *          carries the GENERATED marker.
 * Description: Pure: the caller reads the directory and applies the changes.
 *              Text is compared as UTF-8 text with a leading byte-order mark
 *              kept, as Node's `readFileSync(…, 'utf-8')` gives it, so both
 *              callers must decode that way.
 *
 * Exports:
 * - FileAction:             'created' | 'updated' | 'unchanged' | 'deleted'
 * - FileChange:             One output path and what happens to it
 * - OutputDirectory:        What the plan asks of the directory as it is now
 * - requireOutputPath():    Refuse a path that could leave the output directory
 * - planOutput():           What writing would do
 * - authorFilesReplaced():  The files a plan would overwrite that U8G2GL did not generate
 * - authorFilesRefusal():   What Generate says when there are any
 * - EditedFile:             A generated file somebody has edited, as it was seen
 * - StoppedToAsk:           What a Generate that stopped for edited files gives its asker
 * - editedFiles():          The edited files a plan would replace or delete
 * - allAgreed():            Whether the author agreed to lose every one of them, as they are now
 * - editedFilesRefusal():   What Generate says when they have not been asked
 * - emptiedCandidates():    The directories a plan's deletions may leave empty
 */

import { contentVersion } from '../project-fs/content-version.js';
import { isEdited, sameButForFingerprint } from './fingerprint.js';
import type { GeneratedFile } from './generate.js';
import { isGeneratedContent } from './header.js';

/** What writing does to one output path. */
export type FileAction = 'created' | 'updated' | 'unchanged' | 'deleted';

/** One output path and its action. */
export interface FileChange {
  /** Path relative to the output directory, forward slashes. */
  readonly path: string;
  readonly action: FileAction;
}

/** An output directory as it is now. */
export interface OutputDirectory {
  /** Every regular file in it, output-relative, sorted by code unit; empty when it does not exist. */
  files(): readonly string[];
  /** One file's text, a byte-order mark kept; undefined when it does not exist. */
  textOf(path: string): string | undefined;
}

/**
 * @brief Refuses a generated path that is not a plain relative one: absolute,
 *        with a backslash, or with an empty, `.` or `..` segment.
 *
 * @throws Error for such a path: core never produces one, so reaching here is
 *         a programmer error, not a user one.
 */
export function requireOutputPath(path: string): void {
  // An absolute POSIX path has an empty first segment.
  if (path.includes('\\') || path.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw new Error(`Refusing to write '${path}': generated paths must be relative and stay inside the output directory.`);
  }
}

/**
 * @brief Says what writing `files` into an output directory would do.
 *
 * A file already there that is not in `files` is `deleted` only if it carries
 * the GENERATED marker; any other file is not listed and never touched.
 *
 * @param files  Generated files, in emission order.
 * @param output The directory as it is.
 * @return One change per generated file in emission order, then the stale
 *         generated files to delete, sorted.
 * @throws Error if any path could land outside the directory.
 */
export function planOutput(files: readonly GeneratedFile[], output: OutputDirectory): readonly FileChange[] {
  // --- Step 1: Each generated file against what is there ---
  const changes: FileChange[] = files.map((file) => {
    requireOutputPath(file.path);
    const current = output.textOf(file.path);
    if (current === undefined) return { path: file.path, action: 'created' };
    return { path: file.path, action: current === file.content ? 'unchanged' : 'updated' };
  });

  // --- Step 2: Stale generated files — present, not regenerated, and stamped ---
  const generatedPaths = new Set(files.map((file) => file.path));
  for (const path of output.files()) {
    if (!generatedPaths.has(path) && isGeneratedContent(output.textOf(path) ?? '')) {
      changes.push({ path, action: 'deleted' });
    }
  }
  return changes;
}

/**
 * @brief The files a plan would overwrite that carry no GENERATED marker: an
 *        author's own, in the way of a generated one.
 *
 * `u8g2gl generate` replaces them, because it was typed by somebody who can see
 * the directory. A Generate button must not, so the designer asks this first
 * and stops. An empty file holds no work, and is what a write cut off part-way
 * leaves, so it is not one.
 *
 * @param changes The plan.
 * @param textOf  A file's text as the plan read it; undefined when it does not exist.
 * @return Their output-relative paths, in the plan's order.
 */
export function authorFilesReplaced(changes: readonly FileChange[], textOf: OutputDirectory['textOf']): readonly string[] {
  return changes
    .filter(({ path, action }) => {
      const text = textOf(path) ?? '';
      return action === 'updated' && text !== '' && !isGeneratedContent(text);
    })
    .map(({ path }) => path);
}

/**
 * @brief What Generate says when {@link authorFilesReplaced} found some.
 *
 * @param outputDir The project's output directory, project-relative.
 * @param paths     The files, output-relative; at least one.
 */
export function authorFilesRefusal(outputDir: string, paths: readonly string[]): string {
  const names = paths.map((path) => `${outputDir}/${path}`).join(', ');
  return `Nothing was written, because Generate would replace ${names}, which U8G2GL did not generate. Move or rename ${paths.length === 1 ? 'it' : 'them'}, then generate again.`;
}

/** A generated file somebody has edited. */
export interface EditedFile {
  /** Path relative to the output directory, forward slashes. */
  readonly path: string;
  /** What it held when it was seen (`contentVersion`), so an agreement to lose that covers nothing typed since. */
  readonly version: string;
}

/** A Generate that wrote nothing, because it would lose an edit nobody agreed to lose. */
export interface StoppedToAsk {
  /** The output directory, project-relative. */
  readonly outputDir: string;
  /** Every edited file it would replace or delete, as it was seen. */
  readonly edited: readonly EditedFile[];
}

/**
 * @brief The generated files a plan would replace or delete that have been
 *        edited since they were generated.
 *
 * One the plan leaves as it is never counts, nor does one whose edit is what
 * would be written, nor one with no fingerprint (`isEdited`).
 *
 * @param changes The plan.
 * @param files   The generated files it was made for.
 * @param textOf  A file's text as the plan read it; undefined when it does not exist.
 * @return The files, in the plan's order.
 */
export function editedFiles(
  changes: readonly FileChange[],
  files: readonly GeneratedFile[],
  textOf: OutputDirectory['textOf'],
): readonly EditedFile[] {
  const contents = new Map(files.map((file) => [file.path, file.content]));
  const edited: EditedFile[] = [];
  for (const { path, action } of changes) {
    if (action !== 'updated' && action !== 'deleted') continue;
    const text = textOf(path) ?? '';
    const next = contents.get(path);
    if (!isEdited(text) || (next !== undefined && sameButForFingerprint(text, next))) continue;
    edited.push({ path, version: contentVersion(new TextEncoder().encode(text)) });
  }
  return edited;
}

/**
 * @brief Whether the author has agreed to lose each edited file as it is now.
 *
 * @param edited What {@link editedFiles} found.
 * @param agreed The files the author was asked about, as they were then.
 */
export function allAgreed(edited: readonly EditedFile[], agreed: readonly EditedFile[]): boolean {
  return edited.every(({ path, version }) => agreed.some((file) => file.path === path && file.version === version));
}

/**
 * @brief What Generate says when {@link editedFiles} found some the author has
 *        not agreed to lose. The designer asks instead of showing it.
 *
 * @param outputDir The project's output directory, project-relative.
 * @param edited    The files; at least one.
 */
export function editedFilesRefusal(outputDir: string, edited: readonly EditedFile[]): string {
  const names = edited.map(({ path }) => `${outputDir}/${path}`).join(', ');
  return `Nothing was written, because ${names} ${edited.length === 1 ? 'has' : 'have'} been edited since U8G2GL generated ${edited.length === 1 ? 'it' : 'them'}.`;
}

/**
 * @brief The directories a plan's deletions may have left empty, output-relative
 *        and deepest first: each deleted file's own, and those above it.
 *
 * The caller removes each one that is empty **once every change is applied**,
 * in this order, so a parent is judged after its children. Without this,
 * renaming a screen out of a subdirectory would leave the directory for ever.
 * A directory that was empty before the run held no deleted file, so it is not
 * here: it is somebody else's, quite possibly a deliberate placeholder. Nor is
 * the output directory itself, which is never removed.
 */
export function emptiedCandidates(changes: readonly FileChange[]): readonly string[] {
  const found = new Set<string>();
  for (const change of changes) {
    if (change.action !== 'deleted') continue;
    const segments = change.path.split('/');
    for (let depth = segments.length - 1; depth > 0; depth--) found.add(segments.slice(0, depth).join('/'));
  }
  return [...found].sort((a, b) => b.split('/').length - a.split('/').length);
}
