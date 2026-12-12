---
name: db-2-wo4c
description: Work Order 4c of DB-2 — A10 `<data>` on layout + C++ widgets (validator, generator, editor fill, designer), A11 a public label text refresh; runtime 0.24.0, CLI 0.38.0
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO4b (the departures-board widgets; its worker resumes after you) or WO5–WO6;
  - `<data>` on a layout-only widget (a `<view>` with no class) or a drawing element: those stay
    refused;
  - anything in `../U8G2GL-demo`, `../U8G2GL-db2`, `../U8G2GL-db2wo4` (#84, under review), any
    departures-board checkout, or either foundation repository.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). Plans:
[PLAN-DB-2.md](PLAN-DB-2.md), [PLAN-DB-2-WO4.md](PLAN-DB-2-WO4.md).
- **Read first:** PROJECT.md. The owner's approval of A10 and A11 ("Approve both") and why they
  are needed (WO4b's stop) are in its status log (rule 00).
- **Spec:** design_spec §6.5 (`<data>`, its row encoding, `begin`/`commit`/`attach_rows`), the
  layout + C++ widget sections (generated base `<name>_view.hpp`, `on_view_ready()`), §13.6, and
  the editor's sample-set fill for `<data>` (E-4b, PR-08).
- **Read the code you build on:** `cli/src/core/validator/data-rules.ts` (`hasOwnClass()`), the
  generator's `<data>` storage, facade and `attach_rows()` emission, the editor registry's fill
  entries, the `collection-data` fixture and wasm test, the `hybrid-project` and
  `events-project` fixtures, and `u8g2gl_label` (`set_text()`, `invalidate_text()`).

# Where you work

- **Worktree:** `../U8G2GL-db2wo4c`, on `u8g2gl-db2/wo4c-hybrid-data`, based on WO4a's branch
  `u8g2gl-db2/wo4a-events` @ `c5d3000` (runtime 0.23.0, CLI 0.37.0; PR #84, not yet merged), with
  no upstream set. Its first commit is these PA records. `extern/u8g2` is checked out.
- **Boundary:** the CLI (validator, generator, editor registry), the runtime label (A11), the
  editor Wasm bridge where the fill needs it, the designer where a sample set fills a layout +
  C++ widget's rows, their tests and fixtures, the docs, ChangeLog and versions.
  - **Not touched:** `extern/`, other widgets' behaviour, the foundation and departures-board
    repositories.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else.
- **Emscripten:** U8G2GL's managed install only. Never source departures-board's emsdk; download
  nothing.
- **Commits:** `git branch --show-current` as its own command before every commit; **do not
  push**.
- **Scratch:** the worktree's `tmp/` (create `cli/tmp/` too).
- **Baselines first,** one suite at a time. At `c5d3000` the PA saw: ctest 721, Wasm 9/9, CLI
  3577, designer unit 452, e2e 233 (clean), production 3/3, check-package PASS.
  - e2e needs `npm run build:e2e`; production needs `npm run build` first; rebuild the editor Wasm
    after changes under `wasm/`, `include/` or `src/`.
  - Existing goldens must not change until the version bump; after it they move only in the floor
    (regenerate it with `npm run build:runtime-version` first). New fixtures add files.
  - **Never run two suites at once.** Re-run any failure alone, and report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code. `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 only; never 5321, 5399, 5401 or 5402.

# A10: `<data>` on a layout + C++ widget

- **Validator:** a `<data>` is accepted on a manifest with a C++ class of its own, which now
  includes a layout + C++ widget (a `<view>` and a class). A layout-only widget (a `<view>`, no
  class) and a drawing element stay refused, with the diagnostic naming what to do instead.
- **Generator:** for each instance of a layout + C++ widget with a `<data>`, emit exactly what a
  C++-only widget's instance gets today: the row storage sized by its capacity, the facade, the
  `attach_rows()` call, and the editor registry's fill entry. The generated base
  (`<name>_view.hpp`) changes only if it must; report if it does.
- **Order:** rows are attached so the class can use them from `on_view_ready()` on. State the order
  you emit (view attached, setters, rows, `on_view_ready()`) and test it.
- **design_spec §6.5:** the rule reads "a manifest with a C++ class of its own: a C++-only widget or
  a layout + C++ widget, never a layout-only widget or a drawing element".
- **Tests:** validator (accepted on layout + C++, still refused on layout-only and drawing);
  generator goldens for a new or extended fixture whose layout + C++ widget has a `<data>`; a
  compiled ctest that fills rows and sees the class read them; the designer canvas filling those
  rows from a sample set (e2e).

# A11: a public label text refresh

- `u8g2gl_label` gains a public method, `refresh_text()`: the text it already points at has
  changed in place, so re-measure (as `invalidate_text()` does today), restart a finished dwell,
  and mark dirty. Re-setting the same pointer through `set_text()` stays a no-op, as documented.
- No `sizeof` change (prove it with the exact sizeof tests).
- Tests: the same buffer rewritten, then `refresh_text()`, re-measures (`dots`, a scroll mode, and
  `OVERFLOW_CHANGED` fires when the overflow flips).

# Docs and versions

- design_spec as above; the label's header. The ChangeLog.
- Versions (rule 03): runtime 0.24.0, CLI 0.38.0, everywhere WO4a's release commit touched. The
  schema stays 0.7.
- **Final run:** every suite, one at a time.

# Report

When done, report to the PA:
- the branch's tip commit;
- every suite's count before and after, and every failure seen;
- the goldens that moved, and why;
- the emission order you chose for A10;
- each choice this work order did not settle;
- anything you found outside the Boundary, untouched.
