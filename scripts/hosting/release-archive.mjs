/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/release-archive.mjs
 * Purpose: Puts a released designer build into the release archive bucket and
 *          takes the archive out again (hosting_design.md 12, Q12). A version
 *          once archived is never changed, so `/vX.Y.Z/` serves the same bytes
 *          for good.
 * Description: New builds are stored as one deterministic POSIX ustar tarball,
 *              `builds/<version>.tar.gz`, plus one marker,
 *              `complete/<version>`, written last: a JSON record with
 *              `format: 'tar.gz'`, the archive path, its SHA-256, and a
 *              per-file SHA-256 manifest. That keeps `fetch` to 1 GET per
 *              version instead of ~2,000. Legacy per-file builds under
 *              `builds/<version>/<file>` remain readable if present.
 *              Every upload says "only if absent" (`ifGenerationMatch=0`); an
 *              object already there must hold the same bytes, or the publish
 *              fails. A version already marked is left as it is.
 *              Uses the Cloud Storage JSON API with the access token in
 *              `ACCESS_TOKEN`. The deploy account can create and read objects
 *              there, and not delete or replace them (infra/bootstrap).
 *              Usage: node scripts/hosting/release-archive.mjs publish
 *                       --bucket NAME --version V --dir DIR
 *                     node scripts/hosting/release-archive.mjs fetch
 *                       --bucket NAME --out DIR
 *
 * Exports:
 * - storageClient():   The three calls the archive needs
 * - createTarGz():     Deterministic POSIX ustar .tar.gz from a directory
 * - extractTarGz():    Strict POSIX ustar .tar.gz reader (Map<path, Buffer>)
 * - publishBuild():    A build into the archive
 * - fetchBuilds():     Every complete build out of it, checked
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const API = 'https://storage.googleapis.com';
/** How many files are moved at once when reading legacy per-file archives. */
const PARALLEL = 16;
const TAR_BLOCK = 512;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// inParallel
// Runs a task over every item, a few at a time.
async function inParallel(items, task) {
  const queue = [...items];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (queue.length > 0) await task(queue.shift());
  }));
}

// isSafePath
// Rejects absolute paths, traversal segments, and backslashes.
function isSafePath(file) {
  return file.length > 0
    && !file.startsWith('/')
    && !file.includes('\\')
    && !file.includes('\0')
    && !file.split('/').some((seg) => seg === '' || seg === '.' || seg === '..');
}

// splitTarPath
// Splits a POSIX relative path into ustar `name` (<=100 B) and `prefix` (<=155 B).
function splitTarPath(path) {
  const encoded = Buffer.from(path, 'utf8');
  if (encoded.length <= 100) return { name: path, prefix: '' };
  for (let i = path.lastIndexOf('/'); i > 0; i = path.lastIndexOf('/', i - 1)) {
    const prefix = path.slice(0, i);
    const name = path.slice(i + 1);
    if (Buffer.byteLength(prefix, 'utf8') <= 155 && Buffer.byteLength(name, 'utf8') <= 100) {
      return { name, prefix };
    }
  }
  throw new Error(`archive path too long for ustar header: ${path}`);
}

// writeOctal
// Writes a NUL-terminated octal field into a tar header buffer.
function writeOctal(buf, offset, length, value) {
  const oct = value.toString(8).padStart(length - 1, '0');
  if (oct.length >= length) throw new Error(`tar numeric overflow: ${value}`);
  buf.write(oct, offset, length - 1, 'ascii');
  buf[offset + length - 1] = 0;
}

// tarChecksum
// Computes the unsigned byte sum of a 512-byte tar header with checksum blanked.
function tarChecksum(header) {
  let sum = 0;
  for (let i = 0; i < TAR_BLOCK; i += 1) {
    sum += i >= 148 && i < 156 ? 0x20 : header[i];
  }
  return sum;
}

