/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/host/build-facts.ts
 * Purpose: The one place that says which build of the designer this is, and
 *          what it runs in. Help's About shows it, Copy details copies it and
 *          Feedback puts it in the issue it opens, so the three agree. It is
 *          public once it is in an issue, so nothing here takes the project,
 *          the page's address or anything else of the author's.
 * Description: The committed version, the runtime's and the schema's come from
 *              the CLI's own modules, the release and the commit from the
 *              build (scripts/build-id.ts), and the browser and system from
 *              the user agent string. A packed CLI's version is read from the
 *              stamp packed beside the page, because that is the version
 *              `u8g2gl --version` prints; a checkout that happens to be at a
 *              release's tag has no stamp, and prints the committed one.
 *
 * Exports:
 * - DesignerBuild:   Where the designer runs, and the release it is
 * - HOSTED_BUILD:    The static designer's
 * - UNPACKED_BUILD:  The local designer's, in a checkout
 * - localBuild():    The local designer's, wherever it came from
 * - documentsRef():  The tag, commit or branch that holds the build's own documents
 * - preRelease():    What a build that is no stable release calls itself
 * - BuildFact:       One fact: its name and value
 * - buildFacts():    Every fact, in the order shown
 * - factsText():     The facts as plain text
 */

import { CURRENT_SCHEMA_VERSION } from '@u8g2gl/core/schema/schema-version.js';
import { MAIN, releaseRef } from '@u8g2gl/core/version/documents.js';
import { RUNTIME_VERSION } from '@u8g2gl/data/runtime-version.js';

/** The committed version, `0.47.44`; empty outside a Vite build. */
const CORE: string = typeof __U8G2GL_CLI_VERSION__ === 'string' ? __U8G2GL_CLI_VERSION__ : '';

/** The release and commit built; neither outside a Vite build. */
const BUILT: typeof __U8G2GL_BUILD__ = typeof __U8G2GL_BUILD__ === 'object' ? __U8G2GL_BUILD__ : {};

/** What packing the CLI writes beside the page (`cli/src/node/design/package-copy.ts`). */
const PACKAGE_STAMP = './STAMP.json';

/** Where the designer runs, and which build it is. */
export interface DesignerBuild {
  readonly place: 'hosted' | 'local';
  /** The committed version. */
  readonly core: string;
  /** The release's full version; undefined for a build that is no release. */
  readonly release: string | undefined;
  /** The commit, in full, when the build knew it. */
  readonly commit: string | undefined;
}

/** The static designer's build. */
export const HOSTED_BUILD: DesignerBuild = { place: 'hosted', core: CORE, release: BUILT.release, commit: BUILT.commit };

/** The local designer's build in a checkout, which is no release even at a release's tag. */
export const UNPACKED_BUILD: DesignerBuild = { place: 'local', core: CORE, release: undefined, commit: BUILT.commit };

/**
 * @brief The local designer's build: a release only when it came in the package.
 * @return It. The stamp is asked for only by a build made at a release's tag,
 *         so that a checkout never makes a request that must fail.
 */
export async function localBuild(): Promise<DesignerBuild> {
  return BUILT.release === undefined ? UNPACKED_BUILD : { ...UNPACKED_BUILD, release: await stampedVersion() };
}

