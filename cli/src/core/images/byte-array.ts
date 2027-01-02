/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/images/byte-array.ts
 * Purpose: Reads bitmaps out of C that somebody pasted: finds every list of
 *          byte literals and turns one into an `XbmImage` in whichever layout
 *          it was written. Unlike `parseXbm()`, which reads one well-formed
 *          file, this has to cope with whatever another project, tool or web
 *          page holds, and with hostile text.
 * Description: One pass cuts the text into tokens, reading comments and
 *              `#define` lines on the way; a second walks the braces with an
 *              explicit stack. Both are linear in the text, and no regular
 *              expression here can backtrack over an unbounded run, so a large
 *              or hostile paste cannot stall the page. Nothing is compiled or
 *              evaluated: a macro or a cast inside a list leaves the list out.
 *
 * Exports:
 * - PastedArray:     One list of bytes, its name and size, or why it is unusable
 * - PastedSize:      A width and height the text named
 * - ByteLayout:      'row-lsb' | 'row-msb' | 'column-lsb'
 * - ArrayImage:      The converted image, and how many bytes were left over
 * - findByteArrays(): Every byte list in a piece of C, in order
 * - arrayToXbm():    One list, in a layout and size, as an `XbmImage`
 */

import type { XbmImage, XbmParseError } from './xbm.js';

/** A width and height in pixels, as the text names them. */
export interface PastedSize {
  /** Pixels across. */
  readonly width: number;
  /** Pixels down. */
  readonly height: number;
}

/** One `{ ... }` list of byte literals found in pasted C. */
export interface PastedArray {
  /** The identifier it is declared as; absent for a bare list. */
  readonly name?: string;
  /** The byte values in order; empty when `reason` is set. */
  readonly bytes: readonly number[];
  /** The size the text gives for it, if it gives one. */
  readonly size?: PastedSize;
  /** Why it cannot be used as a bitmap; absent when it can. */
  readonly reason?: string;
}

/**
 * How bytes map to pixels: `row-lsb` is XBM (rows, leftmost pixel in bit 0),
 * `row-msb` is rows with the leftmost pixel in bit 7, and `column-lsb` is pages
 * of eight rows, each byte a column with its top pixel in bit 0.
 */
export type ByteLayout = 'row-lsb' | 'row-msb' | 'column-lsb';

/** A converted array. */
export interface ArrayImage extends XbmImage {
  /** Bytes in the list beyond those the size needs, which were ignored. */
  readonly extraBytes: number;
}

/** The longest text read, in characters (4 MB of ASCII). */
const MAX_TEXT = 4 * 1024 * 1024;

/**
 * The longest identifier taken as an array's name. Every list nested in one
 * declaration repeats its name's size lookup, so an unbounded name would make
 * the work quadratic.
 */
const MAX_NAME = 256;

/** The most pixels one image may have. */
const MAX_PIXELS = 50_000_000;

/** Type words whose elements are wider than a byte, so the values are not pixels eight at a time. */
const WIDE_TYPES = new Set([
  'uint16_t', 'int16_t', 'uint32_t', 'int32_t', 'uint64_t', 'int64_t',
  'short', 'int', 'long', 'float', 'double', 'word', 'dword',
]);

/** Placement macros that sit in a declaration and are not its name. */
const ATTRIBUTE_WORDS = new Set(['PROGMEM', 'U8X8_PROGMEM', 'U8G2_PROGMEM', 'IRAM_ATTR', 'DRAM_ATTR']);

/** Keywords followed by a parenthesised argument that is not part of the declarator. */
const ATTRIBUTE_CALLS = new Set(['__attribute__', '__declspec', 'alignas']);

/** Name endings that a `#define <base>_width` pair usually leaves off. */
const NAME_SUFFIXES = ['_bits', '_bmp', '_data', '_bitmap'];

/** A size on the end of a name, such as `logo_16x16`. */
const NAME_SIZE = /_(\d{1,5})x(\d{1,5})$/;

