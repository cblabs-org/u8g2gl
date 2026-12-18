/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/format-display.ts
 * Purpose: Formats U8G2 display catalogue query results (§5.2, [D-14]) into human-readable
 *          tables and actionable negative diagnostic messages.
 * Description: Renders tabular output for all four catalogue search modes: identify (free-text
 *              part search with electrical variant disambiguation), source (constraint filtering
 *              with MCU internal SRAM headroom classification), compare (side-by-side differing
 *              fields across constructors), and enumerate (catalogue summary by controller);
 *              and one record as `u8g2gl display <setup>` prints it, with the
 *              pins its constructor takes, since U8G2GL no longer reads any
 *              ([D-22]).
 *
 * Exports:
 * - FormatDisplayOptions: Configuration options for display formatting
 * - formatIdentifyResult(result, options?): Renders identify mode results and negative feedback
 * - formatSourceResult(result, options?): Renders source mode candidate table with RAM budgets
 * - formatCompareResult(result, options?): Renders compare mode difference table
 * - formatCatalogueSummary(displays, options?): Renders catalogue summary by controller family
 * - formatDisplayRecord(record, options?): Renders one record, pins included
 */

import type { DisplayRecord } from '../core/schema/display-record.js';
import type {
  IdentifyResult,
  SourceResult,
  CompareResult,
  RamClassification,
} from '../core/catalogue/query.js';

/**
 * Options for configuring display query formatting.
 */
export interface FormatDisplayOptions {
  /** Whether to enable ANSI colour codes in terminal output. Defaults to false. */
  readonly color?: boolean;
}

/** ANSI escape codes for terminal colouring. */
const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  boldRed: '\x1b[1;31m',
} as const;

/**
 * @brief The width a table column needs: its longest entry, header included.
 *
 * Every table here sizes its columns from what it prints, so no name is cut
 * and none runs into the next column (CLI 0.45.3; the longest setup name is
 * 48 characters, and the fixed widths before were 44 and 34).
 *
 * @param entries Every text the column shows, header included.
 * @return The longest entry's length.
 */
function columnWidth(entries: readonly string[]): number {
  return entries.reduce((widest, entry) => Math.max(widest, entry.length), 0);
}

/**
 * @brief Formats a RAM headroom classification tag with optional colours.
 *
 * @param classification RAM classification ('comfortable' | 'significant' | 'check').
 * @param useColor Whether colour output is enabled.
 * @return Formatted tag string.
 */
function formatClassificationTag(
  classification: RamClassification | undefined,
  useColor: boolean,
): string {
  if (!classification) {
    return '';
  }
  if (!useColor) {
    return classification === 'check' ? 'check headroom' : classification;
  }
  switch (classification) {
    case 'comfortable':
      return `${ANSI.green}comfortable${ANSI.reset}`;
    case 'significant':
      return `${ANSI.yellow}significant${ANSI.reset}`;
    case 'check':
      return `${ANSI.boldRed}check headroom${ANSI.reset}`;
  }
}

/**
 * @brief Mode (a): Formats free-text display identification results (§5.2).
 *
 * If displays match, produces a tabular summary with setup name, geometry, and bus details,
 * followed by static framebuffer memory requirements and electrical variant notes.
 * If no displays match, emits actionable failure diagnostics with near-miss suggestions.
 *
 * @param result IdentifyResult from identifyDisplay.
 * @param options Display formatting options.
 * @return Formatted human-readable string.
 */
