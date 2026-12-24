# C-3: CI time (selective heavy jobs, sharded e2e)

Status: approved by the owner 2026-12-24. One work order, CI only.

## Why

On a docs-only PR the whole CI runs, and designer-e2e takes 18–32 minutes of
runner time (#132's run: 20 min, of which 17.7 is the Playwright step).

Measured from #132's log (259 e2e tests, one worker):

| Project | Tests | Time |
|---|---|---|
| chromium | 255 | 17.3 min |
| firefox (`@cross-browser` only) | 2 | 0.1 min |
| webkit (`@cross-browser` only) | 2 | 0.2 min |

So a per-browser split saves nothing. The time is the Chromium suite run
serially (`workers: 1`, kept for the keystroke-latency gates and one design
server per test). Setup before the tests (caches, CLI, editor Wasm, designer
build, browsers, unit tests) is about 2.5 min.

## Part 1: skip the heavy jobs on docs-only changes

- A new first job, `changes`, runs a new script `scripts/ci-changes.mjs`. It
  lists the files changed against the base (the same base rule infra-checks
  uses) and outputs `code=true|false`.
- **Fail-safe:** `code=false` only when **every** changed file matches the docs
  list. Any other file, an unresolvable base, a new branch, or a push to
  `main` gives `code=true`. Docs list:
  - `*.md` anywhere (but not under `cli/src/`, `designer/src/`, `src/`,
    `include/`, `wasm/`, `test/` or `extern/`, so a Markdown fixture or source
    asset still counts as code)
  - `docs/**` (tutorial images included)
  - `.agents/**`
  - `ChangeLog`, `LICENSE`
- **Skipped when `code=false`:** designer-e2e (all shards), designer-scenarios,
  wasm-tests, xtensa-cross-compile, cpp-tests, package, determinism-check.
- **Always run:** cli-tests (it holds the docs checks: reference current, home
  paths, source headers) and infra-checks (it has its own change rule).
- Skips are job-level `if:`, so a skipped job reports as skipped (counts as
  passed), never missing. No workflow-level `paths-ignore`.
- **Gap closed in passing:** `scripts/check-tutorial-anchors.mjs` (tutorial
  markers ↔ scenario anchors) is in no CI job today. It is cheap and
  docs-facing, so it moves into cli-tests, which runs on docs PRs.
- The script has a `--self-test` / `node --test` file, as check-home-paths
  does: docs-only lists give false; one code file, a Markdown file under
  `src/`, an empty list, and a missing base all give true.

## Part 2: shard the e2e suite

- designer-e2e becomes a matrix of **4 shards**, each running
  `npm run test:e2e -- --shard=N/4` (all three projects, so the 4 cross-browser
  tests land on whichever shard; each shard installs all three browsers).
- Expected: about 2.5 min setup + about 4.5 min tests ≈ **7 min per shard**,
  run side by side, instead of about 20. Runner minutes rise by about 7 (setup
  paid four times).
- The production-build hook check and the production editing test run once,
  in shard 1.
- Each shard uploads its results under its own name
  (`designer-e2e-results-<N>`), so the keystroke timings stay downloadable.
- A small `designer-e2e` summary job (`needs:` the shards, `if: always()`)
  passes when every shard passed or all were skipped, and fails otherwise. One
  stable check name, ready if checks are ever made required.
- designer-scenarios (about 6 min) and wasm-tests (about 9 min) are unchanged.

## Not changed

- No browsers moved to a nightly run; coverage per PR is the same.
- `workers: 1` stays within a shard.
- No runtime or CLI files change, so **no version bump** (03-versioning: ships
  in neither component).

## Verification (PA)

1. The script's own tests, locally.
2. `actionlint` is not installed and is not downloaded; the workflow is checked
   by the runs below.
3. The work order's own PR (a code PR): every job runs, 4 shards pass, the
   summary job passes, total e2e wall time recorded.
4. A throwaway docs-only PR from that branch (one `.md` line changed), opened
   as a draft and closed unmerged: the heavy jobs show skipped, cli-tests and
   the anchor check run. Its branch is deleted afterwards.
5. A fail-safe probe on the same throwaway PR: add one non-docs file, push,
   confirm everything runs.

## Records

New project folder `.agents/skills/principal-architect-workspace/c-3-ci-time/`
(PROJECT.md with the owner's approval verbatim, this plan, WORKORDERS-C-3-WO1.md).
Branch `u8g2gl-c3/wo1-selective-ci` from main, in a worktree `../U8G2GL-c3`.
One PR to main, merge commit.
