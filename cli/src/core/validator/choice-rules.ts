/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/choice-rules.ts
 * Purpose: Holds an element that makes a choice (its manifest's `<choice>`) to
 *          one that can be made: something to choose from, from one place, and
 *          a value among it, with room to show it.
 * Description: Judges resolved values, so an expression or a `$prop` is judged
 *              by what it comes to, and an enum's names are already numbers and
 *              options (resolver/expand.ts). Names no element: the manifest
 *              says which props are which ([D-17]).
 *
 * Exports:
 * - choiceDiagnostics(): What is wrong with one element's choice
 */

import type { EffectiveManifest } from '../manifest/manifest-registry.js';
import type { ImageSizes } from '../images/index.js';
import type { ResolvedElement } from '../resolver/index.js';
import { boundEnum, OPTION_MAX_BYTES, splitImages, splitOptions } from '../schema/choice-options.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { SubjectDecl } from '../schema/globals.js';
import { tooWideForArrows } from './beside-arrows.js';
import type { StyleScope } from './validate-widget-props.js';

// iconProblems
// What is wrong with the icons of a choice that has them: none, a number that is
// not the options', or images of more than one size.
//   icons      — the props that may hold them
//   attributes — the element's, as resolved
//   manifest   — its effective manifest, for what each prop holds
//   options    — how many options there are
//   images     — the images' sizes, as far as the host knows them
function iconProblems(
  icons: readonly string[],
  attributes: ResolvedElement['node']['attributes'],
  manifest: EffectiveManifest,
  options: number,
  images: ImageSizes | undefined,
): { readonly code: string; readonly severity: Diagnostic['severity']; readonly attribute: string; readonly text: string }[] {
  // --- Step 1: Which of them is written; both is the schema's to refuse ---
  const code = DIAGNOSTIC_CODES.CHOICE_OPTIONS;
  const attribute = icons.find((name) => (attributes[name] ?? '') !== '');
  const text = attribute === undefined ? undefined : attributes[attribute];
  const [first] = icons;
  if (first === undefined) return [];
  if (attribute === undefined || typeof text !== 'string') {
    return [{ code, severity: 'warning', attribute: first, text: `has no icons. Write ${icons.join(' or ')}, one for each option.` }];
  }
  if (/^\$\w+$/.test(text)) return []; // Expansion's report.

  // --- Step 2: As many as the options ---
  const isImages = manifest.api.props.some((prop) => prop.name === attribute && prop.type === 'images');
  const names = isImages ? splitImages(text) : Array.from(text);
  if (names.length !== options) {
    const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;
    return [{ code, severity: 'error', attribute, text: `has ${count(options, 'option')} but ${count(names.length, 'icon')} in ${attribute}. Write one for each option, in the same order.` }];
  }

  // --- Step 3: Images of one size ---
  const sizes = isImages ? names.flatMap((name) => [{ name, size: images?.get(name) }]) : [];
  const usual = sizes.find(({ size }) => size !== undefined);
  const other = sizes.find(({ size }) => size !== undefined && (size.width !== usual?.size?.width || size.height !== usual.size.height));
  if (usual?.size === undefined || other?.size === undefined) return [];
  return [
    {
      code: DIAGNOSTIC_CODES.IMAGE_SIZE_MISMATCH,
      severity: 'error',
      attribute,
      text:
        `has icons of different sizes: image '${usual.name}' is ${usual.size.width}x${usual.size.height} and ` +
        `'${other.name}' is ${other.size.width}x${other.size.height}. Use images of one size.`,
    },
  ];
}

/**
 * @brief Everything wrong with one element's choice.
 *
 * @param element  The resolved element.
 * @param manifest Its effective manifest.
 * @param subjects The project's subjects.
 * @param styles   The named styles in scope, which may give its font.
 * @param images   The images' sizes, as far as the host knows them.
 * @param name     Prose naming the element, for messages.
 * @return The diagnostics; none for an element that makes no choice.
 */
export function choiceDiagnostics(
  element: ResolvedElement,
  manifest: EffectiveManifest | undefined,
  subjects: readonly SubjectDecl[],
  styles: StyleScope,
  images: ImageSizes | undefined,
  name: string,
): Diagnostic[] {
  const choice = manifest?.api.choice;
  if (manifest === undefined || choice === undefined) return [];
  const { node } = element;
  const diagnostics: Diagnostic[] = [];
  const report = (code: string, severity: Diagnostic['severity'], attribute: string, message: string): void => {
    const loc = node.attributeLocs?.[attribute] ?? node.loc;
    diagnostics.push({
      code,
      severity,
      file: loc?.file ?? '',
      line: loc?.line ?? 1,
      column: loc?.column ?? 1,
      message,
      offendingText: String(node.attributes[attribute] ?? node.tag),
    });
  };
  const written = (attribute: string | undefined): number | undefined =>
    element.properties.find((property) => property.attribute === attribute)?.value?.value;
  const subject = boundEnum(choice, node.attributes, subjects);
  const value = written(choice.value);

  // --- Step 1: One of several choices: on only through a subject ---
  if (choice.options === undefined) {
    if (node.attributes[choice.bind] === undefined) {
      report(
        DIAGNOSTIC_CODES.CHOICE_UNBOUND,
        'warning',
        choice.bind,
        `${name} has no ${choice.bind}, so it can never be the chosen one. Bind each of the choices to the same int or ` +
          'enum subject, and give each its own value.',
      );
    } else if (subject !== undefined && value !== undefined && (value < 0 || value >= subject.values.length)) {
      report(
        DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
        'error',
        choice.value,
        `'${choice.value}' on ${name} is ${value}, but enum subject '${subject.name}' has ${subject.values.length} values, ` +
          `0 to ${subject.values.length - 1}: ${subject.values.join(', ')}.`,
      );
    }
    return diagnostics;
  }

  // --- Step 2: Options or rows, not both and not neither ---
  const text = node.attributes[choice.options];
  if (typeof text === 'string' && /^\$\w+$/.test(text)) return diagnostics; // Expansion's report.
  const options = splitOptions(typeof text === 'string' ? text : '');
  const rows = written(choice.rows) ?? 0;
  if (choice.rows !== undefined && rows > 0) {
    if (options.length > 0) {
      report(
        DIAGNOSTIC_CODES.CHOICE_OPTIONS,
        'error',
        choice.rows,
        `${name} has both ${choice.options} and ${choice.rows}. Keep ${choice.options} for a choice you write here, or ` +
          `${choice.rows} for one your sketch fills.`,
      );
    } else if ((manifest.api.data ?? []).length === 0) {
      // A `<data>` belongs to the element that declares it, not to one extending it.
      report(
        DIAGNOSTIC_CODES.CHOICE_OPTIONS,
        'error',
        choice.rows,
        `${name} cannot hold rows: <${node.tag}> extends the element that can, and rows are not inherited. Write ` +
          `${choice.options}, or use that element itself.`,
      );
    }
  } else if (options.length === 0) {
    report(
      DIAGNOSTIC_CODES.CHOICE_OPTIONS,
      'warning',
      choice.options,
      `${name} has nothing to choose from. Write ${choice.options}` +
        `${choice.rows === undefined ? '' : `, set ${choice.rows} for your sketch to fill,`} or bind it to an enum subject.`,
    );
    return diagnostics;
  }

  // --- Step 3: As many options as the enum has values ---
  if (subject !== undefined && options.length > 0 && options.length !== subject.values.length) {
    const more = options.length > subject.values.length;
    report(
      DIAGNOSTIC_CODES.CHOICE_OPTIONS,
      more ? 'error' : 'warning',
      choice.options,
      `${name} has ${options.length} options, but enum subject '${subject.name}' has ${subject.values.length} values: ` +
        `${subject.values.join(', ')}. ${more ? 'The last ones stand for nothing.' : 'The last ones cannot be chosen.'} ` +
        'Write one option for each value, in the same order.',
    );
  }

  // --- Step 4: Options the runtime draws whole ---
  const long = options.find((option) => new TextEncoder().encode(option).length > OPTION_MAX_BYTES);
  if (long !== undefined) {
    report(
      DIAGNOSTIC_CODES.CHOICE_OPTIONS,
      'error',
      choice.options,
      `${name} has an option longer than ${OPTION_MAX_BYTES} bytes, which would be cut: '${long}'.`,
    );
  }

  // --- Step 5: An icon for each option, all of one size ---
  for (const problem of iconProblems(choice.icons ?? [], node.attributes, manifest, options.length, images)) {
    report(problem.code, problem.severity, problem.attribute, `${name} ${problem.text}`);
  }

  // --- Step 6: A starting value among them ---
  const count = rows > 0 ? rows : options.length;
  if (value !== undefined && value >= count) {
    report(
      DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
      'error',
      choice.value,
      `'${choice.value}' on ${name} is ${value}, but it has ${count} ${rows > 0 ? 'rows' : 'options'}, counted from 0.`,
    );
  }

  // --- Step 7: The widest option, in the element's box ---
  // A choice that takes no rows shows one option at a time, between arrows.
  // One option alone has nothing beside it, and one that would be cut has to be
  // shortened first, so neither is judged.
  const wide = choice.rows === undefined && choice.icons === undefined && options.length > 1 && long === undefined ? tooWideForArrows(element, styles, options) : undefined;
  if (wide !== undefined) {
    report(
      DIAGNOSTIC_CODES.OPTION_TOO_WIDE,
      'warning',
      'width',
      `${name} is ${wide.width} pixels wide, but '${wide.text}' and the arrows beside it need at least ${wide.needed} in ` +
        `${wide.font}. Make it wider, shorten the option, or use a narrower font.`,
    );
  }
  return diagnostics;
}
