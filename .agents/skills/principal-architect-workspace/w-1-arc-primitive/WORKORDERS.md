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

# Completion report (worker, 2026-12-24)

**Provenance.** Read from PROJECT.md's status log before work began. The owner's verbatim "Approved, proceed" (2026-12-17) covers the decomposition and no schema bump. The PA's 2026-12-23 entries move the plan to the [D-23] layout on `main` @ `6b818075` and record ruling 9, after the worker's WO1 stop.

## Commits

Each branch is cut from the one before it. Nothing is pushed, tagged or published.

| WO | Branch | Commits |
|---|---|---|
| (PA) | `u8g2gl-w1/wo1-draw-arc` | `b8f55343`, `6d6d814b`, `e7e7e695` (ruling 9) |
| WO1 | `u8g2gl-w1/wo1-draw-arc` | `11406672` |
| WO2 | `u8g2gl-w1/wo2-cli` | `747099a6` |
| WO3 | `u8g2gl-w1/wo3-designer` | `59ee551a` (resize rule, angle handles, unit tests), `e9881f80` (e2e, scenario step) |
| WO4 | `u8g2gl-w1/wo4-docs-review` | `ff59f90e` (versions, goldens, ChangeLog, docs), `dfe9e210` (review fixes), and this report |

## Versions

