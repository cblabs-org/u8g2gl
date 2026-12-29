/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/project-fs/newer-schema.ts
 * Purpose: Whether a project was written for a newer schema than this code
 *          knows (hosting_design §7.2, Q12). An old designer at a kept address
 *          must not write such a project, because it would drop what it does
 *          not understand, so a folder's project is then opened read-only.
 * Description: Reads only the root element's `schema`, through the CST, which
 *              gives a tree for any text: the project parser withholds its
 *              model when it meets elements it does not know, which is just
 *              what a newer project has. A missing or malformed version is not
 *              newer; validation reports it as always.
 *
 * Exports:
 * - newerSchemaOf():       A project file's schema, when it is newer than ours
 * - newerSchemaMessage():  What the author is told
 */

import { parseCst } from '../cst/index.js';
import { CURRENT_SCHEMA, CURRENT_SCHEMA_VERSION, schemaStanding } from '../schema/schema-version.js';
import type { SchemaVersion } from '../version/semver.js';
import { PROJECT_FILE } from './project-folder.js';

/**
 * @brief The schema a `u8g2gl.xml` declares, when it is newer than this code's.
 *
 * @param projectXml The file's text.
 * @param current    The schema to judge by; the tests pass one that does not exist yet.
 * @return E.g. `0.9`; undefined when it is not newer, or cannot be read.
 */
export function newerSchemaOf(projectXml: string, current: SchemaVersion = CURRENT_SCHEMA): string | undefined {
  const declared = parseCst(projectXml, PROJECT_FILE).cst.root?.attributes.find((attribute) => attribute.name === 'schema')?.value.trim();
  return declared !== undefined && schemaStanding(declared, current) === 'newer' ? declared : undefined;
}

/**
 * @brief Why a project with a newer schema is read-only, and what to do.
 * @param schema From {@link newerSchemaOf}.
 */
export function newerSchemaMessage(schema: string): string {
  return `This project uses schema ${schema}, newer than this designer's ${CURRENT_SCHEMA_VERSION}, so it is open read-only. To change it, open it in the latest designer.`;
}
