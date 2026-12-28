/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/project-fs/ignored-paths.ts
 * Purpose: Which paths under a project directory are not project source, in one
 *          place, so the design server's watcher, file list and write route,
 *          and the browser's own folder access, all agree.
 *          `generated/` is the generator's output ([D-11]), written by
 *          `u8g2gl generate`, not by hand, and `generated_editor/` is the same
 *          for `--target editor` (the editor registry and scene); `.git/` and
 *          `node_modules/` belong to other tools; the lock file is the design
 *          server's own state. Watching them would flood the editor with
 *          events it has no use for, and letting the editor write them would
 *          let a token holder plant a git hook.
 * Description: A path is ignored when its first segment is one of the
 *              generator's directories, when any segment is another tool's
 *              directory, or when it is the lock file at the project root.
 *              Another tool's names are compared as a disk that ignores case
 *              would, whatever the disk: `.GIT` is `.git` on most Macs and on
 *              Windows. Names only: a symlink is the disk project's to follow.
 *
 * Exports:
 * - LOCK_FILE_NAME:       The design server's lock file, at the project root
 * - isIgnoredPath():      Whether a project-relative path is outside the project's source
 * - isForeignPath():      Whether it is another tool's, so not even the generator writes it
 */

/** The design server's lock file, at the project root. */
export const LOCK_FILE_NAME = '.u8g2gl-design.lock';

// `generated_editor` sits beside `generated` for the same reason: it is
// regenerated output, so listing it in the Explorer offers an author files whose
// edits the next `generate` silently discards, and watching it turns every
// regeneration into a burst of change events for files nobody has open.
/** Top-level directories the generator writes. */
const GENERATED_DIRECTORIES: readonly string[] = ['generated', 'generated_editor'];

/** Directories that belong to other tools, at any depth: a submodule or a nested checkout has its own `.git`. */
const FOREIGN_DIRECTORIES: readonly string[] = ['.git', 'node_modules'];

/**
 * @brief Whether a project-relative POSIX path is outside the project's source.
 *
 * @param path Project-relative, `/`-separated.
 * @return True for anything under an ignored directory, and for the lock file.
 */
export function isIgnoredPath(path: string): boolean {
  return isForeignPath(path) || GENERATED_DIRECTORIES.includes(firstSegment(path));
}

/**
 * @brief Whether a path belongs to another tool: `.git/`, `node_modules/` or
 *        the design server's lock.
 *
 * The part of {@link isIgnoredPath} that a project's `<output dir>` cannot
 * open up either.
 *
 * @param path Project-relative, `/`-separated.
 */
export function isForeignPath(path: string): boolean {
  const segments = path.split('/').map(asDiskReads);
  return (segments.length === 1 && segments[0] === LOCK_FILE_NAME) || segments.some((segment) => FOREIGN_DIRECTORIES.includes(segment));
}

// asDiskReads
// A name as the least particular disk reads it: case ignored, and Windows'
// dropped trailing dots and spaces dropped.
function asDiskReads(name: string): string {
  return name.toLowerCase().replace(/[. ]+$/, '');
}

// firstSegment
// A path's top-level name.
function firstSegment(path: string): string {
  return path.split('/', 1)[0] ?? '';
}
