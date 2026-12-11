---
name: db-2-wo1
description: Work Order 1 of DB-2 — the library additions the departures-board exemplar needs: label valign, an unframed progress bar, a nestable clip guard, and docs with versions
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branches beyond the four named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO2–WO6 (the departures-board replica), which the PA issues after WO1 merges;
  - repeaters (design_spec Q-8), the legacy quirks, or any other gap;
  - anything in `../U8G2GL-demo` (the owner's design server runs from it), `../U8G2GL-db2`
    (the PA's records), any departures-board checkout, or either foundation repository.

Execute **WO1a, then WO1b, then WO1c, then WO1d**.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-DB-2.md](PLAN-DB-2.md).
- **Read first:** the whole of PROJECT.md and PLAN-DB-2.md. The owner's approval of DB-2, and
  of this work order's additions A1–A3, is recorded in PROJECT.md's status log (rule 00).
- **Spec:** design_spec §1.5 (schema surface), §11.3 (clipping), §13 and §16 (generation and
  versions); ui_spec's property panel.
- **Read the code you build on:**
  - `u8g2gl_label` (`render()`, its Step 4 vertical centring) and its manifest;
  - `u8g2gl_progress_bar` (`render()`, the frame in Step 3, and the "always true" border note)
    and its manifest;
  - `u8g2gl_core.h` / `src/u8g2gl_core.cpp`: `u8g2gl_apply_clip()`, `u8g2gl_clip_scope`, and
    `u8g2gl_state_saver.h`'s note that U8G2 "has no clip getter";
  - how the CLI turns a manifest `<prop>` into generated code and how the designer's property
    panel and canvas pick a prop up (find the path a recent enum prop such as the label's
    `long_mode` took, end to end).

# Where you work

- **Worktree:** `../U8G2GL-db2wo1`, on `u8g2gl-db2/wo1a-label-valign`, based on
  `u8g2gl-fix/type-limits` @ `950dcea` (PR #77: runtime 0.19.1, CLI 0.33.1), with no upstream
  set. Its first commit merges these PA records. `extern/u8g2` is checked out.
  - Cut each later branch from the previous tip with `git checkout -b <name>`:
    `u8g2gl-db2/wo1b-progress-frame`, `u8g2gl-db2/wo1c-nested-clip`, then `u8g2gl-db2/wo1d-docs`.
- **Boundary:** the runtime (`include/`, `src/`), the two manifests, `wasm/` only if the editor
  build needs it, the CLI (`cli/src/**`), the designer (`designer/**`), tests and fixtures, and the
  docs, ChangeLog and versions in WO1d.
  - **Not touched:** `extern/`, the foundation repositories, the departures-board repositories.
  - **Generator output:** an element that does not use the new attributes generates exactly as
    before. Every existing golden stays byte-identical until WO1d's runtime bump.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then in `designer/`. Fetch nothing else from the network.
- **Emscripten:** U8G2GL's managed install only (`npm run build:wasm`, and the CLI's
  `toolchain status`). **Never** source departures-board's emsdk, and download nothing. If
  `toolchain status` reports no install, stop and report.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** put scratch files in the worktree's `tmp/`. Any CLI `--out` path stays inside it.
- **Baselines first,** the suites one at a time. At `950dcea` the PA saw: CLI 3492, ctest 609,
  Wasm 9/9, designer unit 439, e2e 222, production 3/3, check-package PASS.
  - **e2e** needs `npm run build:e2e`, never the production build. A production `npm run build`
    overwrites it, so rebuild `build:e2e` before `test:e2e`, and run `npm run build` before
    `test:e2e:production`. Rebuild the editor Wasm (`npm run build:wasm`) after any change under
    `wasm/`, `include/` or `src/`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` must leave every file unchanged
    until WO1d. After a runtime bump, regenerate the floor with `npm run build:runtime-version`
    in `cli/` first.
  - **Never run two suites at once.** The machine may be loaded: re-run any failure alone before
    judging it, and report every failure you saw, even ones that passed alone.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. `node scripts/check-home-paths.mjs` must pass.
- **Browsers:** Playwright runs headless, with `--no-open`. Never open a window, an editor, Finder
  or an OS file dialog on the owner's desktop, and never click "Open in editor".
- **Ports:** 5430–5439 for any design server you start. Never bind or stop 5321 (the owner's),
  5399, 5401 or 5402 (the PA's).

# WO1a: label `valign` (A1)

**Branch:** `u8g2gl-db2/wo1a-label-valign`.

- `u8g2gl_label` gains `valign="top|center|bottom"`, default `center`, with a setter and getter
  in the style of `set_align()`.
  - `center` is today's behaviour, unchanged to the pixel.
  - `top` puts the glyph box's top (ascent) at the label's top edge; `bottom` puts its bottom
    (descent) at the bottom edge. The glyph box is the one Step 4 already measures.
  - It applies in every `long_mode`, including the marquee and the dots.
- **Manifest, CLI and generator:** the prop as an enum like `align`. Omitted, nothing is emitted.
- **Designer:** the prop shows in the property panel, and the canvas draws it.
- **Tests:** runtime pixel tests for each value at two fonts and with a scrolling label; a CLI
  fixture with its own golden; designer unit and e2e coverage of setting it in the panel.

# WO1b: an unframed progress bar (A2)

**Branch:** `u8g2gl-db2/wo1b-progress-frame`.

- `u8g2gl_progress_bar` gains `frame="true|false"`, default `true`, with a setter and getter.
  - `true` is today's behaviour, unchanged to the pixel.
  - `false` draws no frame, and the fill uses the whole box: a value of 100 fills every pixel of
    it, and the fill width scales across the full width. Stipple, the percentage text and the
    animation behave as they do inside the frame today.
  - Update the "always true" border note so it stays correct for both values.
- **Manifest, CLI, generator, designer and tests:** as WO1a, including a 2 px high unframed bar
  in the runtime tests.

# WO1c: a nestable clip guard (A3, runtime C++ only)

**Branch:** `u8g2gl-db2/wo1c-nested-clip`.

The framework's `u8g2gl_clip_scope` resets to the full display on exit because "U8G2 has no clip
getter". There is no getter function, but the window is readable: `u8g2_t` holds it
(`clip_x0`, `clip_y0`, `clip_x1`, `clip_y1`). Widgets that draw sub-areas (rows, cells) today
read those fields themselves (gap 8).

- **`u8g2gl_get_clip(const U8G2&)`:** the current clip window as a `u8g2gl_rect`, in the same
  convention `u8g2gl_apply_clip()` uses (far corner exclusive), so that applying it gives back
  the same window. Document what it returns with no clip set.
- **`u8g2gl_nested_clip`:** an RAII guard for widget code. Constructed with a rect, it narrows the
  clip to the intersection of that rect and the current window, and on destruction it restores
  the window it found. It nests. `drawable()` reports an empty intersection, in which case the
  window is left untouched, as `u8g2gl_apply_clip()` does.
- All clip setting still goes through `u8g2gl_apply_clip()`: it stays the one caller of
  `setClipWindow()`.
- `u8g2gl_clip_scope` keeps its contract (reset on exit, no nesting). Correct the comments in
  `u8g2gl_core.h` and `u8g2gl_state_saver.h` that say the clip cannot be read.
- **Tests:** nesting two and three deep, an empty intersection, restore after a narrowed clip,
  the exclusive corner, and a guard inside a widget's `render()` under a framework clip.
- No schema, CLI or designer change in WO1c.

# WO1d: docs and versions

**Branch:** `u8g2gl-db2/wo1d-docs`.

- **Docs:** the two attributes in the widget reference and design_spec where the label and the
  progress bar are described; the guard in the runtime's C++ API docs, with a short example of a
  widget clipping its rows. The schema stays 0.7: say in the ChangeLog that both attributes are
  additive within the unreleased 0.7.
- **Versions** (rule 03): runtime 0.20.0, CLI 0.34.0, everywhere the last bump touched (they are
  listed in `950dcea`). Regenerate the runtime floor; the goldens then move only in the floor.
- **ChangeLog:** a `cli v0.34.xx` and a `runtime v0.20.xx` section, in the house format.
- **Final run:** every suite, one at a time, with results in your report.

# Report

When WO1d is done, report to the PA:
- each branch's tip commit;
- every suite's count before and after, and every failure seen (even ones that passed alone);
- the goldens that moved, and why;
- each choice you made that this work order did not settle;
- anything you found outside the Boundary, untouched.
