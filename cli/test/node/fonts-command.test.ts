/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/fonts-command.test.ts
 * Purpose: `u8g2gl fonts` filters U8G2's fonts by the two facts that decide
 *          whether text shows, and says only what the data says.
 */

import { describe, expect, it } from 'vitest';
import { BUILTIN_FONTS, FONT_CHARSETS, STARTING_FONTS } from '../../src/core/catalogue/font-list.js';
import { FONT_SETS } from '../../src/core/catalogue/font-facts.js';
import names from '../../src/data/u8g2-fonts.json' with { type: 'json' };
import { parseFontsArgs, runFontsCommand } from '../../src/node/fonts-command.js';

// run
// What the command prints for a command line.
function run(args: readonly string[], json = false): string {
  const parsed = parseFontsArgs(args);
  if ('error' in parsed) throw new Error(parsed.error);
  const lines: string[] = [];
  runFontsCommand(parsed, json, (line) => lines.push(line));
  return lines.join('\n');
}

describe('u8g2gl fonts', () => {
  it('knows every built-in font, and gives every character set a name of its own', () => {
    expect(BUILTIN_FONTS.map(({ name }) => name).sort()).toEqual([...names].sort());
    // Two postfixes hold "symbols" and keep their own names, so nothing merges.
    expect(FONT_CHARSETS.size).toBe(FONT_SETS.length);
  });

  it('starts with a short list, and says how to see the rest', () => {
    const text = run([]);
    for (const name of STARTING_FONTS) expect(text).toContain(name);
    expect(text.match(/u8g2_font_/g)).toHaveLength(STARTING_FONTS.length);
    expect(text).toContain('u8g2gl fonts --json');
    const { fonts } = JSON.parse(run([], true)) as { fonts: object[] };
    expect(fonts).toHaveLength(names.length);
    // What a name does not say is left out, never null.
    expect(fonts.flatMap((font) => Object.values(font))).not.toContain(null);
  });

  it('filters by height, a range and a character set', () => {
    type Font = (typeof BUILTIN_FONTS)[number];
    const json = (args: string[]): Font[] => (JSON.parse(run(args, true)) as { fonts: Font[] }).fonts;
    const ten = json(['--height', '10', '--charset', 'full']);
    expect(ten.map(({ name }) => name)).toContain('u8g2_font_6x10_tf');
    expect(ten.every((font) => font.height === 10 && font.charset === 'full')).toBe(true);
    const range = json(['--height', '8-12']);
    expect([range[0]?.height, range.at(-1)?.height]).toEqual([8, 12]);
    // The number in the name is not the height.
    expect(BUILTIN_FONTS.find(({ name }) => name === 'u8g2_font_logisoso24_tn')?.height).toBe(29);
    expect(run(['--height', '10'])).toMatch(/^10 +u8g2_font_6x10_mf +full +yes$/m);
    expect(run(['--height', '10'])).toMatch(/^10 +u8g2_font_6x10_tf +full +yes$/m);
    expect(ten.find(({ name }) => name === 'u8g2_font_6x10_tf')?.fixedWidth).toBe(true);
    expect(BUILTIN_FONTS.find(({ name }) => name === 'u8g2_font_helvB08_tf')?.fixedWidth).toBe(false);
    expect(run(['--height', '9999'])).toBe('No built-in font matches.');
  });

  it('refuses what it cannot read, naming the nearest set', () => {
    const refused = (...args: string[]): unknown => parseFontsArgs(args);
    expect(refused('--height', 'tall')).toEqual({ error: "--height takes pixels, such as 10, or a range, such as 8-12; got 'tall'." });
    expect(refused('--height', '12-8')).toHaveProperty('error');
    expect(refused('--height')).toEqual({ error: '--height requires a value.' });
    expect(refused('--charset', 'grek')).toHaveProperty('error', expect.stringContaining('Did you mean: greek?'));
    expect(refused('--colour')).toEqual({ error: 'Unknown option for fonts: --colour' });
    expect(refused('6x10')).toEqual({ error: "fonts takes no names; got '6x10'." });
  });
});
