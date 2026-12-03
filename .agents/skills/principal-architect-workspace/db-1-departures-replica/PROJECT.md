# DB-1: the departures board, rebuilt as a U8G2GL project

**Status: APPROVED by the owner 2026-12-01 ("Approve as recommended").**

**Plan:** [../e-4b-widget-gallery/PLAN-E-4b.md](../e-4b-widget-gallery/PLAN-E-4b.md), the DB-1
section, with decisions D1a, D2a and D3a.
**Work orders:** [WORKORDERS-DB-1.md](WORKORDERS-DB-1.md).
**Where the work lives (D1a):** the `departures-board` repository (CC BY-NC-SA 4.0), at
`uidesign/u8g2gl/`, on the `u8g2gl-db1/*` branches based on `myfork/main` @ `0d212df`. **No
departures-board layout, font or widget source is copied into U8G2GL**, which is MIT. U8G2GL holds
only these records and any fixes to U8G2GL itself.
**U8G2GL used:** a built CLI from `main` @ `566a126` in the detached worktree `../U8G2GL-db1cli`,
rebuilt from later E-4b tips when a stage needs them.

## Approved scope

- Every board, in three stages (D2a), each ending with a gap report:
  1. National Rail: the Default, Gadec, Replica and SWR layouts;
  2. TfL and Bus;
  3. the system screens (Diagnostic, Splash, Loading, Message, Sleeping, Wizard, Help, Firmware
     update).
- The custom widgets as U8G2GL widgets, with manifests and C++ ported from the legacy widgets.
- The 13 custom BDF fonts through `<bdf>`.
- Sample sets converted from layoutsim's mock data.
- **The fidelity bar (D3a):** the same pixels as layoutsim at t=0 with the same mock data, and
  animation matched by behaviour (scroll speed, dwell, page order, carousel order), checked at set
  times. Every difference kept is listed and justified.
- **Not in scope:** fetching real data, the board carousel, the scheduler, the web portal, firmware
  on hardware (no flashing; the foundation integration stays held, R10), and schema changes (a
  needed one stops the work and goes to the owner).

## Status log

| Date | Event |
|---|---|
| 2026-12-01 | **Approved by the owner** with E-4b (the same question and answer, recorded in [../e-4b-widget-gallery/PROJECT.md](../e-4b-widget-gallery/PROJECT.md)): **"Approve as recommended"**. PA created the worktree `../departures-board-db1` on `u8g2gl-db1/wo1-project` from `myfork/main` @ `0d212df`, leaving the main departures-board checkout (on `pr-12-wo1-core`) untouched, and the detached U8G2GL worktree `../U8G2GL-db1cli` @ `566a126`. Stage 1 starts with WO1. |
