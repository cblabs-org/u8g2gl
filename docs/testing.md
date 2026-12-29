# Testing U8G2GL

How U8G2GL is tested, what each layer proves, and the two checks that need a
person's judgement rather than a test run: verifying a delivered change, and
walking through the designer by hand. Project S-1 wrote this; the scenario suite
it describes lives in [`designer/e2e/scenarios/`](../designer/e2e/scenarios/README.md).

## The layers

| Layer | Command | Proves |
|---|---|---|
| Runtime (C++) | `ctest` from the CMake build | The library behaves as specified, firmware and editor builds draw alike (editor parity), every scenario's generated code compiles and matches the canvas |
| Editor Wasm | `node --test wasm/test/*.test.mjs` (after `npm run build:wasm`) | The editor build's bridge accepts and draws scenes |
| CLI | `cd cli && npm test` | Parser, validator, generator, serializer and commands; committed goldens are reproduced exactly |
| Designer unit | `cd designer && npm run test:unit` | Panel logic, edits and models, without a browser page |
| Designer e2e | `npm run test:e2e` (after `npm run build:e2e`) | One feature at a time, from a ready-made project, in Chromium, Firefox and WebKit |
| Production e2e | `npm run test:e2e:production` | The shipped bundle runs with no test hook in it |
| **Scenarios** | `npm run test:scenarios` | A real project built **from nothing, through the UI alone**, pinned at the end on both sides |
| Package | `node scripts/check-package.mjs` | The npm tarball installs and runs |

CI runs every layer on every PR to `main`, the scenarios in their own job
(`designer-scenarios`) so they don't lengthen the e2e job. A PR whose base is
not `main` gets no CI: open every PR against `main`.

