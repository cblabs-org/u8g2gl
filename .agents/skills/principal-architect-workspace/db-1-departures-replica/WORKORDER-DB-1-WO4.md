---
name: db-1-wo4
description: Work Order 4 of DB-1 — stage 2, the TfL and Bus screens to firmware parity, with the stage 2 gap report
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo4-tfl-bus`.
- Do not push.
- Do not start other work. That means none of the following:
  - the system screens (WO5);
  - saved widget frames;
  - any change to U8G2GL itself (record gaps instead);
  - anything in `../U8G2GL-e4`, which you must never touch.

**Parent project:** `db-1-departures-replica` ([PROJECT.md](PROJECT.md)).
- **Read first:** PROJECT.md. Its status log records:
  - the owner's approval ("Approve as recommended");
  - the reference ruling ("Match the firmware");
  - the owner's go-ahead for stage 2 ("Yes, start stage 2").
- **Read the earlier reports:** in your worktree, `uidesign/u8g2gl/docs/INVENTORY.md` and
  `WO1-REPORT.md` to `WO3-REPORT.md`. WO3's "What changes WO4" section is your starting point.
- **Follow WO2's rules unchanged:** the "The owner's ruling" and "Where you work" sections of
  [WORKORDER-DB-1-WO2.md](WORKORDER-DB-1-WO2.md). These are:
  - the firmware is the reference;
  - quirks are matched and listed;
  - every expected difference cites the firmware source line that justifies it;
  - the same worktree constraints apply.

# Where you work

`../departures-board-db1`. Cut `u8g2gl-db1/wo4-tfl-bus` from the tip of
`u8g2gl-db1/wo3-national-rail` (`0903945`). Everything you write stays under `uidesign/u8g2gl/`.

# WO4 — TfL and Bus (`u8g2gl-db1/wo4-tfl-bus`)

- [ ] **The screens:** `screen_tfl_default.xml` and `screen_bus_default.xml`, each complete. Use
      the existing widgets wherever they fit. Where the TfL and Bus boards behave differently,
      prefer a prop on the existing widget to a new widget. WO3 named two such cases:
      - the attribution is the pool's current text, which needs an initial text prop or a
        binding on `wd_message_pool`;
      - the legacy default fonts apply where the layout JSON leaves a font unset.
- [ ] **The data:** the converter and sample sets fill both screens from `tflBoard.json` and
      `busBoard.json`. Add a no-services set for each, built from the same data, as
      `nationalRailBoard-no-services` was.
- [ ] **The harness table** gains both screens.
- [ ] **The columns:** the firmware fills the columns with the line and the expected time, while
      layoutsim's mock shows the time and the platform. The firmware is the reference, so this
      is an expected difference, justified from the board source.
- [ ] **Parity:** both screens, every TfL or Bus set, at t=0 and every second over 0–59 s, plus
      the animation times that apply. Zero unexplained differing pixels.
- [ ] **Stage 1 is unchanged:** re-run the four National Rail screens after any shared change.
- [ ] **Checks:**
      - `validate` and `generate` with 0 errors, and a second `generate` leaves the files
        unchanged;
      - the widgets compile warning-free;
      - in the designer, headless, each screen with each set, and Run at parity. Screenshots go
        to `tmp/designer/`.

# Completion report

Write `uidesign/u8g2gl/docs/WO4-REPORT.md`, commit it, and give it as your final message. Give
it the same contents as WO3's report, with one difference: it is also **stage 2's gap report**,
so add only the gaps that are new since stage 1's table, in the same columns.
