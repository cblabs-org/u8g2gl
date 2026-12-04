---
name: db-1-wo3
description: Work Order 3 of DB-1 — the National Rail Gadec, Replica and SWR screens to firmware parity, with the firmware clock and any small widgets they need
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo3-national-rail`.
- Do not push.
- Do not start other work: no TfL, Bus or system screens (WO4, WO5), no saved widget frames,
  no change to U8G2GL itself (record gaps), and never touch `../U8G2GL-e4`.

**Parent project:** `db-1-departures-replica` ([PROJECT.md](PROJECT.md)).
- **Read first:** PROJECT.md. Its status log records the owner's approval ("Approve as
  recommended"), the reference ruling ("Match the firmware"), and the PA's verification of WO2.
- **Read the earlier output:** in your worktree, `uidesign/u8g2gl/docs/INVENTORY.md`,
  `WO1-REPORT.md` and `WO2-REPORT.md`. WO2's "What changes WO3" section is your starting point.
- **Follow WO2's rules unchanged:** [WORKORDER-DB-1-WO2.md](WORKORDER-DB-1-WO2.md), its "The
  owner's ruling" and "Where you work" sections. This means:
  - the firmware is the reference;
  - quirks are matched and listed;
  - expected differences are justified by a firmware source line;
  - the same worktree constraints apply.

# Where you work

`../departures-board-db1`. Cut `u8g2gl-db1/wo3-national-rail` from the tip of
`u8g2gl-db1/wo2-widgets` (`af8c4ea`). Everything you write stays under `uidesign/u8g2gl/`.

# WO3 — National Rail Gadec, Replica and SWR (`u8g2gl-db1/wo3-national-rail`)

- [ ] **The firmware clock.** Port the legacy `clockWidget` as `wd_clock` (HH_MM and HH_MM_SS,
      blink, alignment, secondary font, the firmware's line-height mode), because WO2 found it
      differs from `u8g2gl_clock`. Keep `u8g2gl_clock` on Default only if Default stays at parity
      either way; say which you chose.
- [ ] **Small widgets only where needed.** For example a top-aligned label for SWR's "Plat"
      (the firmware draws it top-aligned, and the built-in label centres vertically). Prefer one
      general widget over one per screen.
- [ ] **The screens:** `screen_nr_gadec.xml`, `screen_nr_replica.xml` and `screen_nr_swr.xml`,
      each complete, with the harness table and the converter updated so every National Rail
      set fills all four screens.
- [ ] **Parity.** For each screen, every National Rail set at t=0 and across 0–59 s, plus the
      animation times WO2 used. Zero unexplained differing pixels. **Seconds clocks:** the
      harness has no wall clock (gap 3), so a seconds display past t=1 s is an expected
      difference, justified by that gap, until U8G2GL fixes it. Check the seconds digits at
      t<1 s.
- [ ] **Default is unchanged:** re-run Default's parity after any shared change.
- [ ] **Checks:**
      - `validate` and `generate` with 0 errors, and a second `generate` leaves the files
        unchanged;
      - the widgets compile warning-free;
      - the designer, headless: each screen with each set, and Run at parity. Save screenshots
        to `tmp/designer/`.

# Completion report

Write `uidesign/u8g2gl/docs/WO3-REPORT.md`, commit it, and give it as your final message. It is
also **stage 1's gap report** (D2a), so add a section that collects every U8G2GL gap from WO1–WO3
in one table: the gap, the screens it affects, its class (schema/owner, CLI, designer, runtime),
and its severity for a real migration. Otherwise, the same contents as WO2's report.
