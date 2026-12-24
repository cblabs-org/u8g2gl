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
 * Description: The bucket holds `builds/<version>/<file>` and one marker,
 *              `complete/<version>`, written last: a JSON list of every file
 *              with its SHA-256. Only a marked version exists, so an upload
 *              that stopped halfway is never served. Every upload says "only
 *              if absent" (`ifGenerationMatch=0`); an object already there
 *              must hold the same bytes, or the publish fails. A version
 *              already marked is left as it is.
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
 * - publishBuild():    A build into the archive
 * - fetchBuilds():     Every complete build out of it, checked
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://storage.googleapis.com';
/** How many files are moved at once: a build has about two thousand. */
const PARALLEL = 16;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// inParallel
// Runs a task over every item, a few at a time.
//   items — the inputs
//   task  — async (item) => void
async function inParallel(items, task) {
  const queue = [...items];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (queue.length > 0) await task(queue.shift());
  }));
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
 * Archives `dir` as `version`. Returns 'published', or 'already-archived' when
 * the version is complete there, in which case the archived one stands.
 */
export async function publishBuild({ store, version, dir }) {
  const marker = `complete/${version}`;
  if ((await store.list(marker)).includes(marker)) return 'already-archived';

  const files = filesUnder(dir);
  if (!files.includes('index.html')) throw new Error(`${dir} has no index.html`);
  const manifest = {};
  await inParallel(files, async (file) => {
    const bytes = readFileSync(join(dir, file));
    const name = `builds/${version}/${file}`;
    manifest[file] = sha256(bytes);
    if (!(await store.create(name, bytes)) && sha256(await store.read(name)) !== manifest[file]) {
      throw new Error(`${name} is already in the archive with other content: see the runbook, "A half-archived build"`);
    }
  });
  if (!(await store.create(marker, Buffer.from(JSON.stringify({ version, files: manifest }))))) {
    return 'already-archived';
  }
  return 'published';
}

/** Writes every complete build to `out/<version>/`. Returns the versions. */
export async function fetchBuilds({ store, out }) {
  const versions = (await store.list('complete/')).map((name) => name.slice('complete/'.length)).sort();
  for (const version of versions) {
    const { files } = JSON.parse((await store.read(`complete/${version}`)).toString('utf8'));
    await inParallel(Object.entries(files), async ([file, digest]) => {
      // A marker is data from outside: no path may leave the build.
      if (file.split('/').includes('..') || file.startsWith('/')) throw new Error(`bad path in the marker of ${version}: ${file}`);
      const bytes = await store.read(`builds/${version}/${file}`);
      if (sha256(bytes) !== digest) throw new Error(`builds/${version}/${file} does not match its marker`);
      const path = join(out, version, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
    });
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
