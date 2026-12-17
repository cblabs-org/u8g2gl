---
name: s-1-wo3
description: Work Order 3 of S-1 — scenario B, a multi-screen settings menu with input, enums, conditions and styles, built from nothing through the designer and pinned end to end
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO4–WO5).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)); plan
[PLAN-S-1.md](PLAN-S-1.md), its WO3 row and its rules. Read PROJECT.md first: the owner's approval
of S-1 is in its status log (rule 00), with WO1, WO2a and WO2 recorded.

**Read first:** the scenarios README, `smoke.scenario.ts` and `departures.scenario.ts`, the three
`support/scenario-*.ts` modules, `test/scenarios/` (both fixtures, `parity.cpp`, CMake); the
designer's input features as the e2e suite exercises them (`input.spec.ts`, `states.spec.ts`,
`enum-subjects.spec.ts`, `binds-and-conditions.spec.ts`, `styles-consts.spec.ts`,
`test-run.spec.ts`) — to learn the UI paths, not to copy their hook use.

# Where you work

- **Worktree:** `../U8G2GL-s1wo3`, branch `u8g2gl-s1/wo3-settings`, stacked on WO2 (`e0bd12db`,
  PR #100, itself on WO2a #99), no upstream. `extern/u8g2` is checked out. Its first commit is
  these PA records.
- **Boundary:** a new `designer/e2e/scenarios/settings.scenario.ts`; step helpers in
  `support/scenario-steps.ts` (only what this needs, named as the user would say the step); reads
  in `scenario-read.ts` only if a milestone needs a new read, and only through the lint's allow
  list (extending the allow list is in Boundary, but say what and why); `test/scenarios/settings/`
  and its CMake line; the README; the ChangeLog's "Unreleased" entry.
  - **Not touched:** designer `src/`, the runtime, schema, generator, validator, CLI commands,
    test stubs and hosts (WO2's 512-call log should be enough; if not, stop and report).
  - **A step the UI cannot do, or a product bug, is a finding:** stop and report with evidence;
    don't work around it.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- Install, commits, scratch, ports, browsers, standards, the managed Emscripten, FetchContent
  pointed at the main checkout's googletest with downloads off, suites one at a time: as WO2.

# The scenario

Invented content: a settings menu for a made-up device (say a "Brightwater" weather station).
A 128×64 display. With a `milestone` after each block:

1. `init` with no display → choose an SSD1306 128×64 → open `main`.
2. **Styles and consts:** a `title` style and a `selected` style (inverse or border) declared in
   globals.xml's form; a const used for a common margin or size, if the UI offers consts.
3. **Screens:** rename or use `main` as the menu; New screen… `brightness` and `about`.
4. **The menu (`main`):** a title label; three menu items (buttons, or labels the focus ring
   visits — whatever the designer offers for input) for Brightness, Units and About, in a focus
   ring, with `selected` as their focus style; pressing Brightness and About goes to those screens
   (navigation as the designer lets you set it).
5. **Units:** an enum subject `units` (`metric`, `imperial`) declared from a binding; a label or
   glyph whose text or visibility follows it through flag conditions (one element shown for each
   value), set in the property panel's Conditions.
6. **Brightness screen:** a progress bar bound to an `int` subject `brightness`; a switch bound
   to a `bool` subject `auto_brightness`; something hidden by a condition while
   `auto_brightness` is true; a back control to `main`.
7. **About screen:** labels with a version and a scrolling credit line; back to `main`.
8. **Sample sets:** `defaults` and `night` (different units, brightness and auto values).
9. If the designer's Run (focus ring and events, as the device does) can be driven through the
   UI, drive it: move focus, press, and see the screen change. If it can't be driven without the
   hook, say so (a finding about testability, not a stop).
10. Save all, milestone, end-state checks for **every screen**: fixture, generated output,
    `parity.cpp` covering each screen, and a final frame per screen (name them
    `final-<screen>.pbm`; extend `scenario-end.ts` if it assumes one frame — in Boundary).

**Proof:** both caught-change demonstrations (fixture and a frame); 5 runs in a row, wall time and
editor-build count.

**Versions:** none. No existing golden moves.

# Report

Tip commit; suite counts against WO2's (ctest 778, Wasm 9/9, CLI 3761, unit 489, e2e 256,
production 3/3, check-package PASS 0.43.0, scenarios 2); the scenario as built; every finding (UI
gap, product bug, testability) with evidence; the caught changes; 5 runs; helpers added.
