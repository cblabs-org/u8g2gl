# Shipped examples: one finished project per tutorial

Part of A-1's next phase, approved in outline on 2026-12-23 (WO5x and WO4 in PLAN-A-1-NEXT). This
settles the details left open there.

## What people get

- **Arduino IDE:** after installing the library, File › Examples › U8G2GL lists `01_FirstScreen`,
  `02_DeparturesBoard`, `03_SettingsMenu` and `04_LayoutCppWidget`. Open one, set the pins for your
  board, press Verify.
- **PlatformIO:** open the same folder and build. Each has a small `platformio.ini`.
- **Designer:** run `u8g2gl design` in a copy of the folder to change it.
- **GitHub:** the source is there to read, linked from each tutorial.

Each folder holds the sketch, the XML project and the generated C++, laid out as
`init --arduino` lays out a project (`src/u8g2gl/`).

## PR 1: the examples

1. **The four examples**, taken from the scenario tests' finished projects. The sketch code is the
   tutorials' own.
2. **A check in CI that they stay true.** Each example's project must equal its scenario's, its
   generated code must be what the CLI writes now, and its sketch must match the code its tutorial
   shows. One command refreshes them.
3. **Version stamp.** In the repository the generated code carries the fixed test stamp, so a CLI
   release does not rewrite every example. The library ZIP carries the real version.
4. **Two beginner fixes**, because every example would show them:
   - the four "redefined" warnings from the starter sketch;
   - a clear message when a sketch includes `<u8g2gl.h>` without `<U8g2lib.h>` first, in place of the
     compiler's `'u8g2_uint_t' was not declared`.
5. **Tutorials** link to their finished example at the top and in "Run it on your board". The steps
   stay as they are.

Versions: runtime and CLI PATCH. No schema change.

## PR 2: CI builds them (WO4)

Two jobs, skipped on documentation-only changes, with their downloads cached on GitHub:

- `arduino-cli` installs the ESP32 core, builds the library ZIP and compiles all four from it;
- PlatformIO compiles all four on the pinned platform.

## Checks before PR 1

Host compile and the consistency check for all four; then real ESP32 builds here with the
`arduino-cli` already installed. PlatformIO builds here need the 55.03.313 packages back, which
probably means a download, so they wait for your OK or for PR 2's CI. RP2040 is compiled if its Arduino
core is already installed; otherwise the docs say ESP32 only. Nothing is flashed.

## Not included

- Examples for boards beyond the tutorials' default pins: the pins are three lines at the top of
  each sketch.
- Running them on a real board. That needs your board and your OK.
- The Arduino Library Manager, which the versioning rules put out of scope.

## Decision

Approve both PRs as planned, or only PR 1.
