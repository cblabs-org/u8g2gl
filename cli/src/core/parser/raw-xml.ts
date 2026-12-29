/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/parser/raw-xml.ts
 * Purpose: Defines raw untyped XML AST nodes and attribute lookup utilities
 *          preserving source coordinate positions prior to schema transformation.
 * Description: Low-level data structures capturing XML element hierarchies,
 *              attribute source positions, text nodes, and comments. Provides
 *              pure helper functions for inspecting raw attributes with diagnostics.
 *
 * Exports:
 * - RawXmlAttribute: An attribute with name, decoded value, and source location
 * - RawXmlElement: An element tag with attributes, child elements, and source location
 * - RawXmlDocument: Complete parse tree containing root element and any diagnostics
 * - getAttribute: Find raw attribute by name
 * - getAttributeValue: Read attribute string value or undefined
 * - getAttributeLocation: Where an attribute's name and value start, if present
 * - getChild: Find first child element matching tag name
 * - getChildren: Find all child elements matching tag name
 * - mergeSections: One element from a section written several times, reporting each repeat
 * - takeSection: A parent's section by tag, through mergeSections
 * - withholdsModel: Whether a parse's errors leave its model unusable
 * - hasAttribute: Check whether an attribute is declared
 * - requireAttribute: Retrieve attribute or record a MISSING_REQUIRED diagnostic
 * - getBooleanAttribute: Parse attribute value as boolean
 * - getNumberAttribute: Parse attribute value as integer or record a diagnostic
 */

import type { AttributeLocation, OffsetRange, SourceLocation } from '../schema/source-location.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { retiredValue } from '../schema/file-vocabulary.js';

/**
 * An XML attribute with its decoded string value and source coordinates.
 * `loc` points to the start of the attribute value content.
 * `nameLoc` points to the start of the attribute name.
 * Both are derived from the offset ranges, which are what an edit replaces.
 */
export interface RawXmlAttribute {
  /** The attribute identifier (e.g. "name", "width", "bind_text"). */
  readonly name: string;
  /** The unescaped attribute value string. */
  readonly value: string;
  /** Source coordinates pointing to the start of the attribute value. */
  readonly loc: SourceLocation;
  /** Source coordinates pointing to the start of the attribute name. */
  readonly nameLoc: SourceLocation;
  /** Offsets of the name as written. */
  readonly nameRange: OffsetRange;
  /** Offsets of the value inside the quotes, entity references undecoded. */
  readonly valueRange: OffsetRange;
}

/**
 * A raw XML element node prior to schema-specific transformation.
 */
export interface RawXmlElement {
  /** Tag name of the element (e.g. "u8g2gl", "screen", "u8g2gl_label"). */
  readonly name: string;
  /** List of parsed attributes with source coordinates. */
  readonly attributes: readonly RawXmlAttribute[];
  /** Ordered list of nested child elements. */
  readonly children: readonly RawXmlElement[];
  /** Inner text content if any, stripped of outer whitespace. */
  readonly textContent?: string;
  /** XML comment strings encountered inside this element. */
  readonly comments: readonly string[];
  /** Source coordinate of the opening tag '<'. */
  readonly loc: SourceLocation;
  /** Source coordinate of the closing tag or self-closing '/>'. */
  readonly endLoc?: SourceLocation;
  /**
   * Offsets of the whole element, opening '<' through the end of its closing
   * tag or '/>' (or to end of input when it was never closed).
   */
  readonly range: OffsetRange;
}

/**
 * Result of reading an XML text into the raw element tree.
 */
export interface RawXmlDocument {
  /** The single root element of the XML document, if parsed. */
  readonly root?: RawXmlElement;
  /** Well-formedness diagnostics found while reading the text. */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Returns the first attribute with the given name on the element, if present.
 */
export function getAttribute(element: RawXmlElement, name: string): RawXmlAttribute | undefined {
  return element.attributes.find((attr) => attr.name === name);
}

/**
 * Returns the string value of the attribute, or undefined if not present.
 */
export function getAttributeValue(element: RawXmlElement, name: string): string | undefined {
  return getAttribute(element, name)?.value;
}

/**
 * Returns where the named attribute's name and value start, or undefined if it
 * is absent. For a model field that a later diagnostic must locate.
 */
export function getAttributeLocation(element: RawXmlElement, name: string): AttributeLocation | undefined {
  const attr = getAttribute(element, name);
  return attr ? { name: attr.nameLoc, value: attr.loc } : undefined;
}

/**
 * Checks whether an attribute exists on the element.
 */
export function hasAttribute(element: RawXmlElement, name: string): boolean {
  return getAttribute(element, name) !== undefined;
}

/**
 * Retrieves a mandatory attribute. If missing, appends a MISSING_REQUIRED
 * diagnostic located at the element's start coordinates and returns undefined.
 */
export function requireAttribute(
  element: RawXmlElement,
  name: string,
  filename: string,
  diagnostics: Diagnostic[],
): RawXmlAttribute | undefined {
  const attr = getAttribute(element, name);
  if (!attr) {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.MISSING_REQUIRED,
      severity: 'error',
      file: filename,
      line: element.loc.line,
      column: element.loc.column,
      message: `Missing required attribute '${name}' on <${element.name}>`,
      offendingText: element.name,
    });
    return undefined;
  }
  return attr;
}

