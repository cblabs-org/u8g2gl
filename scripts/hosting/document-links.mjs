/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/document-links.mjs
 * Purpose: Points the website at a release's own documents instead of main's,
 *          which describe what nobody has yet (docs/release_strategy.md).
 * Description: The website's source links to `blob/main`, so its link test can
 *              check them against the working tree. Staging the site rewrites
 *              them to one ref: in production the newest stable release's tag,
 *              on dev the commit deployed. `/help` and `/docs/` follow the same.
 *              A beta republishes the website too, so a page may link a
 *              document the newest stable release lacks: `check` refuses to
 *              deploy that. Hold the part back until the release it needs, as
 *              agents.html is (assemble-designer-site.mjs).
 *              Usage: node scripts/hosting/document-links.mjs ref --builds DIR
 *                     node scripts/hosting/document-links.mjs check --ref REF --landing DIR
 *              `ref` prints the ref for a directory of builds, one per version.
 *              `check` needs REF in this clone.
 *
 * Exports:
 * - newestReleaseRef():  The tag whose documents the website opens
 * - assertRef():         Refuse what is not a release's tag, a full commit or main
 * - pinDocuments():      A page's links, at a ref
 * - documentsLinked():   The repository's files a page links to, at a ref
 */

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareVersions, parseVersion } from '../../cli/src/core/version/semver.ts';
import { MAIN, releaseRef, REPOSITORY } from '../../cli/src/core/version/documents.ts';
import { HELP_DOCUMENT } from './generate-firebase-json.mjs';

/** The tag whose documents the website opens: the newest stable release's, or the newest of any while there is none. */
export function newestReleaseRef(versions) {
  const released = versions
    .map((name) => {
      const parsed = parseVersion(name);
      if (!parsed.ok) throw new Error(`'${name}' is not a release version: ${parsed.reason}`);
      return { name, ...parsed.value };
    })
    .filter((v) => v.channel !== 'dev')
    .sort(compareVersions);
  const newest = released.filter((v) => v.channel === 'stable').at(-1) ?? released.at(-1);
  if (newest === undefined) throw new Error('no beta, rc or stable build whose documents to open');
  return releaseRef(newest.name);
}

/** Refuses anything that is not a CLI release's tag, a whole commit or `main`; it goes into addresses and into git. */
export function assertRef(ref) {
  const isTag = typeof ref === 'string' && ref.startsWith(releaseRef('')) && parseVersion(ref.slice(releaseRef('').length)).ok;
  if (!isTag && ref !== MAIN && !/^[0-9a-f]{40}$/.test(ref)) throw new Error(`'${ref}' is not a cli-v* tag, a full commit or ${MAIN}`);
  return ref;
}

/** A page or text file with its links into main's files pointing at `ref`'s. */
export function pinDocuments(text, ref) {
  return text.replaceAll(`${REPOSITORY}/blob/${MAIN}/`, `${REPOSITORY}/blob/${assertRef(ref)}/`);
}

/** The repository's files a page links to at `ref`, without their anchors. */
export function documentsLinked(text, ref) {
  return text.split(`${REPOSITORY}/blob/${ref}/`).slice(1).map((rest) => /^[\w./-]*/.exec(rest)[0]);
}

// check
// Exits 1 naming each document the staged site links to that `ref` lacks.
//   ref     — the ref the site was staged with
//   landing — the staged site
function check(ref, landing) {
  assertRef(ref);
  const cwd = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const pages = readdirSync(landing).filter((name) => /\.(html|txt)$/.test(name));
  const wanted = new Map([[HELP_DOCUMENT, '/help']]);
  for (const page of pages) for (const path of documentsLinked(readFileSync(join(landing, page), 'utf8'), ref)) wanted.set(path, page);
  const missing = [...wanted].filter(([path]) => spawnSync('git', ['cat-file', '-e', `${ref}:${path}`], { cwd }).status !== 0);
  if (missing.length > 0) {
    throw new Error(`${ref} has no\n${missing.map(([path, page]) => `  ${path}, which ${page} links to`).join('\n')}\nHold the link back until a release has it (assemble-designer-site.mjs).`);
  }
  console.log(`${wanted.size} documents the site links to are in ${ref}`);
}

// main
// The command line.
function main([command, ...argv]) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) options[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (command === 'ref' && options.builds !== undefined) {
    console.log(newestReleaseRef(readdirSync(options.builds, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)));
  } else if (command === 'check' && options.ref !== undefined && options.landing !== undefined) check(options.ref, options.landing);
  else throw new Error('Usage: document-links.mjs ref --builds DIR | check --ref REF --landing DIR');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