export function formatIdentifyResult(
  result: IdentifyResult,
  options?: FormatDisplayOptions,
): string {
  const useColor = options?.color ?? false;

  // --- Step 1: Handle negative results with actionable guidance (§5.2) ---
  if (result.matches.length === 0) {
    const lines: string[] = [];
    if (result.message) {
      lines.push(result.message);
    } else {
      lines.push(`No matching displays found for "${result.query}".`);
    }

    if (result.suggestions.length > 0 && (!result.message || !result.message.includes('Closest family:'))) {
      const formattedSuggestions = result.suggestions.join(', ');
      lines.push(`\nSuggestions: ${formattedSuggestions}`);
    }

    return lines.join('\n');
  }

  // --- Step 2: Format matching displays table ---
  const lines: string[] = [];
  const matchCount = result.matches.length;
  lines.push(`Found ${matchCount} matching display${matchCount === 1 ? '' : 's'}:\n`);

  const shown = result.matches.slice(0, 15);
  const setupWidth = columnWidth(shown.map((d) => d.setup));
  const geomWidth = columnWidth(shown.map((d) => `${d.width}x${d.height}`));
  for (const d of shown) {
    const geom = `${d.width}x${d.height}`;
    const busDesc = `${d.bus.family.toUpperCase()} (${d.bus.wiring})`;
    const padded = d.setup.padEnd(setupWidth);
    const setupName = useColor ? `${ANSI.cyan}${padded}${ANSI.reset}` : padded;
    lines.push(`  ${setupName}  ${geom.padEnd(geomWidth)}  ${busDesc}`);
  }

  // --- Step 3: Format framebuffer size and tile dimensions ---
  const topMatch = result.matches[0];
  if (topMatch) {
    lines.push(
      `\n  framebuffer: ${topMatch.framebufferBytes} bytes (${topMatch.tiles.width}x${topMatch.tiles.height} tiles)`,
    );
  }

  // --- Step 4: Format electrical variant disambiguation notes (§5.2) ---
  for (const note of result.notes) {
    lines.push(`\n  note: ${note}`);
  }

  return lines.join('\n');
}

/**
 * @brief Mode (b): Formats constraint-driven display sourcing results (§5.2).
 *
 * Outputs a table listing display setups, dimensions, communication interfaces, and
 * static framebuffer sizes. If fitsTarget was specified, evaluates RAM headroom
 * against internal SRAM constraints ([D-1], §18).
 *
 * @param result SourceResult from sourceDisplay.
 * @param options Display formatting options.
 * @return Formatted human-readable string.
 */
export function formatSourceResult(
  result: SourceResult,
  options?: FormatDisplayOptions,
): string {
  const useColor = options?.color ?? false;

  if (result.matches.length === 0) {
    return 'No displays match the specified constraints.';
  }

  const lines: string[] = [];
  const matchCount = result.matches.length;
  lines.push(`Found ${matchCount} matching display${matchCount === 1 ? '' : 's'}:\n`);

  const hasFits = result.constraints.fitsTarget !== undefined;
  const shown = result.matches.slice(0, 30);
  const ramOf = (d: DisplayRecord): string => `${(d.framebufferBytes / 1024).toFixed(1)} KB`;
  const setupWidth = columnWidth(['SETUP', ...shown.map((m) => m.record.setup)]);
  const geomWidth = columnWidth(['GEOMETRY', ...shown.map((m) => `${m.record.width}x${m.record.height}`)]);
  const thirdWidth = hasFits
    ? columnWidth(['RAM', ...shown.map((m) => ramOf(m.record))])
    : columnWidth(['BUS', ...shown.map((m) => m.record.bus.family)]);
  const lastHeading = hasFits ? 'HEADROOM' : 'RAM';
  const lastWidth = hasFits
    ? columnWidth([lastHeading, ...shown.map((m) => m.classification ?? '')])
    : columnWidth([lastHeading, ...shown.map((m) => ramOf(m.record))]);
  const header = `${'SETUP'.padEnd(setupWidth)}  ${'GEOMETRY'.padEnd(geomWidth)}  ${(hasFits ? 'RAM' : 'BUS').padEnd(thirdWidth)}  ${lastHeading}`;

  lines.push(useColor ? `${ANSI.bold}${header}${ANSI.reset}` : header);
  lines.push('-'.repeat(setupWidth + geomWidth + thirdWidth + lastWidth + 6));

  for (const item of shown) {
    const d = item.record;
    const geom = `${d.width}x${d.height}`.padEnd(geomWidth);
    const setupName = d.setup.padEnd(setupWidth);

    if (hasFits) {
      const tag = formatClassificationTag(item.classification, useColor);
      lines.push(`${setupName}  ${geom}  ${ramOf(d).padEnd(thirdWidth)}  ${tag}`);
    } else {
      lines.push(`${setupName}  ${geom}  ${d.bus.family.padEnd(thirdWidth)}  ${ramOf(d)}`);
    }
  }

  if (hasFits) {
    lines.push('\nClassification is framebuffer vs. what a bare ESP32 can spare alongside');
    lines.push('WiFi and TLS. Note that PSRAM does not help here — the framebuffer must');
    lines.push('stay in internal SRAM ([D-1]).');
  }

  return lines.join('\n');
}