/** image2cpp's comment above each array: `'logo', 128x64px`. */
const COMMENT_SIZE = /^\s*'[^']*'\s*,\s*(\d{1,5})x(\d{1,5})px/;

/** One token: a word or number, or one punctuation character. */
interface Token {
  /** The text. */
  readonly text: string;
  /** True for an identifier, keyword or number. */
  readonly word: boolean;
  /** The size an image2cpp comment just before this token gave. */
  readonly commentSize?: PastedSize;
}

/** The tokens of a text, and the numeric `#define`s found in it. */
interface Scanned {
  /** Code tokens, without comments, literals or preprocessor lines. */
  readonly tokens: readonly Token[];
  /** Lower-cased macro name to its decimal value. */
  readonly defines: ReadonlyMap<string, number>;
}

/** What a declaration says about the list that follows it. */
interface Declaration {
  /** The declared identifier. */
  readonly name?: string;
  /** True when its element type is wider than a byte. */
  readonly wide: boolean;
}

/** One open brace. */
interface Frame {
  /** The declaration it belongs to, shared with lists nested in it. */
  readonly declaration: Declaration;
  /** Completed comma-separated items. */
  items: Token[][];
  /** The item being read. */
  current: Token[];
  /** False once a `;` or a nested brace shows this is not a flat list. */
  flat: boolean;
}

// isWordChar
// Whether a character code can be part of an identifier or a number.
//   code — from charCodeAt()
function isWordChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 36
  );
}

// startsWithDigit
// Whether a text starts with a decimal digit, as every C number does.
//   text — a token's text
function startsWithDigit(text: string): boolean {
  const code = text.charCodeAt(0);
  return code >= 48 && code <= 57;
}

// readDefine
// Records `define NAME 123` from one preprocessor line; anything else is ignored.
//   line    — the line after its `#`, comments included
//   defines — receives the value under the lower-cased name
function readDefine(line: string, defines: Map<string, number>): void {
  const parts = line.split(/\s+/).filter((part) => part !== '');
  const [keyword, name, value] = parts;
  if (keyword !== 'define' || name === undefined || value === undefined) {
    return;
  }
  // A comment may follow the value without a space.
  const digits = value.split('/')[0] ?? '';
  if (/^\d+$/.test(digits)) {
    defines.set(name.toLowerCase(), Number(digits));
  }
}

// openComment
// Where a block comment starts that a preprocessor line leaves open, or -1. One
// named inside a `//` comment, a string or an `#include <...>` path opens nothing.
//   line — the line after its `#`
function openComment(line: string): number {
  const path = /^\s*include\s*</.test(line) ? line.indexOf('>') : -1;
  let i = path < 0 ? 0 : path + 1;
  while (i < line.length) {
    const char = line[i] as string;
    if (char === '"' || char === "'") {
      i += 1;
      while (i < line.length && line[i] !== char) {
        i += line[i] === '\\' ? 2 : 1;
      }
      i += 1;
    } else if (char === '/' && line[i + 1] === '/') {
      return -1;
    } else if (char === '/' && line[i + 1] === '*') {
      const close = line.indexOf('*/', i + 2);
      if (close < 0) {
        return i;
      }
      i = close + 2;
    } else {
      i += 1;
    }
  }
  return -1;
}

