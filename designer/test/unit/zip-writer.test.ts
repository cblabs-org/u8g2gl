/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/zip-writer.test.ts
 * Purpose: The demo's ZIP writer (H-1 H4) makes archives that other readers
 *          accept: the system's `unzip -t` tests every entry and `unzip -p`
 *          returns each file's bytes, and an independent reader here, which
 *          checks every CRC with Node's own `zlib.crc32`, finds the same
 *          files in the same order. The same files always make the same bytes.
 * Description: Archives are written to a directory under the test's output
 *              folder. `unzip` is the Info-ZIP tool on macOS and on CI's
 *              Ubuntu runner; its absence fails the test, so a machine without
 *              it cannot pass by skipping.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 as nodeCrc32 } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { crc32, writeZip, type ZipEntry } from '../../src/static/zip-writer';

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

/** A project-shaped archive: text, nesting, an empty file, binary bytes and a non-ASCII name. */
const ENTRIES: readonly ZipEntry[] = [
  { path: 'u8g2gl.xml', bytes: text('<u8g2gl schema="0.7" name="demo"/>\n') },
  { path: 'screens/screen_main.xml', bytes: text('<screen name="main"/>\n') },
  { path: 'generated/ui.hpp', bytes: text('// GENERATED\n#pragma once\n') },
  { path: 'generated/empty.txt', bytes: new Uint8Array(0) },
  { path: 'images/logo.xbm', bytes: Uint8Array.from({ length: 300 }, (_, i) => (i * 37) & 0xff) },
  { path: 'notes/café.txt', bytes: text('Ünïcödé\n') },
];

// readZip
// An independent reader: walks the central directory from the end record,
// and each entry's local header, checking signatures, sizes and CRCs.
//   bytes — the archive
function readZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endAt = bytes.length - 22;
  expect(view.getUint32(endAt, true)).toBe(0x06054b50);
  const count = view.getUint16(endAt + 10, true);
  let at = view.getUint32(endAt + 16, true);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const out: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const path = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.slice(start, start + size);
    expect(nodeCrc32(data) >>> 0, `${path}: CRC`).toBe(crc);
    out.push({ path, bytes: data });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return out;
}

test('crc32 agrees with Node zlib', () => {
  for (const entry of ENTRIES) expect(crc32(entry.bytes)).toBe(nodeCrc32(entry.bytes) >>> 0);
});

test('an independent reader finds every file, in order, with its bytes and CRC', () => {
  const read = readZip(writeZip(ENTRIES));
  expect(read.map((entry) => entry.path)).toEqual(ENTRIES.map((entry) => entry.path));
  read.forEach((entry, i) => expect(Buffer.from(entry.bytes).equals(Buffer.from(ENTRIES[i]?.bytes ?? []))).toBe(true));
});

test("the system's unzip tests the archive and returns each file's bytes", () => {
  const dir = test.info().outputPath('zip');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'demo.zip');
  writeFileSync(file, writeZip(ENTRIES));
  const tested = execFileSync('unzip', ['-t', file], { encoding: 'utf8' });
  expect(tested).toContain('No errors detected');
  for (const entry of ENTRIES) {
    const extracted = execFileSync('unzip', ['-p', file, entry.path]);
    expect(extracted.equals(Buffer.from(entry.bytes)), entry.path).toBe(true);
  }
});

test('the same files make the same bytes', () => {
  expect(Buffer.from(writeZip(ENTRIES)).equals(Buffer.from(writeZip(ENTRIES)))).toBe(true);
});

test('an archive path that is absolute, climbs out, or repeats is refused', () => {
  for (const path of ['/etc/passwd', '../up.txt', 'a/../../b', 'a\\b', '']) {
    expect(() => writeZip([{ path, bytes: new Uint8Array(0) }])).toThrow(/not a relative archive path/);
  }
  expect(() => writeZip([ENTRIES[0] as ZipEntry, ENTRIES[0] as ZipEntry])).toThrow(/twice/);
});
