/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/parser/parse-globals.ts
 * Purpose: Transforms raw XML AST into typed Globals declarations (§5.3).
 * Description: Parses compile-time constants (§7.2), reactive data subjects (§8)
 *              (an `<enum>` subject as an int subject with named values),
 *              monochrome styles (§10), BDF/builtin fonts (§14.1), and image
 *              assets (§14.2), threading source coordinate locations through all nodes.
 *
 * Exports:
 * - parseGlobals: Transform a parsed RawXmlElement into a Globals model
 * - parseGlobalsFile: Parse a raw XML string into a ParseResult<Globals>
 * - parseStyleDeclarations: Shared style parser reused across globals and screen files
 */

import { STYLE_PROPERTIES, type StylePropertyKey } from '../schema/globals.js';
import type { SourceLocation } from '../schema/source-location.js';
import type {
  BdfFontDecl,
  BuiltinFontDecl,
  ConstDecl,
  ConvertImageDecl,
  FontDecl,
  Globals,
  ImageDecl,
  StyleDecl,
  SubjectDecl,
  SubjectType,
  XbmImageDecl,
} from '../schema/globals.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import {
  getAttribute,
  getAttributeLocation,
  getAttributeValue,
  getChildren,
  getNumberAttribute,
  requireAttribute,
  takeSection,
  withholdsModel,
  type RawXmlElement,
} from './raw-xml.js';
import { tokenizeXml } from './cst-adapter.js';
import type { ParseResult } from './index.js';

/**
 * Parses individual <style> elements into StyleDecl models.
 * Shared between globals.xml and local screen <styles> blocks.
 */
export function parseStyleDeclarations(
  stylesEl: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): readonly StyleDecl[] {
  const result: StyleDecl[] = [];
  const styleElements = getChildren(stylesEl, 'style');

  for (const el of styleElements) {
    const nameAttr = requireAttribute(el, 'name', filename, diagnostics);
    const name = nameAttr?.value ?? '';

    // Each §10 property through the one list (STYLE_PROPERTIES); anything else
    // written is recorded for Pass 1 to report rather than silently dropped
    // (PR-04 WO11b) — `truncate`, which [D-19] deleted, among them.
    const values: Partial<Record<StylePropertyKey, string | boolean | number>> = {};
    const known = new Set<string>(['name']);
    const written: { attribute: string; spelled: string; value: string; loc?: SourceLocation }[] = [];
    for (const property of STYLE_PROPERTIES) {
      const spellings = [property.attribute, ...(property.aliases ?? [])];
      spellings.forEach((spelling) => known.add(spelling));
      const spelled = spellings.find((spelling) => getAttributeValue(el, spelling) !== undefined);
      if (spelled === undefined) {
        continue;
      }
      // Recorded as written, whatever it says, so Pass 1 can hold the text to
      // the property's type (PR-04 WO11b, finding 12).
      const text = getAttributeValue(el, spelled) ?? '';
      const loc = getAttribute(el, spelled)?.loc;
      written.push({ attribute: property.attribute, spelled, value: text, ...(loc ? { loc } : {}) });
      const value =
        property.kind === 'bool'
          ? // A boolean is `true` or `false` and nothing else: anything else is
            // left unset rather than quietly becoming `false`, and Pass 1 reports
            // it. `getBooleanAttribute` answers `value === 'true'`, which is what
            // made `invert="yes"` mean `invert="false"`.
            text === 'true' || text === 'false'
            ? text === 'true'
            : undefined
          : property.kind === 'int'
            ? getNumberAttribute(el, spelled, filename, diagnostics)
            : text;
      if (value !== undefined) {
        values[property.key] = value;
      }
    }
    const unknownAttributes = el.attributes
      .filter((attribute) => !known.has(attribute.name))
      // The name's place: the name is what is wrong, whatever its value says.
      .map((attribute) => ({ name: attribute.name, loc: attribute.nameLoc }));

    result.push({
      name,
      ...(values as Partial<Pick<StyleDecl, StylePropertyKey>>),
      ...(unknownAttributes.length > 0 ? { unknownAttributes } : {}),
      ...(written.length > 0 ? { written } : {}),
      loc: el.loc,
    });
  }

  return result;
}

/**
 * Parses <consts> block containing <int> and <string> constant declarations.
 */
