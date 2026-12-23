/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/buffer-rules.ts
 * Purpose: Pass 1's rules for a manifest's `<buffer>` declarations (schema
 *          0.7, design_spec §9.7): the bytes the framework allocates for each
 *          instance and hands to the widget's class through
 *          `u8g2gl_obj::attach_buffer()`. The generator, §18's report and the
 *          editor host all size a buffer from its `bytes`, so a factor that
 *          names no int prop would surface as a refused build far from its
 *          cause, or as a figure nobody can check. Every rule is therefore
 *          judged here, at the attribute at fault, beside `<data>`, which is
 *          held to the same "only a class" test.
 * Description: Per declared manifest, in declaration order:
 *              - a project on a schema before 0.7 is told only to declare 0.7
 *                (`U8G2GL_NEWER_SCHEMA_REQUIRED`), as for `<data>`;
 *              - a manifest with no C++ class of its own has nothing to hand
 *                the bytes to (`U8G2GL_INVALID_DATA_DECLARATION`, the code
 *                `<data>`, `<element>` and `<event>` use for the same test);
 *              - `name` must be a C++ identifier, because it is part of the
 *                generated buffer's name, and unique per widget
 *                (`U8G2GL_DUPLICATE_NAME`);
 *              - `bytes` is required (`U8G2GL_MISSING_REQUIRED`), and each of
 *                its `*`-separated factors must be a non-negative int literal
 *                or the name of one of the widget's own int props
 *                (`U8G2GL_INVALID_DATA_DECLARATION`).
 *
 * Exports:
 * - checkBufferDeclarations(): The diagnostics for one manifest's `<buffer>`s
 */

import { hasOwnClass } from '../manifest/hybrid.js';
import { CPP_KEYWORDS } from '../schema/cpp-keywords.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { SourceLocation } from '../schema/source-location.js';
import { bufferFactorsOf, type WidgetBuffer, type WidgetManifest } from '../schema/widget-manifest.js';
import { DATA_SINCE } from './data-rules.js';

/** A C++ identifier, as a buffer's name must be to compose its storage's. */
const CPP_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

// error
// A located error diagnostic, as data-rules.ts builds them.
//   code    — the stable code
//   message — the prose
//   loc     — where; an absent location reports at line 1 of no file
//   text    — the offending text
function error(code: string, message: string, loc: SourceLocation | undefined, text: string): Diagnostic {
  return {
    code,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    ...(text !== '' ? { offendingText: text } : {}),
  };
}

// valueLoc
// Where an attribute's value was written on a `<buffer>`, else the element.
function valueLoc(buffer: WidgetBuffer, attr: string): SourceLocation | undefined {
  return buffer.attributeLocs?.[attr]?.value ?? buffer.loc;
}

// factorProblem
// What is wrong with one factor of `bytes`, or undefined when all resolve.
// Named against the widget's own props, so the message can list the int
// props the author may have meant.
//   bytes    — the attribute as written
//   manifest — the widget
function factorProblem(bytes: string, manifest: WidgetManifest): string | undefined {
  const outcome = bufferFactorsOf(bytes, manifest.api.props);
  if ('factors' in outcome) return undefined;
  if (outcome.bad === '') {
    return "has an empty factor: write factors separated by single '*', e.g. bytes=\"columns*rows\"";
  }
  const named = manifest.api.props.find((prop) => prop.name === outcome.bad);
  if (named !== undefined) {
    return `has factor '${outcome.bad}', which names prop '${named.name}' of type="${named.type}", not int`;
  }
  const ints = manifest.api.props.filter((prop) => prop.type === 'int').map((prop) => `'${prop.name}'`);
  return (
    `has factor '${outcome.bad}', which is neither a non-negative integer nor an int prop of ` +
    `'${manifest.name}'` +
    (ints.length > 0 ? ` (its int props: ${ints.join(', ')})` : '')
  );
}

