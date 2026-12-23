/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/version/semver.test.ts
 * Purpose: Proves the version module keeps its three promises: every version
 *          has one spelling, the rank orders versions exactly as SemVer does,
 *          and nothing outside the scheme is ever read as something inside it.
 *          A rank is stored and compared by things that cannot check it
 *          (Firestore rules, SQL), so an ordering bug here would be silent
 *          everywhere else.
 * Description: Five parts:
 *              - parsing: each accepted form, and each refusal with its reason;
 *              - the rank: worked examples, every field at its limit and one
 *                past it, the round trip, and agreement with compareVersions()
 *                on every pair of a grid that crosses every field boundary;
 *              - the compatibility rules, against the static_assert conditions
 *                in src/core/u8g2gl_version.h, evaluated as written, so the
 *                TypeScript and the C++ cannot drift apart;
 *              - agreement with scripts/release-version.mjs, which cannot
 *                import this module yet, on which tags are release tags and
 *                how they order.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CHANNEL_RANK_DIGITS,
  MAX_RANK,
  RANK_LIMITS,
  RELEASE_CHANNELS,
  compareSchemaVersions,
  compareVersions,
  formatReleaseTag,
  formatSchemaVersion,
  formatVersion,
  fromRank,
  parseReleaseTag,
  parseSchemaVersion,
  parseVersion,
  runtimeMeetsFloor,
  schemaCompatible,
  toRank,
  type ReleaseVersion,
  type VersionParse,
} from '../../src/core/version/semver.js';

const REPO_ROOT = resolve(__dirname, '../../..');

/** The value of a parse that must succeed; fails the test with its reason otherwise. */
function ok<T>(result: VersionParse<T>): T {
  if (!result.ok) throw new Error(`expected a value, got: ${result.reason}`);
  return result.value;
}

/** The reason of a parse that must fail. */
function reason<T>(result: VersionParse<T>): string {
  if (result.ok) throw new Error(`expected a refusal, got ${JSON.stringify(result.value)}`);
  return result.reason;
}

/** A version from its parts, for tables. */
function v(major: number, minor: number, patch: number, channel: ReleaseVersion['channel'] = 'stable', preNum = 0): ReleaseVersion {
  return { major, minor, patch, channel, preNum };
}

describe('parseVersion and formatVersion', () => {
  it.each([
    ['0.0.0', v(0, 0, 0)],
    ['0.45.6', v(0, 45, 6)],
    ['0.45.6-dev.3', v(0, 45, 6, 'dev', 3)],
    ['0.45.6-beta.2', v(0, 45, 6, 'beta', 2)],
    ['1.0.0-rc.1', v(1, 0, 0, 'rc', 1)],
    ['999.9999.9999-rc.999', v(999, 9999, 9999, 'rc', 999)],
  ])('reads %s, and writes it back the same', (text, expected) => {
    expect(ok(parseVersion(text))).toEqual(expected);
    expect(formatVersion(expected)).toBe(text);
  });

  it.each([
    ['v0.1.0', /not a version/],
    ['01.0.0', /not a version/],
    ['0.01.0', /not a version/],
    ['0.1', /not a version/],
    ['0.1.0 ', /not a version/],
    ['0.1.0-beta', /not a version/],
    ['0.1.0-BETA.1', /not a version/],
    ['0.1.0+build.5', /not a version/],
    ['0.1.0-alpha.1', /channel 'alpha'/],
    ['0.1.0-stable.1', /channel 'stable'/],
    ['0.1.0-beta.0', /start at 1/],
    ['1000.0.0', /major 1000 is over 999/],
    ['0.10000.0', /minor 10000 is over 9999/],
    ['0.0.10000', /patch 10000 is over 9999/],
    ['0.0.0-beta.1000', /preNum 1000 is over 999/],
  ])('refuses %s', (text, why) => {
    expect(reason(parseVersion(text))).toMatch(why);
  });

  it('refuses to write a version it could not read back', () => {
    expect(() => formatVersion(v(0, 1, 0, 'stable', 1))).toThrow(RangeError);
    expect(() => formatVersion(v(0, 1, 0, 'beta', 0))).toThrow(RangeError);
    expect(() => formatVersion(v(0, 1.5, 0))).toThrow(RangeError);
    expect(() => formatVersion(v(0, 10000, 0))).toThrow(RangeError);
  });
});

