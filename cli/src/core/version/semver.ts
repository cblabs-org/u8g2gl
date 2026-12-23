/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/version/semver.ts
 * Purpose: The one place that knows what a U8G2GL version is, how two versions
 *          compare, and how a version becomes a single comparable number
 *          (.agents/rules/03-versioning.md). The CLI, the designer and the
 *          hosted designer's stored data all need the same answers; copies
 *          written separately drift, and a stored number computed one way and
 *          compared another is wrong forever. It sits in core so Node and the
 *          browser share it.
 * Description: Strict parsing and formatting of `MAJOR.MINOR.PATCH[-CHANNEL.N]`,
 *              of release tags (`<component>-v<version>`) and of the schema's
 *              `MAJOR.MINOR`; SemVer precedence; the two compatibility rules
 *              that src/core/u8g2gl_version.h enforces at compile time; and
 *              the version rank, a 15-digit decimal integer whose numeric order
 *              is the versions' precedence.
 *
 *              Input from outside (a tag, a stored rank, a project's schema
 *              attribute) is parsed into a result naming what is wrong, never
 *              guessed at and never wrapped: an unknown channel is refused, not
 *              read as stable, and a field too large for the rank is refused,
 *              not truncated.
 *
 * Exports:
 *
 *     Types:
 *     - ReleaseChannel:         'dev' | 'beta' | 'rc' | 'stable'
 *     - ReleaseComponent:       'runtime' | 'cli'
 *     - CoreVersion:            MAJOR.MINOR.PATCH
 *     - ReleaseVersion:         A core plus its channel and pre-release number
 *     - ReleaseTag:             A release version plus the component it belongs to
 *     - SchemaVersion:          The schema's MAJOR.MINOR
 *     - VersionParse:           A parsed value, or the reason it was refused
 *
 *     Constants:
 *     - RELEASE_CHANNELS:       The channels, lowest precedence first
 *     - RELEASE_COMPONENTS:     The component tag prefixes
 *     - RANK_LIMITS:            The largest value each field may hold
 *     - CHANNEL_RANK_DIGITS:    Each channel's digit in the rank
 *     - MAX_RANK:               The largest rank there can be
 *
 *     Parsing and formatting:
 *     - parseVersion(), formatVersion():         `0.45.6-beta.2`
 *     - parseReleaseTag(), formatReleaseTag():   `cli-v0.45.6-beta.2`
 *     - parseSchemaVersion(), formatSchemaVersion(): `0.7`
 *
 *     Comparison:
 *     - compareVersions():      SemVer precedence, usable as a sort comparator
 *     - compareSchemaVersions(): Schema order, minor compared as a number
 *
 *     Compatibility (mirrors src/core/u8g2gl_version.h):
 *     - schemaCompatible():     U8G2GL_REQUIRE_SCHEMA_VERSION's equality
 *     - runtimeMeetsFloor():    U8G2GL_REQUIRE_RUNTIME_AT_LEAST's floor
 *
 *     Rank:
 *     - toRank():               A version as its 15-digit comparable integer
 *     - fromRank():             The inverse, refusing a number no version has
 */

// ─── Types ──────────────────────────────────────────────────────────────────

/** A release channel. `stable` is the absence of a suffix in a version string. */
export type ReleaseChannel = 'dev' | 'beta' | 'rc' | 'stable';

/** A released component, as its tag prefix (rule 03). */
export type ReleaseComponent = 'runtime' | 'cli';

/** A version's core, `MAJOR.MINOR.PATCH`: what the component's files commit. */
export interface CoreVersion {
  /** Incompatible-change counter; the owner's decision */
  readonly major: number;
  /** Feature counter; the owner's decision */
  readonly minor: number;
  /** One per merged pull request that changes the component */
  readonly patch: number;
}

/** A full version: a core plus the channel it was released on. */
export interface ReleaseVersion extends CoreVersion {
  /** Lowest precedence `dev`, highest `stable` */
  readonly channel: ReleaseChannel;
  /** 1 and up on a pre-release channel; always 0 on `stable` */
  readonly preNum: number;
}

