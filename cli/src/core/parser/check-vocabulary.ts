/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/parser/check-vocabulary.ts
 * Purpose: The one check that a file says only what the CLI reads (V-1 WO2b).
 *          Each file parser runs it once over its raw tree, before reading it,
 *          so no tag can be parsed without being held to FILE_VOCABULARY.
 * Description: Walks the tree beside the table. An attribute the table lacks
 *              is U8G2GL_UNKNOWN_ATTRIBUTE at its name; a child it lacks, and
 *              text anywhere, is U8G2GL_MALFORMED_XML at its tag. A word the
 *              CLI once read says what to write now; anything
 *              else suggests the closest known word.
 *
 *              Three things are left to the checks that own them: the
 *              attributes of a view's elements (Pass 4, against their
 *              manifests), a static child such as `<column>` (its parent's
 *              `<element>`), and the pins and `<bus>` schema 0.7 removed
 *              (parse-project.ts, which says where wiring belongs).
 *
 * Exports:
 * - REMOVED_PIN_ATTRIBUTES: The pin attributes schema 0.7 removed
 * - REMOVED_BUS_ELEMENT:    The element that held them
 * - VocabularyOptions:      What the check may be told about a file
 * - checkVocabulary():      Report everything a file holds that is not read
 */

import { findClosest } from '../catalogue/edit-distance.js';
import { encodeAttributeValue } from '../cst/entities.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import {
  elementChildRule,
  FRAMEWORK_API_ATTRIBUTES,
  FRAMEWORK_BIND_ATTRIBUTES,
  FRAMEWORK_API_CHILDREN,
  FRAMEWORK_PROP_ATTRIBUTES,
  movedAttributes,
  retiredAttribute,
  retiredElement,
  tagRule,
  type TagRule,
} from '../schema/file-vocabulary.js';
import type { StaticChildNames } from './name-policy.js';
import type { RawXmlElement } from './raw-xml.js';

/**
 * The pin attributes schema 0.7 removed. They never had any effect: U8G2GL
 * does not construct the display, the board does ([D-22]).
 */
export const REMOVED_PIN_ATTRIBUTES: ReadonlySet<string> = new Set(['cs', 'dc', 'reset', 'address']);

/** The element schema 0.7 removed, which only ever held those attributes. */
export const REMOVED_BUS_ELEMENT = 'bus';

/** What the check may be told about a file. */
export interface VocabularyOptions {
  /** The manifests' static child tags, per parent tag. */
  readonly staticChildren?: StaticChildNames | undefined;
  /** Whether this is a framework manifest, which may declare {@link FRAMEWORK_API_CHILDREN}, {@link FRAMEWORK_API_ATTRIBUTES} and {@link FRAMEWORK_PROP_ATTRIBUTES}. */
  readonly mayDeclareVariants?: boolean;
}

/** What one walk shares. */
interface Walk {
  readonly filename: string;
  readonly diagnostics: Diagnostic[];
  readonly options: VocabularyOptions;
}

/**
 * @brief Reports every attribute, child element and piece of text in a file
 *        that the CLI does not read.
 *
 * @param root        The file's root element, already known to be the right one.
 * @param id          Its rule in FILE_VOCABULARY.
 * @param filename    For the diagnostics.
 * @param diagnostics Where they are appended, in document order.
 * @param options     What the file's parse was told.
 */
export function checkVocabulary(
  root: RawXmlElement,
  id: string,
  filename: string,
  diagnostics: Diagnostic[],
  options: VocabularyOptions = {},
): void {
  checkTag(root, tagRule(id), { filename, diagnostics, options });
}

// checkTag
// One tag with a rule: its attributes, its text, and each child against the
// rules it allows. A child that is neither allowed nor an element is reported
// once and not looked into.
//   element — as written
//   rule    — what it may hold
//   walk    — the file's walk
function checkTag(element: RawXmlElement, rule: TagRule, walk: Walk): void {
  checkAttributes(element, rule, walk);
  checkText(element, walk);
  const allowed = rule.children.map(tagRule).filter((child) => !FRAMEWORK_API_CHILDREN.has(child.id) || walk.options.mayDeclareVariants === true);
  for (const child of element.children) {
    const childRule = allowed.find((candidate) => candidate.tag === child.name);
    if (childRule !== undefined) {
      checkTag(child, childRule, walk);
    } else if (rule.holdsElements === true) {
      checkViewElement(child, walk);
    } else if (rule.id !== 'target' || child.name !== REMOVED_BUS_ELEMENT) {
      reportChild(child, element.name, rule, allowed.map((candidate) => candidate.tag), walk);
    }
  }
}

// checkViewElement
// One element of a view. Its attributes are its manifest's to declare, so only
// what it holds is looked at: a style, a condition or an event by its rule, a
// static child by its parent's declaration, and any other tag as an element.
//   element — as written
//   walk    — the file's walk
function checkViewElement(element: RawXmlElement, walk: Walk): void {
  checkText(element, walk);
  const statics = walk.options.staticChildren?.get(element.name);
  for (const child of element.children) {
    const rule = elementChildRule(child.name);
    if (rule !== undefined) {
      checkTag(child, rule, walk);
    } else if (statics?.has(child.name) === true) {
      checkText(child, walk);
    } else {
      checkViewElement(child, walk);
    }
  }
}

/** What only a framework manifest may write, by rule. */
const FRAMEWORK_ATTRIBUTES: Readonly<Record<string, ReadonlySet<string>>> = {
  api: FRAMEWORK_API_ATTRIBUTES,
  prop: FRAMEWORK_PROP_ATTRIBUTES,
  bind: FRAMEWORK_BIND_ATTRIBUTES,
};

