---
name: d-1-wo3
description: Work Order 3 of D-1 — a tutorial mode for the scenario tests that saves a screenshot at each anchored step, and a check that pairs tutorial steps with scenario steps
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.

**Parent project:** `d-1-user-docs` ([PROJECT.md](PROJECT.md)). The owner's approval ("Approve all
three") is in its status log on main (rule 00). Read [PLAN-D-1.md](PLAN-D-1.md): "Principles", WO3,
and WO4–WO5, which will use what you build.

**Read first:**
- `designer/e2e/scenarios/README.md`;
- the three `designer/e2e/support/scenario-*.ts` modules;
- `scripts/check-scenario-ui-only.mjs`;
- the four `*.scenario.ts` files;
- `designer/playwright.config.ts`;
- `docs/testing.md`;
- the `designer-scenarios` job in `.github/workflows/ci.yml`.

# Where you work

- **Worktree:** `../U8G2GL-d1wo3`, branch `u8g2gl-d1/wo3-tutorial-capture`, from main
  (`035f7f41`), no upstream. `extern/u8g2` is checked out. Its first commit is this work order.
- **Boundary:**
  - the scenario support modules and the four scenario files (anchors only, no step changes);
  - `scripts/check-scenario-ui-only.mjs`, only if it needs to allow the screenshot call;
  - a new `scripts/check-tutorial-anchors.mjs` and its test;
  - `designer/package.json` scripts;
  - `designer/e2e/scenarios/README.md` and `docs/testing.md`;
  - `docs/tutorials/README.md`, describing the anchor convention for WO4–WO5.
  - **Not touched:** the designer's source, the runtime, CLI, generator, schema and CI. **Commit no
    screenshots**: WO4 and WO5 commit theirs with their tutorials. Anything outside the Boundary:
    **stop and report**.
- `npm ci` from the lockfile only, no other downloads. In particular, no image tool: use only what
  Playwright and Node already give. Scratch in your session scratchpad or `tmp/`. Use ports
  5430–5439 only, and the managed Emscripten toolchain
  (`node ../scripts/with-toolchain.mjs`). Load `u8g2gl-standards`. Run
  `node scripts/check-home-paths.mjs` before each commit. **Suites one at a time.** Verify the
  branch before every commit. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other workers use `../U8G2GL-d1` and `../U8G2GL-a1`; another session uses `../U8G2GL-w1` and
  `../U8G2GL-w3`. Never touch them.

# The change

1. **Anchors.**
   - A scenario marks a step that a tutorial will illustrate with a stable anchor id, for example
     `tutorialShot(scenario, 'declare-subject')`, after the step's result is visible.
   - With `U8G2GL_TUTORIAL_SHOTS=1`, each anchor saves `docs/tutorials/img/<scenario>/<nn>-<anchor>.png`.
   - Without it, anchors do nothing, cost nothing, and normal runs and CI write no file.
   - Anchor ids are unique per scenario. A duplicate fails the run.
2. **Stable shots.**
   - Use a fixed viewport (1400×820), the light theme, a fixed device scale, and no cursor or caret
     blink.
   - Mask or freeze anything that varies between runs, such as clocks, animation phase and
     timestamps.
   - **Prove it:** run the smoke scenario twice with shots on, and show that every image is
     byte-identical across the two runs. If one can't be made stable, report which and why.
   - Keep the images small: crop to the region that matters where a full window says nothing more,
     and report the total size per scenario.
3. **Anchor the smoke scenario fully**, as the base for tutorial 1: init, choosing a display,
   adding a label, declaring a subject, binding, the sample set, validate and generate. Leave the
   other three scenarios' anchors to WO5, but show the mechanism works in one of them with a
   single anchor.
4. **`scripts/check-tutorial-anchors.mjs`** pairs tutorials with scenarios both ways.
   - **The marker:** each tutorial step is marked `<!-- step: <scenario>/<anchor> -->` in
     `docs/tutorials/*.md`.
   - **Both ways:** every marker must name an anchor that exists, and once a tutorial exists for a
     scenario, every anchor in that scenario must be used in it.
   - **No tutorials yet:** it passes today, with none. A test shows each failure.
   - **Wiring:** add it to `test:scenarios`, ahead of the UI-only check.
5. **Document the convention** in `docs/tutorials/README.md`: markers, image paths, how to
   regenerate the shots, and the rule that a tutorial step exists only where a scenario step does.

**Version:** none. These are tests and docs only.

# Report

- the anchor API;
- the smoke anchors;
- the byte-identical proof;
- image sizes;
- the check shown failing for each case, then passing;
- every suite's result, including `test:scenarios` with shots off and then on;
- your commit SHAs.

---

## PA verification (2026-12-22)

- **Raster flags:** the PA added them to `designer/playwright.config.ts`, for shot runs only. The worker needed them, but the file was outside its Boundary.
- **Results:**
  - check tests 17/17;
  - the anchor and UI-only checks pass;
  - typecheck passes;
  - scenarios 4/4 with shots off, writing no files;
  - scenarios 4/4 with shots on, run twice: all 9 images byte-identical across the runs. Smoke is 388 KB and departures 16 KB.
- **Browser:** run locally on the cached Chromium rev 1260 headless shell, through a scratch config. The lockfile's rev 1248 isn't downloaded on this machine.
- **For WO4:**
  - shots at `Zoom: fit` show a 128×64 panel small, so tutorial anchors should zoom the canvas;
  - `05-bind-text` shows an empty label, since no value is set yet, which illustrates nothing;
  - `03-add-label`'s status bar reads "editor Wasm: waiting for a display" before the first save. Pick anchors where the result is visible.
- **The designer's theme is dark by design** (ui_spec §8), so the shots are dark. The WO's "light theme" doesn't apply.
