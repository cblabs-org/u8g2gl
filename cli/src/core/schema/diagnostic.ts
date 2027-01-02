/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/diagnostic.ts
 * Purpose: Defines structured diagnostic representations for errors, warnings,
 *          and hints emitted by XML parsing, schema validation, and codegen.
 *          Per §1.2 and §15, diagnostic quality is a primary product surface;
 *          diagnostics carry stable machine codes and structured suggestions.
 * Description: Implements the diagnostic contract specified in design_spec §15
 *              and [D-16]. Defines diagnostic severity levels, standard diagnostic
 *              codes, and the immutable Diagnostic interface.
 *
 * Exports:
 * - Severity: Diagnostic severity level ('error' | 'warning' | 'info')
 * - Diagnostic: Structured diagnostic carrying code, location, message, and suggestions
 * - DIAGNOSTIC_CODES: Constant dictionary of stable U8G2GL diagnostic code identifiers
 * - DiagnosticCode: Union type of all valid diagnostic code string values
 */

/**
 * Diagnostic severity level.
 * Errors abort code generation; warnings highlight potential defects or budget limits;
 * info entries convey informational migration or optimisation notices.
 */
export type Severity = 'error' | 'warning' | 'info';

/**
 * Stable diagnostic identifiers emitted by parser, validator, and generator.
 * Per §15.3 and [D-16], diagnostic codes are a stable programmatic API. Consumers
 * (IDEs, agent skills, CI) branch on `code` rather than parsing human prose.
 */
