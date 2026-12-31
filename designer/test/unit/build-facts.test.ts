/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/build-facts.test.ts
 * Purpose: Which build the designer says it is: a release by its full version,
 *          anything else by its commit too, and the local designer always the
 *          version its CLI prints.
 * Description: `releaseOf()` and `buildFacts()` are pure. `localBuild()` reads
 *              what Vite defines when its module loads, so its test defines
 *              that first and loads a copy of its own.
 *
 * Exports: none; Playwright runner tests.
 */

import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { buildIdOf, releaseOf } from '../../scripts/build-id';
import { buildFacts, documentsRef, factsText, preRelease, type DesignerBuild } from '../../src/host/build-facts';

const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const RELEASE: DesignerBuild = { place: 'hosted', core: '0.47.44', release: '0.47.44-beta.1', commit: '1234abcd' };

/** The facts as an object. */
const factsOf = (build: DesignerBuild, userAgent = MAC_SAFARI): Record<string, string> =>
  Object.fromEntries(buildFacts(build, userAgent).map(({ name, value }) => [name, value]));

test('a release is known by its full version; any other build by its commit too', () => {
  expect(factsOf(RELEASE)).toMatchObject({ Version: '0.47.44-beta.1', Designer: 'hosted' });
  expect(factsOf(RELEASE)).not.toHaveProperty('Build');
  const merge = { ...RELEASE, release: undefined };
  expect(factsOf(merge)).toMatchObject({ Version: '0.47.44 pre-release', Build: '1234abcd' });
  expect(factsOf({ ...merge, commit: 'ffff0000' })).not.toEqual(factsOf(merge));
  expect(factsOf({ ...merge, commit: undefined })).not.toHaveProperty('Build');
});

test('every build but a stable release calls itself a pre-release, and About says the same', () => {
  const named = (release: string | undefined): string | undefined => preRelease({ ...RELEASE, release });
  expect(named('0.47.44')).toBeUndefined();
  expect(named('0.47.44-beta.1')).toBe('0.47.44-beta.1');
  expect(named('0.47.44-rc.2')).toBe('0.47.44-rc.2');
  expect(named(undefined)).toBe('0.47.44 pre-release');
  expect(factsOf({ ...RELEASE, release: '0.47.44' }).Version).toBe('0.47.44');
});

test("a build opens its own documents: a release's at its tag, a site's at its commit, and a checkout's on main", () => {
  const commit = '1234abcd'.repeat(5);
  expect(documentsRef(RELEASE)).toBe('cli-v0.47.44-beta.1');
  expect(documentsRef({ ...RELEASE, place: 'local' })).toBe('cli-v0.47.44-beta.1');
  expect(documentsRef({ ...RELEASE, release: undefined, commit })).toBe(commit);
  expect(documentsRef({ ...RELEASE, release: undefined, commit: undefined })).toBe('main');
  expect(documentsRef({ ...RELEASE, release: undefined, commit, place: 'local' })).toBe('main');
  expect(factsOf({ ...RELEASE, release: undefined, commit }).Build).toBe('1234abcd');
});

test('the text has one fact to a line', () => {
  expect(factsText(buildFacts(RELEASE, MAC_SAFARI))).toMatch(
    /^Version: 0\.47\.44-beta\.1\nRuntime: \d+\.\d+\.\d+\nSchema: \d+\.\d+\nDesigner: hosted\nBrowser: Safari 26\.1\nSystem: macOS$/,
  );
});

test('the browser and system are named, never the user agent string', () => {
  const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0';
  for (const [userAgent, browser, system] of [
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36`, 'Chrome 143', 'Windows'],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36 Edg/143.0.0.0`, 'Edge 143', 'Windows'],
    [`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${chrome} Safari/537.36 OPR/120.0.0.0`, 'Opera 120', 'ChromeOS'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox 140', 'Linux'],
    [`Mozilla/5.0 (Linux; Android 10; K) ${chrome} Mobile Safari/537.36`, 'Chrome 143', 'Android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 'Safari 26.0', 'iOS'],
    ['curl/8', 'not recognised', 'not recognised'],
  ] as const) {
    expect(factsOf(RELEASE, userAgent)).toMatchObject({ Browser: browser, System: system });
  }
});

test('the release is the tag being built, or the highest at the commit', () => {
  const tags = ['cli-v0.47.44-beta.1', 'cli-v0.47.44'];
  const building = (name: string, type = 'tag'): Record<string, string> => ({ GITHUB_REF_TYPE: type, GITHUB_REF_NAME: name });
  expect(releaseOf(tags, building('cli-v0.47.44-beta.1'))).toBe('0.47.44-beta.1');
  expect(releaseOf(tags, building('main', 'branch'))).toBe('0.47.44');
  expect(releaseOf(tags, building('runtime-v0.29.11'))).toBe('0.47.44');
  expect(releaseOf(tags, {})).toBe('0.47.44');
  expect(releaseOf([], building('main', 'branch'))).toBeUndefined();
});

test("a build gives its checkout's commit", async () => {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  expect((await buildIdOf(repo)).commit).toBe(head);
});

test('the local designer is a release only as its package says, and a checkout asks for nothing', async () => {
  const globals = globalThis as Record<string, unknown>;
  const realFetch = globalThis.fetch;
  const asked: string[] = [];
  const answer = (response: () => Response): void => {
    globalThis.fetch = (async (url: string | URL | Request) => {
      asked.push(String(url));
      return response();
    }) as typeof fetch;
  };
  // load
  // A fresh copy of the module, built at a release's tag or not.
  const load = async (copy: string, release: string | undefined): Promise<typeof import('../../src/host/build-facts')> => {
    globals.__U8G2GL_CLI_VERSION__ = '0.47.44';
    globals.__U8G2GL_BUILD__ = { release, commit: '1234abcd' };
    return (await import(`../../src/host/build-facts.ts?${copy}`)) as typeof import('../../src/host/build-facts');
  };
  try {
    const plain = await load('plain', undefined);
    answer(() => Response.json({ version: '9.9.9' }));
    expect(await plain.localBuild()).toEqual({ place: 'local', core: '0.47.44', release: undefined, commit: '1234abcd' });
    expect(asked).toEqual([]);

    const tagged = await load('tagged', '0.47.44-beta.1');
    answer(() => Response.json({ version: '0.47.44-beta.1', commit: '1234abcd' }));
    expect((await tagged.localBuild()).release).toBe('0.47.44-beta.1');
    expect(asked).toEqual(['./STAMP.json']);
    // A checkout at the tag: its CLI prints the committed version, and so does this.
    answer(() => Response.json({ code: 'not-found' }, { status: 404 }));
    expect((await tagged.localBuild()).release).toBeUndefined();
  } finally {
    globalThis.fetch = realFetch;
    delete globals.__U8G2GL_CLI_VERSION__;
    delete globals.__U8G2GL_BUILD__;
  }
});