/** Builds a deterministic gzip-compressed POSIX ustar tarball from sorted files under `dir`. */
export function createTarGz(dir, files) {
  const chunks = [];
  for (const file of files) {
    if (!isSafePath(file)) throw new Error(`unsafe archive path: ${file}`);
    const content = readFileSync(join(dir, file));
    const { name, prefix } = splitTarPath(file);
    const header = Buffer.alloc(TAR_BLOCK);
    header.write(name, 0, Math.min(Buffer.byteLength(name, 'utf8'), 100), 'utf8');
    writeOctal(header, 100, 8, 0o644);
    writeOctal(header, 108, 8, 0);
    writeOctal(header, 116, 8, 0);
    writeOctal(header, 124, 12, content.length);
    writeOctal(header, 136, 12, 0);
    header.fill(0x20, 148, 156);
    header[156] = 0x30; // regular file ('0')
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');
    if (prefix !== '') header.write(prefix, 345, Math.min(Buffer.byteLength(prefix, 'utf8'), 155), 'utf8');
    const sum = tarChecksum(header).toString(8).padStart(6, '0');
    header.write(sum, 148, 6, 'ascii');
    header[154] = 0;
    header[155] = 0x20;
    chunks.push(header, content);
    const rem = content.length % TAR_BLOCK;
    if (rem !== 0) chunks.push(Buffer.alloc(TAR_BLOCK - rem));
  }
  // Two zero blocks mark end-of-archive.
  chunks.push(Buffer.alloc(TAR_BLOCK * 2));
  const compressed = gzipSync(Buffer.concat(chunks), { level: 9 });
  // Zero gzip header mtime (bytes 4..7) and set OS byte (byte 9) to 0x03 (Unix) for cross-platform determinism.
  compressed.writeUInt32LE(0, 4);
  compressed[9] = 0x03;
  return compressed;
}

// readString
// Reads a NUL-terminated UTF-8 string slice from a tar header.
function readString(buf, offset, length) {
  const end = buf.indexOf(0, offset);
  const stop = end === -1 || end >= offset + length ? offset + length : end;
  return buf.subarray(offset, stop).toString('utf8');
}

/** Extracts a deterministic POSIX ustar .tar.gz into a Map<posixPath, Buffer>, refusing traversal or bad checksums. */
export function extractTarGz(bytes) {
  const tar = gunzipSync(bytes);
  if (tar.length % TAR_BLOCK !== 0) throw new Error('corrupt tar archive: size is not a multiple of 512 bytes');
  const entries = new Map();
  let offset = 0;
  while (offset + TAR_BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + TAR_BLOCK);
    offset += TAR_BLOCK;
    if (header.every((b) => b === 0)) break;

    const stored = readString(header, 148, 8).replace(/[\s\0]+/g, '');
    if (!/^[0-7]+$/.test(stored) || Number.parseInt(stored, 8) !== tarChecksum(header)) {
      throw new Error('corrupt tar archive: invalid header checksum');
    }
    const typeFlag = header[156];
    if (typeFlag !== 0x30 && typeFlag !== 0) throw new Error(`unsupported tar entry type: ${typeFlag}`);

    const name = readString(header, 0, 100);
    const prefix = readString(header, 345, 155);
    const fullPath = prefix === '' ? name : `${prefix}/${name}`;
    if (!isSafePath(fullPath)) throw new Error(`unsafe path in tar archive: ${fullPath}`);

    const sizeText = readString(header, 124, 12).replace(/[\s\0]+/g, '');
    if (!/^[0-7]+$/.test(sizeText)) throw new Error(`corrupt tar archive: invalid size for ${fullPath}`);
    const size = Number.parseInt(sizeText, 8);
    if (offset + size > tar.length) throw new Error(`corrupt tar archive: truncated entry ${fullPath}`);

    entries.set(fullPath, Buffer.from(tar.subarray(offset, offset + size)));
    offset += Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
  }
  return entries;
}

/** The bucket's `list`, `read` and `create`, over `fetch`. */
export function storageClient({ bucket, token, fetch: send = fetch }) {
  const headers = { Authorization: `Bearer ${token}` };
  const objects = `${API}/storage/v1/b/${bucket}/o`;
  const expectOk = async (what, response) => {
    if (!response.ok) throw new Error(`${what} failed with HTTP ${response.status}: ${await response.text()}`);
    return response;
  };
  return {
    async list(prefix) {
      const names = [];
      let pageToken = '';
      do {
        const url = `${objects}?prefix=${encodeURIComponent(prefix)}${pageToken === '' ? '' : `&pageToken=${pageToken}`}`;
        const page = await (await expectOk(`listing ${prefix}`, await send(url, { headers }))).json();
        names.push(...(page.items ?? []).map((item) => item.name));
        pageToken = page.nextPageToken ?? '';
      } while (pageToken !== '');
      return names;
    },
    async read(name) {
      const response = await expectOk(`reading ${name}`, await send(`${objects}/${encodeURIComponent(name)}?alt=media`, { headers }));
      return Buffer.from(await response.arrayBuffer());
    },
    // True when created, false when an object of that name already exists.
    async create(name, bytes) {
      const url = `${API}/upload/storage/v1/b/${bucket}/o?uploadType=media&ifGenerationMatch=0&name=${encodeURIComponent(name)}`;
      const response = await send(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: bytes });
      if (response.status === 412) return false;
      await expectOk(`uploading ${name}`, response);
      return true;
    },
  };
}

