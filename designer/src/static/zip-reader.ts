/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/zip-reader.ts
 * Purpose: Reads a ZIP file in the page, with no dependency, for the demo's
 *          "Open a zip…" (H-1 H4c). The file is a stranger's, so nothing in it
 *          is believed: every offset is checked, and an entry is unpacked only
 *          as far as the caller allows.
 * Description: `listZip()` walks the central directory, which is the
 *              archive's own list: a local header may leave its sizes out
 *              (macOS writes such archives). `unpackEntry()` reads one entry,
 *              stored or deflated, the two methods every zip tool writes,
 *              through the browser's `DecompressionStream`. It stops at the
 *              size the directory declared, so an entry that would unpack to
 *              more is refused after that many bytes, not after gigabytes, and
 *              it checks the CRC-32. ZIP64, encryption and split archives are
 *              refused by name.
 *
 * Exports:
 * - ZipError:       Why an archive or an entry was refused
 * - ZipListing:     One entry as the directory lists it
 * - listZip():      Every file of an archive, directories left out
 * - unpackEntry():  One entry's bytes, checked
 */

import { crc32 } from './zip-writer';

/** Why an archive cannot be read: no zip at all, damaged, or a kind not supported. */
export type ZipProblem = 'not-a-zip' | 'damaged' | 'encrypted' | 'unsupported';

/** An archive or entry that was refused. */
export class ZipError extends Error {
  readonly problem: ZipProblem;

  /**
   * @param problem What kind of refusal it is.
   * @param detail  What was wrong, for a developer.
   */
  constructor(problem: ZipProblem, detail: string) {
    super(detail);
    this.name = 'ZipError';
    this.problem = problem;
  }
}

/** One file of an archive, as its central directory lists it. */
export interface ZipListing {
  /** The path as stored, with `/` separators. Not checked: it may be absolute or hold `..`. */
  readonly path: string;
  /** Its unpacked size, as declared; unpackEntry() holds the entry to it. */
  readonly size: number;
  readonly packedSize: number;
  readonly crc: number;
  readonly method: number;
  readonly encrypted: boolean;
  /** Where its local header starts. */
  readonly offset: number;
}

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;

const LOCAL_SIZE = 30;
const CENTRAL_SIZE = 46;
const END_SIZE = 22;

/** The longest comment an end record can carry, so how far back it can start. */
const MAX_COMMENT = 0xffff;

/** What a 16- and a 32-bit field hold when the real value is in a ZIP64 record. */
const IN_ZIP64_16 = 0xffff;
const IN_ZIP64_32 = 0xffffffff;

const STORED = 0;
const DEFLATED = 8;

/** General-purpose flag bit 0. */
const ENCRYPTED_FLAG = 0x0001;

/**
 * @brief Lists every file of an archive.
 *
 * @param bytes The archive.
 * @return Its files in directory order; directory entries are left out.
 * @throws ZipError when it is not a zip, is damaged, or is ZIP64 or split.
 */
export function listZip(bytes: Uint8Array): ZipListing[] {
  // --- Step 1: The end record, which says where the directory is ---
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEnd(view);
  if (end === undefined) throw new ZipError('not-a-zip', 'no end of central directory record');
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryAt = view.getUint32(end + 16, true);
  if (count === IN_ZIP64_16 || directorySize === IN_ZIP64_32 || directoryAt === IN_ZIP64_32) throw new ZipError('unsupported', 'ZIP64');
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 8, true) !== count) throw new ZipError('unsupported', 'a split archive');
  if (directoryAt + directorySize > end) throw new ZipError('damaged', 'the directory runs past its end record');

  // --- Step 2: Each entry of the directory ---
  // Tools that leave the UTF-8 flag off mostly write UTF-8 all the same.
  const decoder = new TextDecoder();
  const files: ZipListing[] = [];
  let at = directoryAt;
  for (let i = 0; i < count; i++) {
    if (at + CENTRAL_SIZE > end || view.getUint32(at, true) !== CENTRAL_SIGNATURE) throw new ZipError('damaged', `directory entry ${i} is not one`);
    const nameLength = view.getUint16(at + 28, true);
    const next = at + CENTRAL_SIZE + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (next > end) throw new ZipError('damaged', `directory entry ${i} is cut short`);
    // Some Windows tools write `\`, which the format does not allow.
    const path = decoder.decode(bytes.subarray(at + CENTRAL_SIZE, at + CENTRAL_SIZE + nameLength)).replaceAll('\\', '/');
    if (!path.endsWith('/')) {
      files.push({
        path,
        size: view.getUint32(at + 24, true),
        packedSize: view.getUint32(at + 20, true),
        crc: view.getUint32(at + 16, true),
        method: view.getUint16(at + 10, true),
        encrypted: (view.getUint16(at + 8, true) & ENCRYPTED_FLAG) !== 0,
        offset: view.getUint32(at + 42, true),
      });
    }
    at = next;
  }
  return files;
}

