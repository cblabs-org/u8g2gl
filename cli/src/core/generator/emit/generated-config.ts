/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/generated-config.ts
 * Purpose: `u8g2gl_generated_config.h` — [D-21]'s whole point made real. The
 *          runtime's pools are fixed at compile time and cannot grow, and
 *          `u8g2gl_config.h`'s defaults were sized by guesswork that [D-20] and
 *          [D-18] invalidated. This header replaces the guess with arithmetic
 *          over the document being compiled, so exceeding a capacity stops being
 *          a screen that boots and silently fails to update one widget.
 *
 *          It also carries §16's two version guards, so a stale `generated/`
 *          directory fails as one named compile error rather than as a missing
 *          symbol or, worse, not at all: the schema this generator wrote for,
 *          which must match, and the runtime, which must be at least the one
 *          this CLI was built beside.
 *          Last, it says whether the UI has `ui_dispatch()`, which only a
 *          project with input gets, so firmware shared between UIs can test
 *          for it.
 * Description: Emits the four [D-21] capacities, `U8G2GL_UI_HAS_INPUT`,
 *              `U8G2GL_REQUIRE_SCHEMA_VERSION`, and
 *              `U8G2GL_REQUIRE_RUNTIME_AT_LEAST` behind an `#ifndef` that names
 *              the floor for a runtime too old to define it. The floor is the
 *              full MAJOR.MINOR.PATCH, because new runtime API can arrive in a
 *              PATCH (.agents/rules/03-versioning.md). The figures come from the
 *              `Capacities` counted in `src/core/realise/capacities.ts` — this module does not count anything, because a
 *              second count is the defect WO8c spent a whole work order
 *              removing.
 *
 *              **Where the capacities are read (§16).** Every unit that reads
 *              them includes this header through `ui.hpp`, which includes it
 *              first. The one capacity that used to size storage inside the
 *              runtime library, the binding pool, is now declared in the
 *              generated `ui.cpp` and handed to the runtime by `ui_init()`
 *              (emit/ui-init.ts), so no value here has to reach the library's
 *              own compilation and no build flag is needed on any toolchain,
 *              the Arduino IDE included. A project may still name this header
 *              in `U8G2GL_GENERATED_CONFIG`; `u8g2gl_config.h` then includes it
 *              ahead of its defaults, which is harmless. The emitted file says
 *              so, and no longer advises the definition.
 *
 * Exports:
 * - GENERATED_CONFIG_HEADER: The header's file name
 * - GENERATED_CONFIG_MACRO: The macro a project names the header in (§16)
 * - UI_HAS_INPUT_MACRO: The macro that says whether `ui_dispatch()` exists
 * - emittedBindingPoolSlots(): The `U8G2GL_MAX_TOTAL_BINDINGS` the header defines
 * - emitGeneratedConfigHeader(): Emit `u8g2gl_generated_config.h`
 */

import { RUNTIME_VERSION } from '../../../data/runtime-version.js';
import { CURRENT_SCHEMA } from '../../schema/schema-version.js';
import { UI_DISPATCH_FUNCTION } from '../../schema/input-model.js';
import { projectInputOf } from './screen-model.js';
import { section, type EmittedUnit, type ProjectEmitInput } from './unit.js';

/** §13.7's generated capacity header ([D-21]). */
export const GENERATED_CONFIG_HEADER = 'u8g2gl_generated_config.h';

/**
 * The macro a project defines to the header's quoted name, which the runtime's
 * `u8g2gl_config.h` includes ahead of its defaults (§16).
 */
export const GENERATED_CONFIG_MACRO = 'U8G2GL_GENERATED_CONFIG';

/** The macro the header always defines: 1 when `ui_dispatch()` is emitted, 0 when not (§12.1). */
export const UI_HAS_INPUT_MACRO = 'U8G2GL_UI_HAS_INPUT';

/**
 * @brief The binding pool size the header defines, which is not always the count.
 *
 * A document with no bindings counts 0, but the header floors the pool at 1: a
 * zero-length array is ill-formed in standard C++. Shared with §18's budget so
 * the slot count it states is the one the firmware is built with.
 *
 * @param totalBindings The counted total, `Capacities.totalBindings`.
 * @return The value emitted for `U8G2GL_MAX_TOTAL_BINDINGS`.
 */
