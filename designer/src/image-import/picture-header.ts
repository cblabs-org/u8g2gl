/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/picture-header.ts
 * Purpose: Says what kind of picture a file is, and how large, from its own
 *          bytes and never its name, so that an enormous picture is refused
 *          before any memory is spent decoding it.
 * Description: PNG, JPEG, BMP and GIF headers only. A header that cannot be
 *              followed is refused, since its size would then be unknown.
 *              Every loop moves forward through the file, so a hostile file
 *              cannot stall it. Pure: no DOM.
 *
 * Exports:
 * - PictureFormat:   'png' | 'jpeg' | 'bmp' | 'gif'
 * - PictureHeader:   Format, size, and whether a GIF moves
 * - SNIFF_BYTES:     How many bytes `sniffFormat()` needs
 * - sniffFormat():   The format, or why the file is not a picture we read
 * - readHeader():    The whole header, checked against `MAX_PIXELS`
 */

import { MAX_PIXELS } from './import-settings';

/** The formats read. */
export type PictureFormat = 'png' | 'jpeg' | 'bmp' | 'gif';

/** What a picture's first bytes say. */
export interface PictureHeader {
  /** The format. */
  readonly format: PictureFormat;
  /** Pixels across, before any EXIF turn. */
  readonly width: number;
  /** Pixels down, before any EXIF turn. */
  readonly height: number;
  /** True for a GIF with more than one frame. */
  readonly moving: boolean;
}

/** How many bytes `sniffFormat()` looks at. */
export const SNIFF_BYTES = 256;

/** What the window says can be read. */
const READABLE = 'A PNG, JPEG, BMP or GIF can be imported.';

// startsWith
// Whether the bytes at `at` spell an ASCII text.
//   bytes — the file
//   text  — one character a byte
//   at    — where to look
function startsWith(bytes: Uint8Array, text: string, at = 0): boolean {
  return [...text].every((character, i) => bytes[at + i] === character.charCodeAt(0));
}

/**
 * @brief The picture's format, from its first bytes.
 *
 * @param bytes The file, or at least its first `SNIFF_BYTES`.
 * @return The format, or why it is refused, naming SVG and WebP.
 */
export function sniffFormat(bytes: Uint8Array): PictureFormat | { readonly reason: string } {
  if (startsWith(bytes, '\x89PNG\r\n\x1a\n')) return 'png';
  if (startsWith(bytes, '\xff\xd8\xff')) return 'jpeg';
  if (startsWith(bytes, 'BM')) return 'bmp';
  if (startsWith(bytes, 'GIF87a') || startsWith(bytes, 'GIF89a')) return 'gif';
  if (startsWith(bytes, 'RIFF') && startsWith(bytes, 'WEBP', 8)) {
    return { reason: `This is a WebP picture, which cannot be imported. ${READABLE}` };
  }
  const start = new TextDecoder().decode(bytes.subarray(0, SNIFF_BYTES)).trimStart();
  if (start.startsWith('<svg') || (start.startsWith('<?xml') && start.includes('<svg'))) {
    return { reason: `This is an SVG drawing, which cannot be imported. ${READABLE}` };
  }
  return { reason: `This file is not a picture that can be read. ${READABLE}` };
}

// jpegSize
// Walks the segments to the start-of-frame one, which holds the size.
//   bytes — the file
//   view  — over the same bytes
function jpegSize(bytes: Uint8Array, view: DataView): [number, number] | undefined {
  let at = 2;
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) return undefined;
    const marker = bytes[at + 1] as number;
    if (marker === 0xff) {
      at += 1; // A fill byte.
    } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2; // A marker with no length.
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [view.getUint16(at + 7), view.getUint16(at + 5)];
    } else if (marker === 0xda || marker === 0xd9) {
      return undefined;
    } else {
      at += 2 + Math.max(2, view.getUint16(at + 2));
    }
  }
  return undefined;
}

// gifFacts
// The larger of the screen and the first frame, and whether there is a second
// frame. Follows blocks until the second image, the trailer or the end.
//   bytes — the file, at least 13 long
//   view  — over the same bytes
function gifFacts(bytes: Uint8Array, view: DataView): { size: [number, number]; moving: boolean } {
  let width = view.getUint16(6, true);
  let height = view.getUint16(8, true);
  const table = (flags: number): number => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
  let at = 13 + table(bytes[10] as number);
  let frames = 0;
  // Sub-blocks: a length, that many bytes, ending with a length of 0.
  const skipBlocks = (): void => {
    while (at < bytes.length && bytes[at] !== 0) at += 1 + (bytes[at] as number);
    at += 1;
  };
  while (at < bytes.length && frames < 2) {
    if (bytes[at] === 0x21) {
      at += 2;
      skipBlocks();
    } else if (bytes[at] === 0x2c && at + 10 <= bytes.length) {
      frames += 1;
      if (frames === 1) {
        width = Math.max(width, view.getUint16(at + 1, true) + view.getUint16(at + 5, true));
        height = Math.max(height, view.getUint16(at + 3, true) + view.getUint16(at + 7, true));
      }
      at += 10 + table(bytes[at + 9] as number) + 1; // Then the code size.
      skipBlocks();
    } else {
      break;
    }
  }
  return { size: [width, height], moving: frames > 1 };
}

// sizeOf
// The size a header gives, or undefined when it cannot be followed.
//   format — from sniffFormat()
//   bytes  — the file
function sizeOf(format: PictureFormat, bytes: Uint8Array): { size: [number, number]; moving: boolean } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const still = (size: [number, number] | undefined) => (size === undefined ? undefined : { size, moving: false });
  switch (format) {
    case 'png':
      return still(bytes.length >= 24 && startsWith(bytes, 'IHDR', 12) ? [view.getUint32(16), view.getUint32(20)] : undefined);
    case 'jpeg':
      return still(jpegSize(bytes, view));
    case 'bmp': {
      if (bytes.length < 26) return undefined;
      // The oldest header holds 16-bit sizes; a negative height means top row first.
      return still(
        view.getUint32(14, true) === 12
          ? [view.getUint16(18, true), view.getUint16(20, true)]
          : [view.getInt32(18, true), Math.abs(view.getInt32(22, true))],
      );
    }
    case 'gif':
      return bytes.length >= 13 ? gifFacts(bytes, view) : undefined;
  }
}

/**
 * @brief Reads a picture's header.
 *
 * @param bytes The whole file.
 * @return Format, size and whether it moves, or why it is refused: not a format
 *         read, damaged, or over `MAX_PIXELS`.
 */
export function readHeader(bytes: Uint8Array): PictureHeader | { readonly reason: string } {
  const format = sniffFormat(bytes);
  if (typeof format !== 'string') return format;
  const facts = sizeOf(format, bytes);
  const [width, height] = facts?.size ?? [0, 0];
  if (facts === undefined || width < 1 || height < 1) {
    return { reason: 'This picture could not be read. The file may be damaged.' };
  }
  if (width * height > MAX_PIXELS) {
    return { reason: `This picture is ${width}×${height}, over the limit of ${MAX_PIXELS / 1_000_000} million pixels. Make it smaller first.` };
  }
  return { format, width, height, moving: facts.moving };
}
