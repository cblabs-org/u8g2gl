# A-1 WO4: CI compiles every example

Parent project: A-1 ([PROJECT.md](PROJECT.md)). Plan: [PLAN-A-1-WO5x-EXAMPLES.md](PLAN-A-1-WO5x-EXAMPLES.md),
PR 2. The owner approved both PRs ("Approve both PRs as planned", PROJECT.md, 2026-12-25).
Branch: `u8g2gl-a1/wo4-examples-ci`, stacked on `u8g2gl-a1/wo5x-examples` (#161) at `5c801acb`.
Worktree: `U8G2GL-m2`. The PR opens against main once #161 has merged.

## What to build

Two jobs in `.github/workflows/ci.yml`, gated like the other heavy jobs (skipped only on
documentation-only changes, fail-safe, `!cancelled()` inside `${{ }}`):

1. **Arduino:** install a pinned arduino-cli, verified by checksum, and a pinned ESP32 core and
   U8g2 2.36.18, cached on their versions. Build the library ZIP, install it as a user does, and compile
   all four examples from the installed copies, plus a sketch with only `<u8g2gl.h>`. `--warnings all`.
2. **PlatformIO:** all four examples, on the platform their `platformio.ini` pins, cached as
   `xtensa-cross-compile` caches it. `lib_deps` names GitHub's main, so CI must build copies that use
   **this checkout's** runtime instead; the committed files do not change. Prove the checkout's was used.

Both fail on a warning from U8G2GL, an example or generated code, and not on one from U8g2 or a core.
Both take the list of examples from the folder, and fail if it is empty. Put logic in a tested script
under `scripts/` rather than in YAML, so it can be run by hand. Follow the workflow's existing rules for
pinning actions and permissions. No secrets.

Update `docs/tutorials/README.md` and `docs/RELEASING.md` where they say examples or board sections are
compiled by hand; board sections' prose is still checked by hand if that remains true.

## Boundary

`.github/workflows/ci.yml`, new script(s) and tests under `scripts/`, those two docs, `PROJECT.md`.
Nothing that ships: **no version bump**. Stop and report if an example, the runtime or the CLI would
have to change, or a paid or larger runner looks necessary.

## Checks

The scripts' tests; the Arduino script run here offline against the installed arduino-cli and core
(`tmp/arduino-cli/env.sh` in the main checkout; do not modify that folder); proof that each job's script
fails on a planted warning, a planted error and an empty examples folder; workflow syntax; static checks.
PlatformIO may be built here only through the MCP, on 55.03.313, whose packages are installed: check the
installed versions first (core 3.3.13, GCC 14.4.0) and stop if they differ. The jobs themselves are proven by the PR's CI.

House rules as WO5x: load `u8g2gl-standards`; never push, merge, flash, make branches or run `pio`;
no downloads; at most 5 jobs; delete build output.
