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
 *              manifest's `since`. The words outside a `<view>`, a kind of
 *              subject and a binding that takes one, are the project
 *              vocabulary's `since`. Pure; never throws.
 *
 * Exports:
 * - elementSince():    The schema version that added an element
 * - newerAttributes(): An error for each word on an element newer than the project's schema
 * - subjectSince():    The schema version that added a kind of subject
 * - newerDeclarations(): The same for the subjects a project declares and its widgets bind
 * - newerScreenCallbacks(): The same for the functions its screens name
 */

import type { EffectiveManifest, ManifestRegistry } from '../manifest/manifest-registry.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { SourceLocation } from '../schema/source-location.js';
import type { Globals } from '../schema/globals.js';
import { SCREEN_CALLBACKS_SINCE, type Screen } from '../schema/screen.js';
import { vocabularyElement } from '../schema/project-vocabulary.js';
import type { PropDef, WidgetManifest } from '../schema/widget-manifest.js';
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

// newerThan
// Whether a word's version is later than the one a project declares. A
// declared version that is not one is Pass 1's to report, and nothing is newer.
//   declared — the project's `schema`, as written
function newerThan(declared: string): (since: string | undefined) => since is string {
  const project = parseSchemaVersion(declared);
  return (since): since is string => {
    const version = since === undefined || !project.ok ? undefined : parseSchemaVersion(since);
    return version?.ok === true && project.ok && compareSchemaVersions(version.value, project.value) > 0;
  };
}

// newerError
// The one error for a word a project's schema does not have.
//   what          — the word, as the message starts
//   since         — the version that added it
//   declared      — the project's `schema`
//   offendingText — the word itself
//   loc           — where it was written
function newerError(what: string, since: string, declared: string, offendingText: string, loc: SourceLocation | undefined): Diagnostic {
  return {
    code: DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message:
      `${what} was added in schema ${since}, and this project declares ${declared}. ` +
      `Write schema="${since}" on the <u8g2gl> line of u8g2gl.xml to use it.`,
    offendingText,
  };
}

/**
 * @brief The schema version that added a kind of subject, which is also the
 *        one that added a `<bind>` taking it.
 * @param type As a `<bind>`'s `type` spells it.
 * @return The version, or undefined when schema 1.0 has it, or nothing does.
 */
export function subjectSince(type: string): string | undefined {
  return vocabularyElement(`subject-${type}`)?.since;
}

/**
 * @brief An error for each subject a project declares, and each binding its own
 *        widgets do, that a later schema version added.
 *
 * @param globals  The project's globals, when it has any.
 * @param widgets  Its own widgets' manifests.
 * @param declared The project's `schema`, as written.
 * @return The errors, subjects first, in document order.
 */
export function newerDeclarations(globals: Globals | undefined, widgets: readonly WidgetManifest[], declared: string): Diagnostic[] {
  const isNewer = newerThan(declared);
  const subjects = (globals?.subjects ?? []).flatMap((subject) => {
    const since = subjectSince(subject.type);
    return isNewer(since) ? [newerError(`<${subject.type}>`, since, declared, subject.type, subject.loc)] : [];
  });
  const bindings = widgets.flatMap((widget) =>
    (widget.api?.bindings ?? []).flatMap((bind) => {
      const since = subjectSince(bind.type);
      const loc = bind.attributeLocs?.type?.value ?? bind.loc;
      return isNewer(since) ? [newerError(`type="${bind.type}" on a <bind>`, since, declared, bind.type, loc)] : [];
    }),
  );
  return [...subjects, ...bindings];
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
  const isNewer = newerThan(declared);
  const added = elementSince(manifest, manifests);
  if (isNewer(added)) {
    return [newerError(`<${node.tag}>`, added, declared, node.tag, node.loc)];
  }
  return manifest.api.props.flatMap((prop) => {
    const value = node.attributes[prop.name];
    if (value === undefined) return [];
    const loc = node.attributeNameLocs?.[prop.name] ?? node.loc;
    const since = attributeSince(prop, String(value));
    const what = prop.since === undefined ? `${prop.name}="${String(value)}"` : `'${prop.name}'`;
    return isNewer(since) ? [newerError(`${what} on <${node.tag}>`, since, declared, prop.name, loc)] : [];
  });
}

/**
 * @brief One error for each function a screen names in a project whose schema
 *        has none.
 *
 * @param screens  The project's screens.
 * @param declared The project's `schema`, as written.
 */
export function newerScreenCallbacks(screens: readonly Screen[], declared: string): Diagnostic[] {
  if (!newerThan(declared)(SCREEN_CALLBACKS_SINCE)) return [];
  return screens.flatMap((screen) =>
    (screen.callbacks ?? []).map(({ attribute, loc }) => newerError(`'${attribute}' on <screen>`, SCREEN_CALLBACKS_SINCE, declared, attribute, loc)),
  );
}
