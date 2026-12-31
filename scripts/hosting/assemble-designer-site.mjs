/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/assemble-designer-site.mjs
 * Purpose: Builds the tree the designer's Hosting site serves from the release
 *          archive's designer builds (hosting_design.md 12, Q9, Q12), so which
 *          build answers at which address is one tested rule and not workflow
 *          shell.
 * Description: The rules, over the released versions (`dev` is never
 *              deployed, rule 03):
 *              - `/vX.Y.Z/`, `/vX.Y.Z-beta.N/`, `/vX.Y.Z-rc.N/`: every build;
 *              - `/vX.Y/`: the newest stable of that MINOR, or its newest
 *                pre-release while it has no stable;
 *              - `/`: the newest stable; while there is none, the newest beta
 *                (the newest rc if there is no beta either);
 *              - `/beta/`: the newest beta or rc above the newest stable,
 *                else the newest stable.
 *              Precedence is the CLI's own version module, imported as
 *              TypeScript (Node strips the types), never a second copy.
 *              Each build is served exactly as released. One that is no stable
 *              release says so itself (designer/src/ui/pre-release-banner.tsx).
 *              Also stages the landing site: `landing/` as it is, without its
 *              tests and README, or a placeholder page while there is none.
 *              Usage: node scripts/hosting/assemble-designer-site.mjs
 *                       --builds DIR --current VERSION --out DIR
 *                       [--landing DIR --landing-out DIR --documents-ref REF]
 *              `--builds` holds one directory per build, named by its full
 *              version.
 *
 * Exports:
 * - planSite():        Versions in, the site's paths out
 * - assembleSite():    The tree on disk
 * - releaseHeldParts(): A landing file as published, given what is released
 * - stageLanding():    The landing site's public directory
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareVersions, parseVersion } from '../../cli/src/core/version/semver.ts';
import { MAIN } from '../../cli/src/core/version/documents.ts';
import { pinDocuments } from './document-links.mjs';

// parseBuild
// A build's version, refused if it is not one: a stray directory in the
// archive must stop the release, not appear on the site.
//   name — the build's full version
function parseBuild(name) {
  const parsed = parseVersion(name);
  if (!parsed.ok) throw new Error(`'${name}' is not a release version: ${parsed.reason}`);
  return { name, ...parsed.value };
}

/**
 * The site's paths, as `{ paths: Map<path, version>, versions }`, for a list of
 * full versions. `versions` are the ones served, dev builds left out.
 */
export function planSite(versions) {
  const released = versions
    .map(parseBuild)
    .filter((v) => v.channel !== 'dev')
    .sort(compareVersions);
  if (released.length === 0) throw new Error('no beta, rc or stable build to serve');

  const newest = (list) => list.at(-1);
  const stable = newest(released.filter((v) => v.channel === 'stable'));
  const beta = newest(released.filter((v) => v.channel === 'beta'));
  const root = stable ?? beta ?? newest(released);
  const ahead = newest(released.filter((v) => v.channel !== 'stable' && (stable === undefined || compareVersions(v, stable) > 0)));

  const paths = new Map([
    ['/', root.name],
    ['/beta/', (ahead ?? stable).name],
  ]);
  const minors = new Map();
  for (const version of released) {
    paths.set(`/v${version.name}/`, version.name);
    const key = `${version.major}.${version.minor}`;
    const held = minors.get(key);
    // Ascending order, so a later build wins unless it would displace a
    // stable with a pre-release.
    if (held === undefined || version.channel === 'stable' || held.channel !== 'stable') minors.set(key, version);
  }
  for (const [key, version] of minors) paths.set(`/v${key}/`, version.name);
  return { paths, versions: released.map((v) => v.name) };
}

/**
 * Writes the site into `out` from `builds/<version>/`. `current` is the
 * version being released, which must be among the builds.
 */
