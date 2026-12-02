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
| 2026-12-01 | **WO1 done and verified by the PA** (departures-board `u8g2gl-db1/wo1-project` @ `c7e0306`, five commits, all under `uidesign/u8g2gl/`). `validate`: 0 errors, 0 warnings; `generate --check` exits 0. PA re-ran the harness on `screen_nr_default` × `nationalRailBoard` at t=0: legacy 2700 lit, U8G2GL 626, **2074 differing, all legacy-only** (the widgets WO2 adds); the skeleton's rules and clock match exactly. It needs `--u8g2` pointed at U8G2GL's pinned `extern/u8g2`. `<bdf>` reads only inside the project, so the 12 BDFs are copied in with a refresh note; the 13th font is a `<builtin>`. layoutsim's U8g2 2.36.18 and ArduinoJson 7.4.3 were copied from `departures-board-v3`'s `.pio/libdeps` into a git-ignored `.pio/`, nothing downloaded. Gaps for U8G2GL, none needing the schema: `validate` passes a `<bdf>` outside the project that `generate` refuses; the test-run harness has no wall clock; no CLI command renders a screen at a time; the built-in clock and label differ by 1 px when right-aligned. |
| 2026-12-01 | **The owner's ruling on the reference.** Asked "Where layoutsim and the real firmware disagree, which should DB-1 match?", the owner replied, in their own words: **"Match the firmware"**. So the firmware is the reference where layoutsim differs (draw order, SWR's "Plat", Diagnostic's corner boxes, the TfL/Bus columns), and the legacy quirks are matched as the firmware does them and listed for a later decision. WO2 issued: [WORKORDER-DB-1-WO2.md](WORKORDER-DB-1-WO2.md). These records are on U8G2GL `u8g2gl-db1/pa-records` while E-4b's worker holds `../U8G2GL-e4`. |
| 2026-12-02 | **WO2 done and verified by the PA** (departures-board `u8g2gl-db1/wo2-widgets` @ `af8c4ea`, five commits, all under `uidesign/u8g2gl/`). Six C++ widgets ported from the legacy ones (`wd_service_list`, `wd_message_pool`, `wd_location_filters`, `wd_weather`, `wd_wifi_status`, `wd_train_formation`); row 0 and the paged list are split by the application. PA re-ran `validate` (0 errors, 0 warnings), `generate --check` (exit 0), and the harness on `screen_nr_default` at t = 0, 5500, 38000 and 47400 ms for `nationalRailBoard`, `-disruption` and `-no-services`: **raw 0 and unexplained 0** on the first two; on no-services, 211 px, all the expected no-services label (firmware `nationalRailBoard.cpp:338-342`). The designer screenshot shows Run "✓ parity · 8 cases" with no problems. 15 legacy quirks matched and listed in WO2-REPORT.md. New U8G2GL gaps: off-panel geometry refused; fonts set to all-glyph line-height mode; no wall clock in the test-run harness; no external U8G2 path for the server and Run; no CLI command for the harness; one `<data>` per element in a sample set (owner); no clip read/restore API. WO3 issued (Gadec, Replica, SWR): [WORKORDER-DB-1-WO3.md](WORKORDER-DB-1-WO3.md). |
| 2026-12-02 | **WO3 done and verified by the PA; stage 1 (National Rail) complete** (departures-board `u8g2gl-db1/wo3-national-rail` @ `0903945`, three commits, all under `uidesign/u8g2gl/`). New widgets `wd_clock` (the firmware clock and its quirks) and `wd_text` (top or centre aligned), plus a `box_height` prop for the layouts' off-panel boxes. PA re-ran `validate` (0/0) and `generate --check` (exit 0), and the harness on Gadec, Replica and SWR × `nationalRailBoard-disruption` at t = 0, 500, 5500 and 38000 ms: **unexplained 0 in every frame**. The raw differences are the seconds clock after 1 s (harness has no wall clock) and SWR's "Plat" clipped by the firmware (2 px, `gen_layout_cpp.py:224`). The worker's sweep: 1,540 frames, 0 unexplained; designer Run "✓ parity · 32 cases". Stage 1 gap report: WO3-REPORT.md. No schema change was needed. The worker ranks gaps 1 (off-panel geometry refused), 2 (all-glyph line-height mode), 3 (no wall clock in the harness) and 9 (every element clipped to its bounds) as the ones that put workarounds into widget code. |
| 2026-12-02 | **The owner's go-ahead for stage 2.** Asked "Start DB-1 stage 2 (TfL and Bus) now?", the owner replied, in their own words: **"Yes, start stage 2"**. WO4 issued: [WORKORDER-DB-1-WO4.md](WORKORDER-DB-1-WO4.md). The U8G2GL fixes for stage 1's gaps 1, 2, 3 and 9 are not approved; PA drafts a plan for the owner. |
| 2026-12-02 | **WO4 done and verified by the PA; stage 2 (TfL and Bus) complete** (departures-board `u8g2gl-db1/wo4-tfl-bus` @ `d589af3`, three commits, all under `uidesign/u8g2gl/`). One widget change: `wd_message_pool` gains a `text` prop for the boards' credit line. PA re-ran `validate` (0/0) and `generate --check` (exit 0), and the harness on TfL × `tflBoard`, Bus × `busBoard-no-services` and SWR × `nationalRailBoard` at 0, 6000 and 38000 ms: unexplained 0. The TfL/Bus expected entries mask whole regions (the list, the message line) at every time, so **the PA reproduced the worker's mechanics probes by hand**: a project copy with layoutsim's columns (`--cells layoutsim`) and no credit line gives **raw 0** on TfL at 0–59 s (7 times) and on Bus (5 times). The probes exist only in `tmp/`, so WO5 commits them as harness cases that each broad entry must name. New gap 13: sample sets can't be scoped to screens (Run checks 60 cases). Stage 3 (the system screens) is inside the approved scope (D2a); WO5 issued: [WORKORDER-DB-1-WO5.md](WORKORDER-DB-1-WO5.md). |
