---
name: db-1-wo7
description: Work Order 7 of DB-1 — drop the workarounds DB1-GAPS made unnecessary, and scope the sample sets to their screens
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo7-gaps-cleanup`.
- Do not push.
- Do not start other work. That means none of the following:
  - fixing the legacy quirks;
  - any change to U8G2GL, or anything in `../U8G2GL-e4`, which you must never touch;
  - gaps 5, 7, 14, 15 and 16.

**Parent projects:**
- `db-1-departures-replica` ([PROJECT.md](PROJECT.md)).
- `g-db1-gaps` ([../g-db1-gaps/PROJECT.md](../g-db1-gaps/PROJECT.md)). Its plan, approved by the
  owner, ends with this step: "Then DB-1 drops `box_height` and `wd_clock`'s clip escape, and its
  clock entries, and names the screens in its system sets. Its parity numbers must not move." Its
  status log records the approval, the PA's verification, and the merge.

# Where you work

- **The project:** `../departures-board-db1`. Cut `u8g2gl-db1/wo7-gaps-cleanup` from `c6a57ff`.
  Everything you write stays under `uidesign/u8g2gl/`. WO2's constraints apply unchanged.
- **The U8G2GL you build with:** `../U8G2GL-gdb1`, whose tree is `main` at `bc2adc5`: runtime
  0.18.0, CLI 0.31.0.
  - Its `cli/dist` and `build-wasm` are built from that tree. Read them; don't rebuild them, and
    don't change its branches or files.
  - `extern/u8g2` is checked out there, so `--u8g2 ../U8G2GL-gdb1/extern/u8g2`.

# WO7 — drop the workarounds (`u8g2gl-db1/wo7-gaps-cleanup`)

- [ ] **Regenerate** `generated/` with the 0.31.0 CLI. The runtime floor moves to 0.18.0. Say
      what else changed, if anything.
- [ ] **`box_height` goes (G1).**
  - Remove the prop from `wd_service_list`, `wd_text` and `wd_clock`, and from the screens that
    set it. Each element takes its full declared height instead; where that runs past the panel,
    it is now a `U8G2GL_OFF_PANEL` warning, not an error.
  - List every such warning in the report. Expect the cases DB-1 named: the SWR list, the SWR
    clock, Default's message line, and the firmware-update screen.
  - `validate` has 0 errors, and its only warnings are those.
- [ ] **`wd_clock`'s clip escape goes (G9).** Replace `display.setMaxClipWindow()` with
      `overflow="visible"` on the clock elements that draw past their box (Gadec and Replica).
- [ ] **The clock's expected entries go (G3).**
  - Delete every expected entry that exists because the harness never advanced the time subject
    (`clock-after-first-minute` and any like it).
  - Delete their probes, if no remaining entry names them.
  - Say whether the harness's U8G2GL side now advances `clock_time` as the legacy side's host
    clock does. If it doesn't, or the two still differ, **stop and report**; don't add entries
    back.
- [ ] **Sample sets name their screens (G13).**
  - Give each system board's set (the sets with no rows) a `"screens": [...]` naming the screens
    it is for.
  - Give a set with rows a `screens` list only where its rows don't already say the right thing,
    and say which.
  - Then the designer's Run checks **38 cases** on this project. Show that with the built CLI's
    test-run job, the same one the designer's Run uses, and give the count.
- [ ] **Docs:** update `docs/REPLICATION.md`'s gap table (gaps 1, 3, 9 and 13 fixed in U8G2GL
      0.31.0 / runtime 0.18.0) and its section on what it took, and `tools/parity/README.md`
      where it mentions the clock gap.
- [ ] **Check:** `parity.mjs --all` must give 0 unexplained across every comparison, and every
      remaining probe must be at parity.
  - The comparison and frame counts may change only because clock entries or probes were
    removed. Give before and after.
  - Record the output in the report.

# Completion report

Commit as you go. Give a short report as your final message:
- the commits;
- the warnings `validate` gives;
- the entries and probes removed;
- the sets given `screens`;
- the Run case count;
- the `--all` output, before and after.
