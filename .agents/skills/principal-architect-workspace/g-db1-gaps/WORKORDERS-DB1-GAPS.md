---
name: db1-gaps-wo1-wo4
description: Work Orders of DB1-GAPS — a ticking time subject, sample sets that fit screens, off-panel geometry as a warning, the overflow attribute, and docs with versions
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branches beyond the five named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-1 itself (the departures-board replica), which the PA issues as WO5 once WO1–WO4 are verified;
  - the legacy quirks, or gaps 5, 7, 14, 15 and 16;
  - anything in `../U8G2GL-e4` (the owner's design server runs from it), or either foundation
    repository.

Execute **WO1, then WO1b, then WO2, then WO3, then WO4**.

**Parent project:** `g-db1-gaps` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-DB1-GAPS.md](PLAN-DB1-GAPS.md).
- **Read first:** the whole of PROJECT.md and PLAN-DB1-GAPS.md. The owner's approval is recorded in
  both status logs (rule 00).
- **Why each gap exists:** [../db-1-departures-replica/PROJECT.md](../db-1-departures-replica/PROJECT.md),
  the status log rows for WO2–WO6.
- **Spec:** design_spec §7.2 and [D-20] (geometry), §11.3 (clipping), §15; ui_spec §11 (sample
  data, the set switcher, test runs), §15.
- **Read the code you build on:**
  - `wasm/bridge.cpp` (`host_time_subject`, how sample values are applied, the frame clock and
    the freeze toggle) and `wasm/harness.cpp` (`runScreen()`, `s_now_ms`);
  - `cli/src/core/validator/validate-geometry.ts` (rule 3);
  - the runtime's clip scope (`include/`, `src/`);
  - the designer's sample-set model, the Data dropdown, and `designer/src/test-run/`.

# Where you work

- **Worktree:** `../U8G2GL-gdb1`, on `u8g2gl-gdb1/wo1-clock`, based on main at `1aa8f5f` with no
  upstream set. Its first commits hold these PA records. `extern/u8g2` is already checked out.
  - Cut each later branch from the previous tip with `git checkout -b <name>`:
    `u8g2gl-gdb1/wo1b-sample-scope`, `u8g2gl-gdb1/wo2-off-panel`, `u8g2gl-gdb1/wo3-overflow`, then
    `u8g2gl-gdb1/wo4-docs`.
- **Boundary:** the runtime (`include/`, `src/`), `wasm/`, the CLI (`cli/src/**`), the designer
  (`designer/**`), the schema files for `overflow` (WO3 only), tests and fixtures, and the docs and
  versions in WO4.
  - **Not touched:** `extern/`, the foundation repositories, the departures-board repositories.
  - **The generator's output** changes only in WO3, and only for an element with
    `overflow="visible"`. Every existing golden stays byte-identical until WO4's runtime bump.
  - If a step seems to need anything outside the Boundary, or a design choice this plan doesn't
    settle, **stop and report**.
- **Install:** run `npm ci` in `cli/` before `npm ci` and any build in `designer/`. Fetch nothing
  else from the network.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** put scratch files in `tmp/`. Any CLI `--out` path stays inside the worktree's `tmp/`.
