/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/build-generated.ts
 * Purpose: What `u8g2gl generate` builds from a loaded project, before anything
 *          is written: the generated files, or the diagnostics that refuse
 *          them. The command and the designer's Generate both call it, so the
 *          two cannot come to write different C++ (U-5 WO2).
 * Description: The asset step first (every `<bdf>` compiled, every image
 *              produced), whose one result the generator, the editor target
 *              and the budget report all read; then `generate()`; then the
 *              rules over the project's own widget C++, which refuse a project
 *              exactly as the generator's own errors do. Nothing here touches
 *              the output directory: that is `write-generated.ts`.
 *
 * Exports:
 * - BuildGeneratedOptions:  The version to stamp, and the target
 * - GeneratedBuild:         The files, or why there are none
 * - buildGenerated():       Build them
 * - widgetSourceErrors():   The rules over the project's widget C++
 * - withWidgetErrors():     A command's diagnostics with those added, in order
 */

import { compileProjectAssets, type CompileProjectAssetsResult } from '../core/assets/index.js';
import { generate, type GenerateResult } from '../core/generator/index.js';
import type { Diagnostic } from '../core/schema/diagnostic.js';
import { outputDirOf } from '../core/schema/project-layout.js';
import { checkViewBaseIncludes, checkWidgetAssetSymbols, compareDiagnostics } from '../core/validator/index.js';
import { readWidgetSources } from './design/build/prepare-build.js';
import type { LoadedProject } from './load-project.js';

/** What a build stamps and builds for. */
export interface BuildGeneratedOptions {
  /** The version stamped into every file: this CLI's. */
  readonly generatorVersion: string;
  /** The `<target>` to build for; the project's first when omitted. */
  readonly target?: string;
}

/** One build. Its files may be written only when `errors` is 0. */
export interface GeneratedBuild {
  /** The generator's own result, whose `errors` leaves the widget rules' out. */
  readonly result: GenerateResult;
  /** The compiled fonts and images the files were made with. */
  readonly compiledAssets: CompileProjectAssetsResult;
  /** Every diagnostic, the widget rules' included, in §13.9's order. */
  readonly diagnostics: readonly Diagnostic[];
  readonly errors: number;
  readonly warnings: number;
}

/**
 * @brief Builds a loaded project's generated files, writing nothing.
 *
 * @param loaded  The project, as `loadProject()` read it.
 * @param options The version to stamp, and the target.
 * @return The build. A caller writes `result.files` only when `errors` is 0.
 */
export async function buildGenerated(loaded: LoadedProject, options: BuildGeneratedOptions): Promise<GeneratedBuild> {
  // --- Step 1: Compile every <bdf> font and produce every image ---
  // Asynchronous, so it runs before the synchronous generate(). The same
  // result is passed to generate(), the editor target and the budget report, so
  // all three read one set of compiled fonts and images.
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });

  // --- Step 2: Validate, lay out and emit — all or nothing ---
  const result = generate({
    ...loaded.model,
    ...(options.target !== undefined ? { target: options.target } : {}),
    generatorVersion: options.generatorVersion,
    compiledAssets,
    bdfLicenceFiles: loaded.bdfLicenceFiles,
  });

  // --- Step 3: The widget rules ---
  // A widget naming a generated font or image refuses generation, as it
  // refuses the designer's editor build.
  const widgetErrors = widgetSourceErrors(loaded);
  return {
    result,
    compiledAssets,
    diagnostics: withWidgetErrors(result.diagnostics, widgetErrors),
    errors: result.errors + widgetErrors.length,
    warnings: result.warnings,
  };
}

/**
 * @brief The rules over the project's own widget sources, as the designer's
 *        editor build runs them, so a widget cannot pass here and fail only
 *        there: the asset rule (U8G2GL_WIDGET_ASSET_SYMBOL) and the view-base
 *        include rule (U8G2GL_VIEW_BASE_INCLUDE, A-1 WO3).
 *
 * @param loaded The loaded project.
 * @return The errors; none for a lone file, which has no widgets.
 */
export function widgetSourceErrors(loaded: LoadedProject): Diagnostic[] {
  if (loaded.projectRoot === undefined) return [];
  const sources = readWidgetSources(loaded.projectRoot);
  return [
    ...checkWidgetAssetSymbols(sources),
    ...checkViewBaseIncludes(sources, loaded.model.manifests, outputDirOf(loaded.model.project)),
  ];
}

/**
 * @brief A command's diagnostics with the widget rules' added, in §13.9's order.
 *
 * @param diagnostics  The project's own.
 * @param widgetErrors From {@link widgetSourceErrors}.
 */
export function withWidgetErrors(diagnostics: readonly Diagnostic[], widgetErrors: readonly Diagnostic[]): readonly Diagnostic[] {
  return widgetErrors.length === 0 ? diagnostics : [...diagnostics, ...widgetErrors].sort(compareDiagnostics);
}
