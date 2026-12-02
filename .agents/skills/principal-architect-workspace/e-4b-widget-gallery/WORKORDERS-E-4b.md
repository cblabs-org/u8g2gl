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

## Report (worker, 2026-12-02)

**Provenance.** I checked it before starting. The work order names `e-4b-widget-gallery`, and both PROJECT.md and PLAN-E-4b.md record the owner's "Approve as recommended". The session hit a usage limit during WO3 and resumed from the PA's snapshot of the worktree. Nothing was lost.

### Commits

The branches are stacked from `ccf6649`. Nothing was pushed, tagged or published.

| WO | Branch | Commit |
|---|---|---|
| WO1 | `u8g2gl-e4b/wo1-saved-frames` | `192dc81` feat(designer): saved widget frames and the gallery |
| WO2 | `u8g2gl-e4b/wo2-preview-rows` | `1916b70` feat(designer): collection rows in a widget's preview |
| WO3 | `u8g2gl-e4b/wo3-widget-run` | `3f71025` feat: Run for a widget on its own, and overflow at the frame cap |
| WO4 | `u8g2gl-e4b/wo4-docs` | `48131c6` docs, CLI 0.30.0 and the review fixes; then this report |

### Suites

Every suite ran on its own, with Emscripten 5.0.3 sourced.

**Baselines at `ccf6649`:**

| Suite | Result | Notes |
|---|---|---|
| CLI | 3352/3355 | The 3 failures were vitest 5 s timeouts in `generate.test.ts` and `generate-convert.test.ts`. Both files pass alone (33/33). |
| Designer unit | 376 | |
| e2e | 191/191 | |
| Production | 3/3 | |
| check-package | PASS | 0.29.0 |

**At the WO4 tip (`48131c6`):**

| Suite | Result | Notes |
|---|---|---|
| CLI lint | clean | `eslint` and `tsc -p tsconfig.test.json` |
| CLI | 3361/3362 | See flake 1 below. |
| Designer unit | 400/400 | |
| e2e (`build:e2e`) | 201/201 | |
| Production (`npm run build`) | 3/3 | |
| check-package | PASS | `u8g2gl-0.30.0.tgz`, 877 files; the editor-wasm and test-run builds succeeded |
| Home-path guard | passes | |
| Goldens | unchanged | `refresh-goldens.mjs` left every file as it was. |
| Preview parity (`widget-preview-parity.test.ts`) | 5/5 | Now includes departures, whose C++ collections are drawn with the `worst-case` set's rows: 3 usages with rows, 19424 lit px, 0 differ. With the usage's `<column>`s withheld, 16 frames differ, so the test is sensitive to them. |

**Flakes.** Each failure was re-run alone.

1. **CLI, final run:** my new `sample-sets.test.ts` › "reads, writes and watches the saved-frames file" timed out its 2 s event wait under the full parallel run. It passed alone 3 times out of 3. Its pre-existing sibling, "reports an external edit, an added set and a removed one as events", failed the same way in the WO2 full run and also passed alone 3 times out of 3. Both are load-sensitive waits on a filesystem event. I did not lengthen either wait.
2. **e2e, WO1, WO2 and WO3 runs:** `design-hidden.spec.ts:144`, the known flake, failed in each of those full runs. It passed alone each time (3 times out of 3 after WO2), and it passed in the final full run.
3. **e2e, WO2 run, 3 more failures that I caused:**
   - The tests were `widget-frame.spec.ts:67`, `widget-frame.spec.ts:87` and `widget-rows.spec.ts:55`.
   - I ran a unit test while the e2e suite was running, which cleared `designer/test-results/`. The failures were ENOENT errors on the trace artifacts.
   - All 3 passed when re-run alone. From then on I ran every suite on its own.

### `samples/widget-previews.json`

```json
{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_board": [
      {
        "name": "busy",
        "width": 128,
        "height": 32,
        "props": { "cars": 2, "title": "Platform 4" },
        "rows": {
          "train": [ { "number": 1, "class_type": "first", "wheelchair": true, "bike": false, "loading_pct": 40 } ],
          "list": [ { "cells": ["10:15", "Reading"] } ]
        }
      }
    ]
  }
}
```

