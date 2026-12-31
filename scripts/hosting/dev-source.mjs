/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/dev-source.mjs
 * Purpose: Tells the dev deploy which version and commit it was handed, for
 *          hosting-dev.yml, whose build may be of a branch other than main
 *          (docs/release_strategy.md, an urgent fix).
 * Description: The build job runs the chosen branch's code and holds no
 *              credentials; the deploy job holds them and runs main's scripts.
 *              What passes between them is therefore data to check, not to
 *              trust: `source.json` must hold a version and a commit of
 *              exactly their forms, and the one build beside it must be that
 *              version's. Both go on to file paths, addresses and
 *              `$GITHUB_ENV`, where a line break would set another variable.
 *              Usage: node scripts/hosting/dev-source.mjs --inputs DIR
 *              Prints `VERSION=…` and `COMMIT=…`, for $GITHUB_ENV.
 *
 * Exports:
 * - readSource():  The version and commit in the build's files, checked
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The version and commit a build says it is; throws on anything else. */
export function readSource(inputs) {
  const { version, commit } = JSON.parse(readFileSync(join(inputs, 'source.json'), 'utf8'));
  // The committed number: a build on dev is no release, so it has no channel.
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`${JSON.stringify(version)} is not a committed version`);
  if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/.test(commit)) throw new Error(`${JSON.stringify(commit)} is not a full commit`);
  const builds = readdirSync(join(inputs, 'builds'));
  if (builds.length !== 1 || builds[0] !== version) throw new Error(`the builds are ${JSON.stringify(builds)}, not ${version} alone`);
  return { version, commit };
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv[2] !== '--inputs' || process.argv[3] === undefined) throw new Error('Usage: dev-source.mjs --inputs DIR');
    const { version, commit } = readSource(process.argv[3]);
    console.log(`VERSION=${version}\nCOMMIT=${commit}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
