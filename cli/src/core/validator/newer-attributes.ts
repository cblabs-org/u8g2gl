/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/newer-attributes.ts
 * Purpose: Holds a project to the schema version it declares (§15.4). An
 *          element or attribute added by 1.1 is refused in a project that says
 *          1.0, because that number is what tells an older u8g2gl whether it can
 *          read the project: left at 1.0, the older one would call the word
 *          unknown instead of asking to be updated.
 * Description: One error for a newer element, at its tag, or else one for each
 *              newer attribute written on it, at its name, saying which line of
 *              `u8g2gl.xml` to change. Which version added a word is its
 *              manifest's `since`. Pure; never throws.
 *
 * Exports:
 * - elementSince():    The schema version that added an element
 * - newerAttributes(): An error for each word on an element newer than the project's schema
 */

import type { EffectiveManifest, ManifestRegistry } from '../manifest/manifest-registry.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { SourceLocation } from '../schema/source-location.js';
import type { PropDef } from '../schema/widget-manifest.js';
import type { WidgetNode } from '../schema/widget-node.js';
import { compareSchemaVersions, parseSchemaVersion } from '../version/semver.js';

/**
 * @brief The schema version that added an element: its own `since`, or for a
 *        project's widget that of the framework element it extends.
 *
 * @param manifest  The element's effective manifest.
 * @param manifests Every element's manifest.
 * @return The version as written, or undefined when schema 1.0 has the element.
 */
export function elementSince(manifest: EffectiveManifest, manifests: ManifestRegistry): string | undefined {
  // The nearest is the latest: a class cannot be older than one it extends.
  return manifest.chain.map((tag) => manifests.get(tag)?.declared.api.since).find((since) => since !== undefined);
}

/**
 * @brief The schema version that added an attribute, or the value written for
 *        one that is older.
 *
 * @param prop  The attribute's prop.
 * @param value What is written.
 * @return The version as written, or undefined when schema 1.0 has both.
 */
export function attributeSince(prop: PropDef, value: string): string | undefined {
  return prop.since ?? prop.valuesSince?.[value];
}

/**
 * @brief An error for an element, or for each attribute written on it, that a
 *        later schema version added than the one the project declares.
 *
 * @param node      The element as written.
 * @param manifest  Its effective manifest.
 * @param manifests Every element's manifest.
 * @param declared  The project's `schema`, as written. One that is not a
 *                  version is Pass 1's to report, and gives none here.
 * @return The errors: one for a newer element, whose attributes need no more,
 *         else one for each newer attribute, in the manifest's order.
 */
export function newerAttributes(
  node: WidgetNode,
  manifest: EffectiveManifest,
  manifests: ManifestRegistry,
  declared: string,
): Diagnostic[] {
  // --- Step 1: Only a version later than the project's is an error ---
  const project = parseSchemaVersion(declared);
  if (!project.ok) return [];
  const isNewer = (since: string | undefined): since is string => {
    const version = since === undefined ? undefined : parseSchemaVersion(since);
    return version?.ok === true && compareSchemaVersions(version.value, project.value) > 0;
  };
  const error = (what: string, since: string, offendingText: string, loc: SourceLocation | undefined): Diagnostic => ({
    code: DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message:
      `${what} was added in schema ${since}, and this project declares ${declared}. ` +
      `Write schema="${since}" on the <u8g2gl> line of u8g2gl.xml to use it.`,
    offendingText,
  });

  // --- Step 2: The element itself, or else its attributes ---
  const added = elementSince(manifest, manifests);
  if (isNewer(added)) {
    return [error(`<${node.tag}>`, added, node.tag, node.loc)];
  }
  return manifest.api.props.flatMap((prop) => {
    const value = node.attributes[prop.name];
    if (value === undefined) return [];
    const loc = node.attributeNameLocs?.[prop.name] ?? node.loc;
    const since = attributeSince(prop, String(value));
    const what = prop.since === undefined ? `${prop.name}="${String(value)}"` : `'${prop.name}'`;
    return isNewer(since) ? [error(`${what} on <${node.tag}>`, since, prop.name, loc)] : [];
  });
}