function parseConsts(
  constsEl: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): readonly ConstDecl[] {
  const result: ConstDecl[] = [];

  for (const child of constsEl.children) {
    if (child.name === 'int' || child.name === 'string') {
      const nameAttr = requireAttribute(child, 'name', filename, diagnostics);
      const valueAttr = requireAttribute(child, 'value', filename, diagnostics);

      result.push({
        name: nameAttr?.value ?? '',
        type: child.name as 'int' | 'string',
        value: valueAttr?.value ?? '',
        loc: child.loc,
      });
    } else {
      diagnostics.push({
        code: DIAGNOSTIC_CODES.MALFORMED_XML,
        severity: 'error',
        file: filename,
        line: child.loc.line,
        column: child.loc.column,
        message: `Unknown constant type '<${child.name}>' in <consts>`,
        offendingText: child.name,
      });
    }
  }

  return result;
}

// parseEnumSubject
// An `<enum>` subject (§8.1): an int subject whose values have names. Its
// `values` are split on commas and trimmed, and kept as written, empty items
// and all, so Pass 1 can say what is wrong with them; `value` is the name the
// subject boots with, kept as written for the same reason. Both locations are
// kept so a refusal points at the attribute.
//   child — the `<enum>` element
function parseEnumSubject(child: RawXmlElement, filename: string, diagnostics: Diagnostic[]): SubjectDecl {
  const nameAttr = requireAttribute(child, 'name', filename, diagnostics);
  const written = getAttributeValue(child, 'values');
  const value = getAttributeValue(child, 'value') ?? getAttributeValue(child, 'default');
  const valuesLoc = getAttributeLocation(child, 'values');
  const valueLoc = getAttributeLocation(child, 'value') ?? getAttributeLocation(child, 'default');
  return {
    name: nameAttr?.value ?? '',
    type: 'int',
    default: value,
    values: written === undefined ? [] : written.split(',').map((item) => item.trim()),
    attributeLocs: {
      ...(valuesLoc ? { values: valuesLoc } : {}),
      ...(valueLoc ? { value: valueLoc } : {}),
    },
    loc: child.loc,
  };
}

/**
 * Parses <subjects> block containing reactive variable declarations.
 */
function parseSubjects(
  subjectsEl: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): readonly SubjectDecl[] {
  const result: SubjectDecl[] = [];
  const validTypes = new Set(['int', 'string', 'bool', 'time']);

  for (const child of subjectsEl.children) {
    if (child.name === 'enum') {
      result.push(parseEnumSubject(child, filename, diagnostics));
    } else if (validTypes.has(child.name)) {
      const nameAttr = requireAttribute(child, 'name', filename, diagnostics);
      const name = nameAttr?.value ?? '';
      const type = child.name as SubjectType;
      const defaultVal =
        getAttributeValue(child, 'default') ?? getAttributeValue(child, 'value');
      const maxLen =
        getNumberAttribute(child, 'max_len', filename, diagnostics) ??
        getNumberAttribute(child, 'maxLen', filename, diagnostics);

      result.push({
        name,
        type,
        default: defaultVal,
        maxLen,
        loc: child.loc,
      });
    } else {
      diagnostics.push({
        code: DIAGNOSTIC_CODES.MALFORMED_XML,
        severity: 'error',
        file: filename,
        line: child.loc.line,
        column: child.loc.column,
        message: `Unknown subject type '<${child.name}>' in <subjects>`,
        offendingText: child.name,
      });
    }
  }

  return result;
}

/**
 * Parses <fonts> block containing <bdf> and <builtin> font declarations.
 */
function parseFonts(
  fontsEl: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): readonly FontDecl[] {
  const result: FontDecl[] = [];

  for (const child of fontsEl.children) {
    if (child.name === 'bdf') {
      const nameAttr = requireAttribute(child, 'name', filename, diagnostics);
      const srcAttr = requireAttribute(child, 'src', filename, diagnostics);
      const range = getAttributeValue(child, 'range');

      const decl: BdfFontDecl = {
        kind: 'bdf',
        name: nameAttr?.value ?? '',
        src: srcAttr?.value ?? '',
        range,
        loc: child.loc,
      };
      result.push(decl);
    } else if (child.name === 'builtin') {
      const nameAttr = requireAttribute(child, 'name', filename, diagnostics);

      const decl: BuiltinFontDecl = {
        kind: 'builtin',
        name: nameAttr?.value ?? '',
        loc: child.loc,
      };
      result.push(decl);
    } else {
      diagnostics.push({
        code: DIAGNOSTIC_CODES.MALFORMED_XML,
        severity: 'error',
        file: filename,
        line: child.loc.line,
        column: child.loc.column,
        message: `Unknown font declaration '<${child.name}>' in <fonts>`,
        offendingText: child.name,
      });
    }
  }

  return result;
}

