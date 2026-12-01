---
name: e-4b-wo1-wo4
description: Work Orders of E-4b — saved widget frames and the gallery, collection rows in a preview, Run for a widget on its own with cap-overflow reporting, and docs with versions
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branches beyond the four named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - Extract to widget;
  - editing C++ in the designer (ui_spec §14);
  - DB-1, the departures-board project, which another worker builds in another repository;
  - anything in either foundation repository.

Execute **WO1, then WO2, then WO3, then WO4**.

**Parent project:** `e-4b-widget-gallery` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-E-4b.md](PLAN-E-4b.md), the E-4b section.
- **Read first:** the whole of PROJECT.md and PLAN-E-4b.md. The owner's approval is recorded in both
  status logs (rule 00).
- **Read the E-4 records too:** [../e-4-widget-editing/PLAN-E-4.md](../e-4-widget-editing/PLAN-E-4.md)
  (rulings 1–8, and ruling 2's revision for the fluid free frame) and the worker reports at the end
  of [../e-4-widget-editing/WORKORDERS-E-4.md](../e-4-widget-editing/WORKORDERS-E-4.md). E-4b builds
  directly on that code.
- **Spec:** ui_spec §7.2 (the element context, the frames), §11 (sample data), the test-run section;
  design_spec §9.4 and §13.7 (`<data>` and the editor fill path).
- **Read the code you build on:** `cli/src/core/preview/` (`widget-preview.ts`, `widget-usages.ts`,
  `contentExtent()`), `designer/src/project/widget-frames.ts`, `designer/src/ui/widget-frame-picker.tsx`,
  `designer/src/pipeline/live-pipeline.ts` and `edit-loop.ts`, `designer/src/samples/`,
  `designer/src/test-run/`, and how the design server reads and watches `samples/`
  (`cli/src/node/design/`).

# Where you work

- **Worktree:** `../U8G2GL-e4`, on `u8g2gl-e4b/wo1-saved-frames`, based on main at `566a126` with
  no upstream set. Its first commit holds these PA records.
  - Cut each later branch from the previous tip with `git checkout -b <name>`:
    `u8g2gl-e4b/wo2-preview-rows`, then `u8g2gl-e4b/wo3-widget-run`, then `u8g2gl-e4b/wo4-docs`.
- **Boundary:**
  - **Designer:** `designer/**`.
  - **CLI core:** `cli/src/core/preview/**`, and the core's sample-data model wherever it lives,
    for the new file's shape and checks. Small additive helpers elsewhere in the core are allowed;
    say what and why in the report. **The generator's output must not change.**
  - **Design server:** `cli/src/node/design/**`, for reading, writing and watching
    `samples/widget-previews.json`, and the test-run harness for WO3.
  - **Tests and fixtures** these changes need. **Docs and versions** in WO4.
  - **Not touched:** the runtime (`include/`, `src/`), `wasm/` (including `bridge.cpp`), the schema
    and its version (0.7), the emitted output (every golden stays byte-identical), `extern/`, either
    foundation repository.
  - If a step seems to need anything outside the Boundary, or a design choice this plan doesn't
    settle, **stop and report**.
- **Install:** run `npm ci` in `cli/` before `npm ci` and any build in `designer/`. Fetch nothing
  else from the network.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** put scratch files in `tmp/`. Any CLI `--out` path stays inside the worktree's `tmp/`.
- **Baselines:** record them first, running the suites one at a time. At `131af88` the PA saw:
  CLI 3354 (CLI integration tests hitting vitest's 5 s limit under load, passing alone), designer
  unit 375, e2e 187, production 3/3 (after `npm run build`), check-package PASS.
  - **Framework editor Wasm:** build it (`emcmake cmake -B build-wasm -DCMAKE_BUILD_TYPE=Release &&
    cmake --build build-wasm -j8`) before `npm run build:e2e`, if `build-wasm` is missing or stale.
  - **e2e:** it needs `npm run build:e2e`, never the production build. A production `npm run build`
    overwrites the e2e build, so always rebuild `build:e2e` before `test:e2e`, and run
    `npm run build` before `test:e2e:production`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` must leave every file unchanged.
  - **Emscripten:** `source ~/Documents/Projects/departures-board/tools/layoutsim/emsdk/emsdk_env.sh`.
    Never commit that path.
  - **Known flakes,** still to be reported if they fail: e2e `performance.spec.ts:168`,
    `drag-performance.spec.ts:189` and `design-hidden.spec.ts:144`; CLI integration tests hitting
    vitest's 5 s limit under a full parallel run.
  - **Never run two suites at once.** In E-4, running a unit test during e2e cleared
    `designer/test-results/` and failed two e2e tests.
  - **Load:** the machine may be heavily loaded by other processes, including the DB-1 worker.
    Re-run any failure alone before judging it.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. The home-path guard (`node scripts/check-home-paths.mjs`) must pass.
- **Browsers:** Playwright runs headless, with `--no-open`. Never open a window, an editor, Finder or
  an OS file dialog on the owner's desktop.
- **Ports:** the owner's demo server listens on 5321, and the PA's on 5399 and 5401. Never bind them,
  never stop them.
- **Flakes:** if any test fails, re-run it alone and report both runs. Do not weaken a test to pass.
- **Versions:** never tag, never publish. Bump only in WO4: CLI 0.30.0. Runtime and schema
  unchanged.

# WO1 — saved frames and the gallery (`u8g2gl-e4b/wo1-saved-frames`)

- [ ] **The file.** `samples/widget-previews.json` holds, for each widget tag, an ordered list of
      named frames: `name`, `width`, `height`, and `props` (values for the widget's props, by
      name). A version field, so the shape can grow (WO2 adds rows). It sits beside the sample
      sets in `samples/` and, like them, is never read by `generate` or `validate`: prove that
      with a test. Its own checks run in the designer and report as Problems located in the JSON:
      an unknown widget, an unknown prop, a value of the wrong type, a size outside 1×1 to the
      frame cap, and a duplicate name. A missing file is not an error; an unreadable one is one
      Problem, and the designer carries on without saved frames.
- [ ] **Reading and writing.** Through the served `ProjectFileSystem`, as sample sets are: an
      external edit on disk shows at once, and a save conflict is handled the way sample sets
      handle it. The designer writes it with a stable key order and indentation, so a save that
      changes one frame is a small diff.
- [ ] **The frame picker.** It lists saved frames after the usages and before the free frame.
      **Save frame…** on the free frame asks for a name and saves its current size and prop values.
      A saved frame can be renamed, deleted, and updated from the current free frame. Choosing a
      frame stays view state in this browser, as in E-4; only saving writes the file. Editing the
      prop values while on a saved frame changes the preview; **Update** writes them.
- [ ] **The fluid frame.** A saved frame is a fixed size: it does not grow as the free frame does
      (E-4 ruling 2, revised). A child placed past its edge is drawn hatched and reported, as on a
      screen.
- [ ] **The gallery.** A canvas toolbar toggle in the widget context shows every saved frame, and
      each usage, at once: one tile per frame, drawn through the same synthetic-screen preview,
      labelled with its name and size, and laid out to fit the canvas. Tiles are read-only; clicking
      one makes it the current frame and leaves the gallery. An edit made in the single view is
      redrawn in every tile when the gallery next shows.
- [ ] **Tests:** unit (the file's checks, read and write, the picker's list order), e2e (save a
      frame, see it in the picker and the gallery, rename and delete it, an external edit on disk
      shows), and the `generate`/`validate` test above.

# WO2 — collection rows in a preview (`u8g2gl-e4b/wo2-preview-rows`)

- [ ] **Rows in a frame.** A saved frame, and the free frame, can carry rows for each `<data>` the
      widget declares (directly or through a nested widget), in the same row shape the sample sets
      use. The file's checks extend to them: the declared fields and types, and the capacity.
- [ ] **Usage frames** take their rows from the active sample set for that instance, so a usage
      previews exactly as its screen does.
- [ ] **Filling.** The synthetic instance is filled through the editor registry's fill path, the
      one sample sets use (E-3a), never a second route.
- [ ] **Editing rows.** With nothing selected in the widget context, the panel edits the current
      frame's rows with the same rows editor the samples view uses.
- [ ] **Tests:** unit; a parity test that a widget previewed at a usage, with that usage's sample
      rows, draws exactly the pixels of the instance's region on its screen (extend
      `widget-preview-parity.test.ts`); e2e (add rows to a saved frame and see them drawn).

# WO3 — Run for a widget, and overflow at the cap (`u8g2gl-e4b/wo3-widget-run`)

- [ ] **Run in the widget context.** Today Run is disabled there with a reason (E-4 ruling 7). Enable
      it: the current frame's synthetic screen, with its prop values and rows, through the same
      firmware-target harness a screen uses, and the same verdict (parity or mismatch, with the
      mismatch drawn). When the gallery is showing, Run checks every tile and reports each one.
- [ ] **Overflow at the cap.** A child that overflows the free frame even at the cap is a Problem at
      the child's line in the manifest, once, not filtered out with the preview's other overflow
      results. Say in the report which preview problems are still filtered, and why.
- [ ] **Tests:** unit; e2e (Run on a widget frame gives parity; Run on the gallery reports each
      tile; the cap-overflow Problem appears and clears when fixed).

# WO4 — docs, versions and review (`u8g2gl-e4b/wo4-docs`)

- [ ] **Docs:** ui_spec §7.2 (saved frames, the gallery, rows, Run; replace E-4's "nothing saved"
      wording and its "later" notes), §11 (the new file beside the sample sets), and the test-run
      section; implementation_plan's E-4 row (E-4b delivered); the ChangeLog.
- [ ] **Versions:** CLI 0.30.0. Runtime and schema unchanged. Goldens unchanged (they are stamped
      `0.0.0-golden`).
- [ ] **Review:** run the readability review over the whole diff from `566a126` and fix its P1 and
      P2 findings; list the rest in the report.

# Completion report

Append it here under `## Report (worker, <date>)`:
- commits per WO;
- every suite's result, and every flake with both runs;
- that the goldens are unchanged;
- the shape of `samples/widget-previews.json`, with an example;
- which preview problems are still filtered, and why;
- anything found outside scope;
- deviations, and choices the plan didn't settle.
