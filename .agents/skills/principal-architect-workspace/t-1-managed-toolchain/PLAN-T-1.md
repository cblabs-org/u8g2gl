# T-1: U8G2GL's own Emscripten is the only one it uses

**Status: APPROVED by the owner 2026-12-06 ("Approve as recommended"): Q1a, Q2a and Q3a.** Project
records: [PROJECT.md](PROJECT.md).

**Base:** `main` @ `66c7f1b`. Schema 0.7, runtime 0.18.0, CLI 0.31.0.

**Why.** The owner, 2026-12-06: "emscripten needs to be part of the u8g2gl installation I think.
We should not be using one from elsewhere. Let's sort this out." On the options, they chose the
managed install ("Yes, both": install it now, and plan to make it the only source).

## Where things stand

- **The managed install exists.** `u8g2gl toolchain install | status | path`
  (`cli/src/node/toolchain/`):
  - **What:** Emscripten 5.0.3, pinned to an emsdk commit and verified, with emsdk checking each
    archive's checksum.
  - **Where:** the user cache (`~/Library/Caches/u8g2gl/emsdk-5.0.3` on macOS).
  - **How:** it asks first, stating the size (about 1.3 GB, about 2 GB once in use).
  - **Who uses it:** the design server's project editor Wasm build and Run.
- **But anything else wins.** Detection prefers an `em++` on `PATH` at exactly 5.0.3. So a copy
  from elsewhere was used on this machine, from departures-board's `tools/layoutsim/emsdk`: by
  agents, by the PA's work orders, and by the owner's demo server.
- **The framework build doesn't use it.** These all expect `emcmake`/`emcc` on `PATH`:
  - `cli/scripts/stage-package.mjs` (packaging), and `check-package` through it;
  - building `build-wasm`, which the Wasm tests and `build:e2e` read;
  - `docs/RELEASING.md` ("source <your emsdk>/emsdk_env.sh").
- **CI copies the install** by hand (`.github/workflows/ci.yml`: the same pin, cloned and
  activated in the job) rather than running `u8g2gl toolchain install`.

## What T-1 delivers

1. **The managed install by default (Q1).** Detection uses the managed install. An `em++` on
   `PATH` is used only when the user asks for it, with `U8G2GL_TOOLCHAIN=path` or
   `--toolchain path`, and still only at exactly the pinned version. `toolchain status` says which
   is used and why, and names a `PATH` copy it is ignoring.
2. **One way for the repository to reach it.** A script, `scripts/with-toolchain.mjs <command…>`,
   runs a command in the managed Emscripten's environment (from `u8g2gl toolchain path`), or stops
   with "run u8g2gl toolchain install" if there's none.
   - The framework Wasm build, packaging and `check-package` go through it. `npm run build:wasm`
     builds `build-wasm`.
   - `vite.config.ts`'s missing-Wasm hint and `docs/RELEASING.md` point at it.
   - Contributors and agents never source an emsdk themselves.
3. **The designer offers the install (Q2).** Where it now says "Run 'u8g2gl toolchain install'",
   it offers **Install toolchain…**. That states the size and the source, asks, then shows
   progress in Output and rebuilds the editor Wasm when it finishes. The design server runs the
   same `installToolchain()` as the CLI. Nothing downloads without that confirmation.
4. **CI installs it the real way (Q3).** The Wasm, e2e and package jobs run
   `u8g2gl toolchain install --yes`, keeping the cache keyed on the pin. Every CI run then tests
   the path users take, and the pin lives in one place (`toolchain-paths.ts`).
5. **Docs.** ui_spec (the toolchain line and the install offer), design_spec (where the toolchain
   comes from), RELEASING.md, and the work-order template the PA uses.

**Not in T-1:** a smaller compiler (wasi-sdk, option 4 of the evaluation), and shipping
Emscripten inside npm (options 2 and 3, rejected for size).

## The decisions

**Q1. An `em++` already on `PATH`.**
- **Q1a (recommended): used only when asked for**, at the pinned version. The managed install is
  the default.
- **Q1b: never used.** That's the simplest rule, but it costs 1.3 GB for a developer who already
  has 5.0.3.
- **Q1c: as today** (`PATH` wins), which is what let a copy from elsewhere be used.

**Q2. Installing from the designer.**
- **Q2a (recommended): yes, with a confirmation** stating the size, through the same code as the
  CLI.
- **Q2b: CLI only**, as today.

**Q3. CI.**
- **Q3a (recommended): `u8g2gl toolchain install --yes`**, cached on the pin.
- **Q3b: keep the hand-copied install.**

## Work orders (one branch each, stacked from `main`)

| WO | What | Done when |
|---|---|---|
| **WO1: detection and the repository** | Q1a in `detect-toolchain.ts` and `toolchain status`; `scripts/with-toolchain.mjs`; `npm run build:wasm`; packaging and `check-package` through it; the vite hint. | With departures-board's emsdk on `PATH`, `toolchain status` reports the managed install and names the ignored copy. `check-package` passes with no Emscripten on `PATH`. |
| **WO2: Install toolchain… in the designer** | Q2a: the offer, the confirmation, progress in Output, a rebuild when done; the design server's install route. | e2e against a fake host: the offer, a refusal that downloads nothing, a success that rebuilds. |
| **WO3: CI** | Q3a in `ci.yml`. | CI green on the PR, with the install step being `u8g2gl toolchain install --yes`. |
| **WO4: docs and versions** | ui_spec, design_spec, RELEASING.md, ChangeLog; CLI minor bump. Runtime and schema unchanged. | — |

## Order against E-5

E-5's WO3 needs only an installed toolchain, which the install now provides, so it can resume
with the managed install before T-1 lands. Whichever merges second takes the next CLI minor
version.

## On this machine

- **Installed** with the owner's approval on 2026-12-06: `u8g2gl toolchain install --yes` into
  `~/Library/Caches/u8g2gl/emsdk-5.0.3`.
- **The owner's demo server (5321)** isn't running. When it is restarted, it should run without
  sourcing departures-board's emsdk.

## Status log

| Date | Event |
|---|---|
| 2026-12-06 | The owner asked for Emscripten to be part of the U8G2GL installation ("We should not be using one from elsewhere"). The PA evaluated five options and recommended the managed install as the only source. The owner replied **"Yes, both"**: install it now, and draft this plan. Q1–Q3 await the owner. |
| 2026-12-06 | The managed toolchain was installed on this machine (`u8g2gl toolchain install --yes`, Emscripten 5.0.3, 1.9 GB in the user cache); `toolchain status` reports the managed install. |
| 2026-12-06 | **Approved by the owner.** Asked "Approve T-1 with Q1a, Q2a and Q3a?", the owner replied, in their own words: **"Approve as recommended"**. |
