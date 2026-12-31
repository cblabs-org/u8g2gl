/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/range-rules.ts
 * Purpose: Holds an element with a range of whole numbers (its manifest's
 *          `<range>`) to one that means something, and the number it writes to
 *          a format the runtime understands and a box it fits.
 * Description: Judges resolved values, so an expression or a `$prop` is judged
 *              by what it comes to. Names no element: the manifest says which
 *              props are the range's and which is a number's format ([D-17]).
 *
 *              The width is a lower bound, the font's narrowest character for
 *              each of the text's, so a warning is never wrong. With a
 *              fixed-width font it is exact.
 *
 * Exports:
 * - rangeDiagnostics(): What is wrong with one element's range and number
 */

import { fontWidths } from '../catalogue/font-widths.js';
import type { EffectiveManifest } from '../manifest/manifest-registry.js';
import { geometryBindingFor, type ResolvedElement } from '../resolver/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { formatNumber, numberFormatProblem } from '../schema/number-format.js';
import { namedStyles } from '../schema/widget-node.js';
import type { StyleScope } from './validate-widget-props.js';

/** The two arrows beside a number, each at its smallest, and a pixel's gap from each. */
const ARROWS = 8;

/**
 * @brief Everything wrong with one element's range and the number it writes.
 *
 * @param element  The resolved element.
 * @param manifest Its effective manifest.
 * @param styles   The named styles in scope, which may give its font.
 * @param name     Prose naming the element, for messages.
 * @return The diagnostics; none for an element with neither.
 */
export function rangeDiagnostics(
  element: ResolvedElement,
  manifest: EffectiveManifest | undefined,
  styles: StyleScope,
  name: string,
): Diagnostic[] {
  const range = manifest?.api.range;
  if (manifest === undefined || range === undefined) return [];
  const { node } = element;
  const diagnostics: Diagnostic[] = [];
  const report = (code: string, severity: Diagnostic['severity'], attribute: string, message: string, text: string): void => {
    const loc = node.attributeLocs?.[attribute] ?? node.loc;
    diagnostics.push({
      code,
      severity,
      file: loc?.file ?? '',
      line: loc?.line ?? 1,
      column: loc?.column ?? 1,
      message,
      offendingText: text,
    });
  };
  // A number the author wrote, once worked out; or the prop's default.
  const written = (attribute: string | undefined): number | undefined =>
    element.properties.find((property) => property.attribute === attribute)?.value?.value;
  const numberOf = (attribute: string): number =>
    written(attribute) ?? Number(manifest.api.props.find((prop) => prop.name === attribute)?.default ?? 0);

  // An extending widget may give an end's name to a prop of its own. The
  // manifest then no longer says what the range is, so nothing is judged by it.
  const known = [range.min, range.max].every((end) =>
    manifest.api.props.some((prop) => prop.name === end && prop.setter === range.setter),
  );

  // --- Step 1: The lowest below the highest ---
  const lowest = numberOf(range.min);
  const highest = numberOf(range.max);
  if (known && lowest >= highest) {
    const at = written(range.max) === undefined ? range.min : range.max;
    report(
      DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
      'error',
      at,
      `${name} has ${range.min} ${lowest} and ${range.max} ${highest}, so there is nothing to choose between. Make ` +
        `${range.max} the higher of the two.`,
      String(numberOf(at)),
    );
    return diagnostics; // Everything below is judged against the range.
  }

  // --- Step 2: The starting value inside it, when one is written ---
  const start = written(range.value);
  if (known && range.value !== undefined && start !== undefined && (start < lowest || start > highest)) {
    report(
      DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
      'error',
      range.value,
      `'${range.value}' on ${name} is ${start}, outside its range, ${lowest} to ${highest}.`,
      String(start),
    );
  }

  // --- Step 3: A format the runtime understands ---
  const formatProp = manifest.api.props.find((prop) => prop.numberFormat !== undefined);
  if (formatProp?.numberFormat === undefined) return diagnostics;
  const own = node.attributes[formatProp.name];
  const format = typeof own === 'string' ? own : (formatProp.default ?? '%d');
  if (/^\$\w+$/.test(format)) return diagnostics; // Expansion's report.
  const problem = numberFormatProblem(format);
  if (problem !== undefined) {
    report(DIAGNOSTIC_CODES.FORMAT_MISMATCH, 'error', formatProp.name, `'${formatProp.name}' on ${name} ${problem}`, format);
    return diagnostics;
  }

  // --- Step 4: The widest number in the range, in the element's box ---
  const width = element.geometry.width?.value;
  const attribute = (key: string): string | undefined => {
    const value = node.attributes[key];
    return typeof value === 'string' ? value : undefined;
  };
  let font = attribute('font') ?? node.styleOverrides['font'];
  if (font === undefined) {
    for (const style of namedStyles(node)) font = styles.get(style)?.font ?? font;
  }
  const narrowest = font === undefined ? undefined : fontWidths(font)?.narrowest;
  if (!known || width === undefined || narrowest === undefined || attribute(geometryBindingFor('width').binding) !== undefined) return diagnostics;
  const decimals = numberOf(formatProp.numberFormat);
  const texts = [lowest, highest].map((value) => formatNumber(format, decimals, value));
  const widest = texts.reduce((a, b) => ([...b].length > [...a].length ? b : a));
  const needed = [...widest].length * narrowest + ARROWS;
  if (needed > width) {
    report(
      DIAGNOSTIC_CODES.NUMBER_TOO_WIDE,
      'warning',
      'width',
      `${name} is ${width} pixels wide, but '${widest}' and its two arrows need at least ${needed} in ${font}. Make it ` +
        `wider, or use a narrower font.`,
      String(width),
    );
  }
  return diagnostics;
}
