/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/open-zip.test.ts
 * Purpose: "Open a zip…" (H-1 H4c) finds the project in each zip a visitor is
 *          likely to have, and refuses every other with its own sentence. The
 *          hostile ones matter most: an entry that unpacks to more than it
 *          declares, paths that leave the project, and every truncation and
 *          many corruptions of a good archive.
 * Description: Archives come from the demo's own writer, from the system's
 *              `zip` (deflated, as Finder's and most tools' are), and from a
 *              small maker here that can lie about sizes. The visitor's
 *              sentences are checked by their telling words.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { MAX_PROJECT_BYTES, MAX_PROJECT_FILES, MAX_ZIP_BYTES, projectFromZip } from '../../src/static/open-zip';
import { crc32, writeZip } from '../../src/static/zip-writer';

const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const PROJECT = text('<u8g2gl schema="0.7" name="demo"/>\n');
const SCREEN = text(`<screen name="main"/>\n${'<!-- repeated, so that it deflates -->\n'.repeat(50)}`);

/** An archive of some paths, stored, by the demo's own writer. */
const zipOf = (files: Readonly<Record<string, Uint8Array>>): Uint8Array =>
  writeZip(Object.entries(files).map(([path, bytes]) => ({ path, bytes })));

/** One entry of a made archive, with whatever it should lie about. */
interface Made {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly size?: number;
  readonly flags?: number;
  readonly method?: number;
}

// make
// A deflated archive whose headers say what the test asks, true or not.
//   entries — its files
function make(entries: readonly Made[]): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { path, bytes, size = bytes.length, flags = 0, method = 8 } of entries) {
    const name = Buffer.from(path);
    const packed = deflateRawSync(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(flags, 8);
    record.writeUInt16LE(method, 10);
    record.writeUInt32LE(crc32(bytes), 16);
    record.writeUInt32LE(packed.length, 20);
    record.writeUInt32LE(size, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(offset, 42);
    parts.push(local, name, packed);
    central.push(record, name);
    offset += local.length + name.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, directory, end]));
}

// opened
// The project of a zip that must open: its paths, sorted, and what was left out.
async function opened(bytes: Uint8Array): Promise<{ paths: string[]; leftOut: number; files: Readonly<Record<string, Uint8Array>> }> {
  const result = await projectFromZip(bytes);
  if (!result.ok) throw new Error(`refused: ${result.message}`);
  return { paths: Object.keys(result.files).sort(), leftOut: result.leftOut, files: result.files };
}

// refusal
// The sentence for a zip that must not open.
async function refusal(bytes: Uint8Array): Promise<string> {
  const result = await projectFromZip(bytes);
  expect(result.ok).toBe(false);
  return result.ok ? '' : result.message;
}

test('the demo\'s download opens, byte for byte, without its generated code', async () => {
  const { paths, leftOut, files } = await opened(
    zipOf({ 'demo/u8g2gl.xml': PROJECT, 'demo/screens/screen_main.xml': SCREEN, 'demo/generated/ui.cpp': text('//'), 'demo/generated_editor/e.cpp': text('//') }),
  );
  expect(paths).toEqual(['screens/screen_main.xml', 'u8g2gl.xml']);
  expect(files['screens/screen_main.xml']).toEqual(SCREEN);
  expect(leftOut).toBe(0);
});

test('a project whose output has another name leaves that folder out, not generated/', async () => {
  const own = text('<u8g2gl schema="0.7" name="demo" version="0.1.0"><targets><target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C"/></target></targets><output dir="ui"/></u8g2gl>\n');
  const { paths } = await opened(zipOf({ 'u8g2gl.xml': own, 'ui/ui.cpp': text('//'), 'generated/mine.txt': text('x') }));
  expect(paths).toEqual(['generated/mine.txt', 'u8g2gl.xml']);
});

test('packed again by the system\'s zip: deflated, with directories and what macOS adds', async () => {
  const dir = test.info().outputPath('packed');
  rmSync(dir, { recursive: true, force: true });
  for (const [path, bytes] of Object.entries({
    'demo/u8g2gl.xml': PROJECT, 'demo/screens/screen_main.xml': SCREEN, 'demo/.DS_Store': text('x'), 'demo/screens/._screen_main.xml': text('x'),
    '__MACOSX/demo/._u8g2gl.xml': text('x'), 'demo/images/Thumbs.db': text('x'),
  })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), bytes);
  }
  execFileSync('zip', ['-q', '-r', 'again.zip', 'demo', '__MACOSX'], { cwd: dir });
  const { paths, leftOut, files } = await opened(new Uint8Array(readFileSync(join(dir, 'again.zip'))));
  expect(paths).toEqual(['screens/screen_main.xml', 'u8g2gl.xml']);
  expect(files['screens/screen_main.xml']).toEqual(SCREEN);
  expect(leftOut, 'what the system added is not worth mentioning').toBe(0);
});

