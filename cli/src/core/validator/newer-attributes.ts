/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/newer-attributes.ts
 * Purpose: Holds a project to the schema version it declares (§15.4). An
 *          attribute added by 1.1 is refused in a project that says 1.0,
 *          because that number is what tells an older u8g2gl whether it can
 *          read the project: left at 1.0, the older one would call the
 *          attribute unknown instead of asking to be updated.
 * Description: One error for each such attribute, at its name, saying which
 *              line of `u8g2gl.xml` to change. Which version added an attribute
 *              is its manifest's `since`. Pure; never throws.
 *
 * Exports:
 * - newerAttributes(): An error for each attribute newer than the project's schema
 */

import type { EffectiveManifest } from '../manifest/manifest-registry.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { WidgetNode } from '../schema/widget-node.js';
import { compareSchemaVersions, parseSchemaVersion } from '../version/semver.js';

/**
 * @brief An error for each attribute written on an element that a later schema
 *        version added than the one the project declares.
 *
 * @param node     The element as written.
 * @param manifest Its effective manifest.
 * @param declared The project's `schema`, as written. One that is not a
 *                 version is Pass 1's to report, and gives none here.
 * @return The errors, in the manifest's order.
 */
export function newerAttributes(node: WidgetNode, manifest: EffectiveManifest, declared: string): Diagnostic[] {
  const project = parseSchemaVersion(declared);
  if (!project.ok) return [];
  return manifest.api.props.flatMap((prop) => {
    if (prop.since === undefined || node.attributes[prop.name] === undefined) return [];
    const since = parseSchemaVersion(prop.since);
    if (!since.ok || compareSchemaVersions(since.value, project.value) <= 0) return [];
    const loc = node.attributeNameLocs?.[prop.name] ?? node.loc;
    return [
      {
        code: DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED,
        severity: 'error' as const,
        file: loc?.file ?? '',
        line: loc?.line ?? 1,
        column: loc?.column ?? 1,
        message:
          `'${prop.name}' on <${node.tag}> was added in schema ${prop.since}, and this project declares ${declared}. ` +
          `Write schema="${prop.since}" on the <u8g2gl> line of u8g2gl.xml to use it.`,
        offendingText: prop.name,
      },
    ];
  });
}
