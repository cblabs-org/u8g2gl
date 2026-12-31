/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/forms/font-picker-model.ts
 * Purpose: What the font picker offers (ui_spec §6.4): every built-in U8G2
 *          font with the facts its name and data carry — width, height,
 *          character set, glyph box — and a search and filters over them, so an
 *          author can find "a tiny fixed-width font" among 2039 names
 *          without knowing U8G2's naming scheme. Fonts the project already
 *          declares are marked, and so are U8G2's large fonts, which a build
 *          without `U8G2_USE_LARGE_FONTS` refuses (§14.1): marked rather than
 *          hidden, because the ESP and ARM boards U8G2 enables them on can use
 *          them, with a filter to hide them for a board that cannot.
 * Description: Pure functions over the font list (`u8g2-fonts.json`), the
 *              tables of heights and widths (`u8g2-font-heights.json`,
 *              `u8g2-font-widths.json`) and core's
 *              `fontFacts()`, so the search and filters are unit-tested
 *              without a browser. The search matches as the display picker's
 *              does (display-picker-model.ts, `searchSetups`): every word of
 *              the query inside the name, shortest names first. Whether a font is
 *              fixed-width comes from its measured characters, never its name:
 *              more than half of U8G2's fixed-width fonts do not say so there.
 *
 * Exports:
 * - U8G2_FONT_LIST_WIKI:  U8G2's gallery of every font, which the picker links
 * - LARGE_FONT_BADGE:     What a large font's row and facts say
 * - LARGE_FONT_TOOLTIP:   The badge's explanation
 * - FontRow:              One font as the picker lists it
 * - FontFilter:           The picker's filters
 * - NO_FILTER:            Filters that keep every font
 * - FontOrder:            How the rows are ordered
 * - FONT_SIZES:           The sizes offered by name, each a range of heights
 * - isFixedWidth():       Whether every character of a font is equally wide
 * - widthsOf():           One font's widths, from the table
 * - fontRows():           Every built-in font, with its facts
 * - filterFonts():        The rows a query and filters keep, best first
 * - setOptions():         The character sets the filter offers, with counts
 * - heightRange():        The lowest and highest height in a list of rows
 * - factsLine():          A row's facts as one line of text
 * - declaredBuiltins():   The `<builtin>` names a form declares
 */

import { FONT_SETS, fontFacts, type FontBox, type FontSet } from '@u8g2gl/core/catalogue/index.js';
import type { FormModel, FormNode } from './form-model';

/** U8G2's gallery of every font, rendered: linked for the full picture. */
export const U8G2_FONT_LIST_WIKI = 'https://github.com/olikraus/u8g2/wiki/fntlistall';

/** What a large font's row and current-font facts say. */
export const LARGE_FONT_BADGE = 'large (over 32 KB): needs U8G2_USE_LARGE_FONTS';

/**
 * The badge's explanation. It names the platforms in the broad terms U8G2's
 * own comment does and points at `u8g2.h`, so it stays true as U8G2's exact
 * list changes.
 */
export const LARGE_FONT_TOOLTIP =
  'U8G2 enables U8G2_USE_LARGE_FONTS itself on unix, ARM and ESP targets (see u8g2.h). ' +
  'A build without it stops with an error naming this font.';

/** One font as the picker lists it. */
export interface FontRow {
  readonly name: string;
  /** Its narrowest and widest character, in pixels; undefined when the table has none. */
  readonly widths: readonly [number, number] | undefined;
  /** Pixel height of the glyph box, or undefined when the table has none. */
  readonly height: number | undefined;
  readonly box: FontBox | undefined;
  readonly set: FontSet | undefined;
  /** True when the project's globals already declare it. */
  readonly declared: boolean;
  /** True for one of U8G2's large fonts (`fontFacts().large`). */
  readonly large: boolean;
}