The designer e2e suite runs as four shards side by side
(`designer-e2e (shard N/4)`, Playwright's `--shard`), with one `designer-e2e`
job reporting for all four. Locally, `npm run test:e2e -- --shard=2/4` runs one
shard.

**A documentation-only PR skips the heavy jobs** (C++, Wasm, designer e2e
shards, scenarios, package, determinism, xtensa and both example builds); they
show as skipped. The first job,
`changes`, runs [`scripts/ci-changes.mjs`](../scripts/ci-changes.mjs), which
calls a change documentation only when every file is under `docs/` or
`.agents/`, is the root `ChangeLog` or `LICENSE`, or is a `.md` file outside the
code trees (`src/`, `include/`, `cli/src/`, `cli/test/`, `designer/src/`,
`designer/e2e/`, `wasm/`, `test/`, `extern/`). Anything else, a push to `main`,
or a base it cannot resolve runs everything, as does a failure of `changes`
itself. These always run: `changes`, `cli-tests` (which holds the documentation
checks), `designer-static`, `landing`, `infra-checks`, the `designer-e2e`
reporting job and `ci-gate`. Check a branch's decision with
`node scripts/ci-changes.mjs --base origin/main`.

**`ci-gate` is the one check `main` requires** (the `protect-main` ruleset). It
passes when every job that always runs succeeded and every other job succeeded
or was skipped, and it accepts a skip only when `changes` reported `code=false`.
It fails if `changes` failed, even when everything else passed.

**A new or renamed job in `ci.yml` goes into `ci-gate` in the same PR**: its
`needs:` list, its `R_…` result under `env:`, and a `check_always` or
`check_conditional` line in its script. Leave out a new job and its failure
won't block a merge.

**Every job has a time limit** (`timeout-minutes`), well above its longest normal
run, and a new commit on a pull request cancels the run before it. Runs on
`main` always finish. Install Playwright's browsers with
`scripts/install-test-browsers.sh`: it stops a slow package download and tries
again from another server.

**Run suites one at a time.** Two at once share CPU, the managed Emscripten and
ports, and turn a slow wait into a false failure.

## What the scenarios add

The feature-by-feature e2e suite starts each test from a project that already
exists. It cannot see a step a new author can't take: no way to start a
project, an XML-only setting, a control that exists but that nothing leads to.
A first user test found six such blockers that 250 passing e2e tests had
missed. The scenarios walk the whole path an author walks, so a gap like that
fails a test.

Their rules, which the [README](../designer/e2e/scenarios/README.md) sets out
in full and a lint enforces:

1. **From nothing.** `u8g2gl init` is the only step outside the designer. A
   widget's C++ is written by `editInAuthorsEditor`, standing in for the author's
   own editor (the designer does not edit C++, ui_spec §14), and nothing else is
   written by the test.
2. **UI only.** Clicks, typing, drags and keys. Only `support/scenario-read.ts`
   reads the designer's test hook, through an allow-list.
3. **Milestones**, not checks after every click: the editor build is current,
   Problems is empty and the canvas is not stale, in **one** wait. A step that
   changes the view without a rebuild also waits for a frame that differs from
   the one before.
4. **Pinned twice at the end:** a committed fixture and final frame, and ctest
   compiling the same generated output for a parity check.
5. **Invented content only.** Departures-board content (CC BY-NC-SA) never
   enters this MIT repository.

**A scenario that can't take a step through the UI is a finding, not a test to
work around.** It goes to the owner. S-1's scenarios found four real gaps this
way: no Style field on elements, no way to declare a widget's `<data>` or
static-child types, and Layout only refusing a widget with static children. All
were fixed in the product, not in the test.

### Tutorial shots

The tutorials (`docs/tutorials/`) are written from the scenarios, and their
screenshots are taken by the scenario run itself: each anchored step,
`tutorialShot(scenario, '<anchor>')`, saves its shot when
`U8G2GL_TUTORIAL_SHOTS=1`. Normal runs and CI take none.
`scripts/check-tutorial-anchors.mjs`, run first by `npm run test:scenarios`,
fails if a tutorial marks a step no scenario takes, or if a scenario with a
tutorial has an anchor the tutorial leaves out. Conventions and the
regeneration command: [`docs/tutorials/README.md`](tutorials/README.md).

### Writing waits

Every intermittent failure in this repository so far has had the same shape:
two waits in a row, where the first passes on stale state and the second times
out. Wait once, for every condition together, with the full build timeout:

```ts
await expect
  .poll(async () => ({ build: await editorBuild(page), stale: await frameIsStale(page) }),
        { timeout: BUILD_TIMEOUT })
  .toEqual({ build: 'current', stale: false });
```

No retries, no longer blanket timeouts, no skipped tests.

### Updating goldens

A scenario's goldens change only on purpose:
`U8G2GL_SCENARIO_UPDATE=1 npm run test:scenarios`, then read the diff — the
fixture, the generated code and the final frame — before committing it. A
golden that moves with no reason in the change is a bug.

## Verifying a delivered change

Whoever accepts a change (the PA, for a worker's work order) checks it
independently rather than taking the report's word:

1. **Provenance.** The work order names its project, and that project's
   `PROJECT.md` records the owner's own approval.
2. **The diff.** Read it. It stays inside the work order's boundary, and any
   version bump follows `.agents/rules/03-versioning.md`.
3. **Every suite, one at a time**, against the counts before the change: ctest,
   Wasm, CLI, designer unit, e2e, production e2e, the package check, then the
   scenarios. No golden moved without a reason; no home-folder paths.
4. **The headline behaviour, through the built tools**: the built CLI, and the
   designer in a browser for anything it shows.
5. **A finding is reproduced in the source** before it is reported or fixed.
6. **After a merge**, the PR's final commit is on `main`
   (`git merge-base --is-ancestor <head> origin/main`).

## The manual walk-through

**Required for any project that changes the designer** (owner decision, S-1
Q4a). Tests check what they were written to check; a person notices what's
missing. The first walk-through found Declare a subject… missing because a
person looked for it at the binding; a script would have declared the subject
some other way and passed.

1. **Pick a realistic task** the project's changes touch, phrased as an author
   would: "build a settings screen with a brightness slider", not "test the
   progress bar".
2. **Start from an empty folder** with `u8g2gl init` and do the task in the
   designer, timed, with no hand edits to any file. If a step forces one, stop:
   that is a finding.
3. **Write the findings up**: each step that blocked or slowed you, with what you
   tried, what happened and what you expected; what worked well; the time taken.
   Keep the write-up with the project's records.
4. **Feed the scenarios.** Any path the walk-through took that no scenario
   covers is added to one (or a new scenario is proposed). A blocker goes to the
   owner before it is fixed.

## Two suites that must not run together

The CLI's tests (`cd cli && npm test`) rebuild `cli/dist` as they start, and the
designer's unit tests (`cd designer && npm run test:unit`) run the CLI from there.
Run together in one checkout, a designer test can find the CLI missing, and fails
with "Unexpected end of JSON input". Run one after the other. CI runs them in
separate jobs.