- **Frames:** each widget tag holds an ordered list of frames.
- **Size:** `width` and `height` run from 1 to the frame cap.
- **`props`:** each value is written as its JSON type. An int is a number, or a string naming an int const as `#const`. A bool is `true` or `false`. Every other type is a string.
- **`rows`:** these use the row shape of the sample sets. Each collection is keyed by its path from the widget: `.` is the widget's own `<data>`, a `<view>` element is its name, and a nested composite is `a/b`.
- **Writing:** the writer puts the version first, sorts widgets by tag, and writes each frame's members in a fixed order with props and rows sorted by name. A change to one frame therefore changes only that frame's lines.
- **Checks:** the file's problems are reported as `U8G2GL_PREVIEW_*`, and the rows' problems use the sample-set codes. The full table is in ui_spec §11.6.
- **Never compiled:** a CLI test runs `generate` and `validate` with a clean file, a wrong one and a broken one. In all three cases the output is identical and nothing mentions `samples/`.

### Preview problems still filtered, and why

- **Now reported, at the element's line in the manifest:**
  - an overflow in a **saved frame**, naming it ("in the saved frame 'x' of <w>, W×H");
  - an overflow past the **free frame even at the cap**, naming the cap ("in the free frame of <w> at the frame cap, W×H"). It is reported once and clears when fixed. The cap's check runs only when the free frame itself overflows, so a preview without an overflow costs nothing extra.
- **Still filtered:**
  - **An overflow of the free frame below the cap.** A drop, drag or resize grows the free frame to fit, and the author can resize it, so the overflow belongs to the frame, not the widget.
  - **Every other diagnostic that names the synthetic instance** (instance `preview`). These describe the frame's arguments, not the widget's template. Most have no location in the manifest anyway, such as a missing required prop at the instantiation site.
  - **Usage frames.** Their overflow is the project's own, and the project's run already reports it at the screen.

### Found outside scope

1. **A saved frame cannot carry static children (`<column>`).** For a widget configured by them, such as `wd_service_list`, a saved or free frame draws with no columns, and therefore draws nothing. Only a usage frame, which carries the static children written in it, draws the widget fully. Adding static children to the file is a design choice outside this plan. DB-1 will meet this.
2. **The bug report and widget frames.** The report route requires the live frame to be the size of the firmware display. For a widget's mismatch, the designer therefore places the live frame at the top left of an empty display. The report's "differing pixels" count then also counts firmware pixels outside the frame.
3. **Design-server watcher test race.** The pre-existing watcher test writes right after connecting. Under load it can miss the event, which is flake 1 above.

### Deviations, and choices the plan didn't settle

- **Free-frame and saved-frame state:**
  - **Free frame kept separately.** The free frame is stored on its own, under `u8g2gl.widget-free-frames:<project>`, so that choosing a saved frame or a usage doesn't lose it. Without that, "Update from free frame" would have had nothing to update from.
  - **Unwritten edits on a saved frame.** Edits to a saved frame's values and rows stay unwritten until **Update frame**, as the plan says for values, and **Revert** drops them. The toolbar also has **Update from free frame**, as WO1 asked.
  - **Delete asks first.** Delete asks for confirmation inline. Choosing a frame never writes. Save, Rename, Delete and Update each save the file at once. A save refused because the file moved on disk is held as a conflict, as for a sample set.
- **Rows:**
  - **Usage rows.** A usage frame takes the active sample set's rows for the instance only when the instance is written in a screen, because that is all a set can address. In the panel, editing those rows edits the set.
  - **Usage static children.** A usage frame carries the static children written in it. `WidgetUsage.staticChildren` and `previewWidget({ staticChildren })` were added in the core for this. Without them a usage could not "preview exactly as its screen does".
  - **Shared rows editor.** The rows editor is now shared: the Sample data view's grid became `RowsGrid`.
- **Run for a widget:**
  - **Build.** The server stages a second copy (`staged-widget/`). Its screens are replaced by one synthetic screen per frame: `previewScreen()`, written by the new core `previewScreenXml()`, named `widget_frame_<i>`.
  - **Rows and values.** Rows and subject values go through one set, named `frame`.
  - **Comparison.** The firmware draws on the first target's display, so both sides are cropped to the frame before they are compared.
  - **Refusals.** Run is unavailable, with a reason, for a frame larger than that display (possible when another target is bigger), or for an empty gallery.
  - **Overlay.** A mismatch's overlay is drawn only on the single view, never on gallery tiles.
