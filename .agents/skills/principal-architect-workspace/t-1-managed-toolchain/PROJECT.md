# T-1: U8G2GL's own Emscripten is the only one it uses

**Status: APPROVED by the owner 2026-12-06 ("Approve as recommended"): Q1a, Q2a and Q3a.**

**Plan:** [PLAN-T-1.md](PLAN-T-1.md). **Work orders:** [WORKORDERS-T-1.md](WORKORDERS-T-1.md).
**Base:** `origin/main` @ `66c7f1b`. Schema 0.7, runtime 0.18.0, CLI 0.31.0.

## Approved scope

- **Q1a:** detection uses the managed install by default. An `em++` on `PATH` is used only when
  asked for (`U8G2GL_TOOLCHAIN=path` or `--toolchain path`), at the pinned version.
- **The repository:** `scripts/with-toolchain.mjs` and `npm run build:wasm`, with packaging,
  `check-package` and the vite hint going through it.
- **Q2a:** the designer offers **Install toolchain…**, with a confirmation, through the CLI's own
  install code.
- **Q3a:** CI installs with `u8g2gl toolchain install --yes`, cached on the pin.
- **Docs, and a CLI minor bump.** Runtime and schema are unchanged.
- **Not in scope:** a smaller compiler, shipping Emscripten in npm, E-5's work.

## Status log

| Date | Event |
|---|---|
| 2026-12-06 | The owner: "emscripten needs to be part of the u8g2gl installation I think. We should not be using one from elsewhere. Let's sort this out. Please evaluate options." The PA evaluated five options and recommended the managed install as the only source. The owner replied **"Yes, both"**: install the toolchain now (download approved), and draft this plan. PA installed it: Emscripten 5.0.3 in the user cache. |
| 2026-12-06 | **Approved by the owner.** Asked "Approve T-1 with Q1a, Q2a and Q3a?", the owner replied, in their own words: **"Approve as recommended"**. PA created the worktree `../U8G2GL-t1` on `u8g2gl-t1/wo1-detection` from `origin/main` @ `66c7f1b` (no upstream; `extern/u8g2` checked out from a local clone) and issued WO1–WO4: [WORKORDERS-T-1.md](WORKORDERS-T-1.md). E-5 runs in parallel in `../U8G2GL-gdb1`. |
