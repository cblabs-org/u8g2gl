---
name: t-1-wo1-wo4
description: Work Orders of T-1 — the managed Emscripten by default, the repository's builds through it, Install toolchain… in the designer, CI through `u8g2gl toolchain install`, and docs with versions
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branches beyond the four named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - E-5 (hybrid widgets), which another worker builds in `../U8G2GL-gdb1`, which you must never
    touch;
  - a smaller compiler (wasi-sdk), or shipping Emscripten in npm;
  - changing the pinned Emscripten version or commit;
  - anything in the departures-board or foundation repositories.

Execute **WO1, then WO2, then WO3, then WO4**.

**Parent project:** `t-1-managed-toolchain` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-T-1.md](PLAN-T-1.md).
- **Read first:** the whole of PROJECT.md and PLAN-T-1.md. The owner's approval is recorded in both
  status logs (rule 00).
- **Read the code you build on:**
  - `cli/src/node/toolchain/` (all five files) and their tests;
  - how the design server's build jobs use detection (`cli/src/node/design/build/editor-wasm-job.ts`,
    `test-run/test-run-job.ts`);
  - `cli/scripts/stage-package.mjs`, `scripts/check-package.mjs`, `designer/vite.config.ts`;
  - the designer's toolchain messages (`designer/src/ui/status-bar.tsx`,
    `designer/src/test-run/verdict.ts`);
  - `.github/workflows/ci.yml`, and `docs/RELEASING.md`.

# Where you work

- **Worktree:** `../U8G2GL-t1`, on `u8g2gl-t1/wo1-detection`, based on main at `66c7f1b` with no
  upstream set. Its first commit holds these PA records. `extern/u8g2` is checked out. There are
  no `node_modules` and no `build-wasm` yet.
  - Cut each later branch from the previous tip with `git checkout -b <name>`:
    `u8g2gl-t1/wo2-designer-install`, `u8g2gl-t1/wo3-ci`, then `u8g2gl-t1/wo4-docs`.
- **Boundary:** `cli/src/node/toolchain/`, the design server's build and install routes
  (`cli/src/node/design/`), `cli/scripts/`, `scripts/`, the designer's toolchain UI,
  `designer/vite.config.ts`, the npm scripts in the `package.json` files, `.github/workflows/`,
  tests and fixtures, and in WO4 the docs and the CLI version.
  - **Not touched:** the runtime, `wasm/` sources, the generator, the schema, `extern/`, the
    goldens. No golden may change.
  - If a step needs anything outside the Boundary, or a design choice this plan doesn't settle,
    **stop and report**.
- **Emscripten:** U8G2GL's managed install only, already installed in the user cache:
  `node cli/dist/node/cli.js toolchain status` must say "using the managed install". Never source
  an emsdk from anywhere else.
  - Until WO1's script exists, `source "$(node cli/dist/node/cli.js toolchain path)"` in the
    command that needs it.
  - **Never run `toolchain install` for real, and never delete or modify the managed install.**
    Test installation only against the fake `ToolchainHost`.
- **Install:** `npm ci` in `cli/`, then in `designer/`, from the lockfiles. Fetch nothing else.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** `tmp/` in the worktree.
- **Baselines:** record them first, one suite at a time. Build `build-wasm` with the managed
  toolchain first. At `main`'s tree the PA saw: CLI 3390, ctest 595, Wasm 9/9, designer unit 412,
  e2e 207 (with 23 skipped), production 3/3, check-package PASS.
  - **e2e:** `npm run build:e2e` before `test:e2e`, and `npm run build` before
    `test:e2e:production`.
  - **Known flakes,** still to be reported: e2e `performance.spec.ts:168` and `:224`,
    `drag-performance.spec.ts:189`, `design-hidden.spec.ts:144`, webkit `editing.spec.ts:41`; CLI
    `sample-sets.test.ts` under load.
  - **Never run two suites at once.**
  - **Load:** the E-5 worker runs its own suites in another worktree at the same time, so timing
    tests may fail under load. Re-run any failure alone before judging it.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. The home-path guard must pass.
- **Browsers:** Playwright headless, `--no-open`. Never open a window, an editor, Finder or an OS
  file dialog.
- **Ports:** use **5420–5429** (the E-5 worker uses 5410–5419). Never bind or stop 5321, 5399 or
  5401.
- **Flakes:** re-run a failure alone and report both runs. Never weaken a test.
- **Versions:** never tag, never publish. Bump only in WO4.

# WO1 — detection and the repository (`u8g2gl-t1/wo1-detection`)

- [ ] **Q1a.** `detectToolchain()` selects the managed install. A `PATH` `em++` is selected only
      when the user asks: `U8G2GL_TOOLCHAIN=path` in the environment, or `--toolchain path` on
      `design` and `toolchain status|path`. Even then, only at exactly the pinned version.
  - `U8G2GL_TOOLCHAIN=managed` (the default) and unknown values are handled; an unknown value is
    a usage error naming both.
  - With no managed install and an unrequested `PATH` copy, nothing is selected. The message says
    so and names both ways forward.
- [ ] **`toolchain status`** names the source in use and why, and lists any `PATH` copy it is
      ignoring, with its version. `--json` carries the same.
- [ ] **`scripts/with-toolchain.mjs <command…>`** runs one command in the selected toolchain's
      environment (`SelectedToolchain.env`). With none, it exits non-zero with the CLI's own message.
  - It uses the built CLI's detection, so it can never disagree with `toolchain status`. If the
    CLI isn't built, it says so.
