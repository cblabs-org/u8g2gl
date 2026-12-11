---
name: db-2-wo3a
description: Work Order 3a of DB-2 — A5 generated bindings for layout + C++ widgets, A6 enum subjects, A7 a glyph chosen by a subject (resolves Q-12); runtime 0.22.0, CLI 0.36.0
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO3b (the departures-board widgets) or WO4–WO6;
  - design_spec Q-9 beyond what A5 states, repeaters, a "cards" element (Q-15), or any other gap;
  - anything in `../U8G2GL-demo` (the owner's design server runs from it), `../U8G2GL-db2`
    (the PA's records), any departures-board checkout, or either foundation repository.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). The plans are
[PLAN-DB-2.md](PLAN-DB-2.md) and [PLAN-DB-2-WO3.md](PLAN-DB-2-WO3.md).
- **Read first:** the whole of PROJECT.md and both plans. The owner's direction on display-level
  interfaces, and the owner's approval of the redrawn WO3 with A5, A6 and A7, are recorded in
  PROJECT.md's status log (rule 00).
- **Spec:** design_spec §8 (subjects, sigils, binding forms), §13.1 ([D-17]: how the generator
  knows what an attribute means), §13.6 (composite expansion), the hybrid-widget sections E-8
  added (generated base `<name>_view.hpp`, `on_view_ready()`), the glyph's manifest, and the
  open questions Q-9 and Q-12.
- **Read the code you build on:** the hybrid fixture `cli/test/generator/fixtures/hybrid-project`
  (manifest, class, expected `wd_meter_view.hpp`); `u8g2gl_obj::add_value_binding`,
  `binding_object()`, `binding_subject()`; the int subject; `u8g2gl_glyph`; the sample-set
  loader and the designer's sample editor.

# Where you work

- **Worktree:** `../U8G2GL-db2wo3`, on `u8g2gl-db2/wo3a-interfaces`, based on `main` @
  `6ba55fa` (runtime 0.21.0, CLI 0.35.0), with no upstream set. Its first commit merges these PA
  records. `extern/u8g2` is checked out.
- **Boundary:** the CLI (schema, validator, generator, sample sets), the runtime where A6 and A7
  need it (`u8g2gl_glyph`, and subject code only if A6 cannot be built on the int subject), the
  editor Wasm bridge, the designer, their tests and fixtures, the docs, ChangeLog and versions.
  - **Not touched:** `extern/`, every other built-in widget's behaviour, the foundation
    repositories, the departures-board repositories.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then in `designer/`. Fetch nothing else from the network.
- **Emscripten:** U8G2GL's managed install only (`npm run build:wasm`, and the CLI's
  `toolchain status`). **Never** source departures-board's emsdk, and download nothing. If
  `toolchain status` reports no install, stop and report.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go, one or more commits per addition; **do not push**.
- **Scratch:** the worktree's `tmp/`. Any CLI `--out` path stays inside it.
- **Baselines first,** the suites one at a time. At `6ba55fa`'s code the PA saw: CLI 3523,
  ctest 662, Wasm 9/9, designer unit 442, e2e 226, production 3/3, check-package PASS.
  - **e2e** needs `npm run build:e2e`, never the production build. A production `npm run build`
    overwrites it, so rebuild `build:e2e` before `test:e2e`, and run `npm run build` before
    `test:e2e:production`. Rebuild the editor Wasm (`npm run build:wasm`) after any change under
    `wasm/`, `include/` or `src/`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` must leave every existing file
    unchanged until the version bump (new fixtures add new files). After the bump, regenerate
    the floor with `npm run build:runtime-version` in `cli/` first; existing goldens then move
    only in the floor.
  - **Never run two suites at once.** The machine may be loaded: re-run any failure alone before
    judging it, and report every failure you saw, even ones that passed alone.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. `node scripts/check-home-paths.mjs` must pass.
- **Browsers:** Playwright runs headless, with `--no-open`. Never open a window, an editor, Finder
  or an OS file dialog on the owner's desktop, and never click "Open in editor".
- **Ports:** 5430–5439 for any design server you start. Never bind or stop 5321 (the owner's),
  5399, 5401 or 5402 (the PA's).

# A5: generated bindings for layout + C++ widgets

Today a layout + C++ widget hand-writes, for each bound prop, a `bind_x()` method that calls
`add_value_binding()` and a static thunk that reads the subject and calls the setter.

- **Vocabulary:** on a `<bind>`, `prop="x"` names a `<prop>` of the same widget:
  `<bind name="bind_rssi" type="int" prop="rssi"/>`. The prop must declare a `setter=`, and the
  bind's `type` must be one the prop accepts (`int`, `bool`, `string`; an enum subject per A6
  wherever `int` is accepted).
- **Generation:** for a layout + C++ widget, the generator writes the `bind_x()` method and its
  thunk into the generated base (`<name>_view.hpp`). The thunk calls the prop's setter on the
  class. The class declares neither.
- **Diagnostics,** each at the attribute at fault: `prop=` and `setter=` on the same `<bind>`;
  `prop=` naming no prop, or a prop with no `setter=`; a type mismatch; `prop=` on a manifest
  that is not a layout + C++ widget (say what to write instead). Use existing diagnostic codes
  where one fits; a new code goes in §15.3.
- **Unchanged:** `setter=` on `<bind>` everywhere it works today. Record in design_spec Q-9 that
  `prop=` now exists for layout + C++ widgets and the rest of Q-9 stays open.
- **Tests:** generator goldens in the hybrid fixture (a bound int and a bound bool prop), the
  compiled fixture binding a subject and seeing the setter called (ctest), each diagnostic, and
  the designer canvas running a hybrid whose prop is bound to a sample-set subject.

# A6: enum subjects

- **Vocabulary:** in `<subjects>`, `<enum name="weather_condition"
  values="none,clear,partly_cloudy" value="none"/>`. `values` are C identifiers, unique, at
  least two; `value` is one of them and defaults to the first.
- **Runtime:** an enum subject is an int subject holding the value's index. No new runtime type
  unless that proves impossible (then stop and report).
- **Generated C++:** a C++ enum of the values, named after the subject in the generator's
  existing naming for the project (report the names you chose), and a typed setter
  `ui_set_weather_condition(<enum>)`. Report the RAM cost per enum subject (expected: the int
  subject's).
- **Binding:** an enum subject binds wherever an int subject does. In `bind_flag_if_*`,
  `ref_value` may be a value name (`ref_value="rain"`), resolved to its index; an unknown name
  is a diagnostic.
- **Sample sets:** an enum subject's value is the value's name (`"weather_condition": "rain"`).
  An unknown name or a number is a diagnostic naming the allowed values.
- **Designer:** the subjects view shows an enum subject and its values; the sample editor offers
  the values as a choice; the editor Wasm bridge sets it by index. Expose everything the schema
  allows (owner principle: no XML-only gaps), including creating and editing an enum subject
  wherever an int subject can be created and edited.
- **Tests:** validator (each rule), generator goldens (a new fixture or an existing one with an
  enum subject), a compiled ctest setting the enum and seeing a bound flag change, sample-set
  validation, a designer unit test and an e2e test picking a value in the sample editor and
  seeing the canvas change.

# A7: a glyph chosen by a subject (resolves Q-12)

- **Vocabulary on `u8g2gl_glyph`:**
  - `glyphs`: a string of glyphs, one per UTF-8 character, a table by index. A space in it draws
    nothing.
  - `index`: int, default 0, with a setter, and `bind_index` (int or enum subject).
  - Exactly one of `glyph` and `glyphs` is given; `glyph` stops being `required` and the
    validator enforces "exactly one" (a diagnostic otherwise).
  - An index below 0 or past the table draws nothing.
- **Placement:** the glyph is placed in its box as a one-character label is, by `align` and
  `valign` (both already resolved from the style, `valign` per WO1e). This applies to `glyph` as
  well as `glyphs`, so the element behaves one way. It changes where an existing glyph draws (it
  used the box's origin as the font's reference point): say so plainly in the ChangeLog, and
  report every golden or pixel test it moves (the PA found no example or fixture drawing a
  glyph).
- **Memory:** zero-copy ([D-1]): `glyphs` is a pointer to the generated literal, decoded per
  render or cached as an index-to-offset under a change flag; no heap. Report `sizeof` before and
  after on the host and wasm32.
- **Designer:** the property panel exposes `glyphs`, `index` and `bind_index`; the canvas draws
  the chosen glyph and follows a sample set.
- **Tests:** runtime pixel tests (table lookup, out of range, a space, a multi-byte glyph, each
  `align` and `valign`), validator rules, a generator golden, a designer e2e test.

# Docs and versions

- design_spec: §8 (enum subjects), §13 (A5), the glyph's section, Q-9 updated, Q-12 resolved.
  The manifests' help text. The ChangeLog, saying plainly what changed for an existing glyph.
- Versions (rule 03): runtime 0.22.0, CLI 0.36.0, everywhere the last bump touched (as in the
  WO2a release commit `cb5b491`). The schema stays 0.7: every addition is additive to an
  unreleased schema.
- **Final run:** every suite, one at a time, with results in your report.

# Report

When done, report to the PA:
- the branch's tip commit;
- every suite's count before and after, and every failure seen (even ones that passed alone);
- the goldens that moved, and why;
- the generated names chosen for A6, the `sizeof` figures for A7;
- each choice you made that this work order did not settle;
- anything you found outside the Boundary, untouched.