/**
 * Parses an attribute value as a boolean ('true' -> true, 'false' -> false).
 * Returns undefined if the attribute is absent. Anything else is reported as
 * an INVALID_ENUM_VALUE at the value and read as absent, so `wrap="no"` never
 * quietly means either.
 */
export function getBooleanAttribute(
  element: RawXmlElement,
  name: string,
  filename: string,
  diagnostics: Diagnostic[],
): boolean | undefined {
  const attr = getAttribute(element, name);
  if (!attr || attr.value === 'true' || attr.value === 'false') {
    return attr && attr.value === 'true';
  }
  diagnostics.push({
    code: DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
    severity: 'error',
    file: filename,
    line: attr.loc.line,
    column: attr.loc.column,
    message: `'${name}' on <${element.name}> is true or false, not '${attr.value}'.`,
    offendingText: attr.value,
    suggestions: ['true', 'false'],
  });
  return undefined;
}

/**
 * Parses an attribute value as an integer.
 * If the attribute is missing, returns undefined.
 * If the attribute is present but not a valid integer, appends a TYPE_MISMATCH
 * diagnostic at the attribute's value location and returns undefined.
 */
export function getNumberAttribute(
  element: RawXmlElement,
  name: string,
  filename: string,
  diagnostics: Diagnostic[],
): number | undefined {
  const attr = getAttribute(element, name);
  if (!attr) {
    return undefined;
  }
  const parsed = parseInt(attr.value, 10);
  if (Number.isNaN(parsed) || !/^-?\d+$/.test(attr.value.trim())) {
    const retired = retiredValue(name, attr.value);
    diagnostics.push({
      code: DIAGNOSTIC_CODES.TYPE_MISMATCH,
      severity: 'error',
      file: filename,
      line: attr.loc.line,
      column: attr.loc.column,
      message:
        retired === undefined
          ? `Attribute '${name}' must be an integer, got '${attr.value}'`
          : `'${name}' on <${element.name}> ${retired.why}.`,
      offendingText: attr.value,
      ...(retired === undefined ? {} : { suggestions: [retired.instead] }),
    });
    return undefined;
  }
  return parsed;
}

/**
 * Returns the first direct child element matching the given tag name.
 */
export function getChild(element: RawXmlElement, name: string): RawXmlElement | undefined {
  return element.children.find((child) => child.name === name);
}

/**
 * Returns all direct child elements matching the given tag name.
 */
export function getChildren(element: RawXmlElement, name: string): readonly RawXmlElement[] {
  return element.children.filter((child) => child.name === name);
}

/**
 * Reads a section a file may hold once, however often it is written.
 *
 * Each one after the first is a DUPLICATE_SECTION error at its tag. The
 * result is one element with the attributes and children of all of them, in
 * the order given, so what a repeat holds is still known and nothing that
 * refers to it is reported as missing. Where two write the same attribute,
 * lookup finds the first's.
 *
 * @param sections Every element found for the section, in document order.
 * @return The merged element, the element itself when there is one, or
 *         undefined when there is none.
 */
export function mergeSections(
  sections: readonly RawXmlElement[],
  filename: string,
  diagnostics: Diagnostic[],
): RawXmlElement | undefined {
  const [first, ...repeats] = sections;
  if (first === undefined || repeats.length === 0) {
    return first;
  }
  for (const repeat of repeats) {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.DUPLICATE_SECTION,
      severity: 'error',
      file: filename,
      line: repeat.loc.line,
      column: repeat.loc.column,
      message:
        `<${repeat.name}> is written more than once: the first is at line ${first.loc.line}. ` +
        `Move what this one holds into the first, and remove this one.`,
      offendingText: repeat.name,
    });
  }
  return {
    ...first,
    attributes: sections.flatMap((section) => section.attributes),
    children: sections.flatMap((section) => section.children),
  };
}

/**
 * Returns the section with the given tag directly under `parent`, through
 * {@link mergeSections}.
 */
export function takeSection(
  parent: RawXmlElement,
  name: string,
  filename: string,
  diagnostics: Diagnostic[],
): RawXmlElement | undefined {
  return mergeSections(getChildren(parent, name), filename, diagnostics);
}

/**
 * The parsers' errors that leave a model's shape intact: a repeated section is
 * merged into the first; an unknown attribute, a removed pin and `<bus>` were
 * never read into the model; a value that is not a boolean reads as absent.
 * Keeping the model lets validation report the rest of the file, and the
 * designer go on showing the project. They are still errors, so `generate`
 * writes nothing. An unknown element, a missing required attribute or an
 * unreadable number is not here: the model would lack what the file meant.
 */
const MODEL_PRESERVING_CODES: ReadonlySet<string> = new Set([
  DIAGNOSTIC_CODES.DUPLICATE_SECTION,
  DIAGNOSTIC_CODES.REMOVED_ATTRIBUTE,
  DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE,
  DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
]);

/**
 * Whether a parse found an error that leaves its model unusable, so the file
 * parser returns none.
 */
export function withholdsModel(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === 'error' && !MODEL_PRESERVING_CODES.has(d.code));
}