// scan
// Cuts C text into code tokens, collecting `#define`s and image2cpp's comments.
//   text — at most MAX_TEXT characters
function scan(text: string): Scanned {
  const tokens: Token[] = [];
  const defines = new Map<string, number>();
  let commentSize: PastedSize | undefined;
  let lineStart = true;
  let i = 0;

  const push = (token: Token): void => {
    tokens.push(commentSize === undefined ? token : { ...token, commentSize });
    commentSize = undefined;
  };
  const endOfLine = (from: number): number => {
    const at = text.indexOf('\n', from);
    return at < 0 ? text.length : at;
  };

  while (i < text.length) {
    const char = text[i] as string;
    const next = text[i + 1];
    if (char === '\n') {
      lineStart = true;
      i += 1;
    } else if (char === ' ' || char === '\t' || char === '\r' || char === '\f' || char === '\v') {
      i += 1;
    } else if (char === '/' && (next === '/' || next === '*')) {
      // --- A comment: only image2cpp's size is wanted from it ---
      let end: number;
      if (next === '/') {
        end = endOfLine(i);
      } else {
        const close = text.indexOf('*/', i + 2);
        end = close < 0 ? text.length : close;
      }
      const match = COMMENT_SIZE.exec(text.slice(i + 2, Math.min(end, i + 300)));
      if (match !== null) {
        commentSize = { width: Number(match[1]), height: Number(match[2]) };
      }
      i = next === '/' ? end : end + 2;
    } else if (char === '#' && lineStart) {
      // --- A preprocessor line, with any backslash continuations ---
      let end = endOfLine(i);
      while (end < text.length && (text[end - 1] === '\\' || (text[end - 1] === '\r' && text[end - 2] === '\\'))) {
        end = endOfLine(end + 1);
      }
      const line = text.slice(i + 1, end);
      // A block comment left open here runs onto later lines, so hand it to the
      // comment branch rather than reading its remainder as code.
      const opened = openComment(line);
      if (opened >= 0) {
        end = i + 1 + opened;
      }
      readDefine(text.slice(i + 1, end), defines);
      i = end;
    } else if (char === '"' || char === "'") {
      // --- A string or character literal: its braces and commas are not code ---
      let j = i + 1;
      while (j < text.length && text[j] !== char && text[j] !== '\n') {
        j += text[j] === '\\' ? 2 : 1;
      }
      push({ text: char, word: false });
      lineStart = false;
      i = j + 1;
    } else if (isWordChar(text.charCodeAt(i))) {
      // --- A name or a number ---
      // `'` between digits is C++'s digit separator, part of the number.
      const number = startsWithDigit(char);
      let j = i + 1;
      while (
        j < text.length &&
        (isWordChar(text.charCodeAt(j)) || (number && text[j] === "'" && isWordChar(text.charCodeAt(j + 1))))
      ) {
        j += 1;
      }
      push({ text: text.slice(i, j), word: true });
      lineStart = false;
      i = j;
    } else {
      push({ text: char, word: false });
      lineStart = false;
      i += 1;
    }
  }
  return { tokens, defines };
}

// withoutAttributes
// Drops attributes and placement macros, which can sit either side of a name.
//   statement — the tokens before a `{`
function withoutAttributes(statement: readonly Token[]): Token[] {
  const kept: Token[] = [];
  let i = 0;
  // Skips a bracketed group starting at `i`, if one does.
  const skipGroup = (open: string, close: string): void => {
    let depth = 0;
    while (i < statement.length) {
      const text = statement[i]?.text;
      depth += text === open ? 1 : text === close ? -1 : 0;
      i += 1;
      if (depth <= 0) {
        return;
      }
    }
  };
  while (i < statement.length) {
    const token = statement[i] as Token;
    if (ATTRIBUTE_CALLS.has(token.text)) {
      i += 1;
      if (statement[i]?.text === '(') {
        skipGroup('(', ')');
      }
    } else if (token.text === '[' && statement[i + 1]?.text === '[') {
      skipGroup('[', ']');
    } else if (ATTRIBUTE_WORDS.has(token.text)) {
      i += 1;
    } else {
      kept.push(token);
      i += 1;
    }
  }
  return kept;
}