/**
 * @brief Mode (c): Formats display setup comparison into a difference-only table (§5.2).
 *
 * Highlights only those attributes that differ between two or more displays
 * (e.g. electrical variant, bus wiring, driver symbol).
 *
 * @param result CompareResult from compareDisplays.
 * @param options Display formatting options.
 * @return Formatted human-readable string.
 */
export function formatCompareResult(
  result: CompareResult,
  options?: FormatDisplayOptions,
): string {
  const useColor = options?.color ?? false;
  const lines: string[] = [];

  // --- Step 1: Report missing setups ---
  if (result.notFound.length > 0) {
    const warnPrefix = useColor ? `${ANSI.yellow}Warning:${ANSI.reset}` : 'Warning:';
    lines.push(`${warnPrefix} Setups not found: ${result.notFound.join(', ')}`);
  }

  const diffKeys = Object.keys(result.differences);
  if (diffKeys.length === 0) {
    lines.push('Selected displays have identical catalogued attributes.');
    return lines.join('\n');
  }

  // --- Step 2: Tabulate differing fields ---
  const count = result.records.length;
  lines.push(`Comparison of ${count} displays (showing differing fields):\n`);

  // Each display's column is as wide as its setup name or its longest value,
  // so every name is printed in full and every value sits under its own name.
  const keys = diffKeys.sort();
  const fieldColWidth = columnWidth(['FIELD', ...keys]);
  const colWidths = result.records.map((record, column) =>
    columnWidth([record.setup, ...keys.map((key) => String((result.differences[key] ?? [])[column]))]),
  );
  const row = (first: string, cells: readonly string[]): string =>
    [first.padEnd(fieldColWidth), ...cells.map((cell, column) => cell.padEnd(colWidths[column] ?? 0))]
      .join('  ')
      .trimEnd();

  const headerLine = row('FIELD', result.records.map((r) => r.setup));
  lines.push(useColor ? `${ANSI.bold}${headerLine}${ANSI.reset}` : headerLine);
  lines.push('-'.repeat(fieldColWidth + colWidths.reduce((sum, width) => sum + width + 2, 0)));

  for (const key of keys) {
    const values = result.differences[key] ?? [];
    lines.push(row(key, values.map((v) => String(v))));
  }

  return lines.join('\n');
}

/**
 * @brief Mode (d): Formats display catalogue summary by controller family (§5.2).
 *
 * Groups displays by controller and prints total counts, supported resolutions,
 * and supported bus interfaces.
 *
 * @param displays Array of catalogued DisplayRecord objects.
 * @param options Display formatting options.
 * @return Formatted summary table string.
 */
