---
name: db-2-wo2a
description: Work Order 2a of DB-2 — A4, the label's dots mode keeps whole glyphs before the ellipsis and aligns the shortened text; runtime 0.21.0, CLI 0.35.0
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO2b (the departures-board widgets) or WO3–WO6;
  - any other label behaviour, repeaters, or any other gap;
  - anything in `../U8G2GL-demo` (the owner's design server runs from it), `../U8G2GL-db2`
    (the PA's records), any departures-board checkout, or either foundation repository.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-DB-2.md](PLAN-DB-2.md).
- **Read first:** the whole of PROJECT.md and PLAN-DB-2.md. The owner's approval of WO2, A4
  included, and the owner's direction that DB-2 prefers clean, symmetric U8G2GL behaviour over
  the legacy board's pixel accidents, are recorded in PROJECT.md's status log (rule 00).
- **Spec:** design_spec's label section (long modes) and §11.3 (clipping and the state guard);
  design_spec [D-1] (the label is zero-copy).
- **Read the code you build on:** `u8g2gl_label` — `render()`, `render_static()`, the
  measurement in Step 2 (`message_width_`, `overflow_`, `needs_layout_`), `invalidate_text()`,
  and the label's manifest `long_mode` help.

# Where you work

- **Worktree:** `../U8G2GL-db2wo2`, on `u8g2gl-db2/wo2a-label-dots`, based on `main` @
  `a2cf432` (runtime 0.20.0, CLI 0.34.0), with no upstream set. Its first commit merges these PA
  records. `extern/u8g2` is checked out.
- **Boundary:** `u8g2gl_label` (header, source, manifest), its tests and fixtures, the designer
  only where a test or the label's help text needs it, the docs, ChangeLog and versions.
  - **Not touched:** `extern/`, every other widget, the foundation repositories, the
    departures-board repositories.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then in `designer/`. Fetch nothing else from the network.
- **Emscripten:** U8G2GL's managed install only (`npm run build:wasm`, and the CLI's
  `toolchain status`). **Never** source departures-board's emsdk, and download nothing. If
  `toolchain status` reports no install, stop and report.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** the worktree's `tmp/`. Any CLI `--out` path stays inside it.
- **Baselines first,** the suites one at a time. At `a2cf432`'s code the PA saw: CLI 3523,
  ctest 652, Wasm 9/9, designer unit 442, e2e 225, production 3/3, check-package PASS.
  - **e2e** needs `npm run build:e2e`, never the production build. A production `npm run build`
    overwrites it, so rebuild `build:e2e` before `test:e2e`, and run `npm run build` before
    `test:e2e:production`. Rebuild the editor Wasm (`npm run build:wasm`) after any change under
    `wasm/`, `include/` or `src/`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` must leave every file unchanged
    until the version bump. After it, regenerate the floor with `npm run build:runtime-version`
    in `cli/` first; the goldens then move only in the floor.
  - **Never run two suites at once.** The machine may be loaded: re-run any failure alone before
    judging it, and report every failure you saw, even ones that passed alone.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. `node scripts/check-home-paths.mjs` must pass.
- **Browsers:** Playwright runs headless, with `--no-open`. Never open a window, an editor, Finder
  or an OS file dialog on the owner's desktop, and never click "Open in editor".
- **Ports:** 5430–5439 for any design server you start. Never bind or stop 5321 (the owner's),
  5399, 5401 or 5402 (the PA's).

# WO2a: `dots` keeps whole glyphs and aligns the shortened text (A4)

Today `dots` draws the whole text, then clears a patch at the box's right edge and draws "..."
over it. That can cut a glyph in half, and a centred or right-aligned text that overflows starts
left of the box, so its first glyphs are lost.

**The behaviour, when the text overflows the label's width under `dots`:**
- The drawn text is the longest prefix of **whole UTF-8 glyphs** whose width plus the width of
  `"..."` fits the label's width, followed by `"..."`.
- That shortened text is **aligned by the label's `align`** as any text that fits is: left
  starts at the box's left, centre centres it, right ends it at the box's right.
- If not even `"..."` fits, draw `"..."` left-aligned and let the ambient clip cut it.
- `valign`, colour, font mode and the ambient clip apply as today.

**Unchanged:** a text that fits, under every mode; `clip`; `scroll` and `scroll_circular`.

**Constraints:**
- **Zero-copy ([D-1]):** no heap, and no copy of the text into a member. Drawing glyph by
  glyph, or a bounded stack buffer per render, are both acceptable; if you use a buffer, say
  what happens to a prefix longer than it, and test that case.
- **Measure once per change:** the prefix length is computed with `message_width_` under
  `needs_layout_` and cached, not measured every frame. A bound text change invalidates it, as it
  does `message_width_`.
- Keep `render_static()` readable: a helper for the fitting is fine.

**Tests:**
- Runtime pixel tests: left, centre and right overflow at two fonts; a multi-byte UTF-8 glyph at
  the cut point; a box narrower than `"..."`; a bound text that changes from fitting to
  overflowing and back; `valign` top with dots.
- Update any existing `dots` pixel expectation that changes, and say which and why in the report.
- A designer check (unit or e2e) that the canvas draws a centred overflowing label with its
  start visible.

**Docs and versions:**
- The label's manifest `long_mode` help and header table, and design_spec's label section,
  describe the new `dots`. ChangeLog: the change to existing `dots` output, said plainly.
- Versions (rule 03): runtime 0.21.0, CLI 0.35.0, everywhere the last bump touched (listed in `800c844`).
  The schema stays 0.7.
- **Final run:** every suite, one at a time, with results in your report.

# Report

When done, report to the PA:
- the branch's tip commit;
- every suite's count before and after, and every failure seen (even ones that passed alone);
- the goldens that moved, and why;
- each choice you made that this work order did not settle (the zero-copy approach above all);
- anything you found outside the Boundary, untouched.
