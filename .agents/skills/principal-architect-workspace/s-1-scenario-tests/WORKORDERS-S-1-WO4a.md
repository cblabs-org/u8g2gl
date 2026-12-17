---
name: s-1-wo4a
description: Work Order 4a of S-1 — the widget API panel declares a layout + C++ widget's <data> rows (with their capacity prop) and its static-child <element> types, so neither is XML-only
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO4's scenario resumes after you, in its own worktree).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the
owner's approval of WO4a ("Approve both") is the last row of its status log (rule 00), with the
findings that led to it.

**Read first:** `designer/src/panel/widget-api.ts` (`ApiAction`, `API_PROP_TYPES`) and
`widget-api-view.tsx` (the `<api>` editor; Add prop is disabled for widgets with C++, "A prop of a
widget with C++ is declared with its class"); `panel/static-children.ts` and the property panel's
instance-side `<data>`/static-children editing (what `hybrid-data.spec.ts`,
`hybrid-static.spec.ts`, `widget-api.spec.ts` exercise); the manifest shapes in
`cli/test/generator/fixtures/hybrid-data-project/widgets/wd_headlines/wd_headlines.xml`
(`<data name access capacity help>` with `<field name type max_len help>`, and the int capacity
prop with no setter) and `.../hybrid-static-project/widgets/wd_columns/wd_columns.xml`
(`<element name access help>` with `<arg name type values emit help>`); the validator's rules for
both (what is required, which types a field or arg may have, A10/A12 in design_spec); ui_spec's
widget-API section.

# Where you work

- **Worktree:** `../U8G2GL-s1wo4a`, branch `u8g2gl-s1/wo4a-api-data`, from `6b64c21c` (WO3's
  branch plus the WO4 records), no upstream. `extern/u8g2` is checked out. Its first commit after
  that is these PA records.
- **Boundary:** designer `src/` and its tests; ui_spec / ui_flows text; `cli/package.json` and
  lockfile version; the ChangeLog.
  - **Not touched:** the runtime, schema, generator, validator, CLI commands, manifests of the
    framework, the scenario harness and scenarios. If a control needs a validator or generator
    change, stop and report.
  - **C++ stays read-only** (ui_spec §14). Nothing here makes C++ editable.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- Install, commits, scratch, ports, headless browsers, managed Emscripten, FetchContent pointed at
  the main checkout's googletest with downloads off, `u8g2gl-standards`, `check-home-paths`, and
  **suites one at a time** with baselines first: as WO2a. Use single-poll waits in new e2e.

# The change

In the widget API editor of a widget whose kind allows them (layout + C++ widgets; check which
kinds the validator accepts `<data>` and `<element>` on, and match it):

1. **Data rows.** An "Add data…" control declares a `<data>` block: its name, `access` (suggested
   from the name, as the generator expects, e.g. `add_<singular>`), `help`, and its **capacity**,
   chosen from the widget's int props or created on the spot as an int prop with no setter (the
   one prop a widget with C++ may gain here, because a capacity prop needs no class member; keep
   Add prop otherwise disabled as today). Fields are added, renamed, typed (the types the
   validator allows for a field, with `max_len` for strings) and removed. The block itself can be
   renamed and removed.
2. **Static-child types.** An "Add static child…" control declares an `<element>`: name, `access`,
   `help`, and its args (name, type, `values` for an enum, `emit` where the validator requires or
   allows it, `help`), each editable and removable.
3. Each action is one undo step, writes only the manifest, and leaves the C++ alone. The canvas,
   Problems and the instance-side editors pick the declarations up as they do for a hand-written
   manifest today.

**Tests:**
- Unit: each action's manifest edit, the capacity-prop creation, the access suggestion, the field
  and arg type lists matching the validator.
- e2e (fresh load): New widget… (Layout + C++) → declare a `<data>` with a new capacity prop and
  two fields, and a static child with two args → validate 0/0 → place the widget on a screen and
  fill a row and a static child through the existing instance-side editors → undo each
  declaration. Show the new e2e failing on `6b64c21c`.

**Version:** CLI 0.44.0, with a ChangeLog entry. Runtime and schema unchanged. No golden's content
moves.

# Report

Tip commit; suite counts against baseline; which widget kinds get the controls and how you
decided; the field/arg type lists and where they come from; the e2e's failure on the old code;
anything you stopped on.