test('a whole Arduino sketch: the project inside it, and the rest counted', async () => {
  const { paths, leftOut } = await opened(
    zipOf({ 'Board/Board.ino': text('//'), 'Board/README.md': text('x'), 'Board/src/u8g2gl/u8g2gl.xml': PROJECT, 'Board/src/u8g2gl/screens/screen_main.xml': SCREEN }),
  );
  expect(paths).toEqual(['screens/screen_main.xml', 'u8g2gl.xml']);
  expect(leftOut).toBe(2);
});

test('a widget\'s C++ is kept, and Windows separators are read', async () => {
  const { paths } = await opened(make([{ path: 'demo\\u8g2gl.xml', bytes: PROJECT }, { path: 'demo\\widgets\\dial\\dial.cpp', bytes: text('//') }]));
  expect(paths).toEqual(['u8g2gl.xml', 'widgets/dial/dial.cpp']);
});

test('no project, and two of them, are refused; one inside another is not', async () => {
  expect(await refusal(zipOf({ 'photos/a.txt': text('x') }))).toContain('no u8g2gl.xml');
  expect(await refusal(zipOf({ 'a/u8g2gl.xml': PROJECT, 'b/deep/u8g2gl.xml': PROJECT }))).toContain('more than one');
  expect((await opened(zipOf({ 'a/u8g2gl.xml': PROJECT, 'a/old/u8g2gl.xml': PROJECT }))).paths).toEqual(['old/u8g2gl.xml', 'u8g2gl.xml']);
});

test('not a zip, an empty file, a password and another compression each say so', async () => {
  expect(await refusal(text('PNG, honestly'))).toContain('isn’t a zip');
  expect(await refusal(new Uint8Array(0))).toContain('isn’t a zip');
  expect(await refusal(make([{ path: 'u8g2gl.xml', bytes: PROJECT, flags: 1 }]))).toContain('password');
  expect(await refusal(make([{ path: 'u8g2gl.xml', bytes: PROJECT, method: 14 }]))).toContain('can’t read');
});

test('the limits: the zip, what it unpacks to, and how many files', async () => {
  expect(await refusal(new Uint8Array(MAX_ZIP_BYTES + 1))).toContain('10 MB');
  expect(await refusal(make([{ path: 'u8g2gl.xml', bytes: PROJECT }, { path: 'big.bin', bytes: text('x'), size: MAX_PROJECT_BYTES }]))).toContain('25 MB');
  const many = Object.fromEntries(Array.from({ length: MAX_PROJECT_FILES }, (_, i) => [`f${i}`, text('x')]));
  expect(await refusal(zipOf({ 'u8g2gl.xml': PROJECT, ...many }))).toContain('1000 files');
  // Beside the project, neither counts against it.
  expect((await opened(zipOf({ 'p/u8g2gl.xml': PROJECT, ...many }))).leftOut).toBe(MAX_PROJECT_FILES);
});

test('a file that unpacks to more than it declares is refused, not unpacked', async () => {
  const bomb = make([{ path: 'u8g2gl.xml', bytes: PROJECT }, { path: 'bomb.bin', bytes: new Uint8Array(200 * 1024 * 1024), size: 10 }]);
  expect(bomb.length).toBeLessThan(MAX_ZIP_BYTES);
  const before = performance.now();
  expect(await refusal(bomb)).toContain('damaged');
  expect(performance.now() - before).toBeLessThan(2000);
});

test('a path that leaves the project, or names a file twice, is refused', async () => {
  for (const path of ['../evil.xml', 'screens/../../evil.xml', '/etc/passwd', 'C:/evil.xml', 'a//b']) {
    expect(await refusal(make([{ path: 'u8g2gl.xml', bytes: PROJECT }, { path, bytes: text('x') }])), path).toContain('safely');
  }
  expect(await refusal(make([{ path: 'u8g2gl.xml', bytes: PROJECT }, { path: 'a', bytes: text('x') }, { path: 'a', bytes: text('y') }]))).toContain('damaged');
});

test('a file called __proto__ is a file like any other', async () => {
  const { paths } = await opened(make(['u8g2gl.xml', '__proto__', 'constructor'].map((path) => ({ path, bytes: PROJECT }))));
  expect(paths).toEqual(['__proto__', 'constructor', 'u8g2gl.xml']);
});

test('every truncation, and a wrong byte anywhere, opens or is refused with a sentence: nothing else', async () => {
  const good = make([{ path: 'demo/u8g2gl.xml', bytes: PROJECT }, { path: 'demo/screens/screen_main.xml', bytes: SCREEN }]);
  for (let length = 0; length < good.length; length++) {
    expect((await projectFromZip(good.slice(0, length))).ok, `cut to ${length}`).toBe(false);
  }
  for (let at = 0; at < good.length; at++) {
    for (const flip of [0x01, 0x80, 0xff]) {
      const bad = good.slice();
      bad[at] = (bad[at] ?? 0) ^ flip;
      const result = await projectFromZip(bad); // a throw fails the test
      if (!result.ok) expect(result.message.length).toBeGreaterThan(10);
      else if (result.files['u8g2gl.xml'] !== undefined) expect(result.files['u8g2gl.xml']).toEqual(PROJECT);
    }
  }
});