/**
 * @brief Unpacks one file of an archive, never past its declared size.
 *
 * @param bytes The archive.
 * @param entry The file, from listZip(). The caller has accepted its `size`.
 * @return Its bytes, exactly `size` long and matching its CRC-32.
 * @throws ZipError when it is encrypted, damaged, or packed another way.
 */
export async function unpackEntry(bytes: Uint8Array, entry: ZipListing): Promise<Uint8Array> {
  // --- Step 1: Where its packed bytes are ---
  if (entry.encrypted) throw new ZipError('encrypted', `'${entry.path}' is encrypted`);
  if (entry.method !== STORED && entry.method !== DEFLATED) throw new ZipError('unsupported', `'${entry.path}' uses compression method ${entry.method}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (entry.offset + LOCAL_SIZE > bytes.length || view.getUint32(entry.offset, true) !== LOCAL_SIGNATURE) {
    throw new ZipError('damaged', `'${entry.path}' has no local header`);
  }
  // The local header's own name and extra lengths: they may differ from the directory's.
  const start = entry.offset + LOCAL_SIZE + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  if (start + entry.packedSize > bytes.length) throw new ZipError('damaged', `'${entry.path}' is cut short`);
  const packed = bytes.subarray(start, start + entry.packedSize);

  // --- Step 2: Unpack, and check what came out ---
  const out = entry.method === STORED ? packed.slice() : await inflate(packed, entry);
  if (out.length !== entry.size || crc32(out) !== entry.crc) throw new ZipError('damaged', `'${entry.path}' does not match its checksum`);
  return out;
}

// findEnd
// Where the end record starts, or undefined. It is the last thing in the
// file but for its comment, so the search runs backwards from the end, and
// takes only a record whose comment reaches exactly the end of the file.
//   view — the archive
function findEnd(view: DataView): number | undefined {
  const first = Math.max(0, view.byteLength - END_SIZE - MAX_COMMENT);
  for (let at = view.byteLength - END_SIZE; at >= first; at--) {
    if (view.getUint32(at, true) === END_SIGNATURE && at + END_SIZE + view.getUint16(at + 20, true) === view.byteLength) return at;
  }
  return undefined;
}

// inflate
// Deflated bytes unpacked into a buffer of the declared size; refused as soon
// as they would overflow it, so a small entry cannot unpack to gigabytes.
//   packed — the deflated bytes
//   entry  — the file they are
async function inflate(packed: Uint8Array, entry: ZipListing): Promise<Uint8Array> {
  const out = new Uint8Array(entry.size);
  const reader = new Blob([packed as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return out.subarray(0, length);
      if (length + value.length > out.length) {
        void reader.cancel().catch(() => undefined);
        throw new ZipError('damaged', `'${entry.path}' unpacks to more than it declares`);
      }
      out.set(value, length);
      length += value.length;
    }
  } catch (error) {
    if (error instanceof ZipError) throw error;
    throw new ZipError('damaged', `'${entry.path}' does not unpack`);
  }
}