export function emittedBindingPoolSlots(totalBindings: number): number {
  return totalBindings === 0 ? 1 : totalBindings;
}

/**
 * The capacity macros, in the order [D-21] lists them, each with the figure it
 * takes from {@link Capacities} and whether a zero would be ill-formed in C++.
 *
 * `sizesAnArray` is the reason a floor exists: `U8G2GL_MAX_TOTAL_BINDINGS` sizes
 * the pool `ui.cpp` declares (and the editor Wasm's, built against a project's
 * header), and a zero-length array is
 * ill-formed in standard C++ — it would warn under `-Wpedantic`, which the
 * runtime builds with and holds at zero warnings. The other three are compared
 * against rather than used as an extent, so an honest zero is emitted for them.
 */
interface CapacityMacro {
  readonly macro: string;
  readonly value: number;
  readonly sizesAnArray: boolean;
  /** How the figure was arrived at, for the reader of the committed file. */
  readonly note: string;
}

/**
 * @brief Emits `u8g2gl_generated_config.h` ([D-21], §13.7, §16).
 *
 * @param input Project, capacities and this file's stamp.
 * @return The header. It never raises a diagnostic: the guard asserts the
 *         generator's own schema, so nothing in the document can stop it.
 */
export function emitGeneratedConfigHeader(input: ProjectEmitInput): EmittedUnit {
  const { capacities } = input;
  const guard = 'U8G2GL_GENERATED_CONFIG_H';

  // --- Step 1: The schema version the guard asserts ---
  // The schema this generator wrote for (rules/03-versioning.md), not the one
  // the project declares. Every version the validator accepts is the current
  // schema or an older minor of it, which 0.5's additive bump makes a subset,
  // so the code emitted here is code for the current schema whatever the
  // document says. Asserting the declared version instead made an accepted
  // 0.4 project generate code the 0.5 runtime refused: an additive bump turned
  // into a break. The declared version stays in each file's `// schema` stamp.
  const { major, minor } = CURRENT_SCHEMA;

  // The runtime floor: the version of the runtime this CLI was built beside,
  // stamped from the header (src/data/runtime-version.ts). Not an option, and
  // not the CLI's own version, which is independent of the runtime's (§16).
  // All three parts: a runtime one PATCH short can lack API this code calls.
  const floor = `${RUNTIME_VERSION.major}.${RUNTIME_VERSION.minor}.${RUNTIME_VERSION.patch}`;

  // --- Step 2: The four [D-21] capacities, as counted by WO8b ---
  // `U8G2GL_MAX_TOTAL_BINDINGS` sizes the pool `ui.cpp` declares, and
  // `U8G2GL_MAX_BINDINGS_PER_OBJ` is the per-object cap ui_init() hands over
  // with it (§16), so these two are read by generated code, not the library.
  // `busiestScreen` and `busiestObject` are mangled names (§13.4) — what the
  // author wrote in the XML, not the C++ variables emission declares, which
  // carry the `ui_obj_` prefix (emit/screen.ts's objectIdentifier()). The note
  // is emitted verbatim, so a reader who greps the generated .cpp for the name
  // alone will not find the declaration. Changing the emitted wording changes
  // generated bytes, so it is recorded as a PR-04 WO13 finding rather than
  // done here.
  const macros: readonly CapacityMacro[] = [
    {
      macro: 'U8G2GL_MAX_OBJECTS_PER_SCREEN',
      value: capacities.maxObjectsPerScreen,
      sizesAnArray: false,
      note:
        capacities.busiestScreen === undefined
          ? 'the project declares no screens'
          : `the busiest screen is '${capacities.busiestScreen}'`,
    },
    {
      macro: 'U8G2GL_MAX_BINDINGS_PER_OBJ',
      value: capacities.maxBindingsPerObject,
      sizesAnArray: false,
      note:
        capacities.busiestObject === undefined
          ? 'no object binds a subject'
          : `the busiest object is '${capacities.busiestObject}'`,
    },
    {
      macro: 'U8G2GL_MAX_TOTAL_BINDINGS',
      value: capacities.totalBindings,
      sizesAnArray: true,
      note: 'the true sum across every object, never objects x bindings',
    },
    {
      macro: 'U8G2GL_MAX_STYLES',
      value: capacities.styles,
      sizesAnArray: false,
      note:
        capacities.styleNames.length === 0
          ? 'the project declares no styles'
          : `distinct styles: ${capacities.styleNames.join(', ')}`,
    },
  ];

  const lines: string[] = [
    input.stamp.trimEnd(),
    '',
    `#ifndef ${guard}`,
    `#define ${guard}`,
    '',
    '// Where these capacities are read.',
    '//',
    '// Every generated unit includes this header through ui.hpp, which includes it',
    '// before any runtime header. The binding pool is declared in ui.cpp, sized by',
    '// U8G2GL_MAX_TOTAL_BINDINGS below, and handed to the runtime in ui_init(), so',
    '// the runtime library needs none of these values in its own compilation and',
    '// no build flag is required, on any toolchain.',
    '//',
    '// Naming this header in U8G2GL_GENERATED_CONFIG, project-wide, is optional and',
    "// harmless: u8g2gl_config.h then includes it ahead of its defaults.",
    '',
    '#include "core/u8g2gl_version.h"',
    '',
    section('Version guard'),
    '// Refuses to compile against a runtime implementing a different schema. The',
    '// minor is compared too while the major is 0, because before 1.0 breaking',
    '// changes land in minor bumps.',
    `U8G2GL_REQUIRE_SCHEMA_VERSION(${major}, ${minor});`,
    '',
    '// Refuses to compile against a runtime older than the one this generator was',
    '// built beside. A floor, not an equality: a newer runtime is fine. The',
    '// patch is compared too, because new runtime API can arrive in a patch.',
    '// A runtime that predates the check does not define the macro, and would',
    '// report a syntax error instead of a refusal, so say what is needed here.',
    '// The call sits in the #else, so a runtime without the macro reports only this #error.',
    '#ifndef U8G2GL_REQUIRE_RUNTIME_AT_LEAST',
    `#error "This code requires u8g2gl runtime ${floor} or newer, but the runtime in use predates this runtime version check. Update the u8g2gl runtime library, or regenerate with a u8g2gl CLI matching the runtime."`,
    '#else',
    `U8G2GL_REQUIRE_RUNTIME_AT_LEAST(${RUNTIME_VERSION.major}, ${RUNTIME_VERSION.minor}, ${RUNTIME_VERSION.patch});`,
    '#endif',
    '',
    section('Static capacities, counted from this document'),
    '// Every value is exact, so add_binding() cannot fail in generated code: the',
    '// pool was sized from the very bindings being added.',
    "// u8g2gl_config.h's #ifndef defaults then apply only to what is not set here,",
    '// which is why this header must be included first.',
  ];

  for (const { macro, value, sizesAnArray, note } of macros) {
    // Capitalised at the point of emission rather than in each note, so the
    // notes read as fragments in the source and as sentences in the output —
    // which is what a human reviewing the committed file sees ([D-11]).
    lines.push('', `// ${note.charAt(0).toUpperCase()}${note.slice(1)}.`);
    if (sizesAnArray && value === 0) {
      // Said in the output, not just in the report: a reader comparing this
      // header against the §18 budget would otherwise find a figure that
      // disagrees with the document, and §1.3 forbids leaving that unexplained.
      lines.push(
        '// The document declares no bindings. The pool is floored at 1 rather than 0',
        '// because a zero-length array is ill-formed in standard C++ and would warn',
        '// under -Wpedantic; the budget still reports the true figure, 0.',
        `#define ${macro} ${emittedBindingPoolSlots(value)}`,
      );
      continue;
    }
    lines.push(`#define ${macro} ${value}`);
  }

  // --- Step 3: Whether this UI takes input ---
  // The condition ui.hpp and ui.cpp emit ui_dispatch() on. A macro alone, so
  // it cannot link the runtime's input code into firmware that has none.
  lines.push(
    '',
    section('Input'),
    `// 1 when ui.hpp declares ${UI_DISPATCH_FUNCTION}(), 0 when this UI has no focus ring and no`,
    '// events. Firmware shared between UIs puts its call inside',
    `// #if ${UI_HAS_INPUT_MACRO}.`,
    `#define ${UI_HAS_INPUT_MACRO} ${projectInputOf(input.realised).hasInput ? 1 : 0}`,
  );

  lines.push('', `#endif // ${guard}`, '');
  return { content: lines.join('\n'), diagnostics: [] };
}

