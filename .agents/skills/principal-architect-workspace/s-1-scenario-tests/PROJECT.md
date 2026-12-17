# S-1: Scenario tests

**Status: APPROVED by the owner 2026-12-17 ("Approve as recommended"): Q1, Q2, Q3 and Q4 as recommended.**

**Plan:** [PLAN-S-1.md](PLAN-S-1.md).
**Base:** U8G2GL `origin/main` @ `3161c940`. Work starts once U-1 (#96, #97) has merged, since the
scenarios use its features.
**Source:** the owner, after the U-1 user test: "should we update the e2e test protocol with a set
of real-world scenario tests like we ran earlier starting from sero and then building a complex
board?", then "ok, plan it as a project after U-1".

## Approved scope

- **Q1a:** the scenarios run on every PR, as their own CI job beside `designer-e2e`.
- **Q2a:** each scenario's end state is pinned by a committed fixture, a host compile, the editor
  parity check and one final canvas frame.
- **Q3a:** scenario C (a layout + C++ widget) is part of S-1.
- **Q4a:** a manual walk-through is required for any project that changes the designer.
- **WO1** harness; **WO2** departures board; **WO3** settings menu; **WO4** layout + C++ widget;
  **WO5** the protocol (`docs/testing.md`, the PA checklist) and records.
- Tests and docs only: no runtime, CLI or schema change, so no version bump. A product bug a
  scenario finds is reported to the owner before it is fixed.

## Status log

| Date | Event |
|---|---|
| 2026-12-17 | Plan drafted by the PA. |
| 2026-12-17 | Owner, verbatim: "Approve as recommended". Q1a–Q4a approved. |
| 2026-12-17 | WO1 (harness + smoke scenario) delivered at `88561623`. PA-verified, suites one at a time: ctest 776/776, Wasm 9/9, CLI 3745 (185 files), designer unit 483, e2e 253, production 3/3, check-package PASS (0.42.0), no golden moved, no home paths; `test:scenarios` (lint + smoke) passed 3 runs of 3. The UI-only lint, the frame read and the smoke scenario reviewed by the PA. Shared git config's `extern/u8g2` URL repointed by the PA at the main checkout's copy (it named the removed `U8G2GL-e4` worktree); local config only. |
| 2026-12-17 | WO1 merged as #98 (`7df561c`, head `40168486`). WO2 issued. |
| 2026-12-17 | WO2 stopped on a finding: the Properties panel has no `style` field on elements, so a style can be created but not applied except in XML (a "UI complete for discovery" gap). A label whose font comes from its style validates 0/0 (PA-checked). Proposed WO2a: a Style field on every element; CLI 0.43.0. |
| 2026-12-17 | Owner, verbatim: "Yes, add it". WO2a issued; WO2 resumes on top of it. |
| 2026-12-17 | WO2a delivered at `4ff6922b`. PA-verified, suites one at a time: ctest 776/776, Wasm 9/9, CLI 3745, designer unit 489, e2e 256, production 3/3, check-package PASS (0.43.0), no golden moved, no home paths; scenarios 1/1. In the browser: a label's Style field lists the declared styles; choosing one wrote `style=`; Reset of the label's own font left Problems empty and the font shown as the style's; the canvas drew the style's border. |
| 2026-12-17 | WO2 hit a harness limit: the C++ stub logs at most 128 draw calls, the board needs 153, and at the stub's default 128 px width half the board was never compared. The PA widened WO2's Boundary to raise `kCallLogCapacity` to 512 (test-only host code, within S-1's approved "tests only" scope; `sizeof(U8G2)` 38,496 bytes). The editor host's 64-character string cap is recorded in the scenarios README. |
| 2026-12-17 | WO2 delivered at `ad7224b5` (on WO2a). PA-verified, suites one at a time: ctest 778/778, Wasm 9/9, CLI 3761, designer unit 489, e2e 256, production 3/3, check-package PASS (0.43.0), no golden moved, no home paths; scenarios 2/2, twice. Final frame inspected: the board as intended (dots on the long destination, "Cancelled" right-aligned, clock 07:42). |
| 2026-12-17 | #99 merged to main (`ead0615`); #100 merged into #99's branch, not main (`8a7825b`), so the PA opened #101 to bring WO2's head onto main unchanged. #101's scenario job then failed in CI on a race in `milestone` (three waits in turn; after a save the old build still read "current"); a second, rarer race in `drop` (measuring the canvas before layout) showed in repeated local runs. The PA fixed both in the helpers on WO2's branch (`c8a7aad4`, `fff45143`, pushed to #101); 8 of 8 local runs then passed. |
| 2026-12-17 | WO3 stopped before building: step 5 said to declare the `units` enum "from a binding", which Declare a subject… never offers by design (U-1 WO3). The PA amended step 5 (the PA's wording error): declare it through globals.xml's "+ Enum subject" and the subjects table, a full UI path; no product change. |
| 2026-12-17 | WO3 delivered at `bdddcafa` (merging the WO2 helper fixes). PA-verified, suites one at a time: ctest 782/782, Wasm 9/9, CLI 3780, designer unit 489, e2e 256, production 3/3, check-package PASS (0.43.0), no golden moved, no home paths; scenarios 3/3, three runs. The three final frames inspected. Findings for U-2: Esc doesn't clear the selection while a panel control has focus; a bool sample equal to the inherited value needs two clicks to write explicitly; the sample set shown is per screen; elements added after a focus ring are written after `<focus_ring>`. |
| 2026-12-17 | #101 merged to main (`c55af7f`, head `fff45143`). #102 (WO3) retargeted to main, closed and reopened to start CI (owner: "Yes, do it"). |
| 2026-12-17 | WO4 stopped before building, on three findings the PA confirmed in source: (1) the designer does not edit C++, by design (ui_spec §14; the work order's "type the C++ in the designer" was the PA's error); (2) a layout + C++ widget's `<data>` (and the capacity prop it needs) can't be declared in the panel; (3) nor can a static-child `<element>` type. (2) and (3) are XML-only gaps under "UI complete for discovery". The PA proposed WO4a (panel controls for both, CLI 0.44.0) and an explicit "author's editor" scenario step that writes only the widget's `.cpp`/`.hpp`, standing in for Open in editor. |
| 2026-12-17 | Owner, verbatim: "Approve both". WO4a issued; WO4 amended (the author's-editor step) and resumes on top of WO4a. |
| 2026-12-17 | WO4a delivered at `41f596a3`. PA-verified, suites one at a time: ctest 782/782, Wasm 9/9, CLI 3780, designer unit 498 (+9), e2e 257 (+1), production 3/3, check-package PASS (0.44.0), no golden moved, no home paths; scenarios 3/3. Browser check on a scratch copy of the hybrid fixture: Add data… on `wd_meter` suggested `add_reading` and a new capacity prop `max_readings` (default 4); saving wrote `<data name="readings" access="add_reading" capacity="max_readings" />` and the prop, left the `.hpp` untouched, validated 0/0, and the editor build then named the missing `add_reading()`/`begin`/`commit` in the class at the generated line — the intended next step for the author's editor. Controls appear on widgets with their own class (the validator's `hasOwnClass`); a new capacity prop only on layout + C++. |
| 2026-12-17 | #102 merged to main (`51b72f5`). #103 merged into #102's branch, not main (`9b018d0`); the PA opened #104 with its exact head (`30c0bd09`), now merged (`1a3f28ff`). From here every PR targets main directly, naming any PR that must merge first. |
| 2026-12-17 | WO4 resumed under its amendment and stopped at step 4 on a product bug the PA confirmed in source: with **Layout only** on, a layout + C++ instance that has static children is refused by the editor Wasm ("<column> is not a static child its class takes"), so the canvas draws nothing. `layoutOnlyScene()` (designer/src/canvas/layout-only.ts) rebuilds the instance as its base class and drops the class's own props and bindings, but keeps its `static_children`; the sample set's `<data>` rows are applied after the scene and would be refused the same way. Every other step ran through the UI in an exploratory run. |
| 2026-12-17 | Owner, verbatim: "Yes, fix it". WO4b issued (CLI 0.45.0); WO4 finishes on top of it. |
| 2026-12-17 | WO4b delivered at `2905d053`: under Layout only a rebuilt instance also loses its `static_children` (`layoutOnlyScene()`), and the active sample set's `<data>` rows for rebuilt instances are filtered at apply time (`layoutOnlyCollectionData()`, same module); C++-only widgets keep theirs. PA reviewed the diff and verified, suites one at a time: ctest 782/782, Wasm 9/9, CLI 3780, designer unit 500 (+2), e2e 259 (+2), production 3/3, check-package PASS (0.45.0), no golden moved, no home paths; scenarios 3/3. The worker showed both new e2e failing on `1a3f28ff`. |
| 2026-12-17 | #105 (WO4b) merged to main (`d47ad13`). |
| 2026-12-17 | WO4 delivered at `e33f6930`: scenario C, "Larkspur", a layout + C++ widget built through the UI (New widget…, `<data>` and a static-child type declared with WO4a's controls, the class written by `editInAuthorsEditor`, Layout only on and off, a live page turn by `SCROLL_CYCLE`), pinned by the fixture, `final-main.pbm` and two C++ parity tests (first page; page turn at 2600 ms). `setLayoutOnly` now waits for a frame that is not stale and differs from the one before (the milestone race the worker found). The lint's rule 4 allows only `editInAuthorsEditor()` to write, and only the widget's `.hpp`/`.cpp`. PA-verified, suites one at a time: ctest 784/784, Wasm 9/9, CLI 3796, designer unit 500, e2e 259, production 3/3, check-package PASS (0.45.0), no golden moved, no home paths; scenarios 4/4, twice; the final frame inspected. U-2 candidates: renaming elements; a press reaching an element inside a widget's view; Esc in a panel control; a fitting scrolling label is centred regardless of `align`. |
