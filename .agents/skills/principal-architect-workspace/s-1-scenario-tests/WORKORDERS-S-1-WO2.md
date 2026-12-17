---
name: s-1-wo2
description: Work Order 2 of S-1 — scenario A, a departures board built from nothing through the designer, pinned end to end
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO3–WO5).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)); plan
[PLAN-S-1.md](PLAN-S-1.md), its WO2 row and its rules. Read PROJECT.md first: the owner's
approval of S-1 is in its status log (rule 00), and WO1's verification is recorded there.

**Read first:** WO1's harness — `designer/e2e/scenarios/README.md`, `smoke.scenario.ts`,
`support/scenario-steps.ts`, `scenario-read.ts`, `scenario-end.ts`,
`scripts/check-scenario-ui-only.mjs`, `test/scenarios/` (smoke's fixture, `parity.cpp`,
`CMakeLists.txt`); the U-1 user-test write-up
`.agents/skills/principal-architect-workspace/u-1-first-run/evidence/USER-TEST-RERUN.md` (the path
this scenario grows from).

# Where you work

- **Worktree:** `../U8G2GL-s1wo2`, branch `u8g2gl-s1/wo2-departures`, stacked on WO1
  (`40168486`, PR #98), no upstream. `extern/u8g2` is checked out. Its first commit is these PA
  records.
- **Boundary:** a new `designer/e2e/scenarios/departures.scenario.ts`; new step helpers in
  `support/scenario-steps.ts` (only what this scenario needs, named as the user would say the
  step); `test/scenarios/departures/` and its `u8g2gl_add_scenario` line; the scenarios README;
  the ChangeLog's "Unreleased" entry.
  - **Not touched:** designer `src/`, the runtime, schema, generator, validator, CLI commands,
    the lint's rules, other specs.
  - **A step the UI cannot do is a finding:** stop and report it (what you tried, what the UI
    lacks). Don't work around it, don't add a hook or a control, don't drop the step quietly.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- Install, commits, scratch, ports, browsers, standards, the managed Emscripten, and running
  suites one at a time: exactly as WO1's order says.

# The scenario

**Invented content only:** a made-up station ("Fernbrook Junction" or similar), made-up
destinations and times. Nothing from the departures-board project (CC BY-NC-SA).

A 256×64 board (search the picker for an SSD1322 256×64 setup), built in this order, with a
`milestone` after each block:

1. `init` with no display → choose the display → open `main`.
2. **Header:** a station-name label (bound, declared `station_name`, string) and a clock (bound,
   declared `clock_time`, time) on the top row; a thin separator line or rect under it.
3. **A row widget** via New widget… (layout kind) `wd_service_row`: props for time, destination,
   platform and expected, each a subject prop; labels inside bound to `$time` etc.; the
   destination label uses `long_mode="dots"`; the expected label right-aligned. A style for the
   row's font, used by its labels.
4. **Three instances** of the row on `main`, each prop given a subject declared from its own
   control (`service_1_time`, …). Use the widget gallery or Palette drop, whichever the UI offers.
5. **A scrolling message** label at the bottom (`scroll_circular`), bound to a declared `message`.
6. **Sample set** `morning_peak`: the station, a clock value, three rows (one destination long
   enough to be shortened with dots, one expected "Cancelled"), and a message long enough to
   scroll.
7. **Save all**, milestone, end-state checks. Commit the fixture, generated output, `parity.cpp`
   and `final.pbm`.

If a step fails because the product is wrong (not your test), that is a finding: report it with
the evidence and stop. The PA takes it to the owner.

**Proof:**
- Show it catching a change: a planted edit to its fixture and to its final frame, each failing
  readably (then restored).
- Run it 5 times in a row; all must pass. Report its wall time and how many editor builds it
  triggers.

**Versions:** none. No existing golden moves.

# Report

Tip commit; suite counts against WO1's (ctest 776, Wasm 9/9, CLI 3745, unit 483, e2e 253,
production 3/3, check-package PASS, scenarios 1); the scenario's steps as built; any step the UI
couldn't do or any product bug, with evidence; the two caught-change demonstrations; 5 runs and
wall time; helpers added.
