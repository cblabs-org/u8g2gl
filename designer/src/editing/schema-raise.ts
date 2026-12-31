/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/schema-raise.ts
 * Purpose: Keeps `schema="…"` in `u8g2gl.xml` right when the designer writes an
 *          element or attribute that a later schema added (design_spec §15.4). The author
 *          asked for a shadow, not for a version number, so the edit that adds
 *          `shadow` to a schema 1.0 project makes it a 1.1 one, and undoing the
 *          edit takes that back too. An attribute typed by hand is not
 *          followed: the validator says which line to change.
 * Description: Which words are newer is their manifests' `since`, so there
 *              is no list here. Pure but for `UndoGroup`'s count: the panel's
 *              and the canvas's edit paths land what `schemaRaise()` returns.
 *
 * Exports:
 * - UndoGroup:     Marks edits to several documents as one step to undo
 * - schemaRaise(): The edit to `u8g2gl.xml` that a change to a document needs
 */

import { applyEdits, parseCst, replaceAttributeValue, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { elementSince } from '@u8g2gl/core/validator/newer-attributes.js';
import { compareSchemaVersions, parseSchemaVersion, type SchemaVersion } from '@u8g2gl/core/version/semver.js';

/** Clear of the numbers Monaco gives its own groups, which count up from 0. */
let lastGroupId = 1_000_000_000;

/**
 * Edits pushed with the same group are undone and redone together, whichever
 * document's undo is asked for. Monaco's text models take one as a fourth
 * argument to `pushEditOperations()`, which its public types leave out; this is
 * the shape its undo service reads. e2e/schema-raise.spec.ts holds it to that.
 */
export class UndoGroup {
  readonly id = ++lastGroupId;
  private order = 0;

  /** @brief The place of the next edit in the group, which Monaco undoes last to first. */
  nextOrder(): number {
    return ++this.order;
  }
}

// newestIn
// The latest schema any element or attribute written in a document needs, or
// undefined when all of them are as old as schema 1.0.
//   text      — the document
//   file      — its path, for the parser
//   manifests — every element's manifest
function newestIn(text: string, file: string, manifests: ManifestRegistry): string | undefined {
  let newest: { readonly text: string; readonly version: SchemaVersion } | undefined;
  const visit = (element: CstElement): void => {
    const manifest = manifests.get(element.name);
    const written = (manifest?.api.props ?? [])
      .filter((prop) => element.attributes.some((attribute) => attribute.name === prop.name))
      .map((prop) => prop.since);
    for (const since of [manifest === undefined ? undefined : elementSince(manifest, manifests), ...written]) {
      if (since === undefined) continue;
      const version = parseSchemaVersion(since);
      if (version.ok && (newest === undefined || compareSchemaVersions(version.value, newest.version) > 0)) {
        newest = { text: since, version: version.value };
      }
    }
    for (const child of element.children) {
      if (child.kind === 'element') visit(child);
    }
  };
  const { root } = parseCst(text, file).cst;
  if (root !== undefined) visit(root);
  return newest?.text;
}

/**
 * @brief The edits to `u8g2gl.xml` that a change to a document needs, so that
 *        the project declares a schema with every word the change adds.
 *
 * @param file      The document being changed.
 * @param text      Its text before the change.
 * @param edits     The change.
 * @param project   The text of `u8g2gl.xml` now.
 * @param manifests Every element's manifest.
 * @return The edits; empty when the change adds nothing newer than the project
 *         declares, which is nearly always.
 */
export function schemaRaise(
  file: string,
  text: string,
  edits: readonly TextEdit[],
  project: string,
  manifests: ManifestRegistry,
): readonly TextEdit[] {
  // --- Step 1: Only a change that writes a newer word can need it ---
  const newer = new Set(
    manifests.tags.flatMap((tag) => {
      const manifest = manifests.get(tag);
      if (manifest === undefined) return [];
      const props = manifest.api.props.filter((prop) => prop.since !== undefined).map((prop) => prop.name);
      return elementSince(manifest, manifests) === undefined ? props : [tag, ...props];
    }),
  );
  if (!edits.some((edit) => [...newer].some((name) => edit.text.includes(name)))) return [];

  // --- Step 2: What the document needs after it, against what is declared ---
  const needed = newestIn(applyEdits(text, edits), file, manifests);
  const schema = parseCst(project, 'u8g2gl.xml').cst.root?.attributes.find((attribute) => attribute.name === 'schema');
  if (needed === undefined || schema === undefined) return [];
  const declared = parseSchemaVersion(schema.value);
  const wanted = parseSchemaVersion(needed);
  if (!declared.ok || !wanted.ok || compareSchemaVersions(wanted.value, declared.value) <= 0) return [];
  return replaceAttributeValue(schema, needed);
}