/**
 * @brief Checks every `<buffer>` one manifest declares (Pass 1).
 *
 * @param manifest    A declared manifest, plain or composite.
 * @param olderSchema The project's schema when it predates `<buffer>` and this
 *                    is a project manifest; undefined otherwise. Given, each
 *                    `<buffer>` gets one `U8G2GL_NEWER_SCHEMA_REQUIRED` and
 *                    nothing else is judged.
 * @return The diagnostics, in declaration order.
 */
export function checkBufferDeclarations(manifest: WidgetManifest, olderSchema: string | undefined): Diagnostic[] {
  const out: Diagnostic[] = [];
  const buffers = manifest.api.buffers ?? [];

  // --- Step 1: A project on an older schema is told only to declare 0.7 ---
  if (olderSchema !== undefined) {
    for (const buffer of buffers) {
      out.push(
        error(
          DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED,
          `Widget '${manifest.name}' declares <buffer name="${buffer.name}">, which schema '${olderSchema}' ` +
            `does not have: <buffer> arrived in '${DATA_SINCE}'. Declare schema="${DATA_SINCE}" in ` +
            `u8g2gl.xml, or remove the <buffer> (§15.4).`,
          buffer.loc,
          'buffer',
        ),
      );
    }
    return out;
  }

  const seen = new Set<string>();
  for (const buffer of buffers) {
    const where = `widget '${manifest.name}' <buffer name="${buffer.name}">`;

    // --- Step 2: Only a class has attach_buffer() to receive the bytes ---
    if (!hasOwnClass(manifest)) {
      out.push(
        error(
          DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
          `<buffer name="${buffer.name}"> on '${manifest.name}', which has no C++ class of its own: a <buffer> ` +
            "is handed to the widget's class through attach_buffer(), and " +
            (manifest.view !== undefined
              ? 'a layout-only widget is a plain u8g2gl_obj container (§13.12). Give the widget a C++ class ' +
                '(extends=) to make it a layout + C++ widget, whose class takes the bytes (§9.7).'
              : 'a drawing element has only free functions ([D-18]).'),
          buffer.loc,
          'buffer',
        ),
      );
      continue;
    }

    // --- Step 3: The name, which the generated storage's name is built from ---
    if (buffer.name !== '') {
      if (!CPP_IDENTIFIER.test(buffer.name) || CPP_KEYWORDS.has(buffer.name)) {
        out.push(
          error(
            DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
            `name="${buffer.name}" on <buffer> of '${manifest.name}' is not a C++ identifier; it is part of ` +
              'the name of the storage the generator declares for each instance (§9.7).',
            valueLoc(buffer, 'name'),
            buffer.name,
          ),
        );
      }
      if (seen.has(buffer.name)) {
        out.push(
          error(
            DIAGNOSTIC_CODES.DUPLICATE_NAME,
            `Widget '${manifest.name}' declares <buffer name="${buffer.name}"> twice; buffer names are unique per widget.`,
            valueLoc(buffer, 'name'),
            buffer.name,
          ),
        );
      }
      seen.add(buffer.name);
    }

    // --- Step 4: The size, every factor resolving ---
    if (buffer.bytes.trim() === '') {
      out.push(
        error(
          DIAGNOSTIC_CODES.MISSING_REQUIRED,
          `Missing required attribute 'bytes' on ${where}: its size, as factors separated by '*', each an ` +
            'integer or an int prop of the widget, e.g. bytes="columns*rows".',
          buffer.attributeLocs?.['bytes'] !== undefined ? valueLoc(buffer, 'bytes') : buffer.loc,
          'bytes',
        ),
      );
      continue;
    }
    const problem = factorProblem(buffer.bytes, manifest);
    if (problem !== undefined) {
      out.push(
        error(
          DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
          `bytes="${buffer.bytes}" on ${where} ${problem}.`,
          valueLoc(buffer, 'bytes'),
          buffer.bytes,
        ),
      );
    }
  }
  return out;
}
