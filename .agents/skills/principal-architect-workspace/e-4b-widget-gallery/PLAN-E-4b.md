# E-4b + DB-1: finish widget editing, and rebuild the departures board in U8G2GL

**Status: APPROVED by the owner 2026-12-01 ("Approve as recommended": D1a, D2a, D3a).** On 2026-12-01 the owner said "proceed with 1 and let's get it working", and asked for "a fully functional departures board, including custom widgets, c++ code and also the sample data and see if we can fully replicate the functionality of the boards."

**Base:** `main` @ `566a126`. Schema 0.7 (unreleased), runtime 0.17.0, CLI 0.29.0.

There are two projects. They share a goal: making real widgets in the designer.

- **E-4b**, in U8G2GL, closes what E-4 deferred.
- **DB-1** is the departures board rebuilt as a U8G2GL project. It's the proof, and it finds the gaps.

## What the real boards are (surveyed in `departures-board` @ `c4ab057`)

| Kind | What's there |
|---|---|
| **Screens** | **National Rail:** four layouts (Default, Gadec, Replica, SWR). **TfL:** Default. **Bus:** Default. **System:** Diagnostic, Splash, Loading, Message, Sleeping, Wizard, Help, Firmware update. 256×64 SSD1322. |
| **Custom widgets** | `serviceList`: columns, a paged scroll with a dwell and a reset sweep. `trainFormation`. `scrollingMessagePool`: a carousel over several pools plus an interleaved message. `scrollingText`. `weather`. `wifiStatus`. `locationAndFilters`. `systemMessage`. `clock`, `progressBar`, `label` and `image` already have U8G2GL equivalents. |
| **Fonts** | 13 custom BDFs: the NatRail ones, the SWR clocks, Underground, and the weather, wifi and formation icons. |
| **Sample data** | layoutsim's `mock_data/`: `nationalRailBoard.json`, `tflBoard.json`, `busBoard.json` and `man.json`. layoutsim also renders the **legacy** layouts in Wasm, so it's a pixel reference. |
| **Board behaviour** | Row 0 is the first service with its calling points scrolling. Later rows page. There's a "no services" state, and the attribution message is interleaved into the pool. |

**Already in U8G2GL:** `cli/test/fixtures/departures-project`, one screen with `wd_service_list`, `wd_train_formation` and `wd_probe_box`, using builtin fonts. G-PROBE-2 and PR-08 closed the schema gaps that G-PROBE found: collections are filled by name (E-3a `<data>`), and C++ widgets compile into the editor Wasm.

## The decisions

**D1. Where the departures project lives.** It's derived from a CC BY-NC-SA 4.0 project: the layouts, the fonts (the original design belongs to Gadec) and the widget behaviour. U8G2GL is MIT.
- **D1a (recommended): in `departures-board`, at `uidesign/u8g2gl/`, on a branch.** The licence matches, and it's the board's own home, following the `uidesign/<board>/u8g2gl/` precedent. U8G2GL commits only the PA records and any fixes. You open it with `npx u8g2gl design` from the built CLI.
- **D1b: in U8G2GL, under `examples/`.** That puts NC-licensed fonts and layouts in an MIT repository, so it would need a licence carve-out, which is your call.
- **D1c: outside source control** (`tmp/`). It's quick, but nothing survives.

**D2. Scope of DB-1.**
- **D2a (recommended): every board, in three stages, each with its own gap report.**
  1. National Rail: the four layouts.
  2. TfL and Bus.
  3. The system screens.

  National Rail goes first because it uses every hard widget.
- **D2b:** National Rail only, then reassess.

**D3. The fidelity bar.**
- **D3a (recommended): the same pixels as layoutsim** for each layout with the same mock data at t=0, frozen. Animation is matched by behaviour: the scroll speed, the dwell, the page order and the carousel order. A test checks it at set times. A difference we choose to keep is listed and justified.
- **D3b:** judged by eye.

