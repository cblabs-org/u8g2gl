# WORKORDER D-1 WO5d: board sections, the dial, and retaken shots

**Project:** D-1. `PROJECT.md` beside this file records the owner's approval ("Yes, go ahead",
2026-12-24). It finishes WO5 (`WORKORDERS-D-1-WO5.md` and its amendments still apply: step
format, vignettes, self-contained openings, invented names).

**Worktree and branch:** `../U8G2GL-d1wo4`, `u8g2gl-d1/wo5-tutorials` (exists, main merged in).
Commit there, **never push**, create no other branch. Check `git branch --show-current` before
each commit. End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Strict Boundary Box

- `docs/tutorials/**` (text and images), `docs/quickstart.md`
- `designer/e2e/scenarios/*.scenario.ts`: only `tutorialShot` anchors and vignettes
- `designer/e2e/support/scenario-steps.ts`: only the capture code (task 3)
- this project's `PROJECT.md`: one "WO5d done" row

No runtime, CLI, designer source, fixture, golden or version change. If a tutorial needs one,
report it. No scenario may build a different project than it does now.

## Tasks

### 1. "Run it on your board" in all four tutorials: Arduino IDE first, PlatformIO second

- **Opening step:** say up front that the folder can also be a sketch or a PlatformIO project,
  with the same U8G2GL project inside `src/u8g2gl/`: `u8g2gl init <name> --arduino`, or
  `--platformio`. Plain `u8g2gl init <name>` stays the main path, and `design`, `validate` and
  `generate` work the same from the sketch folder. Keep it to a few lines.
- **Arduino IDE** (first): install the library (point to `docs/reference/arduino-library.md`; read
  it, and don't repeat it), open the `.ino`, replace the `FILL_IN_DISPLAY` line with what
  `u8g2gl display <setup> --snippet` prints, set the pins, add this tutorial's own setter calls,
  Verify, Upload. For a reader who used plain `init`, say how to move the project into a sketch.
- **PlatformIO** (second): the same with `init --platformio`. **Replace tutorial 1's present
  section:** its `platformio.ini` (`platform = espressif32`, `-I generated`,
  `build_src_filter`) is out of date. Use what `init --platformio` writes.
- Tutorial 1 keeps its explanation of each call. Tutorials 2–4 link to it and show only what is
  theirs: departures' subjects, settings' buttons (how input reaches the UI) and its Units
  callback, and tutorial 4's C++ widget class. Read the generated `ui.hpp` and the docs for these;
  invent no API.
- State plainly that the code was compiled for an ESP32 and has not been run on a board.

### 2. The dial in tutorial 3

Main's settings scenario now adds a `u8g2gl_arc` dial to the brightness screen. Add it to the
tutorial's brightness step: what, how (the handles as the scenario drags them), why, and the
angle convention (`docs/reference/`). Anchor and vignette it, and correct any count or text it
changes (elements, `generate`'s report).

### 3. Shots

- Park the mouse off the page's controls before each full shot: `departures/04-style.png` has a
  stray tooltip.
- Retake every shot whose picture changed, above all tutorial 3's focus shots (a focused element
  with no focus style now inverts). Commit only images that really differ.
- Look at every image you commit, and check the text beside it matches.

### 4. Check

- **Compile every board section as written**, following your own text from an empty folder, for
  `esp32:esp32:esp32`. `. ../U8G2GL/tmp/arduino-cli/env.sh` gives an isolated `arduino-cli` with
  the core, U8g2 and the U8G2GL library installed; keep sketches and build output in your
  scratchpad. Install nothing and download nothing.
- **PlatformIO:** only through its MCP `build_project`; never run `pio`. If you can't reach the
  MCP, leave the projects in the scratchpad and give the PA their paths. **Never flash.**
- `scripts/check-tutorial-anchors.mjs`, `scripts/check-home-paths.mjs`,
  `scripts/gen-reference.mjs --check`; the scenario suite, headless, with the toolchain; every
  link and anchor in the tutorials resolves.
- Ports 5430–5439. Never 5321. Temporary files never in `/tmp`.

Report: commits, images changed and why, each compile's result, anything you couldn't check, and
anything the tutorials showed to be wrong or awkward in the product.
