/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/zip-writer.ts
 * Purpose: The demo's download (H-1 H4): a project and its generated code as
 *          one ZIP file, written in the page, with no dependency. The files
 *          are a few kilobytes of text, so stored entries cost little and
 *          keep the writer small enough to read in one sitting.
 * Description: PKWARE APPNOTE 6.3, the subset every unzip reads: a local
 *              header and the bytes of each entry, stored (method 0), then the
 *              central directory and its end record. Names are UTF-8 (flag
 *              bit 11), with `/` separators. Every entry carries one fixed
 *              time, 1980-01-01 00:00, the earliest DOS time, so the same
 *              files always make the same bytes. No ZIP64: a demo project is
 *              far below 4 GB and 65,535 files, and a larger input is refused
 *              rather than written wrong.
 *
 * Exports:
 * - ZipEntry:   One file: its path and bytes
 * - crc32():    A byte array's CRC-32, as ZIP stores it
 * - writeZip(): The ZIP file of some entries
 */

/** One file of the archive. */
export interface ZipEntry {
  /** Archive path, `/`-separated, never starting with `/`. */
  readonly path: string;
  readonly bytes: Uint8Array;
}

/** The fixed DOS time and date every entry carries: 00:00:00 on 1980-01-01. */
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;

/** General-purpose flag bit 11: the name is UTF-8. */
const UTF8_FLAG = 0x0800;

/** Version 2.0, the least that reads stored entries in directories. */
const VERSION = 20;

/** The largest field a non-ZIP64 archive can hold. */
const MAX_FIELD = 0xffffffff;

/** CRC-32's table, polynomial 0xEDB88320, built once. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * @brief The CRC-32 ZIP stores for some bytes.
 * @param bytes The data.
 * @return The checksum, unsigned.
 */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * @brief Writes a ZIP file of the entries, in the order given.
 *
 * @param entries The files; each path once.
 * @return The archive's bytes.
 * @throws Error for an empty, absolute or repeated path, or an archive too
 *         large for a ZIP without ZIP64.
 */
export function writeZip(entries: readonly ZipEntry[]): Uint8Array {
  // --- Step 1: Check the paths, before anything is written ---
  const seen = new Set<string>();
  for (const { path } of entries) {
    if (path === '' || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) {
      throw new Error(`'${path}' is not a relative archive path`);
    }
    if (seen.has(path)) throw new Error(`'${path}' is in the archive twice`);
    seen.add(path);
  }
  if (entries.length > 0xffff) throw new Error('too many files for a ZIP without ZIP64');

  // --- Step 2: Each entry's local header and bytes, remembering its offset ---
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const crc = crc32(entry.bytes);
    const size = entry.bytes.length;
    if (offset > MAX_FIELD || size > MAX_FIELD) throw new Error('the archive is too large for a ZIP without ZIP64');
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, VERSION, true);
    view.setUint16(6, UTF8_FLAG, true);
    view.setUint16(8, 0, true); // stored
    view.setUint16(10, DOS_TIME, true);
    view.setUint16(12, DOS_DATE, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, size, true);
    view.setUint32(22, size, true);
    view.setUint16(26, name.length, true);
    view.setUint16(28, 0, true);
    local.set(name, 30);
    central.push(centralRecord(name, crc, size, offset));
    parts.push(local, entry.bytes);
    offset += local.length + size;
  }

  // --- Step 3: The central directory and its end record ---
  const directorySize = central.reduce((sum, record) => sum + record.length, 0);
  if (offset > MAX_FIELD || directorySize > MAX_FIELD) throw new Error('the archive is too large for a ZIP without ZIP64');
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, directorySize, true);
  view.setUint32(16, offset, true);
  parts.push(...central, end);

  // --- Step 4: One array ---
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// centralRecord
// One entry's central directory record.
//   name   — the UTF-8 path
//   crc    — its bytes' CRC-32
//   size   — its length, stored and uncompressed alike
//   offset — where its local header starts
function centralRecord(name: Uint8Array, crc: number, size: number, offset: number): Uint8Array {
  const record = new Uint8Array(46 + name.length);
  const view = new DataView(record.buffer);
  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, (3 << 8) | VERSION, true); // made by Unix, so the mode below is read
  view.setUint16(6, VERSION, true);
  view.setUint16(8, UTF8_FLAG, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, DOS_TIME, true);
  view.setUint16(14, DOS_DATE, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, name.length, true);
  view.setUint32(38, (0o100644 << 16) >>> 0, true); // a regular file, rw-r--r--
  view.setUint32(42, offset, true);
  record.set(name, 46);
  return record;
}