export const DIAGNOSTIC_CODES = {
  UNKNOWN_FONT: 'U8G2GL_UNKNOWN_FONT',
  UNKNOWN_IMAGE: 'U8G2GL_UNKNOWN_IMAGE',
  UNKNOWN_SUBJECT: 'U8G2GL_UNKNOWN_SUBJECT',
  UNKNOWN_STYLE: 'U8G2GL_UNKNOWN_STYLE',
  UNKNOWN_COMPONENT: 'U8G2GL_UNKNOWN_COMPONENT',
  UNKNOWN_WIDGET: 'U8G2GL_UNKNOWN_WIDGET',
  UNKNOWN_DISPLAY: 'U8G2GL_UNKNOWN_DISPLAY',
  PAGE_MODE_DISPLAY: 'U8G2GL_PAGE_MODE_DISPLAY',
  UNKNOWN_ATTRIBUTE: 'U8G2GL_UNKNOWN_ATTRIBUTE',
  MISSING_REQUIRED: 'U8G2GL_MISSING_REQUIRED',
  /**
   * An element carries no `name` attribute ([U-1]).
   *
   * **This code is deliberately emitted at two severities, and which one you get
   * is a deterministic function of the `MissingNamePolicy` the caller passed to
   * the parser — never a judgement made inside it.** Under `'error'` (the
   * default, and the CLI's build journey) it is an `error` and no name is
   * synthesised. Under `'generate'` (the designer, and `validate --fix-names`)
   * it is a `warning` and the synthesised name is carried in `suggestions`.
   *
   * One code rather than two because it is one condition; the severity says what
   * was *done about it*, which the caller already chose. A consumer branching on
   * `code` therefore always knows in advance which severity it will see. This is
   * intentional, not an accident of two code paths sharing a constant.
   */
  MISSING_NAME: 'U8G2GL_MISSING_NAME',
  TYPE_MISMATCH: 'U8G2GL_TYPE_MISMATCH',
  OVERCONSTRAINED: 'U8G2GL_OVERCONSTRAINED',
  OUT_OF_BOUNDS: 'U8G2GL_OUT_OF_BOUNDS',
  /**
   * A warning: a screen's top-level element whose box, or what it draws,
   * runs past the display's far edge, right or bottom ([D-20]).
   * It keeps its declared size, so its children, paging and centring use that
   * size, and the runtime clips its drawing at the panel. Starting before the
   * display's origin, a negative size, and running past a parent container
   * stay `OUT_OF_BOUNDS` errors.
   */
  OFF_PANEL: 'U8G2GL_OFF_PANEL',
  NAME_COLLISION: 'U8G2GL_NAME_COLLISION',
  INVALID_NAME: 'U8G2GL_INVALID_NAME',
  UNKNOWN_SCHEMA_VERSION: 'U8G2GL_UNKNOWN_SCHEMA_VERSION',
  /**
   * A project declares a schema version this CLI once supported but no
   * longer does: `0.3` to `0.7`, superseded by `1.0` (design_spec §15.4).
   *
   * Deliberately a distinct code from `UNKNOWN_SCHEMA_VERSION`: an unknown
   * version (never issued) gets a generic "expected X" message, but a known
   * superseded version gets the specific migration table, because the CLI
   * can name exactly what changed. Collapsing the two into one code would
   * let a consumer branch on "bad version" without ever learning there was
   * a migration to make — the failure this diagnostic exists to prevent.
   */
  DEPRECATED_SCHEMA_VERSION: 'U8G2GL_DEPRECATED_SCHEMA_VERSION',
  DUPLICATE_NAME: 'U8G2GL_DUPLICATE_NAME',
  /**
   * A string subject's initial `value` is longer than its declared `max_len`
   * (§8.2, PR-04 WO11b): the buffer holds `max_len` bytes before its
   * terminator, and the runtime would silently cut the value short. Counted in
   * UTF-8 bytes, which is what the buffer stores.
   */
  STRING_TOO_LONG: 'U8G2GL_STRING_TOO_LONG',
  INVALID_ENUM_VALUE: 'U8G2GL_INVALID_ENUM_VALUE',
  FORMAT_MISMATCH: 'U8G2GL_FORMAT_MISMATCH',
  MALFORMED_XML: 'U8G2GL_MALFORMED_XML',
  /**
   * A section a file holds once is written again: `<consts>`, `<subjects>`,
   * `<styles>`, `<fonts>` or `<images>` in `globals.xml`, `<display>` or
   * `<output>` in `u8g2gl.xml`, `<styles>`, `<view>` or `<focus_ring>` in a
   * screen, `<api>`, `<view>` or `<focus_ring>` in a widget manifest. An
   * error at each one after the first, saying where the first is. The parsed
   * model holds what they all say, so nothing that refers to either is
   * reported as unknown.
   */
  DUPLICATE_SECTION: 'U8G2GL_DUPLICATE_SECTION',
  MISSING_FILE: 'U8G2GL_MISSING_FILE',
  /**
   * An `.xml` file in the project directory was not read as part of the project,
   * because discovery only takes `screens/screen_*.xml` (design_spec §19): a
   * misnamed screen file, an `.xml` file at the project root other than
   * `u8g2gl.xml` and `globals.xml`, or a subdirectory of `screens/`, which is
   * not searched. A **warning** in both `validate` and `generate`, so a notes
   * file kept beside the screens does not block a build, but a screen that
   * silently never reaches the output cannot go unnoticed. Located at line 1,
   * column 1 of the skipped file (or directory); `suggestions` carries the
   * project-relative path it would be read under.
   */
  SCREEN_FILE_SKIPPED: 'U8G2GL_SCREEN_FILE_SKIPPED',
  /**
   * `<output dir>` names a directory that is not inside the project (PR-04
   * WO5b carry, closed in WO12). §13.10 is absolute about the boundary:
   * generation writes only to the configured output directory and never to
   * "anything under `modules/` or the app's own sources" ([D-11]).
   *
   * `dir="../src"` used to validate, and the writer's own guard is relative to
   * whatever directory it is handed — so the escape was caught by nothing until
   * a `generate` run had already been pointed at the application's sources,
   * where the writer deletes any file carrying the GENERATED marker. A
   * deliberately distinct code, because the remedy is specific and mechanical:
   * name a directory inside the project.
   */
  OUTPUT_DIR_OUTSIDE_PROJECT: 'U8G2GL_OUTPUT_DIR_OUTSIDE_PROJECT',
  CIRCULAR_REFERENCE: 'U8G2GL_CIRCULAR_REFERENCE',
  /**
   * A screen's element tree exceeds the structural object ceiling ([A-3],
   * [D-21]). `parent_index_` is a `uint8_t` and `U8G2GL_NO_PARENT` consumes
   * one value, so a screen can hold at most 254 objects — this is a property
   * of the object model, not a tunable capacity like the ones in
   * `u8g2gl_config.h`. See `docs/decisions/d21-generated-capacities.md`.
   */
  TOO_MANY_OBJECTS: 'U8G2GL_TOO_MANY_OBJECTS',
  /**
   * A project manifest declares a tag a framework manifest already declares
   * ([D-17], [D-18]). Framework manifests ship with the CLI, so a project copy
   * can only go stale — the diagnostic names both files and tells the author
   * to delete the copy. Deliberately a hard error, not "project wins": an
   * override that silently diverges from the runtime class it describes is the
   * defect this code exists to prevent.
   */
  SHADOWED_FRAMEWORK_MANIFEST: 'U8G2GL_SHADOWED_FRAMEWORK_MANIFEST',
  /**
   * A drawing element's manifest — every prop `draw=`, none `setter=` —
   * declares `extends` ([D-18], §6.2). A drawing element compiles to a free
   * `u8g2gl_draw_*` call and has no class, and `extends` names real C++
   * inheritance (§6.5), so there is nothing for it to inherit from.
   */
  DRAWING_ELEMENT_EXTENDS: 'U8G2GL_DRAWING_ELEMENT_EXTENDS',
  /**
   * A manifest's `extends` names a drawing element ([D-18], §6.2, §6.5). The
   * converse of `DRAWING_ELEMENT_EXTENDS`: that code is a drawing element
   * declaring `extends`; this one is a class (or composite) extending one.
   * A drawing element is served by free functions and has no class, so the
   * generated code would call methods on a type with no such members.
   */
  EXTENDS_DRAWING_ELEMENT: 'U8G2GL_EXTENDS_DRAWING_ELEMENT',
  /**
   * A manifest declares both `setter=` props and `draw=` props ([D-18],
   * §13.1). An element has one emission target: methods on its class, or a
   * free draw function with no class. The message names one prop of each kind.
   * Distinct from `OVERCONSTRAINED`, which is one prop declaring both.
   */
  MIXED_EMISSION_TARGETS: 'U8G2GL_MIXED_EMISSION_TARGETS',
  /**
   * A manifest's `<bind>` re-declares a setter already bound in its `extends`
   * chain under a different name (§13.1). For one of [D-20]'s four geometry
   * bindings (`bind_x`, `bind_y`, `bind_width`, `bind_height`) the alias is
   * fatal: origin, clamping and the bound-container rule are keyed by the
   * binding's **name** (§8.4), so the call would not compile. For any other
   * setter the editor's property panel ([UD-5]) and diagnostics would show a name
   * the runtime does not use. A drawing manifest's `<bind>` on one of its own
   * geometry props is refused for the same [D-20] reason. The message names the
   * binding to write instead.
   */
  BINDING_ALIAS: 'U8G2GL_BINDING_ALIAS',
  /**
   * A `<bind prop="…">` in a manifest that is not a layout + C++ widget
   * (§6.5, §13.1). Only a hybrid has a generated base to write the bind method
   * into; a plain class writes `setter=` naming a bind method it declares, and
   * a drawing element's `setter=` names one of its own props (Q-9). Located at
   * `prop=`; the message says what to write instead.
   */
  INAPPLICABLE_BIND_PROP: 'U8G2GL_INAPPLICABLE_BIND_PROP',
  /**
   * A `<bind_flag_if_*>` directive names a flag the element cannot carry — today
   * `flag="disabled"` on a drawing element (§8.4, [D-18]). The flag set is fixed
   * at `hidden` and `disabled`; `hidden` applies to every element, but a drawing
   * element has no object, so there is nothing to disable.
   */
  INAPPLICABLE_FLAG: 'U8G2GL_INAPPLICABLE_FLAG',
  /**
   * A container whose own `x`, `y`, `width` or `height` is bound has an
   * anchor-positioned child (`right`, `bottom`, `hcenter`, `vcenter`) —
   * [D-20], §8.4. Anchors resolve at build time; re-resolving them whenever
   * the binding changed would be reflow, which U8G2GL does not have.
   */
  BOUND_GEOMETRY_ANCHORED_CHILD: 'U8G2GL_BOUND_GEOMETRY_ANCHORED_CHILD',
  /**
   * **Retired: reserved, and never emitted** (§21 Q-16, lifted at F-1, CLI
   * 0.41.0). It refused a container whose own **position** is bound
   * (`bind_x` / `bind_y`) having children — the Chief Architect's ruling 1c of
   * 2026-09-19 (PR-04 WO11b), from when children's positions were fixed at
   * build time. Since runtime 0.25.0 a move carries a container's descendants
   * (§7.1), so the children follow the binding and the rule is gone.
   *
   * The key and string stay because codes are public and stable (§15.3,
   * [D-16]) and are never repurposed: a consumer that names this one still
   * compiles, and nothing can reuse the string for a different meaning.
   * `BOUND_GEOMETRY_ANCHORED_CHILD` still covers a bound *size* with an
   * anchored child.
   */
  BOUND_POSITION_HAS_CHILDREN: 'U8G2GL_BOUND_POSITION_HAS_CHILDREN',
  /**
   * The document uses a construct the schema accepts but the generator does not
   * build yet — a composite with its own C++ class, and a `<focus_ring>` in a
   * composite's own template (each a later PR; a screen's ring and every event
   * build, §12). The message says it is deferred.
   *
   * **Emitted at two severities, chosen by the caller's `RefusalPolicy`,
   * never inside the check** — the same journey split as `MISSING_NAME` ([U-1]).
   * `validate` (and the designer) report a `warning`, so the document is not shown
   * as broken while it is being authored; `generate` reports an `error` and writes
   * nothing, so a build never silently drops what it cannot emit. Code and location
   * are identical under both, so a consumer can match one against the other.
   */
  NOT_YET_SUPPORTED: 'U8G2GL_NOT_YET_SUPPORTED',
  /**
   * `generate --target <name>` names a target the project does not declare.
   * Suggestions carry the declared target names closest to the one given.
   */
  UNKNOWN_TARGET: 'U8G2GL_UNKNOWN_TARGET',
  /**
   * A `<target>` names no display yet: it has no `<display setup>` (§5.1). A new project starts this way, so the display can be
   * chosen in the designer's display picker rather than typed from memory.
   *
   * **Emitted at two severities**, as `NOT_YET_SUPPORTED` is: `validate` (and
   * the designer) report a `warning` for every such target, because the
   * project is not broken, only unfinished; `generate` reports an `error` for
   * the one target it builds, and writes nothing, because there is no display
   * to build for. Code and location — the `<target>` tag — are identical under
   * both. Geometry is not checked against a target with no display.
   */
  TARGET_NO_DISPLAY: 'U8G2GL_TARGET_NO_DISPLAY',
  /**
   * A coordinate expression names `#<constant>` that neither `globals.xml`
   * `<consts>` nor the built-ins (`#screen_width`, `#screen_height`,
   * `#parent_width`, `#parent_height`) declare (§7.2). Suggestions carry the
   * closest known names, spelled with their `#`.
   */
  UNKNOWN_CONSTANT: 'U8G2GL_UNKNOWN_CONSTANT',
  /**
   * A coordinate expression uses a constant whose value is not an integer — a
   * `<string>` constant, or an `<int>` whose `value` is not an integer literal.
   * Coordinate arithmetic is integer-only (§7.2, §13.9). An `<int>` whose value
   * is not an integer literal is also reported at its declaration (§7.2,
   * "validated where they're declared"), whether or not anything uses it.
   */
  NON_INTEGER_CONSTANT: 'U8G2GL_NON_INTEGER_CONSTANT',
  /** A coordinate expression divides by an operand that evaluates to zero (§7.2). */
  DIVISION_BY_ZERO: 'U8G2GL_DIVISION_BY_ZERO',
  /**
   * A coordinate attribute is not a well-formed integer expression: an unknown
   * character, a missing operand, or unbalanced parentheses (§7.2).
   */
  MALFORMED_EXPRESSION: 'U8G2GL_MALFORMED_EXPRESSION',
  /**
   * A coordinate expression's value leaves the `int32_t` range §13.2 emits
   * integers as. Checked after every operation, so no value ever exceeds what
   * JavaScript numbers hold exactly and no rounded result can reach output (§13.9).
   */
  INTEGER_OVERFLOW: 'U8G2GL_INTEGER_OVERFLOW',
  /**
   * A `$name` inside a composite's `<view>` names no prop the composite declares
   * in its `<api>` (§8.3, §13.6 step 2), so composite expansion has nothing to
   * substitute. Located at the reference in the template and reported once,
   * however many instances there are. Suggestions carry the closest declared
   * props, spelled with their `$`.
   */
  UNKNOWN_PROP: 'U8G2GL_UNKNOWN_PROP',
  /**
   * `right`, `bottom`, `hcenter` or `vcenter` on an element that is not
   * rectangular — whose effective manifest does not declare all of `x`, `y`,
   * `width` and `height` (§7.2). A line, pixel, circle or ellipse has no box for
   * an anchor to measure. The message names the element and the anchor.
   */
  INAPPLICABLE_ANCHOR: 'U8G2GL_INAPPLICABLE_ANCHOR',
  /**
   * A value that must be a literal integer by emission never resolves to one
   * (§7.2, §13.2). Two families share it, because they are one fact — the value
   * has no literal and the build would have to guess one:
   *
   * - **Geometry**: an element whose manifest declares geometry does not end up
   *   fully positioned after composite expansion — its `x` or `y` is
   *   under-determined (`width` with neither `x` nor `right`), or a coordinate it
   *   writes never resolves: a `$prop` outside a composite, a `#parent_*` whose
   *   container has no size, an anchor measured against a container with no size.
   * - **Any other `int` property** (PR-04 WO9): `scroll_px_per_sec="#speed"` with
   *   no such value for the target.
   *
   * Never a silent zero or absence.
   *
   * **Renamed in PR-04 WO11b (WO9 finding 7), key only.** The constant was
   * `UNRESOLVED_GEOMETRY`, narrower than its use since WO9. The **code string is
   * unchanged** — `U8G2GL_UNRESOLVED_GEOMETRY` — because codes are the public,
   * stable API §15.3 and [D-16] promise consumers (`--json`, the designer, agent
   * skills); renaming it would break every consumer branching on it for no
   * change in meaning to them.
   */
  UNRESOLVED_VALUE: 'U8G2GL_UNRESOLVED_GEOMETRY',
  /**
   * A resolved coordinate — `x`, `y`, `width` or `height` — lies outside
   * `int16_t`, the type `u8g2gl_obj` stores coordinates in (§13.2). Separate
   * from, and checked before, `OUT_OF_BOUNDS`: this asks whether the value is
   * representable at all, not whether it fits its container.
   */
  COORDINATE_OUT_OF_RANGE: 'U8G2GL_COORDINATE_OUT_OF_RANGE',
  /**
   * A `$name` that nothing can substitute, and that would therefore reach
   * output literally (§8.3, §13.6). Two conditions share this code, because
   * they are one fact — the reference has no value and never will:
   *
   * - Inside a composite's `<view>`, a `$name` in longer text that expansion
   *   cannot substitute: a non-`int` prop spliced into text (`text="Hi $who"`),
   *   or an `int` prop given no value. Interim rule (PR-04 WO7b) until the
   *   Chief Architect rules on interpolation.
   * - **Outside any composite** — written directly in a screen — a `$name` in a
   *   font, image, style or enum attribute, or in `hidden` / `hcenter` /
   *   `vcenter`. A `$prop` is a template parameter, and a screen has no
   *   template and so no props to bind, so the reference can only be a mistake.
   *   Before PR-04 WO8a every pass skipped such a value as "not yet knowable"
   *   and it validated silently; only geometry caught it, as
   *   `UNRESOLVED_VALUE`, which still reports the geometry attributes.
   */
  UNSUBSTITUTED_PROP: 'U8G2GL_UNSUBSTITUTED_PROP',
  /**
   * Something requires a C++ object of an element that has no class to
   * instantiate — a `draw=`-only drawing element ([D-18], §13.5).
   *
   * §13.5's rule gives an element an object when something must hold a
   * reference to it or it must remember something between frames: a
   * `<focus_ring>` naming it, an event on it, nested children it contains, or a
   * parent composite's typed pointer to it. A drawing element compiles to a
   * free `u8g2gl_draw_*` call and has no class, so there is nothing to
   * reference, nothing to focus and nothing to nest inside.
   *
   * Deliberately not `INAPPLICABLE_FLAG`'s shape: that names one attribute the
   * element cannot carry, while this names a *structural* requirement the
   * element cannot meet, and the message says which condition created it.
   * A binding is **not** one of those conditions — a drawing element compiles
   * its binding into the draw call (§13.5) and needs no object for it.
   */
  DRAWING_ELEMENT_NEEDS_OBJECT: 'U8G2GL_DRAWING_ELEMENT_NEEDS_OBJECT',
  /**
   * A `<bdf>` font's `range` attribute is not a well-formed codepoint list: an item that is not a decimal or `0x`-prefixed hex number or an
   * inclusive `lo-hi` pair, an empty item, `lo > hi`, or a number outside what
   * bdfconv's own map parser accepts (0–0xFFFF — bdfconv encodes a glyph's codepoint
   * into a `uint16_t`, `bdf_font.h`'s `tga_draw_glyph`). The message names the
   * offending item; the same grammar module backs both `validate` and `compileBdf`
   * (one module, so they cannot disagree).
   */
  MALFORMED_BDF_RANGE: 'U8G2GL_MALFORMED_BDF_RANGE',
  /**
   * `bdfconv` could not compile a `<bdf>` font's source:
   * a malformed BDF, a `range` that selects no glyphs from a font that has
   * some, or bdfconv itself exiting non-zero. The message carries
   * `compileBdf()`'s own human-readable reason, and bdfconv's stderr lines
   * when there were any. Distinct from `MALFORMED_BDF_RANGE`, which the
   * validator reports for a `range` that is not well-formed grammar in the
   * first place — this code is for a well-formed range (or an absent one)
   * that still could not be compiled.
   */
  BDF_COMPILE_FAILED: 'U8G2GL_BDF_COMPILE_FAILED',
  /**
   * `generate` has no compiled entry for a `<bdf>` font it is about to emit.
   * Emission never compiles fonts itself —
   * `compileProjectAssets()` must run first and hand its result to
   * `generate()` as `GenerateInput.compiledAssets` — so a missing entry with
   * no accompanying `BDF_COMPILE_FAILED` or `MISSING_FILE` diagnostic for the
   * same font means the host forgot to call it (or dropped a font it
   * returned). Either way this is a programming error, not the author's, and
   * `generate` refuses loudly with this diagnostic rather than emit a font
   * with no data, or crash.
   */
  MISSING_COMPILED_FONT: 'U8G2GL_MISSING_COMPILED_FONT',
  /**
   * A `<convert>` image's PNG could not be turned into an XBM: the
   * file is not a PNG, is corrupt or truncated, holds an unknown critical
   * chunk, is Adam7 interlaced, or its size is not the size the declaration
   * gives. The message says which, and names the declaration and the file.
   */
  IMAGE_CONVERT_FAILED: 'U8G2GL_IMAGE_CONVERT_FAILED',
  /**
   * `generate` has no image for an `<xbm>` or `<convert>` it is about to emit
   * — the image counterpart of `MISSING_COMPILED_FONT`. Emission
   * never reads or converts an asset itself: `compileProjectAssets()` must run
   * first and hand its result to `generate()` as
   * `GenerateInput.compiledAssets`. A missing image with no accompanying
   * `MISSING_FILE`, `TYPE_MISMATCH` or `IMAGE_CONVERT_FAILED` for the same
   * declaration means the host forgot to call it; a programming error, not
   * the author's.
   */
  MISSING_COMPILED_IMAGE: 'U8G2GL_MISSING_COMPILED_IMAGE',
  /**
   * An `<api>`'s palette metadata (schema 0.5) breaks its rule: `label`,
   * `category` or `description` is empty once trimmed, longer than its limit
   * (`PALETTE_METADATA_LIMITS` in validate-schema.ts), or runs over more than
   * one line. An empty
   * value is refused rather than ignored because an author who writes the
   * attribute means something by it. Located at the value; the message names
   * the attribute, the rule and the length.
   */
  INVALID_PALETTE_METADATA: 'U8G2GL_INVALID_PALETTE_METADATA',
  /**
   * An `<api icon>` (schema 0.6) is not an icon the Palette can draw: empty
   * once trimmed, not lowercase kebab-case, longer than 48 characters, or a
   * name the vendored Lucide set (`data/icons.json`) has neither as a name
   * nor as an alias. Located at the value. An unknown name carries the one
   * close match as its suggestion when there is exactly one, so `--json`
   * consumers can apply it; with several, none is guessed.
   */
  INVALID_ICON: 'U8G2GL_INVALID_ICON',
  /**
   * An attribute that a later schema version added than the one the project
   * declares (§15.4), such as a box's `draw_color`, from 1.1, in a project that
   * says 1.0. The message names the line of `u8g2gl.xml` to change.
   */
  NEWER_SCHEMA_REQUIRED: 'U8G2GL_NEWER_SCHEMA_REQUIRED',
  /**
   * A pin attribute (`cs`, `dc`, `reset`, `address`) on `<display>`, `<target>`
   * or `<bus>`, or a `<bus>` element itself, in `u8g2gl.xml`. Removed in schema
   * 0.7 and refused at every schema version, because a pin never had any
   * effect: the firmware's board owns the wiring and U8G2GL describes the panel
   * ([D-22]). One diagnostic per occurrence, at the attribute's name or the
   * element's tag, the message saying where the value belongs and naming
   * `u8g2gl display <setup> --snippet`. Never the generic unknown-attribute
   * message: the author is owed the reason and the replacement.
   */
  REMOVED_ATTRIBUTE: 'U8G2GL_REMOVED_ATTRIBUTE',
  /**
   * A widget manifest's `<data>` block (schema 0.7) breaks one of its rules:
   * it sits on a manifest with no C++ class of its own (a drawing element or a
   * layout-only widget; a C++-only or layout + C++ widget has one); its `access` is not a C++ identifier; a `capacity`, `repeat` or
   * `max_len` is neither a non-negative integer nor the name of an int `<prop>`
   * the widget declares; a field's type is one no row can carry (`font`,
   * `image`, `subject`, `style`, `color`); or a field has a bound its type does
   * not take (`repeat` is a string field's only), a non-integer `min`/`max`,
   * `min` above `max`, or is an enum with no values. The same code for an
   * `<element>` with no class (held to the same test as a `<data>`), a
   * non-identifier `access`, or an `<arg>` whose type no literal can be or an
   * enum with no values, and for an `<event>` on a manifest with no class
   * (D-1 WO2b), and for a `<buffer>` (§9.7) on a manifest with no class, with
   * a name that is not a C++ identifier, or with a `bytes` factor that is
   * empty, unknown, or names a prop that is not int. Located at the attribute
   * at fault. An unknown field or arg type is `U8G2GL_INVALID_ENUM_VALUE`, and
   * a repeated name `U8G2GL_DUPLICATE_NAME`, as for a `<prop>`.
   */
  INVALID_DATA_DECLARATION: 'U8G2GL_INVALID_DATA_DECLARATION',
  /**
   * A widget's own C++ (a `.cpp`, `.cc`, `.h` or `.hpp` in its directory)
   * names a generated font or image symbol: `ui_font_<name>`,
   * `ui_fontdata_<name>` or `ui_image_<name>`. A widget gets a font or image
   * by exactly one of two routes: a `type="font"` or `type="image"` prop,
   * which U8G2GL declares, generates and (in the designer) injects; or a U8G2
   * font or bitmap the widget owns and compiles itself. A generated symbol is
   * neither — it exists only in one project's firmware build, so the widget
   * would link on the device and fail in the designer, which compiles no
   * project font or image. An error, located at the symbol; comments and
   * string literals are not read, and application code is never scanned.
   * Reported by `validate`, `generate` and the designer's editor build alike.
   */
  WIDGET_ASSET_SYMBOL: 'U8G2GL_WIDGET_ASSET_SYMBOL',
  /**
   * A layout + C++ widget's class header (`<name>.hpp`, beside its manifest)
   * does not include its generated base `<name>_view.hpp` by a path that
   * resolves from the header's own folder (A-1 WO3). Generated code and the
   * class include each other by relative paths, because the Arduino IDE has no
   * per-sketch `-I`, and no build passes one. An error, located at the
   * include line found (line 1 when there is none); the message names the line
   * found and the exact line to write, which is also the one suggestion.
   * Reported by `validate`, `generate` and the designer's editor build alike.
   */
  VIEW_BASE_INCLUDE: 'U8G2GL_VIEW_BASE_INCLUDE',
  /**
   * Static text — a string prop's literal value, or the literal part of a
   * binding's format — uses a character its element's font does not hold,
   * because that font is a `<bdf>` whose `range` leaves the character out
   * (§14.1). U8G2 draws nothing for a missing glyph, silently, on the device.
   * A warning, not an error, and it changes no generated output. Located at the
   * attribute; the message names the characters. Built-in fonts are never
   * checked: their glyph sets are U8G2's and are not guessed.
   */
  GLYPH_OUTSIDE_RANGE: 'U8G2GL_GLYPH_OUTSIDE_RANGE',
  /**
   * Two identifiers the generator itself composes would be one C++ name: an
   * element handle `ui_<screen>_<element>` (§9.2), a collection facade or its
   * type, or a collection's storage, against each other or against an
   * identifier §13.4's table already holds — a screen function or
   * descriptor, a subject or its `ui_set_` setter, a font, image, style or
   * object. Composed names can meet where no author-written name does: screen
   * `a_b`'s element `c` and screen `a`'s element `b_c` are both `ui_a_b_c`.
   * An error in both journeys, located at the later source and naming both,
   * and never resolved by renaming (§13.4). `U8G2GL_NAME_COLLISION` remains
   * the code for two identifiers of §13.4's own table.
   */
  GENERATED_NAME_COLLISION: 'U8G2GL_GENERATED_NAME_COLLISION',
  /**
   * A collection's storage cannot be sized, so it cannot be generated (§9.2,
   * §18): a `<data>`'s rows are a fixed byte layout, allocated per instance as
   * capacity × row bytes, and every count must resolve to a non-negative
   * integer for that instance. Raised for a `string` field with no `max_len`
   * (located at the field in its manifest), for a `<data>` with no
   * `capacity` (at the `<data>`), and for a `capacity`, `repeat` or `max_len`
   * naming a prop this instance leaves unset with no default, or sets to
   * something that is not a non-negative integer (at the instance). The
   * message names the widget, the `<data>` and, where one is at fault, the
   * field. The same code for an instance buffer (`<buffer>`, §9.7) whose
   * `bytes` names a prop this instance leaves unset with no default (at the
   * instance). At the refusal policy, as Pass 9 reports realisation's other
   * refusals: an error in `generate`, a warning in `validate`.
   */
  UNSIZED_DATA: 'U8G2GL_UNSIZED_DATA',
  /**
   * A warning: an instance's font for a prop its manifest marks
   * `fixed_width="true"` is a U8G2 built-in whose characters, measured,
   * differ in width. The element steps each glyph by its own width, so a
   * proportional font misaligns its columns. Not raised for a `<bdf>` font,
   * which is not measured. Located
   * at the attribute, or the element when a style supplies the font.
   */
  PROPORTIONAL_FONT: 'U8G2GL_PROPORTIONAL_FONT',
  /**
   * A warning: the widest number an element with a range can show, written as
   * its format says and with its arrows, does not fit its width. Judged by the
   * font's narrowest character, so only what cannot fit is reported. Located
   * at `width`.
   */
  NUMBER_TOO_WIDE: 'U8G2GL_NUMBER_TOO_WIDE',
  /**
   * A warning: an element that draws each reading of a series in columns of its
   * own is fewer pixels wide than the series has readings, so some cover
   * others. Located at the binding.
   */
  SERIES_TOO_LONG: 'U8G2GL_SERIES_TOO_LONG',
  /**
   * The options of an element that chooses between several do not work: it has
   * both written options and rows for the sketch to fill, rows it cannot hold, more options than its
   * enum subject has values, one too long to be drawn whole, or a different
   * number of icons (errors); or it has none, fewer than the enum has values, or
   * no icons (warnings).
   */
  CHOICE_OPTIONS: 'U8G2GL_CHOICE_OPTIONS',
  /**
   * A warning: the widest option of an element that shows one at a time, with
   * the arrows beside it, does not fit its width. Judged by the font's
   * narrowest character, so only what cannot fit is reported. Located at
   * `width`.
   */
  OPTION_TOO_WIDE: 'U8G2GL_OPTION_TOO_WIDE',
  /**
   * A warning: an element that is one of several choices is bound to no
   * subject, so it cannot be on and nothing hears that it was pressed.
   */
  CHOICE_UNBOUND: 'U8G2GL_CHOICE_UNBOUND',
  /**
   * An element that draws an image over its whole box (a prop marked
   * `exact_size="true"`) is not the image's size, or binds its `width` or
   * `height`. The bitmap's bytes are read by the element's size, so any other
   * draws it garbled, or reads past its end. An error, located at the size
   * that is wrong, naming both sizes. Not raised while the image's size is
   * unknown, which its own diagnostic explains.
   */
  IMAGE_SIZE_MISMATCH: 'U8G2GL_IMAGE_SIZE_MISMATCH',
  /**
   * One `<focus_ring>` names the same element twice (§12.2). A ring is an
   * ordered list of distinct stops; a repeat would make one element two stops,
   * so focus would appear to stay put on a move. An error, located at the
   * second `<focus>`, naming the element.
   */
  DUPLICATE_FOCUS_ENTRY: 'U8G2GL_DUPLICATE_FOCUS_ENTRY',
  /**
   * A `<screen_load_event>`'s `screen` names no screen in the project (§12.3),
   * or names none at all. The generator emits the target as a pointer to its
   * descriptor, so an unknown one cannot be built. An error, located at the
   * event, naming the element and the target, with near-match suggestions.
   * Also `render --screen` naming no screen, which has no file to locate.
   */
  UNKNOWN_SCREEN: 'U8G2GL_UNKNOWN_SCREEN',
  /**
   * An `<event_cb>`'s `callback` is not a C identifier the generated `ui.hpp`
   * can declare (§12.3): empty, not `[A-Za-z_][A-Za-z0-9_]*`, a C++ keyword,
   * or inside the runtime's `u8g2gl_` namespace. An error, located at the
   * event, naming the element and the callback. A callback that is a valid
   * identifier but collides with a generated one is
   * `U8G2GL_GENERATED_NAME_COLLISION`.
   */
  INVALID_CALLBACK: 'U8G2GL_INVALID_CALLBACK',
  /**
   * An event's `trigger` is not one of `press`, `long_press` and
   * `value_changed` (§12.3). An error, located at the event, naming the
   * element and the trigger, with near-match suggestions.
   */
  UNKNOWN_TRIGGER: 'U8G2GL_UNKNOWN_TRIGGER',
  /**
   * A `value_changed` event on an element whose input never changes its value
   * (§12.3): only input fires it, never a binding or a setter
   * (producesValueChanged() has the elements it can change). A warning, located at the
   * event, naming the element: the event is valid but can never fire.
   */
  VALUE_CHANGED_UNREACHABLE: 'U8G2GL_VALUE_CHANGED_UNREACHABLE',
  /**
   * A focus-ring member with no events whose value input never changes (§12.2): focus
   * stops on it and a press does nothing. A warning, not an error, because a
   * highlight-only stop — stepping through labels to show a `focus_style` —
   * can be deliberate. Located at its `<focus>`, naming the element.
   */
  INERT_FOCUS_STOP: 'U8G2GL_INERT_FOCUS_STOP',
  /**
   * An element with a `press` or `long_press` event that its screen's ring
   * does not list (§12.2): only the focused element takes a press, and ring
   * membership is never inferred, so the event can never fire. A warning,
   * located at the event, naming the element.
   */
  PRESS_UNREACHABLE: 'U8G2GL_PRESS_UNREACHABLE',
  /**
   * A `focus_style` that can never apply (§12.2): only a member of its
   * screen's focus ring is ever focused, so the attribute does nothing on an
   * element no ring lists — which includes every element inside a composite's
   * `<view>` — or on a drawing element, which has no object to focus. A
   * warning, like the other "can never happen" input checks, located at the
   * attribute, naming the element (D-1 WO2a).
   */
  INERT_FOCUS_STYLE: 'U8G2GL_INERT_FOCUS_STYLE',
  /**
   * An attribute the element takes but does nothing with, as its manifest says
   * (`unused` on `<api>`, or a `<variant>`'s props on an instance that does not
   * choose it). A warning, located at the attribute. A later minor version may
   * give such an attribute an effect, so a project should not carry one.
   */
  INERT_ATTRIBUTE: 'U8G2GL_INERT_ATTRIBUTE',
} as const;