describe('parseReleaseTag and formatReleaseTag', () => {
  it.each([
    ['cli-v0.45.6', 'cli', v(0, 45, 6)],
    ['runtime-v0.27.1-beta.1', 'runtime', v(0, 27, 1, 'beta', 1)],
  ])('reads %s, and writes it back the same', (text, component, version) => {
    expect(ok(parseReleaseTag(text))).toEqual({ ...version, component });
    expect(formatReleaseTag({ ...version, component: component as 'cli' | 'runtime' })).toBe(text);
  });

  it.each([
    ['v0.7.0-integration', /not a release tag/],
    ['archive/pr-12', /not a release tag/],
    ['docs-v0.1.0', /component 'docs'/],
    ['cli-v0.1.0-alpha.1', /channel 'alpha'/],
    ['cli-0.1.0', /not a release tag/],
  ])('refuses %s', (text, why) => {
    expect(reason(parseReleaseTag(text))).toMatch(why);
  });
});

describe('schema versions', () => {
  it('reads and writes MAJOR.MINOR', () => {
    expect(ok(parseSchemaVersion('0.7'))).toEqual({ major: 0, minor: 7 });
    expect(formatSchemaVersion({ major: 0, minor: 7 })).toBe('0.7');
  });

  it('orders the minor as a number, so 0.10 is later than 0.7', () => {
    expect(compareSchemaVersions(ok(parseSchemaVersion('0.10')), ok(parseSchemaVersion('0.7')))).toBeGreaterThan(0);
  });

  it.each(['0.07', '1', '0.7.0', 'v0.7', ''])('refuses %j', (text) => {
    expect(reason(parseSchemaVersion(text))).toMatch(/not a schema version/);
  });
});

describe('the rank', () => {
  it('reads as the version it stands for', () => {
    // 000 0045 0006 4 002
    expect(toRank(v(0, 45, 6, 'beta', 2))).toBe(4_500_064_002);
    // 001 0000 0000 9 000
    expect(toRank(v(1, 0, 0))).toBe(1_000_000_009_000);
    expect(toRank(v(0, 0, 0, 'dev', 1))).toBe(2_001);
  });

  it('fits fifteen digits, exactly, as a JavaScript number', () => {
    expect(MAX_RANK).toBe(999_999_999_999_000);
    expect(String(MAX_RANK)).toHaveLength(15);
    expect(MAX_RANK).toBeLessThan(Number.MAX_SAFE_INTEGER);
    expect(toRank(v(RANK_LIMITS.major, RANK_LIMITS.minor, RANK_LIMITS.patch))).toBe(MAX_RANK);
  });

  it('keeps the channel digits in precedence order, with gaps for new channels', () => {
    const digits = RELEASE_CHANNELS.map((c) => CHANNEL_RANK_DIGITS[c]);
    expect(digits).toEqual([2, 4, 6, 9]);
  });

  it.each([
    ['major', v(1000, 0, 0)],
    ['minor', v(0, 10000, 0)],
    ['patch', v(0, 0, 10000)],
    ['preNum', v(0, 0, 0, 'rc', 1000)],
  ])('refuses a %s one past its limit, rather than wrapping', (_field, version) => {
    expect(() => toRank(version)).toThrow(RangeError);
  });

  it('refuses a version no parse could produce', () => {
    expect(() => toRank(v(0, 1, 0, 'stable', 3))).toThrow(RangeError);
    expect(() => toRank(v(0, 1, 0, 'dev', 0))).toThrow(RangeError);
    expect(() => toRank(v(-1, 0, 0))).toThrow(RangeError);
    expect(() => toRank({ ...v(0, 1, 0), channel: 'alpha' as ReleaseVersion['channel'] })).toThrow(RangeError);
  });

  // Every field at 0, 1, a middle value and its limit, crossed with every
  // channel: each boundary where one field's digits meet the next.
  const GRID: ReleaseVersion[] = [];
  for (const major of [0, 1, 45, RANK_LIMITS.major]) {
    for (const minor of [0, 1, 999, RANK_LIMITS.minor]) {
      for (const patch of [0, 1, 999, RANK_LIMITS.patch]) {
        GRID.push(v(major, minor, patch));
        for (const channel of ['dev', 'beta', 'rc'] as const) {
          for (const preNum of [1, 2, RANK_LIMITS.preNum]) GRID.push(v(major, minor, patch, channel, preNum));
        }
      }
    }
  }

  it('reads back as the same version, for every version in the grid', () => {
    for (const version of GRID) expect(ok(fromRank(toRank(version)))).toEqual(version);
  });

  it('orders exactly as compareVersions() does, on every pair in the grid', () => {
    const ranks = GRID.map(toRank);
    for (let i = 0; i < GRID.length; i++) {
      for (let j = 0; j < GRID.length; j++) {
        const a = GRID[i]!;
        const b = GRID[j]!;
        expect(Math.sign(ranks[i]! - ranks[j]!), `${formatVersion(a)} vs ${formatVersion(b)}`).toBe(
          Math.sign(compareVersions(a, b)),
        );
      }
    }
  });

  it('orders a release after its own pre-releases, and before the next PATCH', () => {
    const sorted = ['0.45.7-dev.1', '0.45.6', '0.45.6-rc.1', '0.45.6-beta.10', '0.45.6-beta.9', '0.45.6-dev.2']
      .map((t) => ok(parseVersion(t)))
      .sort((a, b) => toRank(a) - toRank(b))
      .map(formatVersion);
    expect(sorted).toEqual(['0.45.6-dev.2', '0.45.6-beta.9', '0.45.6-beta.10', '0.45.6-rc.1', '0.45.6', '0.45.7-dev.1']);
  });

  it.each([
    [1.5, /not a version rank/],
    [-1, /not a version rank/],
    [Number.NaN, /not a version rank/],
    [MAX_RANK + 1, /not a version rank/],
    [0, /channel digit 0/],
    [4_500_065_002, /channel digit 5/],
    [4_500_069_002, /stable with pre-release number 2/],
    [4_500_064_000, /beta with pre-release number 0/],
  ])('fromRank refuses %d', (rank, why) => {
    expect(reason(fromRank(rank))).toMatch(why);
  });
});

