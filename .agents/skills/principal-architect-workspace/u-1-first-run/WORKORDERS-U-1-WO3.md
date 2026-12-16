---
name: u-1-wo3
description: Work Order 3 of U-1 — Declare a subject… from every binding control (FD-5), undone one document at a time (Q3a)
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO4's rebuild trigger, WO5's version bump, cross-file undo).

**Parent project:** `u-1-first-run` ([PROJECT.md](PROJECT.md)); plan [PLAN-U-1.md](PLAN-U-1.md).
Read PROJECT.md first: the owner's approval of U-1 with Q3a is in its status log (rule 00).

**Read first:** `docs/ui_flows.md` §3.2–3.3 (FD-5, FD-6); `docs/ui_spec.md` §14 (two-document
edits, as *Browse fonts…* and WO2's default-font insert do them); `designer/src/panel/editors.tsx`
(the `subject` editor, ~line 263); `designer/src/panel/property-panel.tsx`; WO2's
`designer/src/forms/globals-file.ts` and the `globals.xml` form's add path
(`ProjectFormController`), which already create `globals.xml` when missing; the validator's
subject rules and §13.4 name rule (`checkNameRule`); design_spec §8.1–8.2 (subject types,
`max_len`, its RAM cost).

# Where you work

- **Worktree:** `../U8G2GL-u1wo3`, branch `u8g2gl-u1/wo3-declare-subject`, stacked on WO2
  (`a50e219d`, PR #94), no upstream. `extern/u8g2` is checked out. Its first commit is these PA
  records.
- **Boundary:** designer source and tests for the change below, ui_spec / ui_flows text, the
  ChangeLog's "Unreleased" entry.
  - **Not touched:** the runtime, the schema, the generator, the validator's rules, the CLI, the
    design server, the editor-Wasm rebuild trigger (WO4).
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else.
- **Commits:** `git branch --show-current` as its own command before each; do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first,** one suite at a time (PA at WO2's tip: ctest 774, Wasm 9/9, CLI 3731,
  designer unit 468, e2e 246, production 3/3, check-package PASS). **Never run two suites at
  once.** Report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code; `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 for anything you start by hand; the suites keep the harness's port 0.

# The change: Declare a subject…

1. **Where:** every binding control in the property panel (any prop whose editor is the
   `subject` dropdown, for built-ins and for widgets' `<bind>`s) ends its list with
   **Declare a subject…**. When no compatible subject exists, the control shows that entry
   instead of an empty dropdown (ui_flows §3.2's table: "Not an empty dropdown").
2. **What it asks**, inline in the panel (no modal, no leaving the panel):
   - **Name**, pre-filled with a suggestion derived from the element and prop (for example
     `label_1_text`), checked with the validator's own name rule and against every name already
     declared in `globals.xml`, refused before writing with the reason shown.
   - **Type**: only the types this binding accepts; if exactly one, it is fixed and shown, not
     asked.
   - **`max_len`** for a string, defaulting to the schema's default (32), with its RAM cost
     shown beside it as the `globals.xml` form already does ("max_len characters and the
     terminator, in RAM"), updating as it is typed.
   - **Initial value** is not asked; the user sets it later in the `globals.xml` form.
   - For an **enum** binding, if supporting it needs anything beyond a values field, stop and
     report: offering only the non-enum types for an enum-only binding is acceptable if stated.
3. **What it does:** declares the subject in `globals.xml` (creating the file if missing, through
   WO2's path) and sets the binding to it. Two edits in two documents, **each undone in its own
   document** (owner decision Q3a), exactly as *Browse fonts…* does. ui_spec §14 lists it among
   the two-document edits; ui_flows §3.3 records that FD-6's atomic group is not built and Q3a
   chose this instead.
4. **After:** the dropdown shows the new subject selected, the canvas binds to it as any bound
   subject does, and Problems holds no new error. (A stale editor-build state caused by a
   `globals.xml` change is WO4's; do not fix it here, and do not let the e2e depend on it — note
   in your report if it shows.)

**Tests:**
- Designer unit tests for the pure parts: the name suggestion, the refusals, the type choice from a
  binding's accepted types, the `max_len` cost text, and the `globals.xml` text produced, with and
  without an existing `<subjects>` section and with no `globals.xml`.
- e2e, headless, **from a fresh load** with no Explorer click first (the WO2 lesson):
  - a project with no `globals.xml` and a screen holding one label: select the label, use Declare
    a subject… on its text binding, assert the buffer of each document, save both, assert both
    files on disk, and that Problems holds no error;
  - a project whose `globals.xml` already has subjects: the new one is appended and the existing
    ones are untouched;
  - a refused duplicate name writes nothing;
  - undo in the screen removes only the binding; undo in `globals.xml` removes only the
    declaration.
- Show each new e2e failing on `a50e219d` (say how).

**Versions:** none (WO5). No golden moves.

# Report

Tip commit, suite counts against baseline, the name-suggestion rule, how enum bindings behave,
each new test's failure on the old code, and anything you stopped on.
