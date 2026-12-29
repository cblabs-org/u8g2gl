/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/fonts-command.ts
 * Purpose: `u8g2gl fonts` — U8G2's built-in fonts by height and by character
 *          set, so a font that fits is chosen from the list rather than from
 *          the number in its name.
 * Description: `parseFontsArgs` turns the command line into options.
 *              `runFontsCommand` prints the fonts that match. With no filter
 *              the text is a short list of starting fonts, because two thousand
 *              names help nobody at a terminal; `--json` always gives every
 *              match, as `{ "fonts": [...] }`, a font without what its name
 *              does not say. The data is core/catalogue/font-list.ts's.
 *
 * Exports:
 * - FontsArgs:         The parsed command line
 * - parseFontsArgs():  Parse it, or say why it is wrong
 * - runFontsCommand(): Run it
 */

import { findClosest } from '../core/catalogue/edit-distance.js';
import { BUILTIN_FONTS, FONT_CHARSETS, STARTING_FONTS, type BuiltinFont } from '../core/catalogue/font-list.js';

/** The parsed `fonts` command line. */
export interface FontsArgs {
  /** The least and greatest height wanted, in pixels; any when undefined. */
  readonly height: { readonly min: number; readonly max: number } | undefined;
  /** A name in `FONT_CHARSETS`; any when undefined. */
  readonly charset: string | undefined;
}

/**
 * @brief Parses `fonts [--height <px>|<min>-<max>] [--charset <name>]`.
 *
 * @param args Subcommand arguments, global flags already removed.
 * @return The options, or `{ error }` with the message for a usage error.
 */
export function parseFontsArgs(args: readonly string[]): FontsArgs | { readonly error: string } {
  let height: FontsArgs['height'];
  let charset: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg !== '--height' && arg !== '--charset') {
      return { error: arg.startsWith('-') ? `Unknown option for fonts: ${arg}` : `fonts takes no names; got '${arg}'.` };
    }
    const value = args[++i];
    if (value === undefined || value.startsWith('-')) return { error: `${arg} requires a value.` };
    if (arg === '--height') {
      const match = /^(\d+)(?:-(\d+))?$/.exec(value);
      const min = Number(match?.[1]);
      const max = Number(match?.[2] ?? match?.[1]);
      if (match === null || min > max) return { error: `--height takes pixels, such as 10, or a range, such as 8-12; got '${value}'.` };
      height = { min, max };
    } else {
      if (!FONT_CHARSETS.has(value)) {
        const names = [...FONT_CHARSETS.keys()];
        const [nearest] = findClosest(value, names);
        const hint = nearest === undefined ? '' : ` Did you mean: ${nearest}?`;
        return { error: `--charset '${value}' is not a character set.${hint} It is one of: ${names.join(', ')}.` };
      }
      charset = value;
    }
  }
  return { height, charset };
}

/**
 * @brief Prints the built-in fonts that match.
 *
 * @param args From {@link parseFontsArgs}.
 * @param json Whether to print JSON: one object with every match.
 * @param out  Where a line goes.
 */
export function runFontsCommand(args: FontsArgs, json: boolean, out: (line: string) => void): void {
  const { height, charset } = args;
  const matches = BUILTIN_FONTS.filter(
    (font) => (height === undefined || (font.height >= height.min && font.height <= height.max)) && (charset === undefined || font.charset === charset),
  );
  if (json) {
    const fonts = matches.map(({ charset: set, fixedWidth, ...font }) => ({
      ...font,
      ...(set === null ? {} : { charset: set }),
      ...(fixedWidth === null ? {} : { fixedWidth }),
    }));
    out(JSON.stringify({ fonts }, null, 2));
    return;
  }
  const unfiltered = height === undefined && charset === undefined;
  const shown = unfiltered ? matches.filter((font) => STARTING_FONTS.includes(font.name)) : matches;
  if (shown.length === 0) {
    out('No built-in font matches.');
    return;
  }
  out(unfiltered ? `Good fonts to start with, of U8G2's ${matches.length}:\n` : `${shown.length} font(s):\n`);
  out(fontTable(shown));
  out(
    '\nHeight is in pixels, from the top of the tallest character to the bottom of the lowest: ' +
      'an element at least that tall cuts none off.',
  );
  if (unfiltered) {
    const [text, custom] = [[...FONT_CHARSETS].slice(0, 5), [...FONT_CHARSETS.keys()].slice(5)];
    out(`Character sets: ${text.map(([, label]) => label).join('; ')}. Also ${custom.join(', ')}.`);
    out('See more with --height <px> or --height <min>-<max>, and --charset <name>. All of them: u8g2gl fonts --json');
  }
}

// fontTable
// One line a font, its columns as wide as what they hold.
function fontTable(fonts: readonly BuiltinFont[]): string {
  const rows = [
    ['Height', 'Font', 'Character set', 'Fixed width', ''],
    ...fonts.map((font) => [`${font.height}`, font.name, font.charset ?? 'not known', font.fixedWidth === true ? 'yes' : 'not stated', font.large ? 'needs U8G2_USE_LARGE_FONTS' : '']),
  ];
  const widths = [0, 1, 2, 3].map((column) => Math.max(...rows.map((row) => row[column]?.length ?? 0)));
  return rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join('  ').trimEnd()).join('\n');
}