describe('the compatibility rules, against src/core/u8g2gl_version.h', () => {
  const header = readFileSync(resolve(REPO_ROOT, 'src/core/u8g2gl_version.h'), 'utf8');

  // condition
  // The static_assert condition of one of the header's macros, as a function
  // of the macro's parameters and the runtime's own version. The C operators
  // used (&&, ||, ==, !=, <, <=) mean the same in JavaScript for integers, so
  // the condition is evaluated exactly as the compiler would.
  //   macro  — the macro's name
  //   params — its parameter names, in order
  function condition(macro: string, params: readonly string[]): (...args: number[]) => boolean {
    const pattern = new RegExp(`#define ${macro}\\(${params.join(', ')}\\)\\s*\\\\\\s*static_assert\\(([\\s\\S]*?),\\s*\\\\\\s*"`);
    const match = pattern.exec(header);
    if (match?.[1] === undefined) throw new Error(`u8g2gl_version.h has no static_assert in ${macro}`);
    const expression = match[1].replace(/\\\n/g, ' ');
    const own = ['U8G2GL_VERSION_MAJOR', 'U8G2GL_VERSION_MINOR', 'U8G2GL_VERSION_PATCH', 'U8G2GL_SCHEMA_VERSION_MAJOR', 'U8G2GL_SCHEMA_VERSION_MINOR'];
    return new Function(...params, ...own, `return ${expression};`) as (...args: number[]) => boolean;
  }

  const schemaRule = condition('U8G2GL_REQUIRE_SCHEMA_VERSION', ['major', 'minor']);
  const floorRule = condition('U8G2GL_REQUIRE_RUNTIME_AT_LEAST', ['major', 'minor', 'patch']);
  const values = [0, 1, 2, 7, 11];

  it('schemaCompatible() agrees with U8G2GL_REQUIRE_SCHEMA_VERSION on every pair', () => {
    for (const [gMaj, gMin, iMaj, iMin] of quadruples(values)) {
      const expected = schemaRule(gMaj, gMin, 0, 0, 0, iMaj, iMin);
      expect(schemaCompatible({ major: gMaj, minor: gMin }, { major: iMaj, minor: iMin }), `${gMaj}.${gMin} on ${iMaj}.${iMin}`).toBe(
        expected,
      );
    }
  });

  it('runtimeMeetsFloor() agrees with U8G2GL_REQUIRE_RUNTIME_AT_LEAST on every pair', () => {
    for (const [fMaj, fMin, fPat] of triples(values)) {
      for (const [rMaj, rMin, rPat] of triples([0, 1, 11])) {
        const expected = floorRule(fMaj, fMin, fPat, rMaj, rMin, rPat, 0, 0);
        expect(
          runtimeMeetsFloor({ major: rMaj, minor: rMin, patch: rPat }, { major: fMaj, minor: fMin, patch: fPat }),
          `runtime ${rMaj}.${rMin}.${rPat}, floor ${fMaj}.${fMin}.${fPat}`,
        ).toBe(expected);
      }
    }
  });

  it('keeps the header\'s own worked example: runtime 0.12.0 meets a floor of 0.11.5', () => {
    expect(runtimeMeetsFloor({ major: 0, minor: 12, patch: 0 }, { major: 0, minor: 11, patch: 5 })).toBe(true);
    expect(runtimeMeetsFloor({ major: 0, minor: 11, patch: 0 }, { major: 0, minor: 11, patch: 1 })).toBe(false);
  });
});