/**
 * Union of all standard diagnostic codes recognized by U8G2GL.
 */
export type DiagnosticCode = (typeof DIAGNOSTIC_CODES)[keyof typeof DIAGNOSTIC_CODES];

/**
 * A structured diagnostic message emitted during validation or code generation.
 * Follows design_spec §15.1 and [D-16].
 */
export interface Diagnostic {
  /** Stable programmatic error code (e.g. 'U8G2GL_UNKNOWN_FONT'). */
  readonly code: string;
  /** Severity classification. */
  readonly severity: Severity;
  /** Relative or absolute path to the file producing the diagnostic. */
  readonly file: string;
  /** 1-based starting line number. */
  readonly line: number;
  /** 1-based starting column number. */
  readonly column: number;
  /** Optional 1-based ending line number. */
  readonly endLine?: number;
  /** Optional 1-based ending column number. */
  readonly endColumn?: number;
  /** Human-readable explanatory message. May be reworded freely across releases. */
  readonly message: string;
  /** The specific token or snippet that caused the diagnostic. */
  readonly offendingText?: string;
  /**
   * Structured, machine-applicable replacement suggestions (e.g. near-match identifiers).
   * Never embedded in prose so callers can apply fixes programmatically.
   */
  readonly suggestions?: readonly string[];
}