- **Gallery:**
  - **Contents.** The gallery shows saved frames and usages, not the free frame, as the work order lists.
  - **Rendering.** Tiles are rendered at t = 0, on the canvas's module, and drawn again only when what they show changes.
- **Core helpers.** All are additive, in `cli/src/core/preview/`, which is inside the Boundary:
  - `previewScreen()`, `previewScreenXml()` and `previewCollections()`/`rowsKey()`;
  - `frameLabel` and `frameOverflow` on `previewWidget`;
  - `WidgetUsage.staticChildren`.

  Nothing else in the core changed. Generated output is unchanged.
- **Design server.** No change was needed to read, write or watch the file. `cli/src/node/design/test-run/` gained `widget-stage.ts` and the job's `widget` param.

### Readability review

The review covered the TypeScript diff from `566a126`.

- **P1:** none.
- **P2 (fixed):**
  - the `frameLabel` TSDoc example;
  - stale "free frame values" wording in `widget-api-view.tsx` and `property-panel.tsx`.
- **P3 (fixed):**
  - step comments in `checkRows()`, `previewScreenXml()` and the gallery;
  - a named `GALLERY_PADDING`;
  - why-comments on the `widget_frame_<i>` naming the designer shares with the server, on the free-frame merge in `load()`, and on the crop stride.
- **Its observation, fixed as a bug:** renaming a saved frame dropped its unwritten row edits.

**Left as reported:**
- **P4:**
  - rename `FreeValues`/`free-values` to `FrameValues` (its `data-section` is an e2e hook);
  - rename `restoreAfterTestRun()` now that the gallery uses it too;
  - split `executeWidget()`, which is about 140 lines in five numbered steps;
  - one helper for the "saved values with edits over them" merge;
  - one over-long line in `widget-usages.ts`.
- **Observations:**
  - `U8G2GL_TEST_RUN_FRAME` is a bare string, as its siblings are;
  - the static-child shape is declared inline three times.

## WO5: verification fixes (`u8g2gl-e4b/wo4-docs`, on top of `257937b`)

The PA's browser check on 2026-12-02 used a copy of the DB-1 departures project, served from the
WO4 build. It found one defect:

- **Reproduction:**
  1. Open `wd_train_formation`. It has two required props with no default: `font` and
     `icon_font`.
  2. On the free frame, add a row and **Save frame…**. The frame is saved with `"props": {}`.
  3. The preview and the gallery tile draw anyway.
  4. **Run** fails: "✕ test run failed". Problems shows "Missing required attribute 'font' on
     `<wd_train_formation>`" and the same for `icon_font`, both located at
     `screens/screen_widget_frame_2.xml:4:9`. That's a synthetic file the author can't open,
     and it isn't named after their frame.
- **With the two fonts added to the file on disk:** the external edit showed at once, and Run gave
  "✓ parity · 2 cases" over the usage and the saved frame. So the defect is about required props,
  not Run itself.

Fix it within E-4b's Boundary:

- [ ] **A required prop with no default is a frame Problem.** A saved frame that leaves one out
      gets a Problem in `samples/widget-previews.json`, at the frame, naming the prop. On the free
      frame, the panel's free-frame values mark the field as required. Choose a `U8G2GL_PREVIEW_*`
      code and add it to ui_spec §11.6.
- [ ] **The preview and Run agree.** If the preview can't honestly draw a frame that's missing a
      required prop, it says so rather than drawing a substitute. If it does draw a substitute,
      Run uses the same one. Pick one, and say which and why in the report.
- [ ] **Run never reports at a synthetic file.** Run is unavailable for a frame with a frame
      Problem, with the reason. As a backstop, any harness diagnostic located in a
      `screen_widget_frame_<i>` file is re-labelled with the frame's own name ("frame
      one_first_class: …") and located at the frame in `samples/widget-previews.json`, or at
      the usage for a usage frame.
- [ ] **Save frame… seeds required props.** When the free frame has no value for a required prop,
      Save frame… seeds it from the first usage's value, if the widget has a usage. Otherwise the
      field stays empty and the Problem above applies.
- [ ] **Tests:** unit and e2e for each item, including the exact reproduction above against a
      fixture widget with a required font prop and no default.
- [ ] **Re-run** every suite one at a time, plus the goldens and check-package. Append a
      `### WO5 report` to this file.

