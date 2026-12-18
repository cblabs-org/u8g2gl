/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/format-display.test.ts
 * Purpose: Unit tests for display query result formatting matching design_spec §5.2.
 * Description: Tests identify, source, compare, and catalogue summary formatters,
 *              verifying tabular output, RAM classifications, and negative messages.
 */

import { describe, expect, it } from 'vitest';
import { CATALOGUE } from '../../src/data/catalogue.js';
import {
  identifyDisplay,
  sourceDisplay,
  compareDisplays,
  enumerateDisplays,
} from '../../src/core/catalogue/query.js';
import {
  formatIdentifyResult,
  formatSourceResult,
  formatCompareResult,
  formatCatalogueSummary,
} from '../../src/node/format-display.js';

describe('format-display (§5.2)', () => {
  describe('formatIdentifyResult', () => {
    it('formats matching displays with geometry, bus, framebuffer and notes', () => {
      const result = identifyDisplay(CATALOGUE, 'SSD1306 128x64 i2c');
      const formatted = formatIdentifyResult(result, { color: false });

      expect(formatted).toContain('Found');
      expect(formatted).toContain('matching display');
      expect(formatted).toContain('128x64');
      expect(formatted).toContain('I2C');
      expect(formatted).toContain('framebuffer: 1024 bytes (16x8 tiles)');
    });

    it('formats negative search results with clear guidance and suggestions', () => {
      const result = identifyDisplay(CATALOGUE, 'NONEXISTENT_CONTROLLER_XYZ');
      const formatted = formatIdentifyResult(result, { color: false });

      expect(formatted).toContain('No matching displays found');
    });
  });

  describe('formatSourceResult', () => {
    it('formats source constraints without fits target', () => {
      const result = sourceDisplay(CATALOGUE, { minWidth: 128, maxWidth: 128, height: 64, bus: 'i2c' });
      const formatted = formatSourceResult(result, { color: false });

      expect(formatted).toContain('SETUP');
      expect(formatted).toContain('GEOMETRY');
      expect(formatted).toContain('BUS');
      expect(formatted).toContain('RAM');
    });

    it('formats source constraints with fits target and headroom classification', () => {
      const result = sourceDisplay(CATALOGUE, { fitsTarget: { boardRam: 520 * 1024 } });
      const formatted = formatSourceResult(result, { color: false });

      expect(formatted).toContain('HEADROOM');
      expect(formatted).toContain('comfortable');
      expect(formatted).toContain('internal SRAM');
    });

    it('handles empty results gracefully', () => {
      const result = sourceDisplay(CATALOGUE, { minWidth: 9999 });
      const formatted = formatSourceResult(result, { color: false });

      expect(formatted).toBe('No displays match the specified constraints.');
    });
  });

  describe('formatSourceResult column widths', () => {
    it('keeps the longest setup name clear of the next column', () => {
      // The 44-wide SETUP column ran a 44-character name into GEOMETRY.
      const result = sourceDisplay(CATALOGUE, { height: 64, bus: 'spi', controllerFamily: 'SSD13' });
      const shown = result.matches.slice(0, 30);
      const longest = Math.max(...shown.map((m) => m.record.setup.length));
      const lines = formatSourceResult(result, { color: false }).split('\n');
      const header = lines.find((line) => line.startsWith('SETUP')) ?? '';
      const geometryColumn = header.indexOf('GEOMETRY');

      expect(longest).toBeGreaterThanOrEqual(44);
      expect(geometryColumn).toBeGreaterThan(longest);
      for (const item of shown) {
        const row = lines.find((line) => line.startsWith(`${item.record.setup} `)) ?? '';
        expect(row.slice(geometryColumn - 1, geometryColumn + 1)).toMatch(/^ \d/);
      }
    });
  });

  describe('formatCompareResult', () => {
    it('formats difference table for two variants', () => {
      const result = compareDisplays(CATALOGUE, [
        'U8G2_SSD1306_128X64_NONAME_F_HW_I2C',
        'U8G2_SSD1306_128X64_NONAME_F_SW_I2C',
      ]);
      const formatted = formatCompareResult(result, { color: false });

      expect(formatted).toContain('Comparison of 2 displays');
      expect(formatted).toContain('FIELD');
      expect(formatted).toContain('bus.wiring');
      expect(formatted).toContain('hardware');
      expect(formatted).toContain('software');
    });

    it('prints every setup name in full, with each value under its own name', () => {
      // Before CLI 0.45.3 the columns were 34 wide and cut names at 32.
      const setups = ['U8G2_SSD1306_128X64_NONAME_F_HW_I2C', 'U8G2_SSD1305_128X64_ADAFRUIT_F_2ND_4W_HW_SPI'];
      const lines = formatCompareResult(compareDisplays(CATALOGUE, setups), { color: false }).split('\n');
      const header = lines.find((line) => line.startsWith('FIELD')) ?? '';

      expect(header).toContain(setups[0]);
      expect(header).toContain(setups[1]);
      const secondColumn = header.indexOf(setups[1] as string);
      const setupRow = lines.find((line) => line.startsWith('setup ')) ?? '';
      expect(setupRow.indexOf(setups[1] as string)).toBe(secondColumn);
      expect(setupRow.slice(0, secondColumn)).toMatch(/ $/);
    });

    it('handles identical displays gracefully', () => {
      const result = compareDisplays(CATALOGUE, [
        'U8G2_SSD1306_128X64_NONAME_F_HW_I2C',
        'U8G2_SSD1306_128X64_NONAME_F_HW_I2C',
      ]);
      const formatted = formatCompareResult(result, { color: false });

      expect(formatted).toBe('Selected displays have identical catalogued attributes.');
    });
  });

  describe('formatCatalogueSummary', () => {
    it('lists every controller geometry in full', () => {
      // GEOMETRIES was cut at 28 characters: 14 controllers lost sizes,
      // SSD1306 most of its 80-character list.
      const lines = formatCatalogueSummary(enumerateDisplays(CATALOGUE), { color: false }).split('\n');
      const byController = new Map<string, Set<string>>();
      for (const d of CATALOGUE) {
        const sizes = byController.get(d.controller) ?? new Set<string>();
        sizes.add(`${d.width}x${d.height}`);
        byController.set(d.controller, sizes);
      }
      for (const [controller, sizes] of byController) {
        const row = lines.find((line) => line.startsWith(`${controller} `)) ?? '';
        expect(row).toContain([...sizes].sort().join(', '));
      }
    });

    it('formats summary table across controllers', () => {
      const displays = enumerateDisplays(CATALOGUE);
      const formatted = formatCatalogueSummary(displays, { color: false });

      expect(formatted).toContain('U8G2 Display Catalogue');
      expect(formatted).toContain('CONTROLLER');
      expect(formatted).toContain('GEOMETRIES');
      expect(formatted).toContain('BUSES');
      expect(formatted).toContain('TOTAL');
      expect(formatted).toContain('SSD1306');
    });
  });
});
