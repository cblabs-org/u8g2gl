/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/parser/parse-project.ts
 * Purpose: Transforms raw XML AST into typed U8g2glProject schema structures (§5.1).
 * Description: Extracts schema version, project identity, compilation targets,
 *              display setup constructors, rotations, and generator output
 *              options, attaching source locations to all nodes. The pin
 *              attributes and `<bus>`, removed in schema 0.7, are refused at
 *              every version with U8G2GL_REMOVED_ATTRIBUTE, which says where
 *              the wiring belongs instead ([D-22]). Everything else the file may
 *              not say is refused by the check every file has
 *              (check-vocabulary.ts). A `<target>` with no `setup`, on its
 *              `<display>` or itself, is read with `setup` empty: it has no
 *              display yet, which the validator reports, not the parser.
 *
 * Exports:
 * - parseProject: Transform a parsed RawXmlElement into a U8g2glProject model
 * - parseProjectFile: Parse a raw XML string into a ParseResult<U8g2glProject>
 */

import type {
  OutputConfig,
  Target,
  U8g2glProject,
} from '../schema/project.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import {
  getAttribute,
  getAttributeValue,
  getChildren,
  getNumberAttribute,
  requireAttribute,
  takeSection,
  withholdsModel,
  type RawXmlElement,
} from './raw-xml.js';
import type { SourceLocation } from '../schema/source-location.js';
import { REMOVED_BUS_ELEMENT, REMOVED_PIN_ATTRIBUTES, checkVocabulary } from './check-vocabulary.js';
import { tokenizeXml } from './cst-adapter.js';
import type { ParseResult } from './index.js';

// removedDiagnostic
// One U8G2GL_REMOVED_ATTRIBUTE, saying where the wiring belongs and how to
// get the board-side code for this target's display.
//   what     — the attribute or element as the message names it ('cs', '<bus>')
//   kind     — 'attribute' or 'element'
//   setup    — the target's setup when written, so the command can be copied
//   loc      — the attribute's name or the element's tag
//   filename — the project file
function removedDiagnostic(
  what: string,
  kind: 'attribute' | 'element',
  setup: string | undefined,
  loc: SourceLocation,
  filename: string,
): Diagnostic {
  const display = setup !== undefined && setup !== '' ? setup : '<setup>';
  return {
    code: DIAGNOSTIC_CODES.REMOVED_ATTRIBUTE,
    severity: 'error',
    file: filename,
    line: loc.line,
    column: loc.column,
    message:
      `'${what}' is not a U8G2GL ${kind}: pins and bus are configured by your firmware's board ` +
      `(e.g. \`board.h\`); U8G2GL describes the panel. See \`u8g2gl display ${display} --snippet\`.`,
    offendingText: kind === 'element' ? REMOVED_BUS_ELEMENT : what,
  };
}

// reportRemovedWiring
// Refuses every pin attribute on a target, its `<display>` and any `<bus>`,
// and each `<bus>` element itself, once per occurrence, in document order.
// Refused at every schema version: a pin was never read by anything, so the
// only project this breaks is one that writes one, and each gets the fix.
//   targetEl    — the `<target>` element
//   setup       — the target's setup when written
//   filename    — the project file
//   diagnostics — where the refusals are appended
function reportRemovedWiring(
  targetEl: RawXmlElement,
  setup: string | undefined,
  filename: string,
  diagnostics: Diagnostic[],
): void {
  const refuseAttributes = (element: RawXmlElement): void => {
    for (const attribute of element.attributes) {
      if (REMOVED_PIN_ATTRIBUTES.has(attribute.name)) {
        diagnostics.push(removedDiagnostic(attribute.name, 'attribute', setup, attribute.nameLoc, filename));
      }
    }
  };

  refuseAttributes(targetEl);
  for (const child of targetEl.children) {
    if (child.name === 'display') {
      refuseAttributes(child);
    } else if (child.name === REMOVED_BUS_ELEMENT) {
      diagnostics.push(removedDiagnostic(`<${REMOVED_BUS_ELEMENT}>`, 'element', setup, child.loc, filename));
      refuseAttributes(child);
    }
  }
}

