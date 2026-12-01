# E-4: designing and editing widgets

**Status: APPROVED by the owner 2026-12-01 ("Approve as recommended").**

**Plan:** [PLAN-E-4.md](PLAN-E-4.md): findings 1–9, decisions Q1c (with Q1b deferred to E-4b),
Q2a and Q3a, and PA rulings 1–8, which bind this project.
**Work orders:** [WORKORDERS-E-4.md](WORKORDERS-E-4.md).
**Base:** `origin/main` @ `38a0adb` (the #69 merge). Schema 0.7 (unreleased), runtime 0.17.0,
CLI 0.28.1.

## Approved scope

- **The widget context** (ui_spec §7.2): opening a widget's manifest edits its `<view>` on the
  canvas, as a screen is edited, against a frame the author picks (each usage in the project, or
  a free frame) that is never written.
- **Rendering:** a synthetic preview screen through the unchanged pipeline; generated output and
  the goldens cannot change.
- **Binding to props:** *from prop ▾* on each property field in widget context, writing `$name`.
- **The `<api>` editor:** full for a widget with only a `<view>`; defaults and help only for a
  widget with C++ (Q2a).
- **New widget…** in the Explorer (Q3a). Extract to widget is later.
- **Deferred to E-4b:** saved frames in `samples/widget-previews.json` and the gallery (Q1b),
  collection rows in a preview, and test-run parity for a widget on its own.
- **Not in scope:** editing C++ (ui_spec §14), the schema, the runtime, `wasm/bridge.cpp`, foundation.

## Status log

| Date | Event |
|---|---|
| 2026-12-01 | PA drafted E-4 against `main` @ `38a0adb`, at the owner's request ("Draft the plan"), after the owner described the gap: "One thing that seems missing is the ability to design and edit widgets… even if we are not going to support editing the custom code, we should be able to edit the layout… the size of the canvas is not fixed." |
| 2026-12-01 | **Approved by the owner.** Asked "Approve E-4 with Q1c now (Q1b later), Q2a and Q3a?", the owner replied, in their own words: **"Approve as recommended"**. PA branched `u8g2gl-e4/wo1-preview-model` from `origin/main` @ `38a0adb` in `../U8G2GL-e4`. |
| 2026-12-01 | **Ruling 2 revised, approved by the owner** (the fluid free frame and drop sizing, PLAN-E-4.md ruling 2): **"ok - proceed - let's try it this way"**. WO4b on `u8g2gl-e4/wo4-new-widget-docs`. |
| 2026-12-01 | **E-4 merged as #70** (`131af88`, merge commit; head `6b4aa89`). Every WO commit is reachable from `main`, which now carries CLI 0.29.0; runtime 0.17.0 and schema 0.7 are unchanged. Deferred to E-4b: saved frames and the gallery (Q1b), collection rows in a preview, test-run parity for a widget on its own, and reporting a child that overflows the free frame at its cap. |