/**
 * Parses <images> block containing <xbm> and <convert> image declarations.
 */
function parseImages(
  imagesEl: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): readonly ImageDecl[] {
  const result: ImageDecl[] = [];

  for (const child of imagesEl.children) {
    if (child.name === 'xbm') {
      const nameAttr = requireAttribute(child, 'name', filename, diagnostics);
      const srcAttr = requireAttribute(child, 'src', filename, diagnostics);

      const decl: XbmImageDecl = {
        kind: 'xbm',
        name: nameAttr?.value ?? '',
        src: srcAttr?.value ?? '',
        loc: child.loc,
      };
      result.push(decl);
    } else if (child.name === 'convert') {
      const nameAttr = requireAttribute(child, 'name', filename, diagnostics);
      const srcAttr = requireAttribute(child, 'src', filename, diagnostics);
      const widthAttr = requireAttribute(child, 'width', filename, diagnostics);
      const heightAttr = requireAttribute(child, 'height', filename, diagnostics);

      const width =
        getNumberAttribute(child, 'width', filename, diagnostics) ??
        parseInt(widthAttr?.value ?? '0', 10);
      const height =
        getNumberAttribute(child, 'height', filename, diagnostics) ??
        parseInt(heightAttr?.value ?? '0', 10);
      const mode = getAttributeValue(child, 'mode');
      const threshold = getNumberAttribute(
        child,
        'threshold',
        filename,
        diagnostics,
      );

      const decl: ConvertImageDecl = {
        kind: 'convert',
        name: nameAttr?.value ?? '',
        src: srcAttr?.value ?? '',
        width,
        height,
        mode,
        threshold,
        loc: child.loc,
      };
      result.push(decl);
    } else {
      diagnostics.push({
        code: DIAGNOSTIC_CODES.MALFORMED_XML,
        severity: 'error',
        file: filename,
        line: child.loc.line,
        column: child.loc.column,
        message: `Unknown image declaration '<${child.name}>' in <images>`,
        offendingText: child.name,
      });
    }
  }

  return result;
}

/** The sections `<globals>` holds, each once. */
const SECTIONS: ReadonlySet<string> = new Set(['consts', 'subjects', 'styles', 'fonts', 'images']);

/**
 * Transforms a raw XML root element into a typed Globals document model.
 */
export function parseGlobals(
  root: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): Globals | undefined {
  if (root.name !== 'globals') {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.MALFORMED_XML,
      severity: 'error',
      file: filename,
      line: root.loc.line,
      column: root.loc.column,
      message: `Expected root element <globals>, found <${root.name}>`,
      offendingText: root.name,
    });
    return undefined;
  }

  // --- Step 1: Refuse what is not a section ---
  for (const child of root.children) {
    if (!SECTIONS.has(child.name)) {
      diagnostics.push({
        code: DIAGNOSTIC_CODES.MALFORMED_XML,
        severity: 'error',
        file: filename,
        line: child.loc.line,
        column: child.loc.column,
        message: `Unknown element '<${child.name}>' in <globals>`,
        offendingText: child.name,
      });
    }
  }

  // --- Step 2: Read each section once, a repeat reported and merged ---
  const read = <T>(
    name: string,
    parse: (el: RawXmlElement, filename: string, diagnostics: Diagnostic[]) => readonly T[],
  ): readonly T[] => {
    const section = takeSection(root, name, filename, diagnostics);
    return section ? parse(section, filename, diagnostics) : [];
  };
  const consts = read('consts', parseConsts);
  const subjects = read('subjects', parseSubjects);
  const styles = read('styles', parseStyleDeclarations);
  const fonts = read('fonts', parseFonts);
  const images = read('images', parseImages);

  return {
    consts,
    subjects,
    styles,
    fonts,
    images,
    loc: root.loc,
  };
}

/**
 * Parses a globals XML file from raw text into a ParseResult<Globals>.
 */
export function parseGlobalsFile(
  xml: string,
  filename: string,
): ParseResult<Globals> {
  const rawDoc = tokenizeXml(xml, filename);
  const diagnostics = [...rawDoc.diagnostics];

  if (!rawDoc.root) {
    return { diagnostics };
  }

  const globals = parseGlobals(rawDoc.root, filename, diagnostics);

  if (withholdsModel(diagnostics) || !globals) {
    return { diagnostics };
  }

  return {
    value: globals,
    diagnostics,
  };
}