// declarationOf
// The name and element width a `{`'s preceding tokens declare, or undefined
// when they declare nothing (a nested list, or a block of code).
//   statement — tokens since the last `;`, `{` or `}`
function declarationOf(statement: readonly Token[]): Declaration | undefined {
  const tokens = withoutAttributes(statement);
  const bracket = tokens.findIndex((token) => token.text === '[');
  const end = bracket >= 0 ? bracket : tokens[tokens.length - 1]?.text === '=' ? tokens.length - 1 : -1;
  if (end < 0) {
    return undefined;
  }
  const named = tokens[end - 1];
  const name =
    named?.word === true && !startsWithDigit(named.text) && named.text.length <= MAX_NAME ? named.text : undefined;
  const wide = tokens.slice(0, Math.max(0, end - 1)).some((token) => WIDE_TYPES.has(token.text));
  return name === undefined ? { wide } : { name, wide };
}

// byteValue
// The value of one integer literal, or undefined if it is not one.
//   literal — a word that starts with a digit
function byteValue(literal: string): number | undefined {
  // Trimmed by a loop: a `[uUlL]+$` expression is quadratic on a hostile word.
  let end = literal.length;
  while (end > 0 && 'uUlL'.includes(literal[end - 1] as string)) {
    end -= 1;
  }
  const digits = literal.slice(0, end).replaceAll("'", '');
  if (/^0[0-7]+$/.test(digits)) {
    return Number.parseInt(digits, 8); // Number() would read this as decimal.
  }
  return /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|0|[1-9][0-9]*)$/.test(digits) ? Number(digits) : undefined;
}

// sizeFor
// The size the text gives an array: a `#define` pair, then image2cpp's comment,
// then the end of its name.
//   name        — the array's identifier, if it has one
//   defines     — lower-cased macro names
//   commentSize — from the nearest comment above it
function sizeFor(
  name: string | undefined,
  defines: ReadonlyMap<string, number>,
  commentSize: PastedSize | undefined,
): PastedSize | undefined {
  const usable = (size: PastedSize): boolean => size.width > 0 && size.height > 0;
  if (name !== undefined) {
    const lower = name.toLowerCase();
    const bases = [lower];
    for (const suffix of NAME_SUFFIXES) {
      if (lower.endsWith(suffix)) {
        bases.push(lower.slice(0, -suffix.length));
      }
    }
    for (const base of bases) {
      const size = { width: defines.get(`${base}_width`) ?? 0, height: defines.get(`${base}_height`) ?? 0 };
      if (usable(size)) {
        return size;
      }
    }
  }
  if (commentSize !== undefined && usable(commentSize)) {
    return commentSize;
  }
  const ending = name === undefined ? null : NAME_SIZE.exec(name);
  if (ending !== null) {
    const size = { width: Number(ending[1]), height: Number(ending[2]) };
    return usable(size) ? size : undefined;
  }
  return undefined;
}

// listOf
// A closed brace as an entry, or undefined when it is not a list of numbers:
// code, a list of lists, or a list of names such as an array of pointers.
//   frame — the brace being closed
function listOf(frame: Frame): { bytes: number[]; reason?: string } | undefined {
  // --- Step 1: Is it a flat list of numbers at all ---
  const items = frame.current.length > 0 ? [...frame.items, frame.current] : frame.items;
  const numeric = (item: Token[]): boolean => {
    const digits = item[0]?.text === '-' ? item.slice(1) : item;
    return digits.length === 1 && startsWithDigit(digits[0]?.text ?? '');
  };
  if (!frame.flat || items.length === 0 || !items.every(numeric)) {
    return undefined;
  }

  // --- Step 2: Are they bytes ---
  if (frame.declaration.wide) {
    return { bytes: [], reason: 'its elements are wider than a byte (such as uint16_t)' };
  }
  const bytes: number[] = [];
  for (const item of items) {
    const value = item.length === 1 ? byteValue(item[0]?.text ?? '') : undefined;
    if (value === undefined || value > 255) {
      const written = item.map((token) => token.text).join('').slice(0, 40);
      return { bytes: [], reason: `'${written}' is not a byte (0..255)` };
    }
    bytes.push(value);
  }
  return { bytes };
}