/** A release tag: a version and the component it releases. */
export interface ReleaseTag extends ReleaseVersion {
  /** Which component the tag releases */
  readonly component: ReleaseComponent;
}

/** The schema version a `u8g2gl.xml` declares, `MAJOR.MINOR`. It has no patch. */
export interface SchemaVersion {
  /** Breaking-change counter */
  readonly major: number;
  /** Additive-change counter; also breaking while major is 0 */
  readonly minor: number;
}

/**
 * The result of reading a version from outside: the value, or why it was
 * refused. A result rather than an exception, because a bad tag or a corrupt
 * stored rank is input to report, not a programming error.
 */
export type VersionParse<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: string };

// ─── Constants ──────────────────────────────────────────────────────────────

/** The channels in precedence order, lowest first (rule 03). */
export const RELEASE_CHANNELS: readonly ReleaseChannel[] = ['dev', 'beta', 'rc', 'stable'];

/** The component tag prefixes (rule 03). */
export const RELEASE_COMPONENTS: readonly ReleaseComponent[] = ['runtime', 'cli'];

/**
 * The largest value each field may hold. They are set by the rank's digit
 * widths (3, 4, 4 and 3), and they are far beyond what the project will
 * reach: 9,999 PATCHes is 9,999 merged pull requests within one MINOR. A
 * version past one is refused everywhere, so it can never be stored as a rank
 * that compares wrongly.
 */
export const RANK_LIMITS = {
  /** 3 digits */
  major: 999,
  /** 4 digits */
  minor: 9999,
  /** 4 digits */
  patch: 9999,
  /** 3 digits */
  preNum: 999,
} as const;

/**
 * Each channel's digit in the rank. The gaps are deliberate: a stored rank can
 * never be recomputed, so a channel added later (an `alpha`, a `nightly`) must
 * fit between the existing ones without renumbering them. These digits are
 * therefore permanent once any rank has been stored.
 */
export const CHANNEL_RANK_DIGITS: Readonly<Record<ReleaseChannel, number>> = {
  dev: 2,
  beta: 4,
  rc: 6,
  stable: 9,
};

// Place values of the rank's fields: PRE_NUM 3 digits, channel 1, PATCH 4,
// MINOR 4, MAJOR 3. Each is the product of the widths to its right.
const PRE_NUM_PLACE = 1;
const CHANNEL_PLACE = 1_000;
const PATCH_PLACE = 10_000;
const MINOR_PLACE = 100_000_000;
const MAJOR_PLACE = 1_000_000_000_000;

/**
 * The largest rank there can be, `999.9999.9999` stable: 999,999,999,999,000.
 * It is below Number.MAX_SAFE_INTEGER (about 9.007 × 10^15), so a rank is
 * exact as a JavaScript number, a Firestore integer and a BigQuery INT64, and
 * no caller needs BigInt.
 */
export const MAX_RANK =
  RANK_LIMITS.major * MAJOR_PLACE +
  RANK_LIMITS.minor * MINOR_PLACE +
  RANK_LIMITS.patch * PATCH_PLACE +
  CHANNEL_RANK_DIGITS.stable * CHANNEL_PLACE;

