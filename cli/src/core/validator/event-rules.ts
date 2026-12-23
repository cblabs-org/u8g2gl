/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/event-rules.ts
 * Purpose: The rules for a manifest's `<event>` declarations (§6.5, D-1 WO2b):
 *          the events an element's own C++ offers to its ancestors'
 *          `on_child_event()` hook. Part of Pass 1, beside `<data>` and
 *          `<element>`, which are held to the same "only a class" test.
 * Description: Per declared manifest, in declaration order:
 *              - a project on a schema before 0.7 is told only to declare 0.7
 *                (`U8G2GL_NEWER_SCHEMA_REQUIRED`), as for `<data>`;
 *              - a manifest with no C++ class of its own (a layout-only widget,
 *                a drawing element) fires nothing of its own
 *                (`U8G2GL_INVALID_DATA_DECLARATION`, the code `<data>` and
 *                `<element>` use for the same test);
 *              - a name that is not one of the runtime's `u8g2gl_trigger_t`
 *                values is `U8G2GL_INVALID_ENUM_VALUE`, since that enum is
 *                closed and a class can offer nothing else;
 *              - a name declared twice is `U8G2GL_DUPLICATE_NAME`.
 *              The declaration documents: nothing generated reads it, so a
 *              wrong one misleads an author rather than breaking a build.
 *
 * Exports:
 * - checkEventDeclarations(): The diagnostics for one manifest's `<event>`s
 */

import { findClosest } from '../catalogue/edit-distance.js';
import { hasOwnClass } from '../manifest/hybrid.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { ELEMENT_EVENTS } from '../schema/input-model.js';
import type { SourceLocation } from '../schema/source-location.js';
import type { WidgetManifest } from '../schema/widget-manifest.js';
import { DATA_SINCE } from './data-rules.js';

/** Every event name a manifest may declare, in the runtime enum's order. */
const EVENT_NAMES: readonly string[] = ELEMENT_EVENTS.map((event) => event.name);

// error
// One error diagnostic at @p loc.
function error(
  code: string,
  message: string,
  loc: SourceLocation | undefined,
  text: string,
  suggestions: readonly string[] = [],
): Diagnostic {
  return {
    code,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    offendingText: text,
    ...(suggestions.length > 0 ? { suggestions } : {}),
  };
}

/**
 * @brief The diagnostics for one manifest's `<event>` declarations.
 *
 * @param manifest    A declared manifest, plain or composite.
 * @param olderSchema The project's schema when it predates `<event>` and this
 *                    is a project manifest; undefined otherwise.
 * @return The diagnostics, in declaration order.
 */
export function checkEventDeclarations(manifest: WidgetManifest, olderSchema: string | undefined): Diagnostic[] {
  const out: Diagnostic[] = [];
  const events = manifest.api.events ?? [];

  // --- Step 1: A project on an older schema is told only to declare 0.7 ---
  if (olderSchema !== undefined) {
    for (const event of events) {
      out.push(
        error(
          DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED,
          `Widget '${manifest.name}' declares <event name="${event.name}">, which schema '${olderSchema}' ` +
            `does not have: <event> arrived in '${DATA_SINCE}'. Declare schema="${DATA_SINCE}" in ` +
            `u8g2gl.xml, or remove the <event> (§15.4).`,
          event.loc,
          'event',
        ),
      );
    }
    return out;
  }

  const hasClass = hasOwnClass(manifest);
  const seen = new Set<string>();
  for (const event of events) {
    const at = event.nameLoc?.value ?? event.loc;

    // --- Step 2: Only a class fires events of its own ---
    if (!hasClass) {
      out.push(
        error(
          DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
          `<event name="${event.name}"> on '${manifest.name}', which has no C++ class of its own: an <event> ` +
            "says what the element's C++ offers to its ancestors' on_child_event(), and " +
            (manifest.view !== undefined
              ? 'a layout-only widget is a plain u8g2gl_obj container (§13.12), which fires only what every ' +
                'element fires. Give the widget a C++ class (extends=) to declare events of its own (§6.5).'
              : 'a drawing element has no object to fire one ([D-18]).'),
          event.loc,
          'event',
        ),
      );
      continue;
    }

    // --- Step 3: The name is one of the runtime's events ---
    if (!EVENT_NAMES.includes(event.name)) {
      out.push(
        error(
          DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
          `<event name="${event.name}"> on '${manifest.name}' is not an event the runtime has. An element ` +
            `can fire only a u8g2gl_trigger_t value, named without its prefix: ${EVENT_NAMES.join(', ')} (§6.5).`,
          at,
          event.name,
          findClosest(event.name, EVENT_NAMES),
        ),
      );
      continue;
    }

    // --- Step 4: Each once ---
    if (seen.has(event.name)) {
      out.push(
        error(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `<event name="${event.name}"> is declared twice on '${manifest.name}'. Remove the second.`,
          at,
          event.name,
        ),
      );
    }
    seen.add(event.name);
  }
  return out;
}
