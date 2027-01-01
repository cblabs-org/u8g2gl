/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/added-errors.ts
 * Purpose: What errors would this edit add? A drop from the Palette is refused
 *          over the answer and a paste reports it, so both ask it here, of the
 *          pipeline the canvas itself runs, rather than each guessing.
 * Description: The project is run whole, as it is and as it would be, and the
 *              errors are compared by code and message: offsets differ by the
 *              edit, so a place cannot tell them apart. An error the project
 *              already has is not added; one more of the same is.
 *
 * Exports:
 * - runAgain():     Run the live pipeline on other texts, in the frame the canvas shows
 * - addedErrors():  The errors one run has that another had not
 */

import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import { frameChoiceOf, runTextPipeline, type CompiledAssets, type TextPipelineResult } from '../pipeline/live-pipeline';
import { ProjectModelCache } from '../project/project-model';
import { withSchemaRaised } from './schema-raise';

/**
 * @brief Runs the live pipeline on `texts` as the canvas would: the same
 *        target, and in widget context the same frame, so a widget's own
 *        problems are judged as the canvas found them. The project's schema
 *        number is the one that will land with the edit (schema-raise.ts).
 *
 * @param base   The canvas's latest run.
 * @param assets The compiled assets that run used.
 * @param file   The file the canvas shows.
 * @param texts  Every project document's text for this run.
 */
export function runAgain(base: TextPipelineResult, assets: CompiledAssets | undefined, file: string, texts: ReadonlyMap<string, string>): TextPipelineResult {
  const frame = base.widget === undefined ? undefined : frameChoiceOf(base.widget);
  return runTextPipeline({ texts: withSchemaRaised(texts, file, base.model.manifests), cache: new ProjectModelCache(), assets, activeFile: file, targetName: base.target?.name, frameOf: () => frame });
}

/**
 * @brief The errors `after` has beyond those `before` had.
 *
 * @param before The run without the edit.
 * @param after  The run with it.
 * @return Them, in `after`'s order.
 */
export function addedErrors(before: Pick<TextPipelineResult, 'diagnostics'>, after: Pick<TextPipelineResult, 'diagnostics'>): Diagnostic[] {
  const keyOf = (d: Diagnostic): string => `${d.code}\n${d.message}`;
  const known = new Map<string, number>();
  for (const d of before.diagnostics) if (d.severity === 'error') known.set(keyOf(d), (known.get(keyOf(d)) ?? 0) + 1);
  return after.diagnostics.filter((d) => {
    if (d.severity !== 'error') return false;
    const left = known.get(keyOf(d)) ?? 0;
    if (left > 0) known.set(keyOf(d), left - 1);
    return left === 0;
  });
}
