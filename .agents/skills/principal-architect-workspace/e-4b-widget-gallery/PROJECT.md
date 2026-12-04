# E-4b: saved frames, the gallery, rows in a preview, and Run for a widget

**Status: APPROVED by the owner 2026-12-01 ("Approve as recommended").**

**Plan:** [PLAN-E-4b.md](PLAN-E-4b.md), which also holds the sibling project DB-1
([../db-1-departures-replica/PROJECT.md](../db-1-departures-replica/PROJECT.md)). Decisions D1a,
D2a and D3a bind both.
**Work orders:** [WORKORDERS-E-4b.md](WORKORDERS-E-4b.md).
**Base:** `origin/main` @ `566a126`. Schema 0.7 (unreleased), runtime 0.17.0, CLI 0.29.0.

## Approved scope

- **Saved frames (Q1b of E-4).** `samples/widget-previews.json` stores named frames for a widget: a
  size plus prop values. It's design-time only, never compiled, and shared through source control.
- **The gallery.** The widget context shows every saved frame at once.
- **Collection rows in a preview.** A frame carries rows for each `<data>` of the widget.
- **Run for a widget on its own.** Run is enabled in the widget context: the synthetic screen
  through the firmware harness, with a parity verdict against the live frame.
- **Overflow at the frame cap** is reported as a Problem.
- **Versions:** CLI 0.30.0. Runtime and schema unchanged; the goldens stay byte-identical.
- **Not in scope:** Extract to widget, editing C++, the schema, the runtime, `wasm/bridge.cpp`,
  foundation.

## Status log

| Date | Event |
|---|---|
| 2026-12-01 | PA drafted E-4b + DB-1 against `main` @ `566a126`, at the owner's request: "ok proceed with 1 and let's get it working. What I would like you to do is produce a fully functional departures board, including custom widgets, c++ code and also the sample data and see if we can fully replicate the functionality of the boards." |
| 2026-12-01 | **Approved by the owner.** Asked "Approve E-4b + DB-1 with D1a, D2a and D3a?", the owner replied, in their own words: **"Approve as recommended"**. PA branched `u8g2gl-e4b/wo1-saved-frames` from `origin/main` @ `566a126` in `../U8G2GL-e4`. |
| 2026-12-03 | **Merged.** PR #71 merged into `main` as merge commit `1aa8f5f` (parents `566a126`, `9ca0cd7`), all eight CI checks green. E-4b is complete. |