// filesUnder
// Every file beneath a directory, relative to it, with `/` separators.
function filesUnder(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/**
 * Archives `dir` as `version` in a single deterministic tarball. Returns
 * 'published', or 'already-archived' when the version is complete there.
 */
export async function publishBuild({ store, version, dir }) {
  const marker = `complete/${version}`;
  if ((await store.list(marker)).includes(marker)) return 'already-archived';

  const files = filesUnder(dir);
  if (!files.includes('index.html')) throw new Error(`${dir} has no index.html`);
  const manifest = {};
  for (const file of files) {
    manifest[file] = sha256(readFileSync(join(dir, file)));
  }

  const archive = `builds/${version}.tar.gz`;
  const tarball = createTarGz(dir, files);
  const archiveSha256 = sha256(tarball);
  if (!(await store.create(archive, tarball)) && sha256(await store.read(archive)) !== archiveSha256) {
    throw new Error(`${archive} is already in the archive with other content: see the runbook, "A half-archived build"`);
  }

  const markerBody = JSON.stringify({
    version,
    format: 'tar.gz',
    archive,
    sha256: archiveSha256,
    files: manifest,
  });
  if (!(await store.create(marker, Buffer.from(markerBody)))) {
    return 'already-archived';
  }
  return 'published';
}

/** Writes every complete build to `out/<version>/`. Returns the versions. */
export async function fetchBuilds({ store, out }) {
  const versions = (await store.list('complete/')).map((name) => name.slice('complete/'.length)).sort();
  for (const version of versions) {
    const marker = JSON.parse((await store.read(`complete/${version}`)).toString('utf8'));
    const { files } = marker;
    if (marker.format === 'tar.gz') {
      const archiveBytes = await store.read(marker.archive);
      if (sha256(archiveBytes) !== marker.sha256) {
        throw new Error(`${marker.archive} does not match its marker`);
      }
      const entries = extractTarGz(archiveBytes);
      const expected = Object.keys(files).sort();
      const actual = [...entries.keys()].sort();
      if (expected.length !== actual.length || expected.some((name, i) => name !== actual[i])) {
        throw new Error(`${marker.archive} file list does not match its marker`);
      }
      for (const [file, digest] of Object.entries(files)) {
        if (!isSafePath(file)) throw new Error(`bad path in the marker of ${version}: ${file}`);
        const content = entries.get(file);
        if (sha256(content) !== digest) throw new Error(`builds/${version}/${file} does not match its marker`);
        const path = join(out, version, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, content);
      }
    } else {
      await inParallel(Object.entries(files), async ([file, digest]) => {
        if (!isSafePath(file)) throw new Error(`bad path in the marker of ${version}: ${file}`);
        const bytes = await store.read(`builds/${version}/${file}`);
        if (sha256(bytes) !== digest) throw new Error(`builds/${version}/${file} does not match its marker`);
        const path = join(out, version, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, bytes);
      });
    }
  }
  return versions;
}

// main
// The command line.
async function main([command, ...argv]) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) options[argv[i].replace(/^--/, '')] = argv[i + 1];
  const need = (name) => {
    if (options[name] === undefined) throw new Error(`--${name} is required`);
    return options[name];
  };
  const token = process.env.ACCESS_TOKEN;
  if (!token) throw new Error('ACCESS_TOKEN is not set');
  const store = storageClient({ bucket: need('bucket'), token });
  if (command === 'publish') {
    console.log(await publishBuild({ store, version: need('version'), dir: need('dir') }));
  } else if (command === 'fetch') {
    console.log(`fetched: ${(await fetchBuilds({ store, out: need('out') })).join(' ')}`);
  } else {
    throw new Error("the command is 'publish' or 'fetch'");
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
