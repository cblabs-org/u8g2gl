/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/schema-version.ts
 * Purpose: The one spelling of the schema version this CLI writes for. Two
 *          layers need it and must agree: the validator, which tells an
 *          unknown or superseded version what to declare, and the generator,
 *          whose version guard asserts it (rules/03-versioning.md: the guard is
 *          pinned to "the schema the generator wrote for"). It lives here, in
 *          neither, so neither imports the other.
 * Description: The version as written in `u8g2gl.xml` and as the guard's
 *              major and minor. The guard asserts this for every version the
 *              validator accepts, never the one a project declares: an accepted
 *              older minor is a subset of this one, and code generated from it
 *              is code for this schema. The project's own version is still
 *              recorded, in each file's `// schema` provenance stamp.
 *
 * Exports:
 * - CURRENT_SCHEMA_VERSION:   The schema version this CLI writes for, e.g. "0.7"
 * - CURRENT_SCHEMA:           Its major and minor, as the version guard emits them
 * - ACCEPTED_SCHEMA_VERSIONS: Every schema version this CLI accepts
 * - acceptedSchemasBefore():  The accepted versions that predate a feature
 */

import { compareSchemaVersions, parseSchemaVersion, type SchemaVersion } from '../version/semver.js';

/**
 * The schema version this CLI writes for, as `U8G2GL_REQUIRE_SCHEMA_VERSION`
 * takes it. Must equal the runtime's `U8G2GL_SCHEMA_VERSION_MAJOR` / `_MINOR`
 * in the tree this CLI ships from; the C++ suite compiles the guard against them.
 */
export const CURRENT_SCHEMA: { readonly major: number; readonly minor: number } = { major: 0, minor: 7 };

/** {@link CURRENT_SCHEMA} as `u8g2gl.xml` spells it, e.g. "0.7". Derived, so the two cannot disagree. */
export const CURRENT_SCHEMA_VERSION = `${CURRENT_SCHEMA.major}.${CURRENT_SCHEMA.minor}`;

/**
 * Every schema version this CLI accepts. Each only adds to the one before it
 * (§15.4), so a 0.4, 0.5 or 0.6 project means exactly what it meant before and
 * still validates; what it may not do is use a later version's additions,
 * which the validator reports against acceptedSchemasBefore(). Which versions
 * are accepted is policy, decided at each schema bump; how they order is not,
 * and comes from the version module.
 */
export const ACCEPTED_SCHEMA_VERSIONS: ReadonlySet<string> = new Set(['0.4', '0.5', '0.6', CURRENT_SCHEMA_VERSION]);

/**
 * @brief The accepted schema versions that predate a feature, so a project declaring one may not use it.
 *
 * Derived rather than listed, so a schema bump that accepts another older
 * version cannot forget to add it here, which would let that version's
 * projects use the feature unchecked. Versions are compared as numbers, so
 * 0.10 is later than 0.7.
 *
 * @param since The first schema version with the feature, e.g. "0.7".
 * @return Every accepted version below @p since.
 * @throws Error if @p since is not a schema version: it is a constant in this
 *         codebase, so a bad one is a programming error.
 */
export function acceptedSchemasBefore(since: string): ReadonlySet<string> {
  const floor = schemaOf(since);
  return new Set([...ACCEPTED_SCHEMA_VERSIONS].filter((accepted) => compareSchemaVersions(schemaOf(accepted), floor) < 0));
}

// schemaOf
// A schema version this codebase spells as a constant, parsed; throws on a bad
// one, since no user input reaches here.
//   text — e.g. "0.7"
function schemaOf(text: string): SchemaVersion {
  const parsed = parseSchemaVersion(text);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.value;
}