/**
 * @brief Finds every `{ ... }` list of byte literals in a piece of C.
 *
 * Hexadecimal, binary (`0b`), octal and decimal are read. A list holding names,
 * expressions or casts is left out. A size is taken from a `#define` pair for
 * the array's name, an image2cpp comment above it, or a `_16x16` name ending.
 *
 * @param text Pasted source; it need not compile.
 * @return The lists, in the order they appear. An unusable list (wider than a
 *         byte, or a value that is not one) has a `reason` and no bytes. Text
 *         over 4 MB is not read, and gives a single entry with the `reason`.
 *         Never throws.
 */
export function findByteArrays(text: string): readonly PastedArray[] {
  if (text.length > MAX_TEXT) {
    return [{ bytes: [], reason: 'the text is over 4 MB, which is too large to read' }];
  }

  // --- Step 1: Tokens, without comments and preprocessor lines ---
  const { tokens, defines } = scan(text);

  // --- Step 2: Each list as its brace closes, named by the statement before it ---
  const found: PastedArray[] = [];
  const open: Frame[] = [];
  let statement: Token[] = [];
  let commentSize: PastedSize | undefined;

  for (const token of tokens) {
    // A size comment applies to the next list, wherever the declaration puts it.
    commentSize = token.commentSize ?? commentSize;
    const frame = open[open.length - 1];
    if (token.text === '{') {
      if (frame !== undefined) {
        frame.flat = false;
      }
      const declaration = declarationOf(statement) ?? frame?.declaration ?? { wide: false };
      open.push({ declaration, items: [], current: [], flat: true });
      statement = [];
    } else if (token.text === '}') {
      const closed = open.pop();
      const list = closed === undefined ? undefined : listOf(closed);
      if (closed !== undefined && list !== undefined) {
        const { name } = closed.declaration;
        const size = sizeFor(name, defines, commentSize);
        found.push({ ...(name === undefined ? {} : { name }), ...list, ...(size === undefined ? {} : { size }) });
        commentSize = undefined;
      }
      statement = [];
    } else if (token.text === ';') {
      if (frame !== undefined) {
        frame.flat = false;
      }
      statement = [];
    } else {
      statement.push(token);
      if (frame !== undefined && token.text === ',') {
        frame.items.push(frame.current);
        frame.current = [];
      } else {
        frame?.current.push(token);
      }
    }
  }
  return found;
}

/**
 * @brief Reads a byte list as a picture of a given size and layout.
 *
 * @param bytes  The list, each 0..255.
 * @param width  Pixels across, at least 1.
 * @param height Pixels down, at least 1.
 * @param layout How the bytes map to pixels.
 * @return The image in XBM packing, with unused bits in each row clear and the
 *         number of bytes ignored, or why it could not be read: a bad size, or
 *         too few bytes.
 */
export function arrayToXbm(
  bytes: readonly number[],
  width: number,
  height: number,
  layout: ByteLayout,
): ArrayImage | XbmParseError {
  // --- Step 1: The size, and enough bytes for it ---
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > MAX_PIXELS) {
    return { reason: `${width}x${height} is not a size an image can have` };
  }
  const stride = Math.ceil(width / 8);
  const needed = layout === 'column-lsb' ? width * Math.ceil(height / 8) : stride * height;
  if (bytes.length < needed) {
    return { reason: `${width}x${height} needs ${needed} bytes, but the array holds ${bytes.length}` };
  }

  // --- Step 2: Each pixel, from its layout into XBM's ---
  const packed: number[] = new Array<number>(stride * height).fill(0);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let lit: number;
      if (layout === 'column-lsb') {
        lit = ((bytes[(y >> 3) * width + x] ?? 0) >> (y & 7)) & 1;
      } else {
        const bit = layout === 'row-lsb' ? x & 7 : 7 - (x & 7);
        lit = ((bytes[y * stride + (x >> 3)] ?? 0) >> bit) & 1;
      }
      const index = y * stride + (x >> 3);
      packed[index] = (packed[index] ?? 0) | (lit << (x & 7));
    }
  }
  return { width, height, bytes: packed, extraBytes: bytes.length - needed };
}
