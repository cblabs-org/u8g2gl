---
name: db-1-wo2
description: Work Order 2 of DB-1 — the departures board's custom widgets as U8G2GL widgets with C++, and the National Rail Default screen completed to firmware parity
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo2-widgets`.
- Do not push.
- Do not start other work. In particular, none of the following:
  - the other 13 screens (WO3 onwards);
  - saved widget frames (`samples/widget-previews.json`). E-4b is still building them, and they
    come in a later step once E-4b is merged;
  - any change to U8G2GL itself. Record anything U8G2GL can't do as a gap;
  - E-4b, which another worker is building in `../U8G2GL-e4`. **Never touch that worktree.**

**Parent project:** `db-1-departures-replica` ([PROJECT.md](PROJECT.md)). The plan is
[../e-4b-widget-gallery/PLAN-E-4b.md](../e-4b-widget-gallery/PLAN-E-4b.md), the DB-1 section.
- **Read first:** PROJECT.md, whose status log records the owner's approval ("Approve as
  recommended") and the owner's ruling on the reference below ("Match the firmware"). Both are
  committed in U8G2GL on `u8g2gl-db1/pa-records`, which is checked out in `../U8G2GL-db1cli`.
- **Read WO1's output:** `uidesign/u8g2gl/docs/INVENTORY.md` and `docs/WO1-REPORT.md` in your
  worktree. They are the map for this WO.
- **U8G2GL docs**, in `../U8G2GL-db1cli`: design_spec §6.4–6.5 (widgets, C++, `<api>`), §9
  (collections and `<data>`), §13 (the generator contract), and the fixture
  `cli/test/fixtures/departures-project`, a worked example of C++ widgets with `<data>`.

# The owner's ruling: match the firmware

Where layoutsim and the firmware disagree, **the firmware is the reference**. layoutsim doesn't run
board code, so for those cases the firmware's behaviour is read from its source
(`modules/displayManager/`). The four known cases from WO1 are draw order, SWR's "Plat", Diagnostic's
corner boxes, and the TfL/Bus columns. WO2 meets the first one.

- **The harness.** Teach it to accept the expected differences: a per-screen list in
  `tools/parity/` of each difference from layoutsim, with the firmware source line that justifies
  it and the pixels it accounts for. The verdict is **parity** when every differing pixel is
  accounted for by the list. Print the raw count and the unexplained count.
- **Legacy quirks are matched too**, because they are what the firmware does. Examples are the
  formation's facility icon never cycling, and its marquee test and drawing using different coach
  widths. List each quirk you match, where it is in the legacy source, and what fixing it would
  change. The owner decides later whether to fix them.

# Where you work

- **Worktree:** `../departures-board-db1`. Cut `u8g2gl-db1/wo2-widgets` from the tip of
  `u8g2gl-db1/wo1-project` (`c7e0306`) with `git checkout -b`. Everything you write is under
  `uidesign/u8g2gl/`. Build output goes in git-ignored places.
- **U8G2GL:** the built CLI in `../U8G2GL-db1cli` (CLI 0.29.0). It is now on the records branch
  `u8g2gl-db1/pa-records`, which differs from `566a126` only in `.agents/` docs, so the build is
  unchanged. Do not commit, branch or check out anything there. The harness needs
  `--u8g2 <U8G2GL main checkout>/extern/u8g2`, because that worktree's submodule is empty.
- **Everything else is as in WO1:**
  - the licence header style, crediting Gadec's design;
  - download nothing;
  - Emscripten sourced read-only from the main departures-board checkout, never committed;
  - `git branch --show-current` before every commit, and no push;
  - headless only, with designer ports 5410–5419 and never 5321, 5399 or 5401;
  - no hardware, and no real APIs.

# WO2 — the widgets, and National Rail Default to parity (`u8g2gl-db1/wo2-widgets`)

- [ ] **The widgets.** Each is a U8G2GL widget in `uidesign/u8g2gl/widgets/<name>/`. Each has:
      - an `<api>` with props for what the legacy layout JSON configures (fonts, columns, timing
        constants, alignment), each with a default and help;
      - `<data>` where it holds rows;
      - C++ ported from the legacy widget, keeping its timing (ticks, dwell, scroll speed) on
        U8G2GL's frame-gate deadlines.

      Where a built-in is enough, use it with a `<view>` composite rather than C++, and say why
      in the report. The widgets are:
      - `wd_service_list`: columns, paging with the dwell and the reset sweep, and skip/max. Decide
        how row 0 and the paged list share one service list, as WO1's gap 7 asks: the widget
        taking skip/max, or the application splitting rows. Record the choice and why.
      - `wd_train_formation`: its three modes and its marquee.
      - `wd_message_pool`: the carousel over pools plus the interleaved message.
      - `wd_location_filters`.
      - `wd_weather`.
      - `wd_wifi_status`.
      - `wd_system_message`, only if a screen in the inventory needs it.

      Use the element and data names the sample sets already carry (`row0`, `services`,
      `messages`, `formation`), so the sets fill them unchanged. Re-run the converter if a name
      must change.
- [ ] **National Rail Default, complete.** `screen_nr_default.xml` with every element, filled by
      the `nationalRailBoard` set.
- [ ] **Parity at t=0:** zero unexplained differing pixels against layoutsim, with
      the expected-difference list.
- [ ] **Animation checks:** the harness at set times that exercise:
      - the service list's dwell, page step and reset sweep;
      - the message pool's change of message;
      - the location/filters marquee;
      - the formation's mode change.

      Each is at parity, or each difference is explained. Note which differences come from the
      harness's frame step against legacy call cadence (WO1 found 1 px per 50 ms at the 16.67 ms
      step).
- [ ] **The other sets:**
      - `nationalRailBoard-no-services`: the no-services state, which comes from board code, so
        it's a firmware-reference case;
      - `nationalRailBoard-disruption`.

      Report both sets' counts.
- [ ] **Checks:** `validate` and `generate` with zero errors; `generate` twice leaves the files
      unchanged; the committed `generated/` is regenerated.
- [ ] **The designer, headless:** serve the project on a port in 5410–5419 with `--no-open`. Then,
      with Playwright, confirm:
      - each widget opens in the widget context at its usage on `screen_nr_default`;
      - the screen renders with each sample set;
      - Run gives parity.

      Save screenshots to `tmp/`. Stop the server when you're done.

# Completion report

Write it to `uidesign/u8g2gl/docs/WO2-REPORT.md`, commit it, and give it as your final message:
- commits;
- the provenance check;
- each widget, and why it is C++ or a composite;
- the row 0 decision;
- each check's output, with raw and unexplained pixel counts per set and time;
- the expected-difference list, with each entry's firmware justification;
- the legacy quirks matched;
- the designer check and the screenshot paths;
- gaps in U8G2GL, each classed as schema (owner), CLI or designer, or runtime;
- anything that changes WO3's shape.
