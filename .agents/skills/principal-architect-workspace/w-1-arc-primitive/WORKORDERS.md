---
name: w-1-wo1-wo4
description: Work Orders 1–4 of W-1 — <u8g2gl_arc>, the arc as a drawing primitive
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the four named here, push, or start
  other work. Execute WO1 to WO4 in order.
- **Stop and report** on anything outside a WO's Boundary, or any choice this order and
  PROJECT.md don't settle.

**Parent project:** `w-1-arc-primitive` ([PROJECT.md](PROJECT.md)). Its rulings are binding.
The owner's approval of this decomposition, with no schema bump, is in its status log (rule 00).

**Since approval: the runtime's layout and header gate (L-1, [D-23]).** Paths in this
order are the new ones. Every header sits beside its source under `src/`, and includes
are written from `src/` (`#include "core/u8g2gl_coord.h"`). Each new or changed `.cpp`
needs an `Implements:` summary and each header a complete `Exported …:` list
(u8g2gl-standards documentation.md §1). `node scripts/check-source-headers.mjs` must report
zero findings, because CI fails on any.
Read `.agents/rules/03-versioning.md` and `docs/RELEASING.md` before WO4.

**Read first:**
- `src/draw/u8g2gl_draw.h`, `src/draw/u8g2gl_draw.cpp` (the circle and ellipse are the precedent)
- `src/core/u8g2gl_coord.h`
- `extern/u8g2/csrc/u8g2_arc.c`
- `cli/src/core/resolver/drawn-extent.ts` and `resolve.ts` (`EXTRA_COORDINATES`)
- `cli/src/core/validator/validate-geometry.ts`
- `designer/src/editing/shape-resize-rules.ts`
- the real-U8G2 rounded-box bound test, `test/test_rbox_bound.cpp`, the precedent for
  ruling 6's sweep

# Where you work

- **Worktree:** `../U8G2GL-w1`, starting on `u8g2gl-w1/wo1-draw-arc` from `origin/main` @ `6b818075`, no upstream. `extern/u8g2` (2.36.18) is already
  checked out.
  - Its first commit is these PA records.
  - For each later WO, `git checkout -b u8g2gl-w1/woN-<name>` from the previous tip.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. Use U8G2GL's managed
  Emscripten only.
- **googletest:** use FetchContent pointed at the main checkout's googletest
  (`../U8G2GL/build/_deps/googletest-src`) with downloads off.
- **Commits:** run `git branch --show-current` as its own command before each commit
  (rule 04). Do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first, one suite at a time.** Never run two suites at once. Report every failure
  you see.
- **Standards:** load `u8g2gl-standards` before writing code. `node
  scripts/check-home-paths.mjs` must pass.
- **Browsers:** Playwright headless. Never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 for anything started by hand.
- **Versions:** never tag, never publish. Bump only what WO4 names.

# WO1 — runtime (`u8g2gl-w1/wo1-draw-arc`)

**Boundary:** `u8g2gl_draw.h/.cpp`, the new manifest, `wasm/CMakeLists.txt`,
`test/CMakeLists.txt`, `test/stubs/U8g2lib.h`, `test/test_draw.cpp`, new tests.

- [ ] `u8g2gl_draw_arc(U8G2&, int16_t x, int16_t y, int16_t radius, int16_t start_angle,
      int16_t end_angle, int16_t arc_width)`, documented like its neighbours.
  - Conversion as ruling 1.
  - Empty, sub-step and full sweeps as ruling 2.
  - Thickness as ruling 3, clamped to `radius`.
  - Coordinates through `u8g2gl_coord.h` as ruling 4.
  - Integer arithmetic only.
- [ ] `src/draw/u8g2gl_arc.xml`: the props and binds in PROJECT.md's table;
      `label="Arc"`, `category="Drawing"`, a description, and an `icon` that is in
      `cli/src/data/icons.json` (say which you chose and why).
- [ ] `u8g2_arc.c` in `WASM_U8G2_C_SOURCES`, `U8G2GL_U8G2_BOUND_SOURCES` and
      `PARITY_U8G2_C_SOURCES`. The stub logs `drawArc` with its arguments.