// stampedVersion
// The version the package's stamp names, or undefined when there is no stamp.
async function stampedVersion(): Promise<string | undefined> {
  try {
    const response = await fetch(PACKAGE_STAMP);
    if (!response.ok) return undefined;
    const { version } = (await response.json()) as { readonly version?: unknown };
    return typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}

/** The characters of a commit's hash shown to people. */
const COMMIT_LENGTH = 8;

/**
 * @brief The tag, commit or branch that holds a build's own documents.
 * @param build Which build.
 * @return A release's tag. A site between releases is deployed from a commit
 *         GitHub has; a checkout's may not be there yet, so it reads `main`.
 */
export function documentsRef(build: DesignerBuild): string {
  if (build.release !== undefined) return releaseRef(build.release);
  return (build.place === 'hosted' ? build.commit : undefined) ?? MAIN;
}

/**
 * @brief What a build that is no stable release calls itself.
 * @param build Which build.
 * @return `1.1.1-beta.1` for a tagged one, `1.1.1 pre-release` for one between
 *         releases, and undefined for a stable release.
 */
export function preRelease(build: DesignerBuild): string | undefined {
  if (build.release === undefined) return `${build.core} pre-release`;
  // Only a pre-release's version has a hyphen (rule 03).
  return build.release.includes('-') ? build.release : undefined;
}

/** One fact, as shown: `Version`, `0.47.44-beta.1`. */
export interface BuildFact {
  readonly name: string;
  readonly value: string;
}

/**
 * @brief Every fact, in the order shown.
 * @param build     Which build, and where.
 * @param userAgent The browser's `navigator.userAgent`.
 */
export function buildFacts(build: DesignerBuild, userAgent: string): readonly BuildFact[] {
  const { major, minor, patch } = RUNTIME_VERSION;
  return [
    { name: 'Version', value: preRelease(build) ?? build.release ?? build.core },
    // A release is known by its version; two merges between releases may share one.
    ...(build.release === undefined && build.commit !== undefined ? [{ name: 'Build', value: build.commit.slice(0, COMMIT_LENGTH) }] : []),
    { name: 'Runtime', value: `${major}.${minor}.${patch}` },
    { name: 'Schema', value: CURRENT_SCHEMA_VERSION },
    { name: 'Designer', value: build.place === 'hosted' ? 'hosted' : 'local (u8g2gl design)' },
    { name: 'Browser', value: browserOf(userAgent) },
    { name: 'System', value: systemOf(userAgent) },
  ];
}

/** @brief The facts as plain text, one to a line. */
export function factsText(facts: readonly BuildFact[]): string {
  return facts.map(({ name, value }) => `${name}: ${value}`).join('\n');
}

/** What each browser calls itself. Others imitate Chrome and Safari, so those come last. */
const BROWSERS: ReadonlyArray<readonly [name: string, version: RegExp]> = [
  ['Edge', /\bEdg(?:e|A|iOS)?\/(\d+)/],
  ['Opera', /\b(?:OPR|OPT)\/(\d+)/],
  ['Samsung Internet', /\bSamsungBrowser\/(\d+)/],
  ['Firefox', /\b(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /\b(?:Chrome|HeadlessChrome|CriOS)\/(\d+)/],
  ['Safari', /\bVersion\/(\d+(?:\.\d+)?).*\bSafari\//],
];

/** What each system is called in a user agent string. Android's also says Linux, and an iPhone's Mac OS X. */
const SYSTEMS: ReadonlyArray<readonly [name: string, sign: RegExp]> = [
  ['Android', /\bAndroid\b/],
  ['iOS', /\b(?:iPhone|iPad|iPod)\b/],
  ['Windows', /\bWindows\b/],
  ['macOS', /\bMacintosh\b/],
  ['ChromeOS', /\bCrOS\b/],
  ['Linux', /\bLinux\b/],
];

/** What an unrecognised browser or system is called. */
const UNKNOWN = 'not recognised';

// browserOf
// The browser's name and version. Never the user agent string itself, which
// says more than a report needs.
function browserOf(userAgent: string): string {
  for (const [name, version] of BROWSERS) {
    const found = version.exec(userAgent)?.[1];
    if (found !== undefined) return `${name} ${found}`;
  }
  return UNKNOWN;
}

// systemOf
// The system's name. Not its version, which browsers no longer give truly.
function systemOf(userAgent: string): string {
  return SYSTEMS.find(([, sign]) => sign.test(userAgent))?.[0] ?? UNKNOWN;
}
