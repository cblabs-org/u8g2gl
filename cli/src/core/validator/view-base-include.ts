/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/view-base-include.ts
 * Purpose: The rule that a layout + C++ widget's class reaches its generated
 *          base by a path that resolves (A-1 WO3). The class, in
 *          `widgets/<name>/<name>.hpp`, derives from `<name>_view`, which
 *          `generate` writes into the output directory. No build puts either
 *          folder on the include path any more (the Arduino IDE cannot), so
 *          the class must name the base by its path from the class's own
 *          folder. Without this rule a wrong path is a compile error from deep
 *          inside a generated screen unit, naming neither file the author
 *          should edit.
 * Description: `checkViewBaseIncludes()` reads each project layout + C++
 *              widget's header, finds its `#include` lines that name
 *              `<name>_view.hpp`, and resolves each quoted one lexically from
 *              the header's folder, as the preprocessor does. One that reaches
 *              `<output dir>/<name>_view.hpp` passes. Otherwise it reports
 *              `U8G2GL_VIEW_BASE_INCLUDE` at the first such line (line 1 if
 *              there is none), naming the line found and the exact line to
 *              write, which is also its one suggestion. A widget whose header
 *              is missing is not this rule's: it has no class to check.
 *
 *              Takes text, as the widget asset rule does: `validate`,
 *              `generate` and the design server's editor build read the widget
 *              sources and pass them in.
 *
 * Exports:
 * - checkViewBaseIncludes(): One diagnostic per class that does not include its base by a resolving path
 */

import { isHybrid, type ManifestRegistry } from '../manifest/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import {
  classHeaderPath,
  dirnameOf,
  normalisePath,
  viewBaseIncludeFromClass,
  viewBaseProjectPath,
} from '../schema/project-layout.js';

/** An `#include` directive: its delimiter, and the path between them. */
const INCLUDE_LINE = /^\s*#\s*include\s*([<"])([^>"]*)[>"]/;

/**
 * @brief Checks that every project layout + C++ widget's class includes its
 *        generated base by a path that resolves.
 *
 * @param sources   Widget sources and headers by project-relative path.
 * @param manifests The project's registry.
 * @param outputDir The project's output directory (`outputDirOf()`).
 * @return One `U8G2GL_VIEW_BASE_INCLUDE` error per class that fails, in
 *         declaration order.
 */
export function checkViewBaseIncludes(
  sources: ReadonlyMap<string, string>,
  manifests: ManifestRegistry,
  outputDir: string,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const manifest of manifests.declaredComposites) {
    // --- Step 1: Only the project's own layout + C++ widgets have a generated base ---
    if (!isHybrid(manifest) || manifests.get(manifest.name)?.origin !== 'project') continue;
    const header = classHeaderPath(manifest.name, manifest.loc?.file);
    const text = sources.get(header);
    if (text === undefined) continue;

    // --- Step 2: Every include of the base, and whether one resolves ---
    const base = `${manifest.name}_view.hpp`;
    const target = viewBaseProjectPath(outputDir, manifest.name);
    const headerDir = dirnameOf(header);
    const found: { readonly line: number; readonly column: number; readonly text: string }[] = [];
    let resolves = false;
    for (const [index, line] of text.split('\n').entries()) {
      const match = INCLUDE_LINE.exec(line);
      const path = match?.[2];
      if (match === null || path === undefined || (path.split('/').pop() ?? '') !== base) continue;
      found.push({ line: index + 1, column: line.indexOf(path) + 1, text: line.trim() });
      // Only a quoted include is looked for beside the file; an angled one is
      // found on the include path, which no build sets for the output directory.
      if (match[1] === '"' && normalisePath(headerDir === '' ? path : `${headerDir}/${path}`) === target) {
        resolves = true;
      }
    }
    if (resolves) continue;

    // --- Step 3: Say which line is wrong, and the line to write ---
    const write = `#include "${viewBaseIncludeFromClass(outputDir, manifest.name, manifest.loc?.file)}"`;
    const first = found[0];
    diagnostics.push({
      code: DIAGNOSTIC_CODES.VIEW_BASE_INCLUDE,
      severity: 'error',
      file: header,
      line: first?.line ?? 1,
      column: first?.column ?? 1,
      message:
        (first === undefined
          ? `${header} does not include its generated base ${base}, which <${manifest.name}>'s class derives from. `
          : `${header} includes its generated base as '${first.text}', which does not reach ${target} from ` +
            `${headerDir === '' ? 'the project root' : `${headerDir}/`}. `) +
        `Generated code and widget classes include each other by relative paths, with no -I, so the Arduino IDE ` +
        `builds them as PlatformIO does. Write: ${write}`,
      ...(first !== undefined ? { offendingText: first.text } : {}),
      suggestions: [write],
    });
  }
  return diagnostics;
}
