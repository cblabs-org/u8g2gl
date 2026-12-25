# A-1 WO5x: one finished example per tutorial

Parent project: A-1 ([PROJECT.md](PROJECT.md)). Plan: [PLAN-A-1-WO5x-EXAMPLES.md](PLAN-A-1-WO5x-EXAMPLES.md),
PR 1. The owner's approval is recorded word for word in PROJECT.md.
Branch: `u8g2gl-a1/wo5x-examples`, from `origin/main` at `f50b10dc`. Worktree: `U8G2GL-m2`.

## Outcome

`examples/01_FirstScreen`, `02_DeparturesBoard`, `03_SettingsMenu`, `04_LayoutCppWidget`. Each is a
sketch the Arduino IDE opens from File › Examples › U8G2GL, a PlatformIO project, a U8G2GL project the
designer and CLI open, and source to read on GitHub.

## What to build

1. **Layout**, as `init --arduino` writes it: `<name>/<name>.ino`, the project in `src/u8g2gl/`, its
   generated code in `src/u8g2gl/generated/`. Add a `platformio.ini` that builds the same `.ino` and
   `src/` with no second copy of the sketch, on the platform `init --platformio` pins. PlatformIO's
   default source filter would also take in `.pio/`; make sure it does not.
2. **Contents.** The project files are the scenario's (`test/scenarios/{smoke,departures,settings,hybrid}/project`).
   The sketch is what the tutorial's board section builds: the starter with its `<!-- board: … -->`
   blocks in place. A short comment at the top of each sketch says what it shows, which tutorial it
   finishes, what display and pins it assumes, and what to change for another board. SPDX as the house
   rules ask. Our fonts here are U8G2's own; confirm nothing needs a notice.
3. **`scripts/examples.mjs`**, with tests:
   - run plain, it refreshes every example from the scenarios, the tutorials and the CLI;
   - `--check` changes nothing and fails, naming the file and the command that fixes it, if a project
     file differs from its scenario, generated code from what the CLI writes now, or a sketch from its
     tutorial. Extra files fail too. It runs in the `cli-tests` CI job beside `gen-reference --check`.
4. **Version stamp.** Committed generated code carries `0.0.0-golden`, as the scenarios' does.
   `build-arduino-library.mjs` writes the CLI's real version into the copies in the ZIP, and says so. The
   ZIP stays byte-for-byte reproducible. PlatformIO's build output must never get into it.
5. **The four "redefined" warnings.** They come from including `<u8g2gl.h>` before the generated
   capacities. Preferred: the starter includes `u8g2gl_generated_config.h` first, if the Arduino IDE
   still finds both libraries. Change `init`'s starters, `display --snippet` if it prints the same, the
   tutorials' sketches, and remove tutorial 1's "safe to ignore" gotcha.
6. **`<u8g2gl.h>` without `<U8g2lib.h>` first.** Preferred: make it work, not only explain it. The IDE
   finds a library when an include fails, and our `__has_include` guards never let it fail. On Arduino,
   with neither spelling found, include `<U8g2lib.h>` plainly, so the IDE finds an installed U8g2, and a
   missing one is reported by name. Host builds, the Wasm editor and the tests' stubs must be unaffected.
   If that cannot work, a clear `#error`.
7. **Docs.** Each tutorial links its finished example at the top and in "Run it on your board"; the steps
   stay. `docs/reference/arduino-library.md`: the Examples menu, and the current version in its example.
   `docs/tutorials/README.md`: how sketches, tutorials and examples are held together.
   `docs/RELEASING.md` if a step changes. A short `examples/README.md`.

## Boundary

`examples/`, `scripts/examples.mjs` and its test, `scripts/build-arduino-library.mjs` and its test, the
starter and snippet code in `cli/src/node` with tests, the U8g2 include guards in `src/` (and no other
runtime change), `.github/workflows/ci.yml` for the one check in `cli-tests`, `scripts/ci-changes.mjs`
only if examples would otherwise be treated as documentation, the docs named, `ChangeLog`, version
files and the stamps they move, `library.json` if packaging needs it, `cli` packaging tests, this
project's `PROJECT.md`. PR 2 (compiling every example in CI) is **not** in this work order.

## Stop and report if

- a scenario or a tutorial step would have to change, beyond the starter's include lines;
- one folder cannot serve both the Arduino IDE and PlatformIO;
- a generated file's content would change beyond its stamps;
- a schema change, a new dependency or a download looks necessary.

## Versions

Runtime 0.29.8, CLI 0.47.12.

## Checks

In parallel where independent, at most 5 jobs in all: ctest; CLI suite and lint; scripts' tests; Wasm
build and tests; designer typecheck, unit and scenarios; the library's host compile; `check-package.mjs`;
static checks. Then **real ESP32 builds with arduino-cli**, `--warnings all`, from a library folder that
holds only U8g2 and the built ZIP: all four examples as installed from the ZIP, an `init --arduino`
starter, and a sketch including only `<u8g2gl.h>`, with U8g2 installed and without it. No warning may
come from U8G2GL, the examples or the generated code. Compare RAM and flash with 0.29.7 for one of them.

**PlatformIO is not built here.** The shared packages were swapped to 55.03.311's, so any ESP32
build would download. Do not start one, through the MCP or otherwise. Check the `platformio.ini` by
reading; PR 2's CI proves it. RP2040 is not built: its Arduino core is not installed.

House rules: load `u8g2gl-standards` before writing code. Never push, merge, make other branches, flash
a board or run `pio`. Commit on this branch only, checking it first. Delete your build output.