// checkAttributes
// UNKNOWN_ATTRIBUTE for each attribute the rule lacks, at its name. `xmlns` is
// one too: U8G2GL declares no namespace.
//   element — as written
//   rule    — the attributes it may have
//   walk    — the file's walk
function checkAttributes(element: RawXmlElement, rule: TagRule, walk: Walk): void {
  const wiring = rule.id === 'target' || rule.id === 'display';
  for (const attribute of element.attributes) {
    if (rule.attributes.includes(attribute.name) || (wiring && REMOVED_PIN_ATTRIBUTES.has(attribute.name))) {
      continue;
    }
    if (walk.options.mayDeclareVariants === true && FRAMEWORK_ATTRIBUTES[rule.id]?.has(attribute.name) === true) {
      continue;
    }
    const retired = retiredAttribute(rule.id, attribute.name);
    if (retired?.movedTo !== undefined) {
      reportMoved(element, rule, retired.movedTo, attribute, walk);
      continue;
    }
    const suggestions = retired === undefined ? findClosest(attribute.name, rule.attributes) : suggestionOf(retired.instead);
    walk.diagnostics.push({
      code: DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
      severity: 'error',
      file: walk.filename,
      line: attribute.nameLoc.line,
      column: attribute.nameLoc.column,
      message: `Unknown attribute '${attribute.name}' on <${element.name}>${retired === undefined ? '' : `: ${retired.remedy}`}.`,
      offendingText: attribute.name,
      ...(suggestions.length > 0 ? { suggestions } : {}),
    });
  }
}

// reportMoved
// One UNKNOWN_ATTRIBUTE for all the attributes of a tag that belong on a child
// of it now, at the first: they are one mistake with one fix, so the message
// is the child to write, with the author's own values. What the child already
// says is kept, since that is what is read.
//   element   — as written
//   rule      — its rule
//   tag       — the child the attributes are written on now
//   attribute — the one being looked at; only the first reports
//   walk      — the file's walk
function reportMoved(element: RawXmlElement, rule: TagRule, tag: string, attribute: RawXmlElement['attributes'][number], walk: Walk): void {
  const names = movedAttributes(rule.id, tag);
  const moved = element.attributes.filter((candidate) => names.includes(candidate.name));
  if (moved[0] !== attribute) {
    return;
  }
  const child = element.children.find((candidate) => candidate.name === tag);
  const values = [...(child?.attributes ?? [])];
  for (const candidate of [...moved].sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name))) {
    if (!values.some((value) => value.name === candidate.name)) values.push(candidate);
  }
  const written = `<${tag}${values.map((value) => ` ${value.name}="${encodeAttributeValue(value.value, '"')}"`).join('')} />`;
  const those = moved.length === 1 ? 'it' : 'them';
  const fix =
    child === undefined
      ? `write ${written} inside the <${element.name}> and remove ${those} here`
      : values.length === child.attributes.length
        ? `remove ${those}, as the <${element.name}>'s <${tag}> says ${those} already`
        : `replace the <${element.name}>'s <${tag}> with ${written} and remove ${those} here`;
  walk.diagnostics.push({
    code: DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
    severity: 'error',
    file: walk.filename,
    line: attribute.nameLoc.line,
    column: attribute.nameLoc.column,
    message: `Unknown attribute${moved.length === 1 ? '' : 's'} ${moved.map((m) => `'${m.name}'`).join(' and ')} on <${element.name}>: ${fix}.`,
    offendingText: attribute.name,
  });
}

// checkText
// Text between tags, which no element reads: `<u8g2gl_label …>Hello</…>` would
// otherwise draw nothing and say nothing.
//   element — as written
//   walk    — the file's walk
function checkText(element: RawXmlElement, walk: Walk): void {
  if (element.textContent === undefined) {
    return;
  }
  walk.diagnostics.push({
    code: DIAGNOSTIC_CODES.MALFORMED_XML,
    severity: 'error',
    file: walk.filename,
    line: element.loc.line,
    column: element.loc.column,
    message: `<${element.name}> holds text, '${element.textContent}', which nothing reads: write it as an attribute, or in a comment`,
    offendingText: element.textContent,
  });
}

// reportChild
// MALFORMED_XML for a child its parent does not hold, at its tag.
//   child  — the unknown element
//   parent — the tag it is written in
//   rule   — the parent's rule
//   known  — the tags the parent may hold here
//   walk   — the file's walk
function reportChild(child: RawXmlElement, parent: string, rule: TagRule, known: readonly string[], walk: Walk): void {
  const retired = retiredElement(rule.id, child.name);
  const suggestions = retired === undefined ? findClosest(child.name, known) : suggestionOf(retired.instead);
  walk.diagnostics.push({
    code: DIAGNOSTIC_CODES.MALFORMED_XML,
    severity: 'error',
    file: walk.filename,
    line: child.loc.line,
    column: child.loc.column,
    message: `Unknown element '<${child.name}>' in <${parent}>${retired === undefined ? '' : `: ${retired.remedy}`}`,
    offendingText: child.name,
    ...(suggestions.length > 0 ? { suggestions } : {}),
  });
}

// suggestionOf
// A retired word's replacement as a suggestion list, empty when it has none.
function suggestionOf(instead: string | undefined): readonly string[] {
  return instead === undefined ? [] : [instead];
}
