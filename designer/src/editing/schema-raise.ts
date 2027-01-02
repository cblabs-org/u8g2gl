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
 * Description: Which words are newer is their manifests' `since` and
 *              `values_since`, so there is no list here; a kind of subject and a
 *              binding that takes one are the project vocabulary's `since`. Pure
 *              but for `UndoGroup`'s count: the panel's
 *              and the canvas's edit paths land what `schemaRaise()` returns.
 *
 * Exports:
 * - UndoGroup:     Marks edits to several documents as one step to undo
 * - schemaRaise(): The edit to `u8g2gl.xml` that a change to a document needs
 * - withSchemaRaised(): The project's texts as they are once that edit lands
 */

import { applyEdits, parseCst, replaceAttributeValue, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { PROJECT_FILE } from '@u8g2gl/core/project-fs/project-folder.js';
import { SCREEN_CALLBACK_ATTRIBUTES, SCREEN_CALLBACKS_SINCE } from '@u8g2gl/core/schema/screen.js';
import { PROJECT_VOCABULARY } from '@u8g2gl/core/schema/project-vocabulary.js';
import { attributeSince, elementSince, subjectSince } from '@u8g2gl/core/validator/newer-attributes.js';
import { GLOBALS_PATH } from '../forms/globals-file';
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

// wordsOf
// Each word written on one element that a later schema may have added: in
// globals.xml its tag, and anywhere else its manifest's, its attributes' and their values', or
// for a widget's `<bind>`, the kind of subject it takes.
//   element   — the element
//   file      — the document, since a screen may use a widget named as a tag of globals.xml is
//   manifests — every element's manifest
function wordsOf(element: CstElement, file: string, manifests: ManifestRegistry): readonly (string | undefined)[] {
  if (file === GLOBALS_PATH) return PROJECT_VOCABULARY.filter((known) => known.file === file && known.tag === element.name).map((known) => known.since);
  if (element.name === 'screen') {
    return element.attributes.some(({ name }) => SCREEN_CALLBACK_ATTRIBUTES.some(({ attribute }) => attribute === name)) ? [SCREEN_CALLBACKS_SINCE] : [];
  }
  const type = element.name === 'bind' ? element.attributes.find((attribute) => attribute.name === 'type')?.value : undefined;
  if (type !== undefined) return [subjectSince(type)];
  const manifest = manifests.get(element.name);
  if (manifest === undefined) return [];
  const written = manifest.api.props.flatMap((prop) =>
    element.attributes.filter((attribute) => attribute.name === prop.name).map(({ value }) => attributeSince(prop, value)),
  );
  return [elementSince(manifest, manifests), ...written];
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
    for (const since of wordsOf(element, file, manifests)) {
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
  const newer = new Set([
    ...PROJECT_VOCABULARY.filter((known) => known.since !== undefined).map((known) => known.tag),
    ...SCREEN_CALLBACK_ATTRIBUTES.map(({ attribute }) => attribute),
    ...manifests.tags.flatMap((tag) => {
      const manifest = manifests.get(tag);
      if (manifest === undefined) return [];
      const props = manifest.api.props.filter((prop) => prop.since !== undefined).map((prop) => prop.name);
      const values = manifest.api.props.flatMap((prop) => Object.keys(prop.valuesSince ?? {}));
      return [...(elementSince(manifest, manifests) === undefined ? [] : [tag]), ...props, ...values];
    }),
  ]);
  if (!edits.some((edit) => [...newer].some((name) => edit.text.includes(name)))) return [];

  // --- Step 2: What the document needs after it, against what is declared ---
  return raiseTo(newestIn(applyEdits(text, edits), file, manifests), project);
}

/**
 * @brief The project's texts with the schema number `file` needs, for judging
 *        an edit before it is made: `schemaRaise()` lands the number with it,
 *        so an edit must not be refused for the number it is about to change.
 *
 * @param texts     Every document's text, the edit in `file` made.
 * @param file      The document edited.
 * @param manifests Every element's manifest.
 * @return The texts; the same map when nothing needs raising.
 */
export function withSchemaRaised(texts: ReadonlyMap<string, string>, file: string, manifests: ManifestRegistry): ReadonlyMap<string, string> {
  const text = texts.get(file);
  const project = texts.get(PROJECT_FILE);
  if (text === undefined || project === undefined || file === PROJECT_FILE) return texts;
  const edits = raiseTo(newestIn(text, file, manifests), project);
  return edits.length === 0 ? texts : new Map(texts).set(PROJECT_FILE, applyEdits(project, edits));
}

// raiseTo
// The edit that makes the project declare a schema, when it declares an older one.
//   needed  — the schema wanted, or undefined for any
//   project — the text of u8g2gl.xml
function raiseTo(needed: string | undefined, project: string): readonly TextEdit[] {
  const schema = parseCst(project, PROJECT_FILE).cst.root?.attributes.find((attribute) => attribute.name === 'schema');
  if (needed === undefined || schema === undefined) return [];
  const declared = parseSchemaVersion(schema.value);
  const wanted = parseSchemaVersion(needed);
  if (!declared.ok || !wanted.ok || compareSchemaVersions(wanted.value, declared.value) <= 0) return [];
  return replaceAttributeValue(schema, needed);
}
