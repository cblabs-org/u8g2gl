---
name: a-1-wo3
description: Work Order 3 of A-1 — the sketch layout: relative includes between generated code and widget classes, and `init --arduino` / `--platformio` that put the project in src/u8g2gl/
---

# Role

You are a senior engineer, an execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.

**Parent project:** `a-1-arduino-ide` ([PROJECT.md](PROJECT.md)). The owner's decision ("proceed",
2026-12-23: L1, I1, Q3) is in its status log (rule 00). Read
[A-1-WO3a-LAYOUT-OPTIONS.md](A-1-WO3a-LAYOUT-OPTIONS.md) first: it is the design you implement.
Then [PLAN-A-1-NEXT.md](PLAN-A-1-NEXT.md).

# Where you work

- **Worktree:** `../U8G2GL-a1wo3`, branch `u8g2gl-a1/wo3-sketch-layout`, from the A-1 records
  commit `1a5b153b` (main `6b818075` plus records only), no upstream. `extern/u8g2` is checked out.
- **Boundary:** the CLI (`cli/src/`: generator include emission, `init`, `display --snippet`,
  `design`'s project discovery, the validator diagnostic) and its tests and goldens; the
  designer's New widget… scaffold (`designer/src/ui/new-widget.ts`) and any designer code that
  passes `-I` for widget classes, with their tests; the generator fixtures' and the S-1
  scenarios' widget class sources (one include line each); `docs/` reference pages that describe
  includes, `init`, `display --snippet` or build flags (regenerate generated pages with their
  script); the CLI version and ChangeLog.
- **Not touched:** `include/` and `src/` (the runtime), manifests, schema, CI workflows, the
  tutorials (`docs/tutorials/`, `docs/quickstart.md`; WO5 is writing them, and the PA updates
  their board sections later), `scripts/build-arduino-library.mjs` (WO2's).
- **Other workers are running** in `../U8G2GL-d1wo4` (tutorials; it has uncommitted edits to the
  three scenario files, including `hybrid.scenario.ts`), `../U8G2GL-d1wo5b` and `../U8G2GL-a1wo2`.
  Never touch them. Your change to `hybrid.scenario.ts` must be the include line in the class
  source only, so it merges cleanly.
- **No downloads** beyond `npm ci` from lockfiles (the owner is on a low-bandwidth link). **No
  PlatformIO, no arduino-cli.** Scratch in your session scratchpad or `tmp/`. Ports 5430–5439
  only. The managed Emscripten toolchain (`node ../scripts/with-toolchain.mjs`). ctest's
  FetchContent pointed at the main checkout's `../U8G2GL/build/_deps/googletest-src`
  with `FETCHCONTENT_FULLY_DISCONNECTED=ON`. Playwright through a scratch wrapper config pointing
  at the cached chromium 1260 headless shell (model:
  `/private/tmp/claude-502/s/883230158954/scratchpad/pw-d1wo4.config.mjs`); never download a
  browser. Load `u8g2gl-standards`. `node scripts/check-source-headers.mjs` and
  `node scripts/check-home-paths.mjs` before each commit. **Suites one at a time.** Verify the
  branch before every commit. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

# What to build

1. **Relative includes from generated code to a C++ widget's class.** Where `screen-model.ts`
   emits `#include "<name>.hpp"` for a non-built-in class, emit the path relative to the output
   folder, computed from the project's `<output dir>` and `widgets/` location (default:
   `"../widgets/<name>/<name>.hpp"`). Any other generated include that relied on `-I` gets the
   same treatment; list them.
2. **Relative include from the class to its generated base.** New widget… scaffolds
   `#include "<relative path to output dir>/<name>_view.hpp"` (default
   `"../../generated/<name>_view.hpp"`). Update every committed widget class (fixtures, S-1
   scenario sources) the same way: a clean break, no shim.
3. **Validator diagnostic.** A layout + C++ or C++ widget whose class header does not include its
   generated base by a path that resolves gets a specific error naming the file, the line it
   found (if any) and the exact line to write. Add it to the diagnostics table in the spec with a
   code in the existing style.
4. **No `-I` needed anywhere.** Remove `-I generated` / `-I widgets/<name>` from every place the
   repository builds generated code: the designer's editor-Wasm compile of widget classes, ctest's
   fixture builds, the M-1 footprint `platformio.ini` (if it uses them; `test/footprint` only),
   docs that show them. Prove it: ctest's hybrid fixture compile and the editor Wasm build pass
   with no such flag.
5. **`u8g2gl init <name> --arduino`** writes `<name>/<name>.ino` and the project in
   `<name>/src/u8g2gl/` (with `<output dir>` unchanged, so generated code lands in
   `src/u8g2gl/generated/`). The `.ino` is a complete, commented starter: includes
   `"src/u8g2gl/generated/ui.hpp"`, constructs the display from the project's target (or a
   clearly marked placeholder before a display is chosen, matching what `init` does today), sets
   the tick callback, calls `ui_init`, activates the first screen, and calls `ui_handler` in
   `loop()`. **`--platformio`** writes `platformio.ini` (the pinned pioarduino 55.03.313 URL,
   `board = esp32dev`, `lib_deps` naming U8G2GL by its repository URL), `src/main.cpp` with the
   same starter (`#include "u8g2gl/generated/ui.hpp"`), and the project in `src/u8g2gl/`. Plain
   `init` is unchanged. The two flags are mutually exclusive, with a clear error.
6. **Finding the project.** `u8g2gl design`, `validate` and `generate` with no path, run from a
   folder that has no `u8g2gl.xml` but has `src/u8g2gl/u8g2gl.xml`, use that, and say so in one
   line. An explicit path always wins.
7. **`display --snippet`** prints a complete `setup()`/`loop()` (tick callback, `ui_init`,
   activate the first screen, `ui_handler`), matching the starter (D-1 WO4's finding 5).
8. **Host compile of both layouts, the Arduino IDE's rules without the IDE:** a test that runs
   `init --arduino`, chooses a display, adds a layout + C++ widget, generates, and compiles the
   sketch's root `.ino` (as C++) plus everything under its `src/` with **no `-I` for the sketch**
   (only the runtime's `include/`, U8g2's sources and a minimal Arduino stub), in C++17. Same for
   `--platformio`'s `src/`. It must fail if a relative include is wrong; show that.
9. **Versions:** a CLI PATCH. Main has CLI 0.46.1; WO5b takes 0.46.2 and A-1 WO2 0.46.3, so set
   **0.46.4**; the PA renumbers at merge time if the order changes. No runtime change, no schema
   change. Goldens move (generated includes change); say why in the commit.

# Deferred to a good connection (don't attempt)

`arduino-cli compile` of an `init --arduino` sketch, and a PlatformIO build of an
`init --platformio` project. Write the exact commands into your report.

# Checks

The new tests and the host compile of both layouts (pass, and the deliberate failure); then
suites one at a time: CLI build and tests (+ lint), ctest, the editor Wasm build and its tests,
designer unit, designer e2e (Chromium), the scenarios project (all four), the reference
generator's staleness check, the package check, `check-source-headers`, `check-home-paths`.

# Deliverable

Commits on `u8g2gl-a1/wo3-sketch-layout`, then a report: every include changed and where `-I` was
removed; the two `init` layouts' file trees and starter code; the validator diagnostic with an
example; the host compile results; every suite's count; the version move; the deferred commands;
anything you found but didn't fix.