- [ ] **The repository's builds go through it:**
  - root `npm run build:wasm`: `emcmake cmake -B build-wasm -DCMAKE_BUILD_TYPE=Release` then
    `cmake --build build-wasm -j`;
  - `cli/scripts/stage-package.mjs` (its emcc check and `emcmake`) and `scripts/check-package.mjs`;
  - `designer/vite.config.ts`'s missing-Wasm hint names `npm run build:wasm`.
- [ ] **Tests:**
  - detection unit tests for every case: managed only, `PATH` only, both, requested `PATH` at the
    wrong version, unknown value;
  - `with-toolchain.mjs` tests against a fake;
  - `check-package` passing in a shell with **no** Emscripten on `PATH` (show the `PATH` you ran
    it with);
  - with departures-board's emsdk directory merely **named** on `PATH` (don't source it), status
    reports the managed install and the ignored copy. If the permission check refuses even
    naming it, use a fake `em++` script in `tmp/` that prints 5.0.3 instead, and say so.

# WO2 — Install toolchain… in the designer (`u8g2gl-t1/wo2-designer-install`)

- [ ] **The offer.** Where the designer says "Run 'u8g2gl toolchain install'" (the status bar,
      Run's unavailable reason), it offers **Install toolchain…**.
- [ ] **The confirmation** is in the designer, not an OS dialog. It states:
  - the size, from `INSTALLED_SIZE`;
  - the source (emsdk's repository at the pinned version, and that emsdk then downloads the
    compiler);
  - where it goes (the cache directory).

  It has **Install** and **Cancel**. Cancel downloads nothing.
- [ ] **The install.** A design-server route, protected by the session token like every other
      route, runs the CLI's own `installToolchain()` with consent already given. Only one install
      may run at a time; a second request is refused while one runs.
  - Progress lines stream to Output.
  - On success, the editor Wasm is rebuilt and Run becomes available.
  - On failure, Output shows the error and the partial install is removed, as the CLI does.
- [ ] **When a toolchain exists,** no offer is shown.
- [ ] **Tests:** server tests against the fake host (consent, single install, failure cleanup,
      the token); e2e against the fake host (the offer, Cancel downloads nothing, Install streams
      progress and rebuilds). **No test may reach the network.**

# WO3 — CI (`u8g2gl-t1/wo3-ci`)

- [ ] **Q3a.** In `.github/workflows/ci.yml`, every job that needs Emscripten (Wasm tests,
      designer e2e, package) installs it with the built CLI's `u8g2gl toolchain install --yes` into
      the cache directory, and caches that directory keyed on `EMSCRIPTEN_VERSION` and
      `EMSDK_COMMIT`, read from `toolchain-paths.ts` by a step, not repeated by hand.
  - The jobs then run through `scripts/with-toolchain.mjs`.
  - The hand-copied clone, install and activate steps go.
- [ ] Check the workflow locally as far as you can (YAML parses; each step's commands run in a
      shell with the managed install). Say what only a CI run can prove: the PA runs CI on the PR.

# WO4 — docs and versions (`u8g2gl-t1/wo4-docs`)

- [ ] **Docs:**
  - ui_spec: the toolchain line in the status bar, and the install offer;
  - design_spec: where the toolchain comes from, and the `PATH` rule;
  - `docs/RELEASING.md`: no "source <your emsdk>", use `npm run build:wasm` and the script;
  - the CLI's `--help` for `toolchain` and `design`;
  - the ChangeLog.
- [ ] **Version:** CLI 0.32.0. Runtime and schema are unchanged, so no golden moves (check it). If
      E-5 has merged first and taken 0.32.0, take the next minor and say so.
- [ ] **Review:** run the `readability-reviewer` agent over the branch's diff against `main` and
      fix what it finds.
- [ ] **Final run:** every suite, one at a time: CLI, ctest, Wasm, designer unit, e2e, production
      e2e, check-package (with no Emscripten on `PATH`), the home-path guard.

# Completion report

As your final message:
- the commits on each branch;
- the baselines and final results;
- the `PATH` you ran `check-package` with;
- what only a CI run can prove;
- every flake with both runs;
- anything you stopped on.

# WO5 — PA review fix (`u8g2gl-t1/wo4-docs`, on top of `5908cd2`)

The PA reviewed the WO1–WO4 report. The PA accepts all nine of the worker's choices, including
`release-tag.yml`. One gap remains:

- [ ] **`build:bdfconv` goes through the managed toolchain too.** `cli/src/node/build-bdfconv.ts`
      still finds Emscripten via `--emsdk`, `EMSDK` or `PATH`, which is the route the owner ruled
      out ("We should not be using one from elsewhere").
  - Make it use `detectToolchain()`, so it follows the same rule as everything else: the managed
    install by default, and a `PATH` copy only with `--toolchain path` or `U8G2GL_TOOLCHAIN=path`.
  - Remove `--emsdk` and the `EMSDK` lookup, and update its help and header.
  - **Do not regenerate the committed bdfconv artefact.** Show instead that a dry check (version
    detection and the build command it would run) selects the managed install. If the tool has no
    dry mode, add a `--check` that stops before building.
  - Tests against a fake host, as WO1's detection tests do.
- [ ] Re-run the CLI suite and the home-path guard. Commit on `u8g2gl-t1/wo4-docs`, and report.
