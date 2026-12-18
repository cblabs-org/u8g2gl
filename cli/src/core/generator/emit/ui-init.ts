/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/ui-init.ts
 * Purpose: `ui.cpp` — the definition of `ui_init()`, the one call an
 *          application makes at boot (§13.7), and the home of the **frame-dirty
 *          observers** (§13.5). Those belong to the project, not to any screen:
 *          §13.5 registers one per subject that a draw call reads, not one per
 *          binding and not one per screen, because `u8g2gl_mark_dirty()` marks
 *          whichever screen is active. Putting them in a screen unit would
 *          register a subject's observer once per screen that reads it, which
 *          overruns the `_n<N>` capacity WO8b counted with exactly one.
 * Description: `ui_init()` hands the runtime the project's binding pool, sets
 *              the subjects' initial values, builds the styles, initialises
 *              every screen in document order, then registers the frame-dirty
 *              observers — last, like every other registration, so no observer
 *              fires against a half-built UI (§13.7).
 *
 *              **The binding pool is declared here (§16).** The runtime library
 *              is compiled on its own, where this project's capacities cannot
 *              reach it without a build flag the Arduino IDE has no way to pass.
 *              So the pool is a `static u8g2gl_binding_slot` array in this unit,
 *              sized by the generated `U8G2GL_MAX_TOTAL_BINDINGS` (one spelling
 *              of the number, in `u8g2gl_generated_config.h`), and handed over
 *              with `u8g2gl_set_binding_pool()` before anything binds. A document
 *              with no bindings declares no pool and makes no call: the
 *              runtime's built-in pool is linked anyway, and a pool of one slot
 *              nothing uses would only cost RAM.
 *
 *              `ui_display_matches()` is defined here too, beside the other
 *              project-level function `ui.hpp` declares, and, for a project
 *              with a focus ring or an event, `ui_dispatch()` (§12.1). It compares U8G2's own
 *              getters with the contract's macros, so it needs nothing from the
 *              runtime and allocates nothing (design_spec §16).
 *
 *              Which subjects get one is **read from WO8b's capacities**
 *              (`SubjectObservers.frameDirty`), never recomputed, so the
 *              observers registered are by construction the observers counted.
 *
 * Exports:
 * - UI_INIT_UNIT:       The unit's file name
 * - UI_BINDING_POOL:    The pool's identifier in `ui.cpp`
 * - emitUiInitUnit():   Emit `ui.cpp`
 */

import { screenFunctionIdentifier, subjectIdentifier } from '../../resolver/index.js';
import { U8G2_HEADER } from './fonts.js';
import { STYLES_INIT_FUNCTION } from './styles.js';
import { SUBJECTS_INIT_FUNCTION } from './subjects.js';
import {
  contractOf,
  TARGET_HEIGHT_MACRO,
  TARGET_WIDTH_MACRO,
  UI_DISPLAY_MATCHES_FUNCTION,
  UI_HEADER,
  UI_INIT_FUNCTION,
} from './ui-hpp.js';
import { section, type EmittedUnit, type ProjectEmitInput } from './unit.js';
import { projectInputOf } from './screen-model.js';
import { UI_DISPATCH_FUNCTION } from '../../schema/input-model.js';

/** The unit defining `ui_init()`, beside the `ui.hpp` that declares it. */
export const UI_INIT_UNIT = 'ui.cpp';

/** The project's binding pool, a file-scope array in `ui.cpp` (§16). */
export const UI_BINDING_POOL = 'ui_binding_pool';

/**
 * The largest per-object cap `u8g2gl_set_binding_pool()` takes: its parameter is
 * a `uint8_t`. The emitted `static_assert` names it, so a document past it fails
 * to compile with a reason rather than wrapping the cap.
 */
const MAX_PER_OBJECT_CAP = 255;

