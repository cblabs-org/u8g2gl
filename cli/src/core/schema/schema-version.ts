/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/schema-version.ts
 * Purpose: The one spelling of the schema version this CLI writes for, and
 *          what a project on an older one must change (§15.4). Two layers need
 *          the version and must agree: the validator, which tells an unknown
 *          or superseded version what to declare, and the generator, whose
 *          version guard asserts it (rules/03-versioning.md: the guard is
 *          pinned to "the schema the generator wrote for"). It lives here, in
 *          neither, so neither imports the other.
 * Description: The version as written in `u8g2gl.xml` and as the guard's
 *              major and minor. Only this version is accepted (V-1 WO2b): an
 *              older one is refused with the list of changes that bring it up
 *              to date, never read as if it said the same thing.
 *
 * Exports:
 * - CURRENT_SCHEMA_VERSION: The schema version this CLI writes for, e.g. "0.7"
 * - CURRENT_SCHEMA:         Its major and minor, as the version guard emits them
 * - schemaMigration():      What a project on a superseded version must change
 */

/**
 * The schema version this CLI writes for, as `U8G2GL_REQUIRE_SCHEMA_VERSION`
 * takes it. Must equal the runtime's `U8G2GL_SCHEMA_VERSION_MAJOR` / `_MINOR`
 * in the tree this CLI ships from; the C++ suite compiles the guard against them.
 */
export const CURRENT_SCHEMA: { readonly major: number; readonly minor: number } = { major: 0, minor: 7 };

/** {@link CURRENT_SCHEMA} as `u8g2gl.xml` spells it, e.g. "0.7". Derived, so the two cannot disagree. */
export const CURRENT_SCHEMA_VERSION = `${CURRENT_SCHEMA.major}.${CURRENT_SCHEMA.minor}`;

/**
 * What a 0.3 project must change besides {@link SINCE_0_4}.
 *
 * design_spec §15.4 is the source of truth for both lists; do not edit the
 * wording here without also updating there: they document the same contract
 * from two directions (spec: normative table, code: enforcement).
 */
const SINCE_0_3: readonly string[] = [
  "'<component>' is removed: use '<widget>' with a '<view>', and move " +
    "'components/x/' to 'widgets/x/'",
  "the 'components/' directory is removed: use one 'widgets/' directory " +
    'for all user elements',
  "'truncate' is removed: use long_mode=\"clip\"",
  "'<u8g2gl_scrolling_label>' is removed: use " +
    '\'<u8g2gl_label long_mode="scroll_circular">\' — the old widget wrapped ' +
    "continuously, which is 'scroll_circular'; 'scroll' reverses at each end " +
    'and is not what that widget did',
  "manifest 'setter=' naming a U8G2 call becomes 'draw=' naming a runtime " +
    'free function',
];

/** What a project written for 0.4, 0.5 or 0.6 must change where it uses it. */
const SINCE_0_4: readonly string[] = [
  "a subject's 'default' is now 'value'",
  "'setup' and 'rotation' go on the target's '<display>', 'ram_budget' on the '<target>', and every " +
    "'<target>' inside '<targets>'",
  "'cs', 'dc', 'reset', 'address' and '<bus>' are removed: your firmware's board sets the wiring",
  "a condition's 'value' is now 'ref_value', and for a bool subject it is true or false, not 1 or 0",
  "a focus ring's '<entry>' is now '<focus>', and the '<focus_ring>' goes inside '<view>'",
  "'maxLen', 'ramBudget', 'drawColor', 'fontMode' and 'bitmapMode' are now 'max_len', 'ram_budget', " +
    "'draw_color', 'font_mode' and 'bitmap_mode'",
  "'animated' is removed from manifests: delete the attribute; whether an element " +
    'needs an object is now decided for each instance',
];

/** Each superseded version this CLI knows by name, and its changes in order. */
const SUPERSEDED: ReadonlyMap<string, readonly string[]> = new Map([
  ['0.3', [...SINCE_0_3, ...SINCE_0_4]],
  ['0.4', SINCE_0_4],
  ['0.5', SINCE_0_4],
  ['0.6', SINCE_0_4],
]);

/**
 * @brief What a project declaring @p version must change to declare
 *        {@link CURRENT_SCHEMA_VERSION}.
 *
 * @return The changes, in order; undefined when the version is the current one
 *         or not one this CLI knows.
 */
export function schemaMigration(version: string): readonly string[] | undefined {
  return SUPERSEDED.get(version);
}