- [ ] Stub tests: the call made for each ruling-2 case, and the conversion at 0/90/180/270.
- [ ] **Real-U8G2 tests:**
  - 90° is straight down;
  - an empty sweep and a sub-step sweep each set no pixel;
  - 0 → 360 lights exactly U8G2's full `drawArc` ring of radius r: every pixel of it and
    none outside (ruling 9; not `drawCircle`, which is a different algorithm);
  - **a thickness sweep** (widths 1–6, several radii) finds no unlit pixel between the inner
    and outer radius inside the sweep.
  - If the thickness sweep finds holes, **stop and report with the frames**. Don't patch around it.

# WO2 — CLI (`u8g2gl-w1/wo2-cli`)

**Boundary:** `cli/src/core/resolver/`, `cli/src/core/validator/`, `cli/src/data/manifests.json`
(through `npm run build:manifests`), CLI tests, fixtures and goldens, and one new real-U8G2 test.

- [ ] Ruling 6: the drawn extent of a literal sweep, from an integer port of `u8g2_draw_arc`,
      keyed by the attributes `start_angle`/`end_angle`, never the tag.
  - A bound angle gives the whole circle.
  - Document it like `SEGMENT_EXTENTS`.
- [ ] A real-U8G2 sweep (the `test_rbox_bound.cpp` pattern) that writes the true pixel box for
      a grid of radii and angles. A CLI test holds the port to that table, so a U8G2 bump that
      moves a pixel fails.
- [ ] Ruling 7's diagnostics, each with a test, in the validator's existing style and codes
      where one fits.
- [ ] A fixture project with literal, bound and quarter-at-the-corner arcs. Its goldens and
      the editor-registry goldens are regenerated. Diff them: only the new element's entries
      may appear. Anything else stops the work.
- [ ] Acceptance: the corner quarter arc validates, and the same arc 1 px further out does not.

# WO3 — designer (`u8g2gl-w1/wo3-designer`)

**Boundary:** `designer/src/editing/`, the canvas outline and handle code, designer unit, e2e
and scenario tests. No tag-specific code ([D-17]).

- [ ] Confirm the palette and property panel offer the arc with no code: name, icon and fields.
- [ ] The canvas outline is the drawn extent.
- [ ] Resize treats the arc as a centre and a radius (ruling 8).
  - The partial-reach edge rule is yours to design.
  - Write down the rule you chose in the module header, with unit tests.
  - The opposite edge must stay put.
- [ ] **Angle handles** (ruling 8): one at each end. A drag writes whole degrees as one undo
      stop. A bound angle refuses with its reason. Unit and e2e tests.
- [ ] A scenario step (S-1 harness, UI only) that drops an arc, drags both handles, and checks
      `validate` 0/0 and the frame.

# WO4 — versions, docs, review (`u8g2gl-w1/wo4-docs-review`)

- [ ] Runtime minor bump and CLI minor bump, from whatever `main` holds at your base, in every
      place the last bump touched. **Schema unchanged** (owner decision).
- [ ] Regenerate the goldens and diff them. Only version-stamp lines may move, plus WO2's new
      fixture.
- [ ] `ChangeLog` entries in the U8G2 format, naming U8G2 2.36.18.
- [ ] Sync the xtensa corpus stamps as earlier PRs did. Do not install PlatformIO platforms.
- [ ] Docs:
  - design_spec §6.2's table and the angle convention, stated explicitly;
  - §7.2's extent rule, which now covers arcs;
  - Appendix A's geometry list;
  - ui_spec's status column.
- [ ] Spawn the `readability-reviewer` on W-1's diff against your base. Resolve P1–P3, and
      decide P4 with reasons.
- [ ] A final run of every suite, one at a time:
  1. home-path guard
  2. CLI, lint and tsc
  3. goldens
  4. C++
  5. Wasm, then `build:e2e`
  6. designer unit
  7. e2e
  8. scenarios
  9. production and its no-hook grep
  10. `check-package.mjs`
  11. the xtensa cross-compile, if the toolchain is present; if not, say so

# Report

Write a completion report at the end of this file, in S-2's shape:
- provenance, read from PROJECT.md;
- commits per branch;
- versions before and after;
- suites before and after, with counts;
- the golden diff summary;
- the resize rule you chose;
- the thickness-sweep result;
- anything you stopped on.
