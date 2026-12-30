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
 *                (the newest rc if there is no beta either), with the beta
 *                banner;
 *              - `/beta/`: the newest beta or rc above the newest stable,
 *                else the newest stable.
 *              Precedence is the CLI's own version module, imported as
 *              TypeScript (Node strips the types), never a second copy.
 *              The banner is added here, to the page at `/` only: the build
 *              in the archive stays exactly as released.
 *              Also stages the landing site: `landing/` as it is, without its
 *              tests and README, or a placeholder page while there is none.
 *              Usage: node scripts/hosting/assemble-designer-site.mjs
 *                       --builds DIR --current VERSION --out DIR
 *                       [--landing DIR --landing-out DIR]
 *              `--builds` holds one directory per build, named by its full
 *              version.
 *
 * Exports:
 * - BETA_BANNER_TEXT:  The banner's sentence (Q9)
 * - planSite():        Versions in, the site's paths out
 * - addBanner():       The banner, added to a page
 * - assembleSite():    The tree on disk
 * - releaseHeldParts(): A landing file as published, given what is released
 * - stageLanding():    The landing site's public directory
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareVersions, parseVersion } from '../../cli/src/core/version/semver.ts';

/** What the page at `/` says until a stable release exists. */
export const BETA_BANNER_TEXT = 'Beta: things may change.';

/** Where "Report a problem" goes. */
const REPORT_URL = 'https://github.com/cblabs-org/U8G2GL/issues';

/** The banner's height, taken off the designer's full-height root. */
const BANNER_HEIGHT = '26px';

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
 * The site's paths, as `{ paths: Map<path, version>, banner, versions }`, for a
 * list of full versions. `banner` is true when `/` serves a pre-release, and
 * `versions` are the ones served, dev builds left out.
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
  return { paths, banner: root.channel !== 'stable', versions: released.map((v) => v.name) };
}

/**
 * The page with the beta banner. It is inline, which the designer's policy
 * allows for style (11.1), and adds no script and no request.
 */
export function addBanner(html) {
  const style = `<style>#u8g2gl-beta{box-sizing:border-box;height:${BANNER_HEIGHT};overflow:hidden;white-space:nowrap;padding:4px 10px;`
    + 'font:12px/18px system-ui,sans-serif;background:#fff3bf;color:#222}#u8g2gl-beta a{color:#0b4f9c}'
    + `#root{height:calc(100% - ${BANNER_HEIGHT})}</style>`;
  const banner = `<div id="u8g2gl-beta">${BETA_BANNER_TEXT} <a href="${REPORT_URL}" target="_blank" rel="noopener noreferrer">Report a problem</a></div>`;
  if (!html.includes('</head>') || !html.includes('<div id="root">')) {
    throw new Error('the designer page has no </head> or #root to put the beta banner by');
  }
  return html.replace('</head>', `${style}</head>`).replace('<div id="root">', `${banner}<div id="root">`);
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

  // --- Step 1: `/` first, so that nothing copied later is overwritten ---
  rmSync(out, { recursive: true, force: true });
  for (const [path, version] of plan.paths) {
    cpSync(join(builds, version), join(out, path), { recursive: true });
  }

  // --- Step 2: The banner, on the page at `/` alone ---
  if (plan.banner) {
    const page = join(out, 'index.html');
    writeFileSync(page, addBanner(readFileSync(page, 'utf8')));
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
 * say what may be shown; with none, whatever is held stays out.
 */
export function stageLanding({ source, out, versions = [] }) {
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
      writeFileSync(join(out, file), releaseHeldParts(readFileSync(join(out, file), 'utf8'), versions));
    }
    return 'copied';
  }
  writeFileSync(join(out, 'index.html'), '<!doctype html>\n<html lang="en"><meta charset="utf-8"><title>U8G2GL</title><p>U8G2GL</p></html>\n');
  return 'placeholder';
}

// main
// The command line.
function main(argv) {
  const known = ['builds', 'current', 'out', 'landing', 'landing-out'];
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
  console.log(`beta banner at /: ${plan.banner ? 'on' : 'off'}`);
  if (options.landing !== undefined && options['landing-out'] !== undefined) {
    console.log(`landing: ${stageLanding({ source: options.landing, out: options['landing-out'], versions: plan.versions })}`);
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