/** The picker's filters. A bound or choice left undefined filters nothing. */
export interface FontFilter {
  readonly minHeight?: number;
  readonly maxHeight?: number;
  /** A character set's code (`r`, `cyrillic`), or `'unknown'` for undecoded ones. */
  readonly set?: string;
  /** Fonts whose characters are all equally wide, or the others. */
  readonly width?: 'fixed' | 'proportional';
  /** One glyph box's code. */
  readonly box?: FontBox['code'];
  /** True to leave out U8G2's large fonts ("Hide large fonts", off by default). */
  readonly hideLarge?: boolean;
}

/** Filters that keep every font. */
export const NO_FILTER: FontFilter = {};

/** How the rows are ordered: the list's own order, or a search's best first; or the smallest characters first. */
export type FontOrder = 'name' | 'smallest';

/** The sizes offered by name: each a range of heights, which covers every font once. */
export const FONT_SIZES: ReadonlyArray<{ readonly id: string; readonly label: string; readonly min: number | undefined; readonly max: number | undefined }> = [
  { id: 'tiny', label: 'tiny (up to 6 px)', min: undefined, max: 6 },
  { id: 'small', label: 'small (7 to 10 px)', min: 7, max: 10 },
  { id: 'medium', label: 'medium (11 to 16 px)', min: 11, max: 16 },
  { id: 'large', label: 'large (17 to 30 px)', min: 17, max: 30 },
  { id: 'huge', label: 'very large (over 30 px)', min: 31, max: undefined },
];

/** @brief Whether every character of a font is equally wide; false when its widths are not known. */
export function isFixedWidth(widths: FontRow['widths']): boolean {
  return widths !== undefined && widths[0] === widths[1];
}

/**
 * @brief One font's narrowest and widest character, or undefined when the table has none.
 * @param table `u8g2-font-widths.json`.
 * @param name  The font.
 */
export function widthsOf(table: Readonly<Record<string, readonly number[]>>, name: string): FontRow['widths'] {
  const [narrowest, widest] = table[name] ?? [];
  return narrowest === undefined || widest === undefined ? undefined : [narrowest, widest];
}

/**
 * @brief Every built-in font, in the list's order, with its facts.
 *
 * @param fonts     The font names (`u8g2-fonts.json`).
 * @param heights   Each font's height (`u8g2-font-heights.json`).
 * @param widths    Each font's narrowest and widest character (`u8g2-font-widths.json`).
 * @param declared  The `<builtin>` names the project declares.
 */
export function fontRows(fonts: readonly string[], heights: Readonly<Record<string, number>>, widths: Readonly<Record<string, readonly number[]>>, declared: ReadonlySet<string>): FontRow[] {
  return fonts.map((name) => {
    const facts = fontFacts(name);
    return { name, widths: widthsOf(widths, name), height: heights[name], box: facts.box, set: facts.set, declared: declared.has(name), large: facts.large };
  });
}

// keeps
// Whether a row passes every filter that is set.
function keeps(row: FontRow, filter: FontFilter): boolean {
  if (filter.minHeight !== undefined && (row.height === undefined || row.height < filter.minHeight)) return false;
  if (filter.maxHeight !== undefined && (row.height === undefined || row.height > filter.maxHeight)) return false;
  if (filter.set !== undefined && (row.set?.code ?? 'unknown') !== filter.set) return false;
  if (filter.width !== undefined && isFixedWidth(row.widths) !== (filter.width === 'fixed')) return false;
  if (filter.box !== undefined && row.box?.code !== filter.box) return false;
  if (filter.hideLarge === true && row.large) return false;
  return true;
}

// smallerFirst
// Orders rows by height, then by their widest character, then by name.
function smallerFirst(a: FontRow, b: FontRow): number {
  const by = (of: (row: FontRow) => number | undefined): number => (of(a) ?? Infinity) - (of(b) ?? Infinity) || 0;
  return by((row) => row.height) || by((row) => row.widths?.[1]) || a.name.localeCompare(b.name, 'en');
}

/**
 * @brief The rows a query and filters keep.
 *
 * With a query, every word of it (split on spaces and underscores, any case)
 * must appear in the name, and the shortest names come first, as the display
 * search ranks setups. With no query the rows keep the list's order.
 *
 * @param rows    From fontRows().
 * @param query   What the author typed.
 * @param filter  The filters set.
 * @param limit   How many rows to return at most.
 * @param order   `smallest` puts the smallest first, whatever the query.
 * @return The kept rows, and how many there were before the limit.
 */
