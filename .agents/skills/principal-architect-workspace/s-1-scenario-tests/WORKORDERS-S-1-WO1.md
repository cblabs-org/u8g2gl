---
name: s-1-wo1
description: Work Order 1 of S-1 — the scenario-test harness, its UI-only rule, its end-state checks, its CI job, and one smoke scenario that proves them
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO2–WO5's scenarios and protocol doc).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)); plan
[PLAN-S-1.md](PLAN-S-1.md) (read it all: its "Rules every scenario keeps" and "The end-state is
pinned twice" sections are the design). Read PROJECT.md first: the owner's approval of S-1 is in
its status log (rule 00).

**Read first:** `designer/playwright.config.ts`; `designer/e2e/support/design-session.ts`
(`startDesign`, `toolchainAvailable`); `designer/e2e/first-run.spec.ts` and
`designer/e2e/first-run-edits.spec.ts` (the closest existing tests — note they act through the
hook, e.g. `__u8g2gl.save(...)`, which scenarios must not); `designer/src/test-hooks.ts` (the
hook publishes the whole `Workspace`, so read-only cannot be enforced by the hook's type);
`.github/workflows/ci.yml` (the `designer-e2e` job); the committed compile fixture
`test/generated_fixture/` with `test/test_editor_parity.cpp` and
`cli/test/integration/generate-editor.test.ts` (how a committed project's generated output is
kept honest and compiled); design_spec §13.9 (goldens stamped `0.0.0-golden`).

# Where you work

- **Worktree:** `../U8G2GL-s1`, branch `u8g2gl-s1/wo1-harness`, from `origin/main` @ `4c347256`
  (U-1 complete), no upstream. Its first commits are these PA records. Run
  `git submodule update --init --checkout extern/u8g2` first.
- **Boundary:** `designer/e2e/**` (new `designer/e2e/scenarios/` and `support/` helpers),
  `designer/playwright.config.ts`, designer `package.json` scripts (no new dependencies),
  `.github/workflows/ci.yml` (one new job only; existing jobs unchanged except excluding
  scenarios from `designer-e2e`), `test/scenarios/**` and its CMake wiring, CLI tests that keep
  scenario fixtures honest, a lint script under `scripts/`, the ChangeLog's "Unreleased" entry.
  - **Not touched:** the runtime, the schema, the generator, the validator, CLI commands,
    designer `src/` (if a scenario cannot be done through the UI, that is a finding: stop and
    report it, don't add a hook or a control).
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. U8G2GL's managed
  Emscripten only.
- **Commits:** `git branch --show-current` as its own command before each; do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first,** one suite at a time. **Never run two suites at once.** Report every
  failure seen.
- **Standards:** load `u8g2gl-standards` before writing code; `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 for anything you start by hand; the suites keep port 0.

# The harness

1. **Where scenarios live and how they run.** `designer/e2e/scenarios/*.scenario.ts`, a
   `scenarios` Playwright project (Chromium), excluded from the existing projects so
   `designer-e2e` is unchanged in what it runs. An npm script `test:scenarios`. Scenarios need
   the toolchain and skip without it, like the build tests.
2. **The UI-only rule, enforced.** Scenarios act only through the page: clicks, keys, typing,
   Playwright's real drag-and-drop (`dragTo` or `mouse` steps — verify it truly fires the
   palette's HTML5 drop; if it can't, stop and report). Reads go through one module,
   `support/scenario-read.ts`, which exposes only read functions (Problems, buffer text, editor
   build status, the canvas frame, files on disk). A lint script fails if any file under
   `e2e/scenarios/` mentions `__u8g2gl` or imports anything that acts through the hook; it runs
   in the new CI job and as part of `test:scenarios`. Show it failing on a planted violation.
3. **Step helpers** in `support/scenario-steps.ts`, each a user action through the UI:
   `initProject` (the built CLI's `init`, the only non-UI step), `chooseDisplay(search, setup)`,
   `drop(paletteItem, x, y)`, `select(name)`, `setField(label, value)`,
   `declareSubject(field, name?, type?)`, `newWidget(...)`, `placeWidget(...)`, `setProp(...)`,
   `newScreen(name)`, `addSampleSet(name, values)`, `saveAll()` (⌘⌥S / the menu, as a person
   does), and `milestone(page)` — Problems empty, the editor build `current`, the canvas not
   stale. Add only what the smoke scenario and WO2's plan need; name them as the user would
   describe the step.
4. **End-state checks** (`support/scenario-end.ts`):
   - `validate` 0 errors / 0 warnings and `generate` exit 0, via the built CLI;
   - **fixture compare:** the built project against `test/scenarios/<name>/project/`, file by
     file, normalised (XML parsed, attribute order and whitespace ignored; JSON parsed). A diff
     names the file and the first difference. An explicit `U8G2GL_SCENARIO_UPDATE=1` rewrites the
     fixture instead of comparing; never automatic;
   - **final frame:** the canvas's 1-bit frame at the end, as a PBM at native resolution (read
     the editor's frame, not the scaled `<canvas>` pixels, if the code allows; say which you
     used), compared exactly with `test/scenarios/<name>/final.pbm`; rewritten only under the
     same update flag.
5. **The C++ side.** For each `test/scenarios/<name>/`: its generated output is committed beside
   the project (stamped `0.0.0-golden`, as the compile fixture is), a CLI test proves it is what
   `generate` writes today, and ctest compiles it and runs the editor-parity comparison
   (`test_editor_parity` pattern) for its screens. Reuse the existing pattern; if parity needs
   more than adding fixtures to a list (e.g. per-fixture CMake targets), do it in `test/` and
   say what.
6. **CI.** A new job `designer-scenarios`, beside `designer-e2e`, same setup (CLI build, managed
   Emscripten from cache, `build:e2e`), running the lint then `test:scenarios`, uploading
   results on failure. Every PR (Q1a).

# The smoke scenario

`smoke.scenario.ts`, small, to prove each part above, with invented content: `init` with no
display → `chooseDisplay` → drop a label → `declareSubject` on its `bind_text` (string) →
`saveAll` → `milestone` → add a sample set giving it a value → `saveAll` → `milestone` → end-state
checks. Commit its fixture, generated output and final frame.

- Show each check catching a real change: edit the committed fixture, the final frame and a
  generated file in turn, and show the test failing with a readable message (then restore).
- Run it 5 times in a row; all must pass. Report its wall time.

**Versions:** none (tests only). No existing golden moves.

**Docs:** a short README in `designer/e2e/scenarios/` (how to run, the rules, the update flag).
The full protocol doc is WO5.

# Report

Tip commit; suite counts against baseline (and the new scenarios job's count); how the UI-only
rule is enforced and its planted-violation failure; whether real drag-and-drop works and how;
which frame you read; the three caught-change demonstrations; the smoke scenario's 5 runs and
wall time; anything you stopped on.