| | Before | After |
|---|---|---|
| Schema | 0.7 | 0.7 (unchanged, by the owner's decision) |
| Runtime | 0.28.0 | 0.29.0 (`library.json`, `CMakeLists.txt`, `src/core/u8g2gl_version.h`) |
| CLI | 0.46.1 | 0.47.0 (`cli/package.json` and its lock; `runtime-version.json` 0.29.0) |

- **ChangeLog:** new `runtime v0.29.xx` and `cli v0.47.xx` entries. The runtime entry names U8G2 2.36.18.
- **Tags:** neither 0.28.0 nor 0.46.1 had a tag, so these are the next unreleased versions.

## Suites, before and after (one at a time)

| Suite | Before (`6d6d814b`) | After (`dfe9e210`) |
|---|---|---|
| Home-path guard; source-header check | clean; 0 findings | clean; 0 findings |
| CLI `npm test` | 3947 passed (194 files) | 3995 passed (197 files) |
| CLI lint and tsc | clean | clean |
| Goldens | refresh after WO4: empty diff | the same |
| C++ ctest | 800/800, 1 skipped (`SizeOfReport.ThirtyTwoBitTarget`), 0 warnings | 819/819, the same skip, 0 warnings |
| Wasm editor build; `node --test wasm/test/*.test.mjs` | builds, 0 warnings | builds, 0 warnings; 9/9 |
| `build:e2e` | builds | builds |
| Designer unit | 500 passed, 1 failed (see below) | 514 passed |
| Designer e2e | 259 passed (after the browsers were installed) | 263 passed |
| Scenarios (`test:scenarios`) | not run before | anchor tests 17/17, UI-only check clean, 4/4 scenarios |
| Production build: no-hook grep; `test:e2e:production` | not run before | clean; 3 passed |
| `check-package.mjs` | not run before | PASS, `u8g2gl-0.47.0.tgz`, 16,178,664 bytes, 920 files |
| xtensa (PlatformIO MCP, build only) | not run before | `esp32dev_std17` and `esp32dev_injected` build; both `ctl_` controls fail, as CI requires (see findings) |

- **The designer unit "before" failure** was `palette-icons.test.ts`, which counted 16 framework manifests. WO2's arc made it 17, and the count is updated in WO3.
- **The first e2e baseline** failed all 259 tests at browser launch, because Playwright 1.64.0's browsers were not installed. The owner approved installing them; the run after that passed 259/259.

## Goldens

**WO2.** No firmware golden moved. The editor registries of every fixture and scenario gained the `u8g2gl_arc` entries, and `drawing_count` went from 8 to 9. A new `arc-project` fixture has its own goldens.

**WO3.** The settings scenario's fixture, `final-brightness.pbm` and generated output were rewritten with `U8G2GL_SCENARIO_UPDATE=1`. The changes are:
- one `<u8g2gl_arc>` line in its screen;
- one `u8g2gl_draw_arc` call;
- its scene entry;
- the frame.

**WO4.** A refresh changed 24 `u8g2gl_generated_config.h` files, in two lines each: `U8G2GL_REQUIRE_RUNTIME_AT_LEAST(0, 28, 0)` became `(0, 29, 0)`, and the floor in its `#error` text moved to match. A second refresh left an empty diff.

**The xtensa corpora were left unchanged.** Their stamps are the schema (0.7, unchanged), the generator (`0.0.0-golden`) and a legacy two-argument floor (`corpus` 0.13, `ctl_corpus` 0.7). No runtime bump since 0.13 has moved that floor, so nothing was synced. The PA may want the floor moved, as S-2 did.

## The resize rule (WO3)

The rule is in the header of `designer/src/editing/shape-resize-rules.ts`.

1. Read the box's reach from the drawn extent: at radius *r*, it reaches `before` pixels before the centre and `after` pixels after it.
2. Moving one edge by *d* sets the radius to `max(1, round(r + d·r/(before + after)))`.
3. Move the centre so the opposite edge stays on its exact pixel. The new edge is measured by `drawnExtent` at the new radius, the same function that draws the outline, not by the fraction.

For a whole circle or a quadrant, this gives the old rule. An axis the box does not reach along refuses.

The unit tests check that the opposite edge stays exactly in place for a 135 → 45 arc of width 2, at radii 12 and 20, under six moves of different handles and deltas. The moving edge lands within one pixel of the pointer.

**Angle handles** (`designer/src/editing/arc-angles.ts`):
- They are offered by manifest attributes (`start_angle`, `end_angle`), never by tag.
- Each sits on the circle through the middle of the arc's thickness.
- A drag writes the pointer's angle in whole degrees, unsnapped, as one undo stop.
- The start is written in 0–359 and the end in 1–360, so the end of an arc starting at 0 can be dragged to the whole ring.
- Where the two handles coincide, the end handle is on top.
- A bound or computed angle refuses with its reason, and the property panel shows it.
- An unwritten angle is inserted, and removed again if the drag ends where it began.

## The thickness sweep (ruling 3)

`ArcPixels.ThickArcHasNoHoles` drew against real U8G2:
- widths 1–6;
- radii 6, 10, 15, 20, 25 and 31;
- sweeps {0, 360}, {0, 90}, {135, 45}, {30, 300}, {200, 250} and {315, 45}, with a 4° margin at each end.

It found no holes and no stray pixels. The TypeScript extent port matched all 4096 entries of the real-U8G2 box table on its first run.

## Readability review

The `readability-reviewer` reviewed W-1's diff against `6b818075` and found P1 0, P2 0, P3 4, P4 5.

**All four P3 findings are fixed** in `dfe9e210`:
- Bare PA tags in new lines are replaced by section references.
- The angle limits cited an unrelated "ruling 7"; they now cite §6.2 and check 3d.
- `writtenAngle`'s doc comment now says what it holds.
- The suggested normalised angle uses `ARC_ANGLE_MAX`.

**Two P4 findings were taken:** `propValue` replaces a local `valueOf`, and `drawArc` is dated to U8G2 2.35.30 in Appendix A.

**Three P4 findings were declined:**
- **Sharing the "declares both angles" predicate:** three call sites in three layers already share the attribute names through `ARC_SWEEP_ATTRIBUTES`, so the names cannot drift.
- **Naming 256, 360 and 180 in `u8g2gl_draw.cpp`:** the banner beside the conversion derives the formula.
- **The dated note in ui_spec:** it follows ui_spec's own dated-provenance convention.

## Stops, deviations and findings

- **Stop 1 (WO1).** The order said 0 → 360 should set the same pixels as `drawCircle`, which is false in U8G2 2.36.18. PA ruling 9 resolved it: the full sweep stays `drawArc(…, 0, 0)`, tested against its own ring.
- **Stop 2 (WO3).** Playwright's browsers were missing. The owner approved installing them and the work resumed.
- **The scenario drags after a save.** A just-dropped arc is drawn on a stale editor build ("save to rebuild") until it is saved, so the scenario saves and passes a milestone before dragging the handles.
- **ui_spec's "status column".** ui_spec's only status column is §15's schema-requirements table, which W-1 does not touch, so I documented the arc in ui_spec §8 instead: resizing, the angle handles, and a "Drag angle" row in the movement table.
- **Pre-existing, outside W-1: the xtensa positive controls fail for the wrong reason.** Both `ctl_` environments fail on `core/u8g2gl_version.h: No such file or directory`, not on the overload ambiguity they are meant to detect. This looks like a result of L-1b's layout change: `ctl_corpus` includes from `src/`, but the `pre_fix` library it compiles against has the old flat layout. CI's "must fail" check still passes, but the control no longer proves anything. This needs fixing in a separate project.
