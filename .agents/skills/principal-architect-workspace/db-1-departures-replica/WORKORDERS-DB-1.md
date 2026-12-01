---
name: db-1-wo1
description: Work Order 1 of DB-1 — the departures board as a U8G2GL project in the departures-board repository - inventory, project, fonts, subjects, sample sets and the layoutsim pixel-parity harness
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo1-project`.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-1's later WOs (the widgets, the screens), beyond the one skeleton screen WO1 asks for;
  - any change to U8G2GL itself. If U8G2GL is in the way, stop and report it as a gap;
  - E-4b, which another worker is building in `../U8G2GL-e4`. **Never touch that worktree.**

Execute **WO1** only. The later WOs are outlined at the end, so you know where WO1 leads; they get
their own work orders.

**Parent project:** `db-1-departures-replica` ([PROJECT.md](PROJECT.md)). The plan is
[../e-4b-widget-gallery/PLAN-E-4b.md](../e-4b-widget-gallery/PLAN-E-4b.md), the DB-1 section, with
decisions D1a, D2a and D3a.
- **Read first:** PROJECT.md and the plan. The owner's approval is recorded in both status logs
  (rule 00). These records are committed in U8G2GL on `u8g2gl-e4b/wo1-saved-frames`; read them
  there, or in this copy if you were given one.
- **U8G2GL docs:** design_spec (the schema, §5 targets and displays, §6.4–6.5 widgets and C++,
  §9 collections, §13 the generator contract), ui_spec §11 (sample sets), and the existing
  fixture `cli/test/fixtures/departures-project` as a worked example of custom widgets with C++,
  `<data>` and the editor fill path. Read these in `../U8G2GL-db1cli`.
- **Earlier probes:** G-PROBE (`g-probe-departures/EXPRESSIVENESS.md`) and G-PROBE-2
  (`g-probe2-widgets/`) in U8G2GL's PA workspace mapped the SWR layout once, against schema 0.4.
  Much has changed since; use them for the mapping, not the syntax.

# Where you work

- **Worktree:** `../departures-board-db1` (the departures-board repository), on
  `u8g2gl-db1/wo1-project`, based on `myfork/main` @ `0d212df` with no upstream set. **Never touch
  `../departures-board` itself**: it is on another branch with the owner's untracked work.
- **The project** goes in `uidesign/u8g2gl/`. Everything you write is inside that folder, except
  build output, which goes in git-ignored places (`tools/layoutsim/build/`, `tools/layoutsim/web/dist/`,
  `tmp/`).
- **Licence:** this repository is CC BY-NC-SA 4.0. Give each new source file the repository's
  header style (see `tools/layoutsim/layoutsim.sh`), crediting Gadec's original design where the
  file is derived from it. **Nothing from this repository goes into U8G2GL.**
- **U8G2GL:** use the CLI built in `../U8G2GL-db1cli`, a detached worktree at `566a126` (CLI
  0.29.0). Build it there (`npm ci` in `cli/`, then its build; `npm ci` and the build in
  `designer/` if you need the designer). Do not commit there, do not create branches there.
- **Install:** `npm ci` from existing lockfiles only. **Download nothing:** no packages, no
  toolchains, no Emscripten, no fonts, no data. If a step needs a download, stop and report.
- **Emscripten:** `source ../departures-board/tools/layoutsim/emsdk/emsdk_env.sh` (read-only use of
  the main checkout's SDK). Never commit that path.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Browsers:** headless only. Never open a window, an editor, Finder or an OS file dialog. If you
  serve the designer, use `--no-open` and a port from 5410–5419. **Never bind or stop 5321, 5399
  or 5401.**
- **Hardware:** none. No flashing, no serial ports, no PlatformIO uploads.
- **Load:** the machine is shared with the E-4b worker and other processes. Re-run any failure
  alone before judging it.
- **Real data:** never call the Darwin, TfL or bus APIs, and never run `dataHarvester.py`. The mock
  data in `tools/layoutsim/mock_data/` is the only data.

# WO1 — the project, fonts, sample data and the parity harness (`u8g2gl-db1/wo1-project`)

- [ ] **Inventory.** `uidesign/u8g2gl/docs/INVENTORY.md`: for each of the 14 screens (four National
      Rail layouts, TfL, Bus, eight system boards) list its elements with their geometry, fonts
      and data, and its behaviour (what moves, when, and from which board or widget code). For
      each legacy widget (`modules/displayManager/widgets/`), its props, its data, its timing
      constants, and the U8G2GL element it maps to: a built-in (`label`, `clock`, `progress_bar`,
      `xbm`, primitives, scrolling label), a `<view>` composite, or a C++ widget. Mark each
      behaviour that lives in **board** code rather than a widget (for example row 0 versus the
      paged rows, or the interleaved attribution message): those are the cases most likely to
      become gaps. Read the layout JSON, the generated layout C++ (regenerate it with
      `tools/layoutsim/scripts/gen_layout_cpp.py` into an ignored place if it is not checked in),
      and the board `.cpp` files.
- [ ] **The project.** `uidesign/u8g2gl/u8g2gl.xml` with the real target: the SSD1322 NHD 256×64
      (`U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI`, `displayManager.hpp`). `globals.xml` with:
      - the 13 BDF fonts in `modules/displayManager/fonts/source/` through `<bdf>`, each with the
        glyph ranges the boards use. If `<bdf>` can only read files inside the project, say so
        and copy them into `uidesign/u8g2gl/fonts/`, keeping the originals the source of truth
        (a note in the folder says how to refresh);
      - the subjects every board needs: station or stop name, platform, clock, the services, the
        messages, the formation, the weather, wifi state, and the system boards' text and
        progress. Name them for what they mean, not for the legacy variables.
- [ ] **Sample sets.** Convert `nationalRailBoard.json`, `tflBoard.json`, `busBoard.json` and
      `man.json` into U8G2GL sample sets in `uidesign/u8g2gl/samples/`, one per mock file, plus
      a "no services" set and a "disruption" set (a cancelled and a delayed service, an alert in
      the message pool) made from the same data. Commit the converter script beside them, so a
      new mock file can be converted the same way.
- [ ] **The parity harness.** `uidesign/u8g2gl/tools/parity/`: a Node script that, for a screen, a
      sample set and a time in ms:
      1. renders the **legacy** layout with the matching mock data through layoutsim's engine
         (`applyMockData`, `applyLayout`, `renderFrame(ms)`; see `tools/layoutsim/test_wasm.js`),
         building layoutsim first if `tools/layoutsim/web/dist/` is missing;
      2. renders the **U8G2GL** screen with the matching sample set at the same time, through
         U8G2GL's own Wasm path (the editor Wasm, or the test-run harness, whichever the built
         CLI offers for a project with C++ widgets; say which you used and why);
      3. writes both frames and a diff as PNG to `tmp/parity/`, and prints the differing pixel
         count.

      A table in `tools/parity/README.md` maps each screen to its legacy layout file and its
      mock file.
- [ ] **One skeleton screen.** `screens/screen_nr_default.xml` for the National Rail Default
      layout, with only the static parts (the boxes, lines, labels and the clock) so the harness
      has something real to compare. The widgets come in WO2.
- [ ] **Checks:** `u8g2gl validate` and `u8g2gl generate` on the project with zero errors; the
      harness runs on `screen_nr_default` against `nationalRailBoard.json` at t=0 and reports a
      pixel count. The count is not expected to be zero yet.

# Completion report

Write it to `uidesign/u8g2gl/docs/WO1-REPORT.md`, commit it, and give it as your final message:
- commits;
- the provenance check you made;
- what each check printed (validate, generate, the harness);
- the harness's diff count, and the main sources of difference;
- whether `<bdf>` read the fonts in place or they had to be copied;
- **gaps:** anything U8G2GL could not express or do, each with the screen and element it blocks,
  what you did instead, and whether it looks like a schema change (owner), a designer or CLI
  change, or C++ in a widget;
- anything that would change the later WOs' shape.

# Later WOs (outline only; not for this worker)

- **WO2, the widgets:** `wd_service_list` (columns, paging with dwell and the reset sweep),
  `wd_train_formation`, `wd_message_pool`, `wd_weather`, `wd_wifi_status`, `wd_location_filters`,
  `wd_system_message`, each with a manifest, `<data>` where it holds rows, C++ ported from the
  legacy widget, and saved frames (E-4b).
- **WO3, National Rail:** the four screens, at pixel parity at t=0 and with the animation checks.
- **WO4, TfL and Bus. WO5, the system screens. WO6, REPLICATION.md.**
