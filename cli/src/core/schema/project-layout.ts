/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/project-layout.ts
 * Purpose: Where a project's C++ files sit relative to one another, so the
 *          includes between generated code and a widget's own class resolve
 *          with no `-I` at all (A-1 WO3, decision I1). The Arduino IDE has no
 *          per-sketch include path: it compiles a sketch's root and its `src/`
 *          recursively, and finds a quoted include only beside the file that
 *          names it. So generated code names a widget's class by its path
 *          relative to the output directory, and the class names its generated
 *          base by its path relative to the class's own folder. PlatformIO,
 *          CMake and the designer's editor build then need no include flag
 *          for either.
 * Description: Pure, lexical path arithmetic (`src/core/` may not use
 *              `node:path`, typescript.md §1) over project-relative,
 *              `/`-separated paths. The generator, the validator and the
 *              designer's New widget… all compute the same paths from here, so
 *              the include a scaffold writes, the include the validator wants
 *              and the include generated code emits cannot disagree. Kept in
 *              `schema/`, the neutral layer both the generator and the
 *              validator may import.
 *
 * Exports:
 * - DEFAULT_OUTPUT_DIR:      `generated`, the output directory when `<output dir>` is absent
 * - EDITOR_OUTPUT_SUFFIX:    `_editor`, which names the editor target's directory after the output's
 * - outputDirOf():           A project's output directory, normalised
 * - editorOutputDirOf():     The editor target's directory: the output directory and `_editor`
 * - normalisePath():         A `/`-separated path with `.` and `..` folded, lexically
 * - dirnameOf():             A path's directory, `''` for a top-level file
 * - relativePath():          The path from one directory to a file, lexically
 * - classHeaderPath():       A project class's header: `<name>.hpp` beside its manifest
 * - classIncludeFromOutput(): The include path generated code names a project class by
 * - viewBaseProjectPath():   A layout + C++ widget's generated base, project-relative
 * - viewBaseIncludeFromClass(): The include path a class names its generated base by
 */

import type { U8g2glProject } from './project.js';

/** The output directory when a project declares no `<output dir>` (design_spec §13.10). */
export const DEFAULT_OUTPUT_DIR = 'generated';

/**
 * What the editor target's directory adds to the output directory's name
 * (`generated` → `generated_editor`), so the two sit side by side at the same
 * depth and a relative include works the same from either.
 */
export const EDITOR_OUTPUT_SUFFIX = '_editor';

/**
 * @brief A path's segments with `.` and empty segments dropped and `..`
 *        folded into the segment before it.
 *
 * A `..` with nothing left to fold stays, so a path that climbs out of where
 * it started says so rather than being silently clamped.
 *
 * @param path A `/`-separated path.
 * @return Its normalised segments.
 */
function segmentsOf(path: string): string[] {
  const out: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..' && out.length > 0 && out[out.length - 1] !== '..') {
      out.pop();
    } else {
      out.push(segment);
    }
  }
  return out;
}

/**
 * @brief A `/`-separated path with `.` and `..` folded, lexically.
 *
 * @param path A relative, `/`-separated path.
 * @return The same path normalised; `''` for the starting directory itself.
 */
export function normalisePath(path: string): string {
  return segmentsOf(path).join('/');
}

/**
 * @brief A path's directory: everything before its last `/`.
 *
 * @param path A `/`-separated path.
 * @return Its directory, normalised; `''` for a file at the top level.
 */
export function dirnameOf(path: string): string {
  const segments = segmentsOf(path);
  return segments.slice(0, -1).join('/');
}

/**
 * @brief The path from one directory to a file, both project-relative.
 *
 * Lexical, as a C preprocessor resolves a quoted include from the including
 * file's folder: no symlink is followed.
 *
 * @param fromDir The directory the path starts in (`''` for the project root).
 * @param toFile  The file it reaches.
 * @return E.g. `relativePath('generated', 'widgets/wd_meter/wd_meter.hpp')`
 *         is `../widgets/wd_meter/wd_meter.hpp`.
 */
export function relativePath(fromDir: string, toFile: string): string {
  const from = segmentsOf(fromDir);
  const to = segmentsOf(toFile);
  let common = 0;
  while (common < from.length && common < to.length && from[common] === to[common]) {
    common++;
  }
  return [...from.slice(common).map(() => '..'), ...to.slice(common)].join('/');
}

/**
 * @brief A project's output directory, normalised.
 *
 * Validation refuses an `<output dir>` that escapes the project (§13.10), so
 * the result never begins with `..` for a project that validates.
 *
 * @param project The parsed project, or undefined for a lone file.
 * @return `<output dir>` normalised (`./gen/` → `gen`), or {@link DEFAULT_OUTPUT_DIR}.
 */
export function outputDirOf(project: Pick<U8g2glProject, 'output'> | undefined): string {
  const declared = project?.output?.dir;
  const normalised = declared === undefined ? '' : normalisePath(declared.trim());
  return normalised === '' ? DEFAULT_OUTPUT_DIR : normalised;
}

/**
 * @brief The editor target's directory: the output directory with
 *        {@link EDITOR_OUTPUT_SUFFIX} after its last segment.
 *
 * @param outputDir The project's output directory ({@link outputDirOf}).
 * @return E.g. `generated_editor`.
 */
export function editorOutputDirOf(outputDir: string): string {
  return `${normalisePath(outputDir)}${EDITOR_OUTPUT_SUFFIX}`;
}

/**
 * @brief A project class's header: `<name>.hpp`, beside its manifest
 *        (design_spec §6.5).
 *
 * @param name         The element's tag, which is its class's name ([D-12]).
 * @param manifestFile The manifest's project-relative path, when known;
 *                     `widgets/<name>/<name>.xml` otherwise.
 * @return E.g. `widgets/wd_meter/wd_meter.hpp`.
 */
export function classHeaderPath(name: string, manifestFile: string | undefined): string {
  const manifest = manifestFile ?? `widgets/${name}/${name}.xml`;
  const dir = dirnameOf(manifest);
  return dir === '' ? `${name}.hpp` : `${dir}/${name}.hpp`;
}

/**
 * @brief The path generated code names a project class's header by, relative
 *        to the output directory every generated file is written to.
 *
 * @param outputDir    The project's output directory ({@link outputDirOf}).
 * @param name         The class's name.
 * @param manifestFile Its manifest's project-relative path, when known.
 * @return `../widgets/<name>/<name>.hpp` for the default layout.
 */
export function classIncludeFromOutput(outputDir: string, name: string, manifestFile: string | undefined): string {
  return relativePath(outputDir, classHeaderPath(name, manifestFile));
}

/**
 * @brief A layout + C++ widget's generated base header, project-relative:
 *        `<output dir>/<name>_view.hpp`.
 *
 * @param outputDir The project's output directory.
 * @param name      The widget's name.
 */
export function viewBaseProjectPath(outputDir: string, name: string): string {
  return `${outputDir}/${name}_view.hpp`;
}

/**
 * @brief The path a layout + C++ widget's class names its generated base by,
 *        relative to the class's own folder.
 *
 * @param outputDir    The project's output directory.
 * @param name         The widget's name.
 * @param manifestFile Its manifest's project-relative path, when known.
 * @return `../../generated/<name>_view.hpp` for the default layout.
 */
export function viewBaseIncludeFromClass(outputDir: string, name: string, manifestFile: string | undefined): string {
  return relativePath(dirnameOf(classHeaderPath(name, manifestFile)), viewBaseProjectPath(outputDir, name));
}