**Not in scope:**
- fetching real data (the Darwin, TfL and bus APIs);
- the board carousel, the scheduler and the web portal (ui_spec says the carousel is foundation's);
- firmware on hardware: no flashing, and the foundation integration stays held (R10);
- schema changes. If DB-1 needs one, it stops and comes to you.

## E-4b (in U8G2GL)

These come from E-4's deferred list and its known gap.

1. **Saved frames and the gallery (Q1b).** `samples/widget-previews.json` holds named frames: a size plus prop values, shared through source control and never compiled. The widget context gets a **gallery** that shows every saved frame at once, to check anchors. ui_spec §7.2 is amended to match.
2. **Collection rows in a preview.** A frame can carry rows for each `<data>`, so `wd_service_list` previews full rather than empty. It uses the same fill path as sample sets.
3. **Test-run parity for a widget on its own.** Run is enabled in widget context: the synthetic screen through the firmware harness, checked against the live frame.
4. **Overflow at the cap is reported.** A child that overflows the free frame even at the cap becomes a Problem at the child's line.

**Versions:** CLI 0.30.0 (a new samples file and API). The runtime and schema are unchanged, and the goldens stay byte-identical.

## DB-1 (in `departures-board`, if D1a)

| WO | What | Done when |
|---|---|---|
| **WO1: the project and fonts** | `u8g2gl.xml` (SSD1322 256×64), `globals.xml` with the 13 BDFs through `<bdf>`, the subjects, the sample sets converted from layoutsim's mock data, and a **parity harness**: layoutsim's render of the legacy layout against U8G2GL's, pixel diff. | It validates and generates; the harness runs. |
| **WO2: the widgets** | The custom widgets as U8G2GL widgets, each with a manifest, `<data>` where it holds rows, and C++ ported from the legacy widget: `wd_service_list` (paging, dwell, sweep), `wd_train_formation`, `wd_message_pool`, `wd_weather`, `wd_wifi_status`, `wd_location_filters`, `wd_system_message`. Each has saved frames (E-4b). | Each previews in the widget context at its usages and frames, and Run gives parity. |
| **WO3: National Rail** | The four screens, each matched to layoutsim. | Pixel parity at t=0 under D3a; animation checks pass. |
| **WO4: TfL and Bus** | The two screens. | The same. |
| **WO5: system screens** | The eight screens. | The same, where layoutsim renders them; otherwise against firmware screenshots in the legacy docs. |
| **WO6: the report** | **REPLICATION.md:** what was matched, what wasn't and why, what was hard in the designer, and each gap as a candidate WO or plan. | — |

**Order and parallelism:**
- E-4b WO1–2 run first, because DB-1's widgets use saved frames and rows.
- DB-1 WO1 (the project, fonts and harness) has no dependency, so it runs **alongside** E-4b in its own repository.
- Each DB-1 stage reports its gaps before the next one starts.

## Verification (PA)

- **E-4b:** the suites one at a time, goldens unchanged, check-package. In the browser: save a frame and see it in the gallery; preview `wd_service_list` with rows; Run a widget; the cap-overflow Problem.
- **DB-1:** the parity harness across every screen, generate and validate with zero problems, and the designer on each screen with each sample set. The animations are checked live against layoutsim side by side, and I'll send you screenshots.

## Risks

- **Fonts through `<bdf>` at this scale.** Thirteen fonts is the largest set so far. WO1 finds out early.
- **Timing parity.** The legacy widgets tick on `millis()`, and U8G2GL uses frame-gate deadlines. Matching dwell and speed may need a property per widget. That isn't a schema change, because they're widget props.
- **Board logic outside any widget.** Row 0 versus the rest, and the interleaved attribution. This may show that some board behaviour belongs to the application rather than the UI. The report says which and why.
- **Naming.** "E-4b" was used once before, for a display-contract sub-step (2026-11-14, ui_spec §6). The ledger row already calls this E-4b, so I've kept it, and the records say which is which.

## Status log

| Date | Event |
|---|---|
| 2026-12-01 | PA drafted E-4b + DB-1 against `main` @ `566a126`, at the owner's request ("proceed with 1 and let's get it working… a fully functional departures board…"). D1–D3 await the owner. Nothing is implemented. |
| 2026-12-01 | **Approved by the owner.** Asked "Approve E-4b + DB-1 with D1a, D2a and D3a?", the owner replied, in their own words: **"Approve as recommended"**. PA branched `u8g2gl-e4b/wo1-saved-frames` from `origin/main` @ `566a126` (U8G2GL), and `u8g2gl-db1/wo1-project` from `myfork/main` @ `0d212df` (departures-board). |
