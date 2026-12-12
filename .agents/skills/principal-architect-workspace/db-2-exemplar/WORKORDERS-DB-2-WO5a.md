---
name: db-2-wo5a
description: Work Order 5a of DB-2 — A12 static children (`<element>`) on layout + C++ widgets (validator, generator, editor, designer); CLI 0.39.0
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO5b (the departures-board service list and formation; its worker starts after you)
    or WO6;
  - static children on a layout-only widget (a `<view>` with no class) or a drawing element:
    those stay refused;
  - repeaters (Q2b);
  - anything in another U8G2GL worktree, any departures-board checkout, or either foundation
    repository.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). Plan:
[PLAN-DB-2-WO5.md](PLAN-DB-2-WO5.md).
- **Read first:** PROJECT.md. The owner's approval of WO5 and A12 ("Approve as planned") is in its
  status log (rule 00).
- **Precedent:** WO4c's A10 ([WORKORDERS-DB-2-WO4c.md](WORKORDERS-DB-2-WO4c.md)) did the same for
  `<data>`. Follow its shape.
- **Spec:** design_spec §6.5 (static children, `<element>`, `access=`, `<arg>`), the layout + C++
  widget sections (generated base, construction order, `on_view_ready()`), §13.6.
- **Read the code you build on:** `cli/src/core/validator/static-child-rules.ts` (its "has a
  class" test, which treats any `<view>` as having no class), `data-rules.ts` `hasOwnClass()`
  after A10, the generator's static-child emission, the editor registry, the designer's
  static-child editing, and the `hybrid-project`, `hybrid-data-project` and static-child fixtures.

# Where you work

- **Worktree:** `../U8G2GL-db2wo5`, on `u8g2gl-db2/wo5a-static-children`, from main @ `4ec9ef4`
  (runtime 0.24.0, CLI 0.38.0), with no upstream set. Its first commit is these PA records.
  `extern/u8g2` is checked out.
- **Boundary:** the CLI (validator, generator, editor registry), the editor Wasm bridge where the
  static children need it, the designer where it edits a layout + C++ widget's static children,
  their tests and fixtures, the docs, ChangeLog and versions.
  - **Not touched:** `extern/`, the runtime's behaviour (report if A12 seems to need a runtime
    change), the foundation and departures-board repositories.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else.
- **Emscripten:** U8G2GL's managed install only. Never source departures-board's emsdk; download
  nothing.
- **Commits:** `git branch --show-current` as its own command before every commit; **do not
  push**.
- **Scratch:** the worktree's `tmp/` (create `cli/tmp/` too).
- **Baselines first,** one suite at a time. At `4ec9ef4`'s WO4c tip the PA saw: ctest 727, Wasm
  9/9, CLI 3595, designer unit 452, e2e 234, production 3/3, check-package PASS.
  - e2e needs `npm run build:e2e`; production needs `npm run build` first; rebuild the editor Wasm
    after changes under `wasm/`, `include/` or `src/`.
  - Existing goldens must not change until the version bump; after it they move only where the
    version is stamped. New fixtures add files.
  - **Never run two suites at once.** Re-run any failure alone, and report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code. `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 only; never 5321, 5399, 5401 or 5402.

# A12: static children on a layout + C++ widget

- **Validator:** an `<element>` declaration, and an instance's static children, are accepted on a
  manifest with a C++ class of its own, which now includes a layout + C++ widget. Share one
  predicate with `data-rules.ts` rather than two copies. A layout-only widget and a drawing
  element stay refused, with the diagnostic naming what to do instead (as A10's does).
- **Generator:** for each instance's static children on a layout + C++ widget, emit exactly what a
  C++-only widget's instance gets today (the `access=` calls with their args), in the editor
  registry too.
- **Order:** the calls are made so the class has them from `on_view_ready()` on. State the order
  you emit relative to the view, setters, rows and `on_view_ready()`, and test it.
- **Designer:** a layout + C++ widget instance's static children are edited as a C++-only widget's
  are (add, remove, reorder, edit args, undo), and the canvas follows.
- **design_spec:** the static-child rule reads like §6.5's `<data>` rule after A10.
- **Tests:** validator (accepted on layout + C++, still refused on layout-only and drawing);
  goldens for a new or extended fixture whose layout + C++ widget has an `<element>` (it may be
  the same fixture with `<data>` too, if that keeps existing goldens unchanged); a compiled ctest
  of the order; an e2e test of editing a static child and the canvas following.

# Docs and versions

- design_spec as above. The ChangeLog.
- Versions (rule 03): CLI 0.39.0. The runtime stays 0.24.0 unless A12 touches it (report if it
  does, then 0.25.0). The schema stays 0.7.
- **Final run:** every suite, one at a time.

# Report

When done, report to the PA:
- the branch's tip commit;
- every suite's count before and after, and every failure seen;
- the goldens that moved, and why;
- the emission order you chose;
- each choice this work order did not settle;
- anything you found outside the Boundary, untouched.