**Not in this WO, noted for the owner:** a saved frame can't carry static children (`<column>`),
so `wd_service_list` draws nothing in a saved or free frame (the worker's finding 1). That's a
design choice for a later plan.

### WO5 report (worker, 2026-12-02)

The fix is commit `68a8c4c` on `u8g2gl-e4b/wo4-docs`, on top of `d3b9365`. No branch was created and nothing was pushed. I didn't touch `tmp/pa-e4b`.

**The choice: the preview does not draw a frame that's missing a required prop.**
- This covers a saved frame or the free frame that leaves out a prop the widget requires and gives no default for.
- **Why not draw a substitute:** a substitute (U8G2's fallback font for a missing font, say) draws pixels that no instance of the widget ever draws. A test run can't use the same substitute, because `generate` refuses an instance that leaves out a required attribute.
- **What happens instead:**
  - **The canvas** keeps its last frame, dimmed, with a banner naming the prop ("The saved frame 'bare' leaves out the required prop font, which has no default: give it a value, and until then it is neither drawn nor run").
  - **Gallery:** the frame's tile is left undrawn and says the same.
  - **Run** is unavailable with that reason. This is checked before any other reason. With the gallery showing, it applies when any saved frame is missing a required prop.
- **Usage frames are not affected.** They are the project's own instances, which the project's checks already cover.

**What changed, item by item:**
1. **A Problem in the file.** A saved frame that leaves out a required prop with no default now gets the error `U8G2GL_PREVIEW_REQUIRED` in `samples/widget-previews.json`, at the frame's `{`, naming the prop.
   - The frame stays listed, so it can still be chosen and given a value. A value set in the panel draws it at once, and Update writes it.
   - On the free frame, the panel's values section marks the field `required` and says why the frame isn't drawn.
   - ui_spec §11.6 lists the code, and §7.2 describes the behaviour.
2. **Save frame… seeds the prop.** When the free frame has no value for a required prop with no default, Save frame… takes the first usage's value for it. Update from free frame does the same, because both build their content from the free frame through the same function. With no usage, the prop stays out and item 1 applies.
3. **The backstop.** Any build diagnostic located in `screens/screen_widget_frame_<i>.xml` is moved to frame *i* and its message prefixed with the frame's label ("frame bare · 40×10: …"). Where it goes depends on the frame:
   - a saved frame: its line and column in `samples/widget-previews.json`;
   - a usage: the instance in its screen;
   - the free frame, which is written nowhere: line 1 of the widget's manifest.

**Tests:**
- **Unit** (`required-frames.test.ts`, 6 tests): the Problem and its location; not drawn, saved and free; drawn once a value is given; a usage unaffected; the gallery tile; Run's reason, alone and in the gallery; the seeding; the backstop relabelling.
- **e2e** (`widget-required.spec.ts`, 2 tests). Both item 3 and the backstop are covered by unit tests only. Run now refuses such a frame before sending it, so no build can produce that diagnostic through the UI.
  - **The reproduction, without a toolchain:** an unused `wd_caption` requires `font` with no default. It is saved with `props: {}`. Then:
    - the Problem appears in the file;
    - the banner shows;
    - Run is refused with the reason;
    - the gallery tile is refused;
    - a font chosen in the panel draws the frame, Update writes it, and the Problem clears.
  - **The reproduction's steps on `wd_train_formation` (font required, no default; used on the departures screen), with Emscripten:** free frame, a row added, Save frame…. The font is seeded from the usage, and Run gives parity alone and "✓ parity · 2 cases" over the gallery (the usage and the saved frame).

**Suites,** each run on its own:

| Suite | Result | Notes |
|---|---|---|
| CLI | 3362/3362 | lint clean |
| Goldens | unchanged | |
| Designer unit | 406/406 | |
| e2e | 203/203 | after `build:e2e` |
| Production | 3/3 | after `npm run build` |
| check-package | PASS | `u8g2gl-0.30.0.tgz` |
| Home-path guard | passes | |

**Flakes and fixes:**
- No flakes this time.
- The first unit run had one failure, in my own `saved-frames.test.ts`. It compared saved frames exactly, and a frame now also carries its location. I changed the test to leave the location out of that comparison; the location is checked in `required-frames.test.ts`. The unit suite then passed 406/406.

**Not in this WO, as the PA noted:** a saved frame still can't carry static children (`<column>`).
