/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/unit.ts
 * Purpose: The shapes every project-level emitter shares, and the two spelling
 *          conventions they must all obey. It exists so the units cannot drift
 *          apart in the small ways that show up in a review diff — a different
 *          section banner, a different number of bytes per line, one unit
 *          reporting a bad asset by throwing while another reports a diagnostic.
 * Description: An emitter takes what the whole project declares and returns one
 *              file's text plus any diagnostics it raised. It returns diagnostics
 *              rather than throwing because some defects only emission can see:
 *              a subject's `value` is never type-checked by the validator, so it
 *              is an **author** error that must become a diagnostic
 *              (typescript.md §4). A value the validator *should* have caught is
 *              different, and the value helper throws for that.
 *
 *              Every unit opens with its header stamp and carries no timestamp,
 *              lists its declarations in document order, and sorts its includes
 *              (§13.9), so an unchanged project regenerates byte-identically.
 *
 * Exports:
 * - EmittedUnit:      One emitted file's text and diagnostics
 * - DisplayContract:  The panel the build targets, as `ui.hpp` states it (§16)
 * - ProjectEmitInput: What every project-level emitter reads
 * - section():        A section banner, spelled one way
 * - includeBlock():   A sorted, deduplicated include block (§13.9)
 * - declarationError(): A diagnostic for a declaration emission cannot spell
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../../schema/diagnostic.js';
import type { Globals } from '../../schema/globals.js';
import type { ManifestRegistry } from '../../manifest/index.js';
import type { U8g2glProject } from '../../schema/project.js';
import type { Screen } from '../../schema/screen.js';
import type { SourceLocation } from '../../schema/source-location.js';
import type { Capacities, RealisedScreen } from '../../realise/index.js';
import type { CompiledFont } from '../../fonts/index.js';
import type { XbmImage } from '../../images/index.js';
import type { OrientedDisplay } from '../../resolver/index.js';
import { compareCodeUnits } from '../../order.js';
import type { ProjectLooks } from './looks.js';

/** One emitted file. */
export interface EmittedUnit {
  /** The complete file text, LF line endings, ending with a newline. */
  readonly content: string;
  /**
   * What emitting it found. An error here refuses the build exactly as a
   * validation error does — `generate()` produces no files at all.
   */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * The panel the build targets, which `ui.hpp` states as the display contract
 * (design_spec §16): the setup the board must construct, and the size and
 * rotation layout was resolved against. Taken from the same oriented display
 * the pipeline resolved with, so the contract and the layout cannot disagree.
 */
export interface DisplayContract {
  /** The target's U8G2 constructor, as written (`U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI`). */
  readonly setup: string;
  /** Its catalogue record oriented by the target's rotation (`orientedDisplay()`). */
  readonly display: OrientedDisplay;
}

/** Everything a project-level emitter reads. */
export interface ProjectEmitInput {
  readonly project: U8g2glProject;
  readonly globals: Globals;
  /** Screens in load order, for the per-screen declarations `ui.hpp` carries. */
  readonly screens: readonly Screen[];
  /**
   * The [D-21] capacities counted by WO8b — emitted, never recounted. Its
   * `subjects` carry each subject's observer count, which sizes the `_n<N>`
   * types.
   */
  readonly capacities: Capacities;
  /**
   * The effective manifests. The styles unit spells a style's values through
   * the declaring `u8g2gl_obj` props (§10, `cppValue()`), so a style and an
   * element's own setter cannot spell one value two ways (PR-04 WO10b).
   */
  readonly manifests: ManifestRegistry;
  /**
   * Every image the project declares, `<xbm>` and `<convert>` alike, already
   * produced and keyed by its declared `name` — from `compileProjectAssets()`,
   * run before `generate()` because PNG decoding is
   * asynchronous and emission is not. The one image model: this unit, the §18
   * budget and the editor target all read this map and nothing else, so an
   * image cannot be measured one way and emitted another. A declaration with no
   * entry failed in that step and refuses the build before emission.
   */
  readonly images: ReadonlyMap<string, XbmImage>;
  /**
   * Every `<bdf>` font already compiled, keyed by its declared `name`
   * — from `compileProjectAssets()`, run before
   * `generate()` because it is asynchronous and this emitter is not. Optional
   * because most emit inputs (the editor target's nested project model, most
   * tests) never emit `<bdf>` bytes and so never need it; `fonts.ts` treats an
   * absent map the same as an empty one.
   */
  readonly compiledFonts?: ReadonlyMap<string, CompiledFont>;
  /**
   * Licence-like files found beside each `<bdf>`'s own source file, keyed by
   * font `name`, sorted and project-relative (§14.1's provenance rule). Read
   * by `src/node/` — a directory listing, which `src/core/` may not do
   * (typescript.md §1). Optional for the same reason as {@link compiledFonts}.
   */
  readonly bdfLicenceFiles?: ReadonlyMap<string, readonly string[]>;
  /**
   * Realisation's answer per screen, in the same order as {@link screens}.
   * `ui.hpp` reads it for the handle it declares to each named object (§9.2).
   * Optional because only the firmware file set declares handles; a unit
   * emitted without it declares none.
   */
  readonly realised?: readonly RealisedScreen[];
  /**
   * Every element's look and the table that holds them (§10), for `ui.hpp` and
   * the styles unit. Optional because only the firmware file set emits those.
   */
  readonly looks?: ProjectLooks;
  /** This file's header stamp, already rendered (`header.ts`). */
  readonly stamp: string;
  /**
   * The display contract, for `ui.hpp` and `ui.cpp`, which throw without it.
   * Optional because only the firmware file set emits those two; the editor
   * target and the scene description read this same input and have no
   * contract to state.
   */
  readonly contract?: DisplayContract;
}

/**
 * @brief A section banner, so every unit divides itself the same way.
 *
 * @param title What the section holds, with its spec reference.
 */
export function section(title: string): string {
  return `// --- ${title} ---`;
}

/**
 * @brief A sorted, deduplicated include block (§13.9).
 *
 * Sorted through {@link compareCodeUnits} rather than by locale, because a
 * locale-dependent order would make the same project generate different bytes on
 * different machines — the defect §13.9 exists to prevent, and one this
 * repository has already met in its diagnostic ordering (PR-04 WO5b finding 5).
 * `core/order.ts` is the one place that rule is spelled; an inline comparator
 * here is how it drifts.
 *
 * @param includes Include lines, exactly as they should appear.
 * @return The block, one per line, or `''` when there are none.
 */
export function includeBlock(includes: readonly string[]): string {
  const unique = [...new Set(includes)].sort(compareCodeUnits);
  return unique.join('\n');
}

/**
 * @brief A diagnostic for a declaration emission cannot turn into C++.
 *
 * For the defects only emission sees — an unreadable asset, or a declared value
 * the validator never type-checked. `U8G2GL_TYPE_MISMATCH`, because in every
 * case the declared value is not one of the type it claims.
 *
 * @param message What is wrong, and what the author should write instead.
 * @param loc     The declaration's own location.
 * @param offendingText The value at fault.
 */
export function declarationError(
  message: string,
  loc: SourceLocation | undefined,
  offendingText: string,
): Diagnostic {
  return {
    code: DIAGNOSTIC_CODES.TYPE_MISMATCH,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    offendingText,
  };
}