// A number with no leading zero, as SemVer requires. At most 15 digits, so
// Number() reads it exactly; RANK_LIMITS then refuses one too large, naming the
// field, rather than calling the whole string malformed.
const NUM = '(0|[1-9]\\d{0,14})';
const VERSION_PATTERN = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-([a-z]+)\\.${NUM})?$`);
const TAG_PATTERN = /^([a-z]+)-v(.+)$/;
const SCHEMA_PATTERN = new RegExp(`^${NUM}\\.${NUM}$`);

// ─── Parsing and formatting ─────────────────────────────────────────────────

/**
 * @brief Read a version string, `MAJOR.MINOR.PATCH` or `MAJOR.MINOR.PATCH-CHANNEL.N`.
 *
 * Strict, so that every version that parses has exactly one spelling and one
 * rank: no `v` prefix, no leading zeros, no whitespace, a channel from
 * RELEASE_CHANNELS other than `stable` (which has no suffix), a pre-release
 * number from 1, and every field within RANK_LIMITS.
 *
 * @param text e.g. `0.45.6` or `0.45.6-beta.2`
 * @return The version, or the reason it is not one.
 */
export function parseVersion(text: string): VersionParse<ReleaseVersion> {
  const match = VERSION_PATTERN.exec(text);
  if (match === null) {
    return refuse(`'${text}' is not a version: expected MAJOR.MINOR.PATCH or MAJOR.MINOR.PATCH-CHANNEL.N, with no leading zeros`);
  }
  const [, major, minor, patch, channelText, preNumText] = match;

  // --- 1. The channel, which must be one rule 03 defines ---
  let channel: ReleaseChannel = 'stable';
  let preNum = 0;
  if (channelText !== undefined) {
    if (channelText === 'stable' || !isChannel(channelText)) {
      return refuse(`'${text}' has channel '${channelText}': expected one of dev, beta or rc (a stable version has no suffix)`);
    }
    channel = channelText;
    preNum = Number(preNumText);
    if (preNum === 0) {
      return refuse(`'${text}' has pre-release number 0: pre-release numbers start at 1`);
    }
  }

  // --- 2. The fields, each within what the rank can hold ---
  const version: ReleaseVersion = {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    channel,
    preNum,
  };
  const overflow = fieldOverflow(version);
  return overflow === null ? { ok: true, value: version } : refuse(`'${text}': ${overflow}`);
}

/**
 * @brief Write a version in its one spelling; the inverse of parseVersion().
 *
 * @param version A version within RANK_LIMITS.
 * @return e.g. `0.45.6`, or `0.45.6-beta.2` on a pre-release channel.
 * @throws RangeError if the version is not one parseVersion() could return,
 *         because writing it would produce a string that reads back differently.
 */
export function formatVersion(version: ReleaseVersion): string {
  assertValid(version);
  const core = `${version.major}.${version.minor}.${version.patch}`;
  return version.channel === 'stable' ? core : `${core}-${version.channel}.${version.preNum}`;
}

/**
 * @brief Read a release tag, `<component>-v<version>`, such as `cli-v0.45.6-beta.2`.
 *
 * Tags in any other shape (`archive/...`, `v0.7.0-integration`) are not
 * release tags (rule 03) and are refused, so release tooling can skip them.
 *
 * @param text The tag name.
 * @return The tag, or the reason it is not a release tag.
 */
export function parseReleaseTag(text: string): VersionParse<ReleaseTag> {
  const match = TAG_PATTERN.exec(text);
  const component = match?.[1];
  const versionText = match?.[2];
  if (component === undefined || versionText === undefined) {
    return refuse(`'${text}' is not a release tag: expected <component>-v<version>, such as cli-v0.45.6`);
  }
  if (!isComponent(component)) {
    return refuse(`'${text}' names component '${component}': expected runtime or cli`);
  }
  const version = parseVersion(versionText);
  if (!version.ok) return refuse(`'${text}' is not a release tag: ${version.reason}`);
  return { ok: true, value: { ...version.value, component } };
}

/**
 * @brief Write a release tag; the inverse of parseReleaseTag().
 *
 * @param tag A tag whose version is within RANK_LIMITS.
 * @return e.g. `runtime-v0.27.1` or `cli-v0.45.6-rc.1`.
 * @throws RangeError if the version is not one parseVersion() could return.
 */
export function formatReleaseTag(tag: ReleaseTag): string {
  return `${tag.component}-v${formatVersion(tag)}`;
}

/**
 * @brief Read a schema version, `MAJOR.MINOR`, as `u8g2gl.xml` declares it.
 *
 * The minor is a number, not a decimal fraction: `0.10` is later than `0.7`.
 * A schema version is never ranked, so RANK_LIMITS do not apply to it.
 *
 * @param text e.g. `0.7`
 * @return The schema version, or the reason it is not one.
 */
export function parseSchemaVersion(text: string): VersionParse<SchemaVersion> {
  const match = SCHEMA_PATTERN.exec(text);
  if (match === null) {
    return refuse(`'${text}' is not a schema version: expected MAJOR.MINOR, with no leading zeros`);
  }
  return { ok: true, value: { major: Number(match[1]), minor: Number(match[2]) } };
}

/** Write a schema version as `u8g2gl.xml` spells it, e.g. `0.7`. */
export function formatSchemaVersion(schema: SchemaVersion): string {
  return `${schema.major}.${schema.minor}`;
}

// ─── Comparison ─────────────────────────────────────────────────────────────

/**
 * @brief SemVer precedence of two versions: core first, then channel, then pre-release number.
 *
 * Within one core, `dev < beta < rc < stable` (rule 03), so `0.45.6-rc.1`
 * sorts below `0.45.6` and above `0.45.6-beta.9`. Agrees with toRank() on
 * every pair of valid versions, which the tests prove.
 *
 * @return Negative when a < b, 0 when equal, positive when a > b; usable
 *         directly as an Array.prototype.sort() comparator.
 */
export function compareVersions(a: ReleaseVersion, b: ReleaseVersion): number {
  return (
    a.major - b.major ||
    a.minor - b.minor ||
    a.patch - b.patch ||
    RELEASE_CHANNELS.indexOf(a.channel) - RELEASE_CHANNELS.indexOf(b.channel) ||
    a.preNum - b.preNum
  );
}

/**
 * @brief Order of two schema versions, the minor compared as a number.
 *
 * @return Negative when a < b, 0 when equal, positive when a > b.
 */
export function compareSchemaVersions(a: SchemaVersion, b: SchemaVersion): number {
  return a.major - b.major || a.minor - b.minor;
}

// ─── Compatibility ──────────────────────────────────────────────────────────

/**
 * @brief Whether code generated for one schema compiles against a runtime implementing another.
 *
 * U8G2GL_REQUIRE_SCHEMA_VERSION()'s rule, as an equality: the majors must
 * match, and while the major is 0 the minors must too, because pre-1.0
 * breaking changes land in minor bumps (§15.4).
 *
 * @param generatedFor The schema the code was generated for.
 * @param implemented  The schema the runtime implements.
 */
export function schemaCompatible(generatedFor: SchemaVersion, implemented: SchemaVersion): boolean {
  return generatedFor.major === implemented.major && (generatedFor.major !== 0 || generatedFor.minor === implemented.minor);
}

/**
 * @brief Whether a runtime has the API code generated against a floor needs.
 *
 * U8G2GL_REQUIRE_RUNTIME_AT_LEAST()'s rule, as a floor: the majors must match,
 * and the runtime's MINOR.PATCH must be at least the floor's. The channel is
 * not compared, because the runtime's compiled version carries only its core.
 *
 * @param runtime The runtime's version.
 * @param floor   The floor the generated code requires.
 */
export function runtimeMeetsFloor(runtime: CoreVersion, floor: CoreVersion): boolean {
  if (runtime.major !== floor.major) return false;
  return runtime.minor > floor.minor || (runtime.minor === floor.minor && runtime.patch >= floor.patch);
}

// ─── Rank ───────────────────────────────────────────────────────────────────

/**
 * @brief A version as one integer whose numeric order is the versions' precedence.
 *
 * Fifteen decimal digits, laid out so the number reads as the version:
 *
 *     MAJOR(3) MINOR(4) PATCH(4) CHANNEL(1) PRE_NUM(3)
 *     0.45.6-beta.2  →  000 0045 0006 4 002  →  4500064002
 *
 * For any two valid versions, `toRank(a) < toRank(b)` exactly when
 * `compareVersions(a, b) < 0`. Use it wherever versions must be compared by
 * something that only compares numbers: Firestore security rules, SQL, an
 * index. The channel digits are CHANNEL_RANK_DIGITS and are permanent.
 *
 * @param version A version within RANK_LIMITS.
 * @return An integer from 0 to MAX_RANK.
 * @throws RangeError if the version is not one parseVersion() could return.
 *         Every version read through this module already is; a hand-built one
 *         past a limit must fail loudly here, never wrap into a wrong rank.
 */
export function toRank(version: ReleaseVersion): number {
  assertValid(version);
  return (
    version.major * MAJOR_PLACE +
    version.minor * MINOR_PLACE +
    version.patch * PATCH_PLACE +
    CHANNEL_RANK_DIGITS[version.channel] * CHANNEL_PLACE +
    version.preNum * PRE_NUM_PLACE
  );
}

/**
 * @brief The version a rank stands for; the inverse of toRank().
 *
 * A rank read back from storage is outside input, so a number no version
 * could produce is refused: not a safe integer, out of range, a channel digit
 * that is not in CHANNEL_RANK_DIGITS, or a pre-release number that disagrees
 * with its channel.
 *
 * @param rank e.g. 4500064002
 * @return The version, or the reason the number is not a rank.
 */
export function fromRank(rank: number): VersionParse<ReleaseVersion> {
  if (!Number.isSafeInteger(rank) || rank < 0 || rank > MAX_RANK) {
    return refuse(`${rank} is not a version rank: expected an integer from 0 to ${MAX_RANK}`);
  }

  // --- 1. Split the digits back into fields, lowest first ---
  const preNum = rank % CHANNEL_PLACE;
  const channelDigit = Math.floor(rank / CHANNEL_PLACE) % 10;
  const patch = Math.floor(rank / PATCH_PLACE) % 10_000;
  const minor = Math.floor(rank / MINOR_PLACE) % 10_000;
  const major = Math.floor(rank / MAJOR_PLACE);

  // --- 2. The channel digit, and a pre-release number that fits it ---
  const channel = RELEASE_CHANNELS.find((c) => CHANNEL_RANK_DIGITS[c] === channelDigit);
  if (channel === undefined) {
    return refuse(`${rank} is not a version rank: channel digit ${channelDigit} is not a channel`);
  }
  if ((channel === 'stable') !== (preNum === 0)) {
    return refuse(
      `${rank} is not a version rank: ${channel} with pre-release number ${preNum} ` +
        `(stable has 0, a pre-release channel 1 and up)`,
    );
  }
  return { ok: true, value: { major, minor, patch, channel, preNum } };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

// refuse
// A refused parse carrying its reason. Its type has no value, so it is
// assignable to every VersionParse<T>.
//   reason — what is wrong, naming the input, for a person to read
function refuse(reason: string): { readonly ok: false; readonly reason: string } {
  return { ok: false, reason };
}

/** Whether a string is one of RELEASE_CHANNELS. */
function isChannel(text: string): text is ReleaseChannel {
  return (RELEASE_CHANNELS as readonly string[]).includes(text);
}

/** Whether a string is one of RELEASE_COMPONENTS. */
function isComponent(text: string): text is ReleaseComponent {
  return (RELEASE_COMPONENTS as readonly string[]).includes(text);
}

// fieldOverflow
// The first field past RANK_LIMITS, as a sentence; null when all fit.
//   version — the version to check; integrality is assertValid()'s job
function fieldOverflow(version: ReleaseVersion): string | null {
  for (const field of ['major', 'minor', 'patch', 'preNum'] as const) {
    if (version[field] > RANK_LIMITS[field]) {
      return `${field} ${version[field]} is over ${RANK_LIMITS[field]}, the most a version rank can hold`;
    }
  }
  return null;
}

// assertValid
// Throws unless the version is one parseVersion() could have returned. Guards
// the writers (formatVersion, toRank) against hand-built objects, which is a
// programming error rather than bad input.
//   version — the version about to be written or ranked
function assertValid(version: ReleaseVersion): void {
  for (const field of ['major', 'minor', 'patch', 'preNum'] as const) {
    if (!Number.isInteger(version[field]) || version[field] < 0) {
      throw new RangeError(`version ${field} ${version[field]} is not a non-negative integer`);
    }
  }
  if (!isChannel(version.channel)) {
    throw new RangeError(`version channel '${String(version.channel)}' is not a channel`);
  }
  if ((version.channel === 'stable') !== (version.preNum === 0)) {
    throw new RangeError(
      `version ${version.channel} with pre-release number ${version.preNum}: stable has 0, a pre-release channel 1 and up`,
    );
  }
  const overflow = fieldOverflow(version);
  if (overflow !== null) throw new RangeError(`version ${overflow}`);
}
