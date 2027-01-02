/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/series-rules.ts
 * Purpose: Holds an element that draws each reading of a series in columns of
 *          its own (its manifest's `column_each`) to a width that has them.
 * Description: Names no element: the manifest says which binding, and while
 *              which of its props has which value ([D-17]).
 *
 * Exports:
 * - seriesDiagnostics(): What is wrong with the series one element draws
 */

import type { EffectiveManifest } from '../manifest/manifest-registry.js';
import { geometryBindingFor, type ResolvedElement } from '../resolver/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { seriesStorage, type SubjectDecl } from '../schema/globals.js';
import { conditionHolds } from '../schema/widget-manifest.js';

/**
 * @brief A warning for each series with more readings than the element that
 *        draws them side by side is pixels wide.
 *
 * @param element  The resolved element.
 * @param manifest Its effective manifest.
 * @param subjects The project's subjects.
 * @param name     Prose naming the element, for messages.
 * @return The diagnostics; none for an element that draws no series so, or
 *         whose width a subject sets.
 */
export function seriesDiagnostics(
  element: ResolvedElement,
  manifest: EffectiveManifest | undefined,
  subjects: readonly SubjectDecl[],
  name: string,
): Diagnostic[] {
  const { node } = element;
  const width = element.geometry.width?.value;
  if (manifest === undefined || width === undefined || node.attributes[geometryBindingFor('width').binding] !== undefined) return [];
  return manifest.api.bindings.flatMap((binding) => {
    if (binding.columnEach === undefined || !conditionHolds(binding.columnEach, (attribute) => node.attributes[attribute], manifest.api.props)) {
      return [];
    }
    const series = subjects.find((subject) => subject.name === node.attributes[binding.name]);
    const length = series === undefined ? undefined : seriesStorage(series)?.length;
    if (series === undefined || length === undefined || length <= width) return [];
    const loc = node.attributeLocs?.[binding.name] ?? node.loc;
    return [
      {
        code: DIAGNOSTIC_CODES.SERIES_TOO_LONG,
        severity: 'warning' as const,
        file: loc?.file ?? '',
        line: loc?.line ?? 1,
        column: loc?.column ?? 1,
        message:
          `${name} is ${width} pixels wide, but series '${series.name}' has ${length} readings, and each is a bar of its own. ` +
          'Some will cover others. Make it wider, use a shorter series, or draw it as a line.',
        offendingText: series.name,
      },
    ];
  });
}