/**
 * Transforms a raw XML target element into a typed Target instance.
 */
function parseTarget(
  targetEl: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): Target {
  const nameAttr = requireAttribute(targetEl, 'name', filename, diagnostics);
  const name = nameAttr?.value ?? '';

  const displayEl = takeSection(targetEl, 'display', filename, diagnostics);

  // A display written on the <target>, where every CLI before 1.0 put it, is
  // refused (check-vocabulary.ts) but still understood: the project is checked,
  // and the designer draws it, at the size its author meant, and nothing says
  // the target has no display when the error says where to move it.
  const setupAttr = (displayEl ? getAttribute(displayEl, 'setup') : undefined) ?? getAttribute(targetEl, 'setup');

  // A target may name no display yet (§5.1): a new project's has none until
  // the designer's display picker sets one. That is not a parse error, which
  // would withhold the project; the validator warns instead
  // (U8G2GL_TARGET_NO_DISPLAY) and `generate` refuses. No display is `''`.
  const setup = setupAttr?.value ?? '';

  const rotation = (displayEl ? getAttributeValue(displayEl, 'rotation') : undefined) ?? getAttributeValue(targetEl, 'rotation');
  const ramBudget = getNumberAttribute(targetEl, 'ram_budget', filename, diagnostics);

  // The pins and <bus> are refused, never read (schema 0.7, [D-22]).
  reportRemovedWiring(targetEl, setupAttr?.value, filename, diagnostics);

  return {
    name,
    setup,
    rotation,
    ramBudget,
    loc: targetEl.loc,
  };
}

/**
 * Transforms a raw XML root element into a U8g2glProject model.
 */
export function parseProject(
  root: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
): U8g2glProject | undefined {
  if (root.name !== 'u8g2gl') {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.MALFORMED_XML,
      severity: 'error',
      file: filename,
      line: root.loc.line,
      column: root.loc.column,
      message: `Expected root element <u8g2gl>, found <${root.name}>`,
      offendingText: root.name,
    });
    return undefined;
  }

  const schemaAttr = requireAttribute(root, 'schema', filename, diagnostics);
  const nameAttr = requireAttribute(root, 'name', filename, diagnostics);
  const versionAttr = requireAttribute(root, 'version', filename, diagnostics);

  const schema = schemaAttr?.value ?? '';
  const name = nameAttr?.value ?? '';
  const version = versionAttr?.value ?? '';
  checkVocabulary(root, 'project', filename, diagnostics);

  const targetsList = getChildren(root, 'targets')
    .flatMap((targets) => getChildren(targets, 'target'))
    .map((target) => parseTarget(target, filename, diagnostics));

  // <targets> may be written twice, since every target is read above; a second
  // <output> would leave one of the two saying nothing.
  const outputEl = takeSection(root, 'output', filename, diagnostics);
  const outputConfig: OutputConfig | undefined = outputEl && {
    dir: getAttributeValue(outputEl, 'dir'),
    prefix: getAttributeValue(outputEl, 'prefix'),
    loc: outputEl.loc,
  };

  return {
    schema,
    name,
    version,
    targets: targetsList,
    output: outputConfig,
    loc: root.loc,
  };
}

/**
 * Parses a project XML file from raw text into a ParseResult<U8g2glProject>.
 *
 * An error that leaves the model's shape intact keeps it (`withholdsModel()`),
 * so validation goes on to the project's real schema and targets. A withheld
 * model leaves its consumer a placeholder; `checkProject()` reports nothing
 * about that placeholder.
 */
export function parseProjectFile(
  xml: string,
  filename: string,
): ParseResult<U8g2glProject> {
  const rawDoc = tokenizeXml(xml, filename);
  const diagnostics = [...rawDoc.diagnostics];

  if (!rawDoc.root) {
    return { diagnostics };
  }

  const project = parseProject(rawDoc.root, filename, diagnostics);

  if (withholdsModel(diagnostics) || !project) {
    return { diagnostics };
  }

  return {
    value: project,
    diagnostics,
  };
}
