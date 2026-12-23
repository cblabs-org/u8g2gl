/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/resolver/arc-extent.test.ts
 * Purpose: Holds the integer port of U8G2's u8g2_draw_arc (arc-extent.ts) to
 *          the real thing. The validator measures an arc by the port, so a port
 *          that drifted, or a U8G2 bump that moved a pixel, would let an arc
 *          draw off its container or refuse one that does not. The table it
 *          compares against is written by test/test_arc_boxes.cpp from real
 *          U8G2 pixels, and that C++ test fails when U8G2 stops matching it.
 * Description: Every entry of test/fixtures/u8g2-arc-boxes.json against
 *              arcPixelBox(); the angle conversion at the quarters and for the
 *              empty, sub-step and full sweeps, mirroring test_draw.cpp's stub
 *              tests of the runtime; and drawnExtent() of resolved arcs, literal
 *              and bound.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  arcPixelBox,
  drawnExtent,
  orientedDisplay,
  resolveScreens,
  u8g2ArcAngles,
} from '../../src/core/resolver/index.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import type { Globals } from '../../src/core/schema/globals.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

const TABLE = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'u8g2-arc-boxes.json');

/** One table line: radius, width, start, end, then the box when anything is drawn. */
type TableEntry = readonly number[];

describe('the arc port against real U8G2 (test/test_arc_boxes.cpp)', () => {
  const table = JSON.parse(readFileSync(TABLE, 'utf8')) as { boxes: TableEntry[] };

  it('the table is the full grid, drawn and empty sweeps both', () => {
    expect(table.boxes.length).toBe(8 * 2 * 16 * 16);
    expect(table.boxes.some((entry) => entry.length === 4)).toBe(true);
    expect(table.boxes.some((entry) => entry.length === 8)).toBe(true);
  });

  it('every box the port computes equals the one U8G2 lit', () => {
    const mismatches: string[] = [];
    for (const entry of table.boxes) {
      const [radius = 0, width = 0, start = 0, end = 0, ...box] = entry;
      const port = arcPixelBox(radius, start, end, width);
      const got = port === undefined ? [] : [port.minX, port.maxX, port.minY, port.maxY];
      if (JSON.stringify(got) !== JSON.stringify(box)) {
        mismatches.push(`r=${radius} w=${width} ${start}->${end}: U8G2 ${JSON.stringify(box)}, port ${JSON.stringify(got)}`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe('u8g2ArcAngles: the conversion u8g2gl_draw_arc() makes', () => {
  it('converts each clockwise quarter to U8G2’s anticlockwise sweep, ends swapped', () => {
    expect(u8g2ArcAngles(0, 90)).toEqual({ start: 192, end: 0 });
    expect(u8g2ArcAngles(90, 180)).toEqual({ start: 128, end: 192 });
    expect(u8g2ArcAngles(180, 270)).toEqual({ start: 64, end: 128 });
    expect(u8g2ArcAngles(270, 360)).toEqual({ start: 0, end: 64 });
  });

  it('a whole turn or more is U8G2’s full ring', () => {
    for (const [start, end] of [[0, 360], [45, 405], [-10, 350], [0, 720]] as const) {
      expect(u8g2ArcAngles(start, end)).toEqual({ start: 0, end: 0 });
    }
  });

  it('an empty sweep and a sub-step sweep draw nothing', () => {
    for (const [start, end] of [[45, 45], [0, 0], [360, 0], [90, -270], [1, 2]] as const) {
      expect(u8g2ArcAngles(start, end)).toBeUndefined();
    }
    expect(arcPixelBox(20, 1, 2, 3)).toBeUndefined();
  });

  it('normalises angles outside 0–360, as a bound value is', () => {
    expect(u8g2ArcAngles(-90, 0)).toEqual(u8g2ArcAngles(270, 360));
    expect(u8g2ArcAngles(450, 540)).toEqual(u8g2ArcAngles(90, 180));
  });

  it('a degenerate radius or thickness draws nothing, and thickness clamps to the radius', () => {
    expect(arcPixelBox(0, 0, 360, 1)).toBeUndefined();
    expect(arcPixelBox(10, 0, 360, 0)).toBeUndefined();
    expect(arcPixelBox(3, 0, 360, 10)).toEqual(arcPixelBox(3, 0, 360, 3));
  });
});

describe('drawnExtent of an arc (§7.2, ruling 6)', () => {
  const globals: Globals = { consts: [], subjects: [], styles: [], fonts: [], images: [] };
  const record = CATALOGUE.find((candidate) => candidate.setup === 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C');
  const display = orientedDisplay(record!, undefined);

  /** The drawn extent of the one element on a screen holding `element`. */
  function extentOf(element: string): ReturnType<typeof drawnExtent> {
    const parsed = parseScreenFile(`<screen name="home">\n  <view>\n    ${element}\n  </view>\n</screen>\n`, 'screens/home.xml');
    const manifests = frameworkRegistry();
    const resolved = resolveScreens({ globals, screens: [parsed.value!], manifests, display });
    const first = resolved.screens[0]!.elements[0]!;
    return drawnExtent(first, manifests.get(first.node.tag));
  }

  it('a quarter reaches only its own side of the centre', () => {
    const extent = extentOf('<u8g2gl_arc name="q" x="0" y="0" radius="20" start_angle="0" end_angle="90" />');
    expect(extent.horizontal?.min.value).toBe(0);
    expect(extent.horizontal?.max.value).toBe(20);
    expect(extent.vertical?.min.value).toBe(0);
    expect(extent.vertical?.max.value).toBe(20);
  });

  it('the defaults, 0 to 360, are the whole ring', () => {
    const extent = extentOf('<u8g2gl_arc name="r" x="30" y="30" radius="20" />');
    expect([extent.horizontal?.min.value, extent.horizontal?.max.value]).toEqual([10, 50]);
    expect([extent.vertical?.min.value, extent.vertical?.max.value]).toEqual([10, 50]);
  });

  it('a bound angle is measured as the whole circle', () => {
    const extent = extentOf('<u8g2gl_arc name="b" x="30" y="30" radius="20" end_angle="90" bind_end_angle="angle" />');
    expect([extent.horizontal?.min.value, extent.horizontal?.max.value]).toEqual([10, 50]);
    expect([extent.vertical?.min.value, extent.vertical?.max.value]).toEqual([10, 50]);
  });

  it('an empty sweep draws nothing along either axis', () => {
    const extent = extentOf('<u8g2gl_arc name="e" x="30" y="30" radius="20" start_angle="45" end_angle="45" />');
    expect(extent.horizontal).toBeUndefined();
    expect(extent.vertical).toBeUndefined();
  });
});