export function assembleSite({ builds, current, out }) {
  const versions = readdirSync(builds, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  if (!versions.includes(current)) throw new Error(`the build being released, ${current}, is not in ${builds}`);
  if (parseBuild(current).channel === 'dev') throw new Error(`${current}: dev builds are never deployed`);
  const plan = planSite(versions);
  for (const version of new Set(plan.paths.values())) {
    if (!existsSync(join(builds, version, 'index.html'))) throw new Error(`build ${version} has no index.html`);
  }

  // --- `/` first, so that nothing copied later is overwritten ---
  rmSync(out, { recursive: true, force: true });
  for (const [path, version] of plan.paths) {
    cpSync(join(builds, version), join(out, path), { recursive: true });
  }
  return plan;
}

/** Files under `landing/` that are about the site and not part of it. */
const NOT_PUBLISHED = /(^|\/)(tests?|node_modules)(\/|$)|(^|\/)(README\.md|package(-lock)?\.json)$|\.(test|spec)\.[cm]?[jt]s$/;

/**
 * Files under `landing/` whose commands need a version of the CLI, and which.
 * A beta tag deploys this site too, while `npx u8g2gl` stays on the last
 * stable version, so each is left out until that version is out.
 */
const HELD_FILES = [{ needs: '1.1.0', paths: ['agents.html', 'skills'] }];

/** The same for part of a file, such as a link to one of those. */
const HELD_PART = /[ \t]*<!-- from (\S+) -->\n([\s\S]*?)[ \t]*<!-- end -->\n/g;

// isOut
// Whether a stable release at or after a version is among those deployed. The
// dev site's one build is named by the committed core, so it counts as stable
// and shows what is coming.
//   needs    — the version, such as 1.1.0
//   versions — the full versions of the builds
function isOut(needs, versions) {
  const least = parseBuild(needs);
  return versions.map(parseBuild).some((v) => v.channel === 'stable' && compareVersions(v, least) >= 0);
}

/** A page or text file as it is published: held parts shown or left out, and their markers gone. */
export function releaseHeldParts(text, versions) {
  const shown = text.replace(HELD_PART, (_, needs, part) => (isOut(needs, versions) ? part : ''));
  // A marker left over is a mistake that would publish what should be held.
  if (/<!-- (from \d\S*|end) -->/.test(shown)) throw new Error('a <!-- from X.Y.Z --> or <!-- end --> marker has no partner on a line of its own');
  return shown;
}

/**
 * Writes the landing site's public directory, a placeholder if there is no page
 * yet. `versions` are the full versions of the builds deployed with it, which
 * say what may be shown; with none, whatever is held stays out. `documentsRef`
 * is the tag or commit whose documents its links open.
 */
export function stageLanding({ source, out, versions = [], documentsRef = MAIN }) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  if (existsSync(join(source, 'index.html'))) {
    cpSync(source, out, {
      recursive: true,
      filter: (path) => !NOT_PUBLISHED.test(relative(source, path).split(sep).join('/')),
    });
    for (const { needs, paths } of HELD_FILES) {
      if (!isOut(needs, versions)) for (const path of paths) rmSync(join(out, path), { recursive: true, force: true });
    }
    for (const file of readdirSync(out).filter((name) => /\.(html|txt)$/.test(name))) {
      writeFileSync(join(out, file), pinDocuments(releaseHeldParts(readFileSync(join(out, file), 'utf8'), versions), documentsRef));
    }
    return 'copied';
  }
  writeFileSync(join(out, 'index.html'), '<!doctype html>\n<html lang="en"><meta charset="utf-8"><title>U8G2GL</title><p>U8G2GL</p></html>\n');
  return 'placeholder';
}

// main
// The command line.
function main(argv) {
  const known = ['builds', 'current', 'out', 'landing', 'landing-out', 'documents-ref'];
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--') || !known.includes(name) || argv[i + 1] === undefined) {
      throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
    }
    options[name] = argv[i + 1];
  }
  for (const name of ['builds', 'current', 'out']) {
    if (options[name] === undefined) throw new Error(`--${name} is required`);
  }
  const plan = assembleSite(options);
  for (const [path, version] of plan.paths) console.log(`${path} -> ${version}`);
  if (options.landing !== undefined && options['landing-out'] !== undefined) {
    if (options['documents-ref'] === undefined) throw new Error('--documents-ref is required with --landing');
    console.log(`landing: ${stageLanding({ source: options.landing, out: options['landing-out'], versions: plan.versions, documentsRef: options['documents-ref'] })}`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