/** What the agreement tests use of scripts/release-version.mjs. */
interface ReleaseScript {
  parseReleaseTag(tag: string): ScriptRelease | null;
  compareReleases(a: ScriptRelease, b: ScriptRelease): number;
}

/** A tag as scripts/release-version.mjs parses it. */
interface ScriptRelease {
  readonly core: number[];
  readonly channel: string;
  readonly preNum: number;
}

describe('agreement with scripts/release-version.mjs', () => {
  // The script runs in CI before anything is built, so it keeps its own
  // parser for now. Imported by URL so the type-check does not reach outside
  // cli/; its shape is declared above.
  let script: ReleaseScript;
  beforeAll(async () => {
    script = (await import(pathToFileURL(resolve(REPO_ROOT, 'scripts/release-version.mjs')).href)) as ReleaseScript;
  });

  const TAGS = [
    'cli-v0.45.6',
    'cli-v0.45.6-dev.3',
    'cli-v0.45.6-beta.1',
    'cli-v0.45.6-beta.10',
    'cli-v0.45.6-rc.2',
    'runtime-v0.27.1',
    'runtime-v1.0.0-rc.1',
    'v0.7.0-integration',
    'archive/pr-12',
    'docs-v0.1.0',
    'cli-v01.0.0',
    'cli-v0.1.0-alpha.1',
    'cli-v0.1.0-stable.1',
    'cli-v0.1.0-beta.0',
    'cli-v0.1.0-beta',
  ];

  it('accepts and refuses the same tags', () => {
    for (const tag of TAGS) expect(parseReleaseTag(tag).ok, tag).toBe(script.parseReleaseTag(tag) !== null);
  });

  it('orders the release tags the same', () => {
    const tags = TAGS.filter((t) => parseReleaseTag(t).ok);
    for (const a of tags) {
      for (const b of tags) {
        const ours = Math.sign(compareVersions(ok(parseReleaseTag(a)), ok(parseReleaseTag(b))));
        const theirs = Math.sign(script.compareReleases(script.parseReleaseTag(a)!, script.parseReleaseTag(b)!));
        expect(ours, `${a} vs ${b}`).toBe(theirs);
      }
    }
  });
});

/** Every ordered triple drawn from `values`. */
function triples(values: readonly number[]): [number, number, number][] {
  return values.flatMap((a) => values.flatMap((b) => values.map((c): [number, number, number] => [a, b, c])));
}

/** Every ordered quadruple drawn from `values`. */
function quadruples(values: readonly number[]): [number, number, number, number][] {
  return triples(values).flatMap(([a, b, c]) => values.map((d): [number, number, number, number] => [a, b, c, d]));
}
