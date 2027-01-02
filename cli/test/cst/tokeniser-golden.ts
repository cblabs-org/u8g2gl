/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/cst/tokeniser-golden.ts
 * Purpose: The two committed JSON goldens beside this file are the recorded
 *          output of the hand-rolled tokeniser the CST replaced. The parity
 *          and adapter tests check the CST and `tokenizeXml` against that
 *          record, which is an independent reference; comparing the CST with
 *          itself would prove nothing. This module is the one place that reads
 *          the goldens and the one place that defines how a tree is written
 *          down for comparison.
 * Description: The goldens are a record, not a cache: they are never
 *              regenerated, because the tokeniser that produced them no
 *              longer exists. Each repository file's entry carries the SHA-256 of
 *              the text it was recorded from, so a later edit to that file is
 *              reported as a stale entry rather than as a parser regression.
 *
 *              - `tokeniser-diagnostics.json`: code, line, column and message
 *                of every diagnostic, for every tracked `.xml` file, the inline
 *                malformed cases and one case per recovery branch, plus the
 *                inputs the CST deliberately parses differently.
 *              - `tokeniser-trees.json`: the raw tree (element and attribute
 *                names, values and locations, text content, comments) for
 *                every tracked `.xml` file and every inline case.
 *
 *              Where the recorded location was wrong, the entry keeps its
 *              record and gains `corrected`: what the CST reports instead, and
 *              why. The tests hold the CST to the correction where there is
 *              one, and check that each correction still differs from its
 *              record, so a correction is never a silent no-op.
 *
 *              Where a recorded file was later edited, its entry carries the
 *              same edit applied to the record, and the new hash, rather than
 *              a fresh recording, which nothing could make. Such an edit is
 *              worked out from the change to the file, never copied from the
 *              CST, so the record stays an independent reference. Schema 0.5's
 *              move of the fixtures from `schema="0.4"` to `"0.5"` is one: a
 *              same-length value, so the record changes in that value alone.
 *              Its palette metadata is another: `label`, `category` and
 *              `description` were added to each framework manifest's own
 *              `<api>` line, where only the closing `>` follows them, so the
 *              record gains those three attributes and nothing else moves.
 *              Schema 0.6's move from `"0.5"` to `"0.6"` is a third, of the
 *              same kind (a same-length value), and its `icon`, added after
 *              `description` on the same `<api>` lines, a fourth. Schema
 *              0.7's move from `"0.6"` to `"0.7"` is a fifth, again a
 *              same-length value. Its removal of the pins is a sixth, in
 *              `parser/fixtures/valid-project.xml` alone: the `<bus>` line
 *              is deleted, so its element leaves the record and every location
 *              after it moves up one line, and ` address="0x3C"` leaves the
 *              second `<display>`, so that attribute goes and the element's
 *              end column moves left by its 15 characters. The project-file
 *              vocabulary check is a seventh, in the same file: ` default="true"`,
 *              which nothing ever read, leaves the first `<target>`, so that
 *              attribute goes and `ram_budget` after it moves left by its 15
 *              characters; the element ends on another line, so nothing else
 *              moves. Schema 1.0's move from `"0.7"` to `"1.0"` is an eighth,
 *              a same-length value again.
 *
 *              The first edit that moves locations is `u8g2gl_label.xml`'s
 *              help rewording: four `help` values change, the `long_mode`
 *              help is two lines shorter, so every location after it moves up
 *              two lines, and the two props whose closing line changed get
 *              their new end column.
 *
 *              `u8g2gl_obj.xml`'s `overflow` prop is another: one `<prop>` line
 *              is inserted after `height`'s, so the record gains that element,
 *              its locations worked out by the rule the recorded `height` line
 *              follows (each attribute at its name and its value's first
 *              character, the element ending at its `/`), and every location
 *              after it moves down one line.
 *
 *              `u8g2gl_label.xml`'s `valign` prop follows the same rule: four
 *              `<prop>` lines are inserted after `align`'s, so the record
 *              gains that element and every location after it moves down four
 *              lines.
 *
 *              `u8g2gl_progress_bar.xml`'s `frame` prop is another: two
 *              `<prop>` lines are inserted after `fill_style`'s, and every
 *              location after them moves down two lines.
 *
 *              `valign` becoming a style property is two more. In
 *              `u8g2gl_obj.xml` one `<prop>` line is inserted after `align`'s,
 *              by the same rule as `overflow`'s, and every location after it
 *              moves down one line. In `u8g2gl_label.xml` a sentence is
 *              appended to `valign`'s `help` value on its own line, so that
 *              value changes and the element's end column moves right by the
 *              sentence's length; nothing else moves.
 *
 *              `u8g2gl_label.xml`'s `long_mode` help, rewritten for the new
 *              `dots` within the same four lines, is one more: that `help`
 *              value changes and the element's end column moves right by the
 *              34 characters its last line grew (63 to 97); nothing else moves.
 *
 *              D-1 WO2a's help rewording is one more, across fifteen of the
 *              framework manifests: each edit replaces one single-line `help`
 *              value and no line is added or removed, so in the record that
 *              value changes, and every location after it on the same line
 *              (in practice the element's end column, where it closes on that
 *              line) moves by the difference in the value's length; nothing
 *              else moves. The entries were rewritten from the text diff of
 *              each file, not from the CST.
 *
 *              D-1 WO2b's manifest edits add and remove elements (`<event>`
 *              declarations, `help` on `<bind>`, `bind_text` leaving
 *              `u8g2gl_obj.xml`), which a per-line shift cannot express. Those
 *              thirteen entries were rewritten by a minimal scanner written for
 *              the purpose and not kept in the tree, which first had to reproduce every framework manifest's committed
 *              record exactly from its committed text; it is neither the CST
 *              nor the tokeniser, so the record stays independent of both.
 *
 *              `u8g2gl_label.xml`'s `<variant>` is one more: the three scroll
 *              props' `help` values change, `initial_delay_ms`'s onto one more
 *              line, so every location after it moves down a line; and a
 *              comment and a two-line `<variant>` are inserted before
 *              `</api>`, their locations worked out from their text.
 *
 *              `u8g2gl_clock.xml`'s help for `time` and `bind_time`, saying to
 *              pass local time, is one more: two single-line `help` values
 *              change, and each element's end column moves right by the
 *              characters its value gained; nothing else moves.
 *              `u8g2gl_obj.xml`'s help for `padding` and `valign`, saying which
 *              elements use them, is another: two single-line `help` values
 *              change, and each element's end column moves in the same way.
 *              Two more say what `invert` does, in `u8g2gl_obj.xml`, a
 *              single-line value again, and how the two scrolling modes differ,
 *              in `u8g2gl_label.xml`: `long_mode`'s `help` changes and is
 *              three lines longer, so its element ends at a new column and
 *              every location after it moves down three lines.
 *
 *              V-1 WO2b's edits, which move `setup` and `rotation` onto
 *              `<display>`, give each word one spelling and put bounds on
 *              manifest props, add and remove elements and lines, so the
 *              edited entries were rewritten as D-1 WO2b's were: by a minimal
 *              scanner, not kept in the tree, that first reproduced every
 *              unedited well-formed file's committed record exactly.
 *
 *              `u8g2gl_progress_bar.xml`'s range adds two props, two
 *              `<variant>`s and a `<range>`, so its entry was rewritten the same
 *              way, by a scanner that first reproduced its committed record. So
 *              were `u8g2gl_label.xml`'s and `u8g2gl_glyph.xml`'s for `rotation`
 *              and `scale`, with their `<variant>`s, and `u8g2gl_label.xml`'s
 *              again for `wrap`, its two props and its `<variant>`.
 *
 *              Schema 1.1's `draw_color` is one more: one single-line `<prop>`
 *              is inserted after the last `<prop>` of eight of the shape
 *              manifests, by the same rule as `overflow`'s, and every location
 *              after it moves down one line. `u8g2gl_button.xml`'s `shadow` is
 *              the same, with a comment and a one-line `<variant>` inserted
 *              before `</api>`, their locations worked out from their text.
 *
 * Exports:
 *   Golden shapes:
 *   - FrozenDiagnostic:       One diagnostic as recorded
 *   - FrozenInlineDiagnostics: An inline input and its recorded diagnostics
 *   - FrozenDifference:       An input the CST deliberately parses differently
 *   - DiagnosticsCorrection:  What the CST reports where the record was wrong, and why
 *   - TreeCorrection:         The same for a tree
 *   - DiagnosticsGolden:      The shape of tokeniser-diagnostics.json
 *   - FrozenElement:          One element as recorded
 *   - TreesGolden:            The shape of tokeniser-trees.json
 *
 *   Reading and writing:
 *   - loadDiagnosticsGolden(), loadTreesGolden():  Read the committed goldens
 *   - freezeDiagnostics():    A diagnostic list in the recorded shape
 *   - freezeTree():           A RawXmlDocument's root in the recorded shape
 *   - sha256():               The hash each repository entry is keyed by
 *   - expectedDiagnostics(), expectedRoot():  An entry's correction, else its record
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RawXmlDocument, RawXmlElement } from '../../src/core/parser/raw-xml.js';
import type { Diagnostic } from '../../src/core/schema/diagnostic.js';
import type { SourceLocation } from '../../src/core/schema/source-location.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/** One diagnostic as the recorded tokeniser reported it. */
export interface FrozenDiagnostic {
  readonly code: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

/** Where a recorded entry was wrong: what the CST reports instead, and why. */
export interface DiagnosticsCorrection {
  readonly reason: string;
  readonly diagnostics: readonly FrozenDiagnostic[];
}

/** Where a recorded tree was wrong: the tree now produced (absent: no root), and why. */
export interface TreeCorrection {
  readonly reason: string;
  readonly root?: FrozenElement;
}

/** An inline input and what the recorded tokeniser reported for it. */
export interface FrozenInlineDiagnostics {
  /** Which corpus it came from: `existing` test cases or `branch` (one per recovery branch). */
  readonly group: 'existing' | 'branch';
  readonly name: string;
  readonly file: string;
  readonly text: string;
  readonly diagnostics: readonly FrozenDiagnostic[];
  readonly corrected?: DiagnosticsCorrection;
}

/**
 * An input the CST parses differently on purpose. `diagnostics` is what the
 * recorded tokeniser reported; `threw` is set instead when it threw.
 */
export interface FrozenDifference {
  readonly name: string;
  readonly file: string;
  readonly text: string;
  readonly diagnostics?: readonly FrozenDiagnostic[];
  readonly threw?: string;
}

/** The shape of tokeniser-diagnostics.json. */
export interface DiagnosticsGolden {
  readonly repositoryFiles: ReadonlyArray<{
    readonly file: string;
    readonly sha256: string;
    readonly diagnostics: readonly FrozenDiagnostic[];
    readonly corrected?: DiagnosticsCorrection;
  }>;
  readonly inlineCases: readonly FrozenInlineDiagnostics[];
  readonly intentionalDifferences: readonly FrozenDifference[];
}

/**
 * One element as recorded. Locations are `line:column`; the file name is
 * checked when freezing rather than repeated in every entry.
 */
export interface FrozenElement {
  readonly name: string;
  readonly loc: string;
  readonly endLoc?: string;
  /** `[name, value, valueLoc, nameLoc]` per attribute, in source order. */
  readonly attributes: ReadonlyArray<readonly [string, string, string, string]>;
  readonly textContent?: string;
  readonly comments: readonly string[];
  readonly children: readonly FrozenElement[];
}

/** The shape of tokeniser-trees.json. `root` is absent when there was none. */
export interface TreesGolden {
  readonly repositoryFiles: ReadonlyArray<{
    readonly file: string;
    readonly sha256: string;
    readonly root?: FrozenElement;
  }>;
  readonly inlineCases: ReadonlyArray<{
    readonly name: string;
    readonly file: string;
    readonly text: string;
    readonly root?: FrozenElement;
    readonly corrected?: TreeCorrection;
  }>;
}

/** SHA-256 of `text` as UTF-8, hex. */
export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Code, line, column and message of each diagnostic, in order. */
export function freezeDiagnostics(diagnostics: readonly Diagnostic[]): FrozenDiagnostic[] {
  return diagnostics.map(({ code, line, column, message }) => ({ code, line, column, message }));
}

// at
// A location as `line:column`, refusing one in some other file: every location
// in a tree must name the file it was parsed as.
function at(loc: SourceLocation, file: string): string {
  if (loc.file !== file) {
    throw new Error(`location names '${loc.file}', expected '${file}'`);
  }
  return `${loc.line}:${loc.column}`;
}

function freezeElement(element: RawXmlElement, file: string): FrozenElement {
  return {
    name: element.name,
    loc: at(element.loc, file),
    ...(element.endLoc ? { endLoc: at(element.endLoc, file) } : {}),
    attributes: element.attributes.map(
      (a) => [a.name, a.value, at(a.loc, file), at(a.nameLoc, file)] as const,
    ),
    ...(element.textContent !== undefined ? { textContent: element.textContent } : {}),
    comments: element.comments,
    children: element.children.map((child) => freezeElement(child, file)),
  };
}

/** The document's root in the recorded shape, or undefined when it has none. */
export function freezeTree(doc: RawXmlDocument, file: string): FrozenElement | undefined {
  return doc.root ? freezeElement(doc.root, file) : undefined;
}

/** The diagnostics an entry expects: its correction's, else the record's. */
export function expectedDiagnostics(entry: {
  readonly diagnostics: readonly FrozenDiagnostic[];
  readonly corrected?: DiagnosticsCorrection;
}): readonly FrozenDiagnostic[] {
  return entry.corrected?.diagnostics ?? entry.diagnostics;
}

/** The tree an entry expects: its correction's, else the record's. */
export function expectedRoot(entry: {
  readonly root?: FrozenElement;
  readonly corrected?: TreeCorrection;
}): FrozenElement | undefined {
  return entry.corrected !== undefined ? entry.corrected.root : entry.root;
}

/** Read the committed tokeniser-diagnostics.json. */
export function loadDiagnosticsGolden(): DiagnosticsGolden {
  return JSON.parse(readFileSync(join(HERE, 'tokeniser-diagnostics.json'), 'utf8')) as DiagnosticsGolden;
}

/** Read the committed tokeniser-trees.json. */
export function loadTreesGolden(): TreesGolden {
  return JSON.parse(readFileSync(join(HERE, 'tokeniser-trees.json'), 'utf8')) as TreesGolden;
}