export function formatCatalogueSummary(
  displays: readonly DisplayRecord[],
  options?: FormatDisplayOptions,
): string {
  const useColor = options?.color ?? false;

  // --- Step 1: Aggregate by controller family ---
  const controllers = new Map<
    string,
    { geometries: Set<string>; buses: Set<string>; count: number }
  >();

  for (const d of displays) {
    let entry = controllers.get(d.controller);
    if (!entry) {
      entry = { geometries: new Set(), buses: new Set(), count: 0 };
      controllers.set(d.controller, entry);
    }
    entry.geometries.add(`${d.width}x${d.height}`);
    entry.buses.add(d.bus.family);
    entry.count++;
  }

  // --- Step 2: Build summary table ---
  const lines: string[] = [];
  lines.push(
    `U8G2 Display Catalogue (${displays.length} displays across ${controllers.size} controllers)\n`,
  );

  // GEOMETRIES is the last column, printed in full: some controllers have a
  // dozen sizes (SSD1306's list is 80 characters), which a fixed-width middle
  // column could only cut.
  const rows = Array.from(controllers.keys())
    .sort()
    .map((ctrl) => {
      const entry = controllers.get(ctrl);
      return {
        ctrl,
        buses: Array.from(entry?.buses ?? []).sort().join(', '),
        total: String(entry?.count ?? 0),
        geoms: Array.from(entry?.geometries ?? []).sort().join(', '),
      };
    });
  const ctrlWidth = columnWidth(['CONTROLLER', ...rows.map((r) => r.ctrl)]);
  const busWidth = columnWidth(['BUSES', ...rows.map((r) => r.buses)]);
  const totalWidth = columnWidth(['TOTAL', ...rows.map((r) => r.total)]);
  const geomsWidth = columnWidth(['GEOMETRIES', ...rows.map((r) => r.geoms)]);

  const header = `${'CONTROLLER'.padEnd(ctrlWidth)}  ${'BUSES'.padEnd(busWidth)}  ${'TOTAL'.padStart(totalWidth)}  GEOMETRIES`;
  lines.push(useColor ? `${ANSI.bold}${header}${ANSI.reset}` : header);
  lines.push('-'.repeat(ctrlWidth + busWidth + totalWidth + geomsWidth + 6));

  for (const r of rows) {
    lines.push(`${r.ctrl.padEnd(ctrlWidth)}  ${r.buses.padEnd(busWidth)}  ${r.total.padStart(totalWidth)}  ${r.geoms}`);
  }

  return lines.join('\n');
}

/**
 * @brief Formats one catalogue record as `u8g2gl display <setup>` prints it.
 *
 * Every fact the record holds a board needs: the controller, the panel's own
 * size (before any rotation), the bus family and wiring, each pin the
 * constructor takes in U8G2's order with the optional ones marked, and the
 * framebuffer. The last line names `--snippet`, which writes the board-side
 * code from the same record.
 *
 * @param record  The record.
 * @param options Display formatting options.
 * @return The formatted text, without a trailing newline.
 */
export function formatDisplayRecord(record: DisplayRecord, options?: FormatDisplayOptions): string {
  const useColor = options?.color ?? false;
  const label = (text: string): string => (useColor ? `${ANSI.dim}${text.padEnd(12)}${ANSI.reset}` : text.padEnd(12));
  const pins =
    record.bus.pins.length === 0
      ? 'none'
      : record.bus.pins.map((pin) => (pin.optional ? `${pin.name} (optional: U8X8_PIN_NONE)` : pin.name)).join(', ');
  const lines = [
    useColor ? `${ANSI.bold}${record.setup}${ANSI.reset}` : record.setup,
    `${label('controller')} ${record.controller}`,
    `${label('size')} ${record.width}x${record.height} (native, before rotation)`,
    `${label('bus')} ${record.bus.family}, ${record.bus.raw} (${record.bus.wiring})`,
    `${label('pins')} ${pins}`,
    `${label('framebuffer')} ${record.framebufferBytes} bytes (${record.tiles.width}x${record.tiles.height} tiles)`,
    '',
    `Pins and bus are configured by your firmware's board; U8G2GL describes the panel.`,
    `Board-side code: u8g2gl display ${record.setup} --snippet [--rotation <r>] [--target <name>]`,
  ];
  return lines.join('\n');
}
