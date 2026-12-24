# WORKORDER C-3 WO1: selective heavy jobs and a sharded e2e suite

**Project:** C-3, `.agents/skills/principal-architect-workspace/c-3-ci-time/`. Its `PROJECT.md`
records the owner's approval verbatim; `PLAN-C-3.md` is the approved plan. Read both first.

**Worktree:** `../U8G2GL-c3`. **Branch:** `u8g2gl-c3/wo1-selective-ci` (exists; do not create
others). Commit there; **never push**. Verify `git branch --show-current` before every commit.
End each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Strict Boundary Box

You may change only:

- `.github/workflows/ci.yml`
- `scripts/ci-changes.mjs` (new) and `scripts/ci-changes.test.mjs` (new)
- `docs/testing.md` or the CI section of whichever doc describes the CI jobs, if one does (only
  to describe the new behaviour)
- this project's `PROJECT.md` status log (append one "WO1 done" row)

No runtime, CLI, designer source, test, fixture or version file. No new third-party action
(no `dorny/paths-filter`): the change detection is our own script. Every `uses:` keeps its pinned
SHA. No downloads beyond `npm ci` from lockfiles.

## Tasks

### 1. `scripts/ci-changes.mjs`

- House file header with SPDX, as `scripts/check-home-paths.mjs` has (load the
  `u8g2gl-standards` skill). Doxygen-style comments on exported functions.
- Export a pure function `classify(files)` → `{ code: boolean, reason: string }`:
  - `code: false` only when the list is **non-empty** and **every** file is docs.
  - Docs: `docs/**`, `.agents/**`, `ChangeLog`, `LICENSE`, and `*.md` anywhere **except** under
    `cli/src/`, `designer/src/`, `designer/e2e/`, `src/`, `include/`, `wasm/`, `test/`, `extern/`,
    `cli/test/`. (Note `designer/e2e/scenarios/README.md` therefore counts as code; that is
    accepted, it is rare.)
  - Anything else, including `.github/**`, `scripts/**`, `package.json`, a submodule path,
    gives `code: true`, with the first such file in `reason`.
- CLI: `node scripts/ci-changes.mjs --base <sha>` diffs `<sha>..HEAD`
  (`git diff --name-only`). If `--base` is missing, empty, all zeros, or not a commit in the
  repo, print why and output `code=true`. On a push to main the workflow passes no base, so it
  is always `code=true`.
- When `GITHUB_OUTPUT` is set, append `code=true|false` to it; always print the decision and
  the reason on stdout.
- Exit 0 in every decided case; non-zero only on a genuine script error. If the job itself
  fails, the heavy jobs must still run (see 2).

### 2. `ci.yml`, part 1: the `changes` job

- A new `changes` job (checkout with `fetch-depth: 0`, setup-node pinned as the others are,
  run the script with `--base "${{ github.event.pull_request.base.sha }}"` on PRs and no base on
  pushes). Output `code`.
- Heavy jobs get `needs: changes` and
  `if: always() && needs.changes.outputs.code != 'false'`, so a failed or cancelled `changes`
  job still runs them (fail-safe). Heavy jobs: cpp-tests, wasm-tests, every designer-e2e shard,
  designer-scenarios, package, xtensa-cross-compile, determinism-check (keep its
  `needs: cli-tests` too; determinism must still not run if cli-tests failed — write the
  condition so that holds: e.g. `needs.cli-tests.result == 'success'`).
- cli-tests and infra-checks are unchanged and always run.
- Add to cli-tests, beside the other docs checks:
  `node --test scripts/ci-changes.test.mjs`,
  `node scripts/check-tutorial-anchors.mjs`, `node --test scripts/check-tutorial-anchors.test.mjs`.
- Update the comment at the top of each changed job to say when it is skipped.

### 3. `ci.yml`, part 2: shard designer-e2e

- Rename the existing job to `designer-e2e-shard` with
  `strategy: { fail-fast: false, matrix: { shard: [1, 2, 3, 4] } }`, job name
  `designer-e2e (shard ${{ matrix.shard }}/4)`.
- Its test step runs `npm run test:e2e -- --shard=${{ matrix.shard }}/4` through
  `with-toolchain.mjs` exactly as now. Check that `npm run test:e2e -- --shard=…` really reaches
  Playwright with all three `--project` flags (it should; confirm locally with `--list`).
- Unit tests, the production build hook check and the production editing test run only when
  `matrix.shard == 1`.
- Upload artifact name `designer-e2e-results-${{ matrix.shard }}`.
- A new `designer-e2e` summary job: `needs: [changes, designer-e2e-shard]`, `if: always()`,
  one step that fails unless `needs.designer-e2e-shard.result` is `success`, or is `skipped`
  **and** `needs.changes.outputs.code == 'false'`. (A skip for any other reason is a failure.)

### 4. `scripts/ci-changes.test.mjs`

`node:test` cases at least:
- docs-only lists (`docs/x.md`, `README.md`, `.agents/a/b.md`, `ChangeLog`,
  `docs/tutorials/img/a.png`) → false
- one code file mixed in (`src/a.cpp`, `.github/workflows/ci.yml`, `scripts/a.mjs`,
  `package.json`, `extern/u8g2`) → true
- a Markdown file under `src/`, `cli/src/`, `test/` → true
- empty list → true
- the CLI path: no base, all-zero base, unknown sha → `code=true` written to a temp
  `GITHUB_OUTPUT` (use the session scratchpad or `tmp/`, never `/tmp`).

### 5. Check locally

- `node --test scripts/ci-changes.test.mjs`; `node scripts/ci-changes.mjs --base origin/main`
  on this branch (expect true: it changes `.github/` and `scripts/`).
- `cd designer && npx playwright test --config playwright.config.ts --project chromium
  --project firefox --project webkit --shard=1/4 --list` (and 2–4): the four shard lists
  together cover all 259 tests, none twice. Report each shard's count. If `designer/node_modules`
  is missing, `npm ci` there from the lockfile.
- `node scripts/check-home-paths.mjs` and `node scripts/check-source-headers.mjs` pass.
- Parse the workflow as YAML (e.g. `node -e` with the CLI's existing `yaml` dependency if it has
  one, else Python's `yaml` if installed); do not download a linter.

### 6. Record

Append one status-log row: "WO1 done: <commits>; shard counts …; checks run". Then report to the
PA: commits, shard counts, anything you could not check, and anything outside the box you think
needs changing (do not change it).