- **Baselines:** record them first, running the suites one at a time. At `9ca0cd7` (the tree
  `1aa8f5f` merged) the PA saw: CLI 3362, designer unit 406, e2e 203, production 3/3,
  check-package PASS, plus ctest and the Wasm tests.
  - **Framework editor Wasm:** this worktree is new, so build it (`emcmake cmake -B build-wasm
    -DCMAKE_BUILD_TYPE=Release && cmake --build build-wasm -j8`) before `npm run build:e2e`, and
    rebuild it after every change under `wasm/`, `include/` or `src/`.
  - **e2e:** it needs `npm run build:e2e`, never the production build. A production `npm run build`
    overwrites the e2e build, so always rebuild `build:e2e` before `test:e2e`, and run
    `npm run build` before `test:e2e:production`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` must leave every file unchanged,
    until WO4 (below).
  - **Emscripten:** `source ~/Documents/Projects/departures-board/tools/layoutsim/emsdk/emsdk_env.sh`.
    Never commit that path.
  - **Known flakes,** still to be reported if they fail: e2e `performance.spec.ts:168`,
    `drag-performance.spec.ts:189` and `design-hidden.spec.ts:144`; CLI integration tests hitting
    vitest's 5 s limit under a full parallel run.
  - **Never run two suites at once.**
  - **Load:** the machine may be loaded by other processes. Re-run any failure alone before
    judging it.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. The home-path guard (`node scripts/check-home-paths.mjs`) must pass.
- **Browsers:** Playwright runs headless, with `--no-open`. Never open a window, an editor, Finder or
  an OS file dialog on the owner's desktop.
- **Ports:** use 5410–5419 for any design server you start. The owner's demo server is on 5321 and
  the PA's on 5399 and 5401: never bind them, never stop them.
- **Flakes:** if any test fails, re-run it alone and report both runs. Do not weaken a test to pass.
- **Versions:** never tag, never publish. Bump only in WO4. Never change the schema version.

# WO1 — the clock (G3) (`u8g2gl-gdb1/wo1-clock`)

- [ ] **The rule.** A time subject's sample value (seconds, ui_spec §11.1) is its value at t = 0.
      At time t it reads `sample + floor(t / 1000)`, in the subject's own unit. With no set, the
      initial value plays the same part.
- [ ] **The canvas.** The bridge's time subject advances with the frame clock (`u8g2gl_tick_now()`)
      by that rule, and notifies its observers only when its value changes (once a second), as an
      application setting it from an RTC would. Switching set or screen restarts t at 0, as the frame
      clock does today. **The freeze toggle pins t = 0**, for the time subject as for the frame clock.
- [ ] **Run.** The harness applies the same rule at every `runScreen()` time, so the firmware's
      frame at t and the canvas's frame at t agree. Read how Run produces the canvas side of a case
      and make both sides use the one rule; say in the report where each side computes it.
- [ ] **Tests:** a Wasm test of the bridge's subject across a second boundary; a harness test of a
      seconds clock at 0, 999, 1000 and 61000 ms; an e2e test that a clock on the canvas changes
      without input and holds while frozen; Run on a fixture with a seconds clock, across 0–3 s,
      at parity.

# WO1b — sample sets fit screens (G13, Q4a) (`u8g2gl-gdb1/wo1b-sample-scope`)

- [ ] **Fit.** A set may carry an optional top-level `"screens": [...]` of screen files, keyed as
      `rows` is (the screen's project-relative file, forward slashes). Then:
      - with `screens`, the set fits exactly those screens;
      - without it, the set fits every screen its `rows` name;
      - with neither, it fits every screen, so existing projects behave as today.
      The format version stays 1: the member is optional and older designers report it as
      `U8G2GL_SAMPLE_SHAPE`, a warning, and still apply the set.
- [ ] **Checks**, located in the set file as today: a `screens` entry the project does not read
      is `U8G2GL_SAMPLE_UNKNOWN_SCREEN`; a `screens` that isn't an array of strings is
      `U8G2GL_SAMPLE_SHAPE`; rows for a screen that `screens` leaves out are a new warning,
      `U8G2GL_SAMPLE_SCREEN_NOT_LISTED`.
- [ ] **The Data dropdown** lists, after *no sample set*, the current screen's own sets, then the
      rest under an *Other sets* heading. The ⌥] / ⌥[ cycle follows the same order.
- [ ] **The default set.** The choice is made per screen, for the session. A screen whose set was
      never chosen opens on its **first own set** in that order. A screen with no own sets opens on
      *no sample set*. Choosing *no sample set* is a choice and is kept. The Sample data view's
      active set is the current screen's choice.
- [ ] **Run** checks each screen with the initial values and with each of its own sets. The
      widget context's Run is unchanged.
- [ ] **ui_spec §11.1 and §11.4** amended for all of the above.
- [ ] **Tests:** unit tests of fit (all three cases) and of each check; e2e tests of the grouped
      dropdown, the default set on opening a screen, and a kept *no sample set*; Run's case count
      on a fixture with scoped sets.

# WO2 — off-panel geometry (G1, Q1a) (`u8g2gl-gdb1/wo2-off-panel`)

- [ ] **The rule.** In validator rule 3, a **top-level** element of a screen whose box extends past
      the display's far edge (right or bottom) is a new warning, `U8G2GL_OFF_PANEL`, located at the
      element, naming the axis and the pixels past the edge. It keeps its declared size: its
      children, paging and centring use that size.
- [ ] **Unchanged:** starting before the display's origin, a negative size, and any element past
      its **parent** container's edge stay errors. Rule 3b (what is drawn) follows the same split.
- [ ] **`generate`** accepts the warning and emits code as for any element.
- [ ] **The runtime** clips the element's drawing to its box intersected with the panel. Prove with
      ctest that a box past the panel draws only the on-panel part and never writes outside the
      buffer.
- [ ] **The designer** shows the off-panel part hatched as today, but as a warning in Problems and
      on the canvas, not an error, and it no longer blocks Run.
- [ ] **ui_spec §15 and design_spec [D-20]** amended.
- [ ] **Tests:** validator tests (past the right edge, past the bottom, before the origin stays an
      error, past a parent stays an error); a fixture that validates with the warning, generates,
      and draws clipped, with Wasm parity; goldens unchanged.

# WO3 — `overflow` (G9, Q3a) (`u8g2gl-gdb1/wo3-overflow`)

- [ ] **The attribute.** `overflow="clip|visible"`, optional, default `clip`, on every element that
      has a box. Add it to the schema files for 0.7 **without changing the schema version**; an
      unknown value is an error at the attribute.
- [ ] **Meaning.** `visible` sets the element's clip to its **parent's** clip instead of its own
      box, so it can draw past itself but never past its container or the panel. Its children
      clip as they do today, to their own boxes.
- [ ] **Generator:** emitted only when not the default, so every existing golden stays
      byte-identical.
- [ ] **Runtime:** the clip scope takes the parent's clip for `visible`.
- [ ] **Wasm bridge** and the scene follow the same rule, so the canvas and Run agree.
- [ ] **Designer:** a field in the inspector beside the element's geometry, with the default
      shown; the XML completion knows the attribute.
- [ ] **design_spec §11.3** amended.
- [ ] **Tests:** parser and validator tests; a generator fixture with `overflow="visible"`; ctest
      that a `visible` element draws past its box but not past its parent; Wasm parity; e2e for the
      inspector field.

# WO4 — docs, versions and review (`u8g2gl-gdb1/wo4-docs`)

- [ ] **Docs:** check that every amended section reads as one account (ui_spec §11 and §15,
      design_spec [D-20], §11.3), and the ChangeLog.
- [ ] **Versions:** runtime 0.18.0, CLI 0.31.0. The runtime bump moves the floor that every golden
      states (`U8G2GL_REQUIRE_RUNTIME_VERSION`), so refresh the goldens and **show that the only
      line that changed in each is that floor**.
- [ ] **Review:** run the `readability-reviewer` agent over the whole branch's diff against `main`
      and fix what it finds.
- [ ] **Final run:** every suite, one at a time: CLI, ctest, Wasm tests, designer unit, e2e,
      production e2e, check-package, the home-path guard.

# Completion report

As your final message: the commits on each branch, the baselines and final suite results, what
you added outside the Boundary's obvious places and why, every flake with both runs, and anything
you stopped on.

# WO5 — PA verification fix (`u8g2gl-gdb1/wo4-docs`, on top of `beddc71`)

The PA verified WO1–WO4 at `beddc71`: every suite passes (two load flakes, each passing alone
twice), and the existing goldens changed only in the runtime floor. One finding, which is the
PA's wording, not the worker's error:

- [ ] **Remember the set choice per browser again.** Before WO1b, the active set was remembered per
      browser under `u8g2gl.samples:<project>`, like every other view choice in the designer
      (ui_spec §6: expanded screens, hidden elements, the editor split). WO1b's "for the session"
      dropped that, so a reload loses every choice. Keep the per-screen choice, and remember it per
      browser, by project and screen file, under the same key's prefix.
      - A remembered name whose set no longer exists, or a screen never chosen, opens on the
        screen's first own set, as now. A remembered *no sample set* is kept.
      - Rename and delete update the remembered choices as they update the session's.
      - Where storage is unavailable, it works as now and is simply not remembered.
      - Restore the e2e tests that seeded the stored choice, in the new shape, and add one that
        a choice survives a reload.
      - ui_spec §11, §11.4 and [U-6] amended: "remembered per browser, by project and screen".
- [ ] Re-run designer unit and e2e, one at a time. Commit on `u8g2gl-gdb1/wo4-docs`, and report.