// bindingPoolLines
// The pool's declaration, at file scope before ui_init(), and the call that
// hands it over, as ui_init()'s first step. Empty of code for a document with
// no bindings, which keeps the runtime's built-in pool (see the header).
//   totalBindings — Capacities.totalBindings, the counted sum
function bindingPoolLines(totalBindings: number): { readonly declaration: string[]; readonly call: string[] } {
  if (totalBindings === 0) {
    return {
      declaration: [
        section('The binding pool (§16)'),
        '// The document makes no binding, so it declares no pool: the runtime\'s',
        '// built-in pool, linked into every firmware, serves any binding the',
        '// application makes by hand.',
        '',
      ],
      call: [
        '    // --- Step 1: The binding pool (§16) ---',
        '    // None: the document makes no binding.',
      ],
    };
  }
  return {
    declaration: [
      section('The binding pool: exactly the bindings this document makes (§16, [D-21])'),
      '// Declared here, not in the runtime library, which is compiled without this',
      "// project's capacities: so the pool is the counted size on every toolchain,",
      '// with no build flag. Static, because every binding holds its slot for the',
      '// life of the program.',
      `static_assert(U8G2GL_MAX_BINDINGS_PER_OBJ <= ${MAX_PER_OBJECT_CAP},`,
      `              "an object makes more than ${MAX_PER_OBJECT_CAP} bindings; u8g2gl_set_binding_pool() takes a uint8_t cap");`,
      `static u8g2gl_binding_slot ${UI_BINDING_POOL}[U8G2GL_MAX_TOTAL_BINDINGS];`,
      '',
    ],
    call: [
      '    // --- Step 1: The binding pool, before anything binds (§16) ---',
      '    // The result is not checked. It is refused only when the application set',
      '    // a pool of its own first, which then serves these bindings too, or bound',
      '    // something before ui_init(), which §13.7 rules out.',
      `    u8g2gl_set_binding_pool(${UI_BINDING_POOL}, U8G2GL_MAX_TOTAL_BINDINGS, U8G2GL_MAX_BINDINGS_PER_OBJ);`,
    ],
  };
}

/**
 * @brief Emits `ui.cpp`: `ui_init()` and the frame-dirty observers (§13.5, §13.7).
 *
 * @param input Screens in load order, the capacities, the display contract
 *              and this file's stamp.
 * @return The unit. Never raises a diagnostic.
 * @throws Error when the input carries no display contract (`contractOf()`).
 */
export function emitUiInitUnit(input: ProjectEmitInput): EmittedUnit {
  // The contract's values are ui.hpp's macros; this unit only requires one exists.
  contractOf(input);
  const frameDirty = input.capacities.subjects.filter((subject) => subject.frameDirty);
  const pool = bindingPoolLines(input.capacities.totalBindings);

  const lines: string[] = [
    input.stamp.trimEnd(),
    '',
    `#include "${UI_HEADER}"`,
    '',
    // U8G2's own header, for the getters ui_display_matches() calls: ui.hpp
    // only forward-declares U8G2, and adds no include so an application that
    // includes it is not made to pull in U8G2 (§13.10).
    U8G2_HEADER,
    '',
    ...pool.declaration,
    section('ui_init: the one call an application makes at boot (§13.7)'),
    `void ${UI_INIT_FUNCTION}() {`,
    ...pool.call,
    '',
    '    // --- Step 2: Subjects take their initial values, before anything binds ---',
    '    // A binding applies the subject\'s current value when it is registered, so',
    '    // setting the values first is what makes the first frame correct.',
    `    ${SUBJECTS_INIT_FUNCTION}();`,
    '',
    '    // --- Step 3: Styles, before any object applies one (§10) ---',
    `    ${STYLES_INIT_FUNCTION}();`,
    '',
    '    // --- Step 4: Every screen, in document order (§13.7) ---',
    ...(input.screens.length === 0
      ? ['    // The project declares no screens.']
      : input.screens.map((screen) => `    ${screenFunctionIdentifier(screen.name, 'init')}();`)),
    '',
    '    // --- Step 5: One frame-dirty observer per subject a draw call reads (§13.5) ---',
    '    // A draw call reads its subject at draw time and has no object observing',
    '    // it, so without this nothing would schedule a frame when the value',
    '    // changes. One per subject, not per binding or per screen: the observer',
    "    // marks whichever screen is active. The subject's capacity counts exactly",
    '    // this one ([D-21]), so the result is not checked.',
    ...(frameDirty.length === 0
      ? ['    // No draw call reads a subject.']
      : frameDirty.map(
          (subject) =>
            `    ${subjectIdentifier(subject.subject.name)}.add_observer(nullptr, u8g2gl_frame_dirty_observer);`,
        )),
    '}',
    '',
    section('ui_display_matches: the board\'s check against the display contract (§16)'),
    '// The size U8G2 reports already includes the rotation the display was',
    '// constructed with, so one comparison catches the wrong panel and the',
    '// wrong rotation alike.',
    `bool ${UI_DISPLAY_MATCHES_FUNCTION}(U8G2& display) {`,
    `    return display.getDisplayWidth() == ${TARGET_WIDTH_MACRO} &&`,
    `           display.getDisplayHeight() == ${TARGET_HEIGHT_MACRO};`,
    '}',
    '',
  ];
  if (projectInputOf(input.realised).hasInput) {
    lines.push(
      section('ui_dispatch: input events reach the active screen (§12.1)'),
      '// The runtime owns focus, the element events and the screen stack; this is',
      "// the project's name for its entry point, beside ui_handler().",
      `bool ${UI_DISPATCH_FUNCTION}(u8g2gl_event_t event) {`,
      '    return u8g2gl_dispatch(event);',
      '}',
      '',
    );
  }

  return { content: lines.join('\n'), diagnostics: [] };
}