export function filterFonts(rows: readonly FontRow[], query: string, filter: FontFilter, limit = 60, order: FontOrder = 'name'): { readonly rows: readonly FontRow[]; readonly total: number } {
  const words = query
    .toLowerCase()
    .split(/[\s_]+/)
    .filter((word) => word !== '');
  let kept = rows.filter((row) => keeps(row, filter) && words.every((word) => row.name.toLowerCase().includes(word)));
  if (order === 'smallest') kept = [...kept].sort(smallerFirst);
  else if (words.length > 0) kept = [...kept].sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name, 'en'));
  return { rows: kept.slice(0, limit), total: kept.length };
}

/**
 * @brief The character sets the set filter offers: each one some row carries,
 *        in the table's order, then "unknown" if any row is undecoded.
 */
export function setOptions(rows: readonly FontRow[]): readonly { readonly code: string; readonly label: string; readonly count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.set?.code ?? 'unknown', (counts.get(row.set?.code ?? 'unknown') ?? 0) + 1);
  // 'symbol' and 'symbols' share a label but stay two options, because they
  // are two postfixes in U8G2; a shared label is told apart by its postfix.
  const sharedLabel = (set: FontSet): boolean => FONT_SETS.some((other) => other !== set && other.label === set.label);
  const known = FONT_SETS.filter((set) => counts.has(set.code)).map((set) => ({
    code: set.code,
    label: sharedLabel(set) ? `${set.label} (_${set.code})` : set.label,
    count: counts.get(set.code) ?? 0,
  }));
  const unknown = counts.get('unknown');
  return unknown === undefined ? known : [...known, { code: 'unknown', label: 'unknown', count: unknown }];
}

/** @brief The lowest and highest height among rows that have one. */
export function heightRange(rows: readonly FontRow[]): { readonly min: number; readonly max: number } {
  const heights = rows.map((row) => row.height).filter((height): height is number => height !== undefined);
  return heights.length === 0 ? { min: 0, max: 0 } : { min: Math.min(...heights), max: Math.max(...heights) };
}

// widthFact
// What a row says of its widths: `fixed width, 5 px` or `proportional, 2–11 px`.
function widthFact(widths: FontRow['widths']): string {
  if (widths === undefined) return 'width unknown';
  return isFixedWidth(widths) ? `fixed width, ${widths[0]} px` : `proportional, ${widths[0]}–${widths[1]} px`;
}

/** @brief A row's facts as one line: `10 px high · fixed width, 6 px · reduced (ASCII 32–127) · transparent`, unknowns said as such. */
export function factsLine(row: Pick<FontRow, 'height' | 'widths' | 'set' | 'box'>): string {
  return [
    row.height === undefined ? 'height unknown' : `${row.height} px high`,
    widthFact(row.widths),
    row.set === undefined ? 'character set unknown' : row.set.label,
    row.box === undefined ? 'glyph box unknown' : row.box.label,
  ].join(' · ');
}

/**
 * @brief The `<builtin>` names a form declares, wherever in it they are.
 *
 * Read from the form, not the last run, so the picker's marks follow the text
 * as it is typed.
 *
 * @param model  The form, or undefined before the first read.
 */
export function declaredBuiltins(model: FormModel | undefined): ReadonlySet<string> {
  const names = new Set<string>();
  const visit = (node: FormNode): void => {
    if (node.element.id === 'font-builtin') {
      const name = node.fields.find((field) => field.attribute.name === 'name')?.value;
      if (name !== undefined && name !== '') names.add(name);
    }
    node.parts.forEach(visit);
    node.lists.forEach((list) => list.items.forEach(visit));
  };
  for (const section of model?.sections ?? []) {
    if (section.node !== undefined) visit(section.node);
    section.list?.items.forEach(visit);
  }
  return names;
}
