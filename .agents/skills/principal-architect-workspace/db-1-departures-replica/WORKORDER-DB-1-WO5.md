---
name: db-1-wo5
description: Work Order 5 of DB-1 — stage 3, the eight system screens against the firmware's own drawing code, committed probes behind every broad expected difference, and the stage 3 gap report
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo5-system-screens`.
- Do not push.
- Do not start other work. That means none of the following:
  - WO6 (REPLICATION.md);
  - saved widget frames;
  - any change to U8G2GL itself (record gaps instead);
  - anything in `../U8G2GL-e4`, which you must never touch.

**Parent project:** `db-1-departures-replica` ([PROJECT.md](PROJECT.md)).
- **Read first:** PROJECT.md. Its status log records the owner's approval ("Approve as
  recommended"), the reference ruling ("Match the firmware"), the go-ahead for stage 2, and
  the PA's verification of WO4. Stage 3 is inside the approved scope (D2a).
- **Read the earlier output:** in your worktree, `docs/INVENTORY.md` and `WO1-REPORT.md` to
  `WO4-REPORT.md`. WO4's "What changes WO5" section is your starting point.
- **Follow WO2's rules unchanged:** the "The owner's ruling" and "Where you work" sections of
  [WORKORDER-DB-1-WO2.md](WORKORDER-DB-1-WO2.md).

# Where you work

`../departures-board-db1`. Cut `u8g2gl-db1/wo5-system-screens` from the tip of
`u8g2gl-db1/wo4-tfl-bus` (`d589af3`). Everything you write stays under `uidesign/u8g2gl/`, apart
from build output in git-ignored places.

# WO5 — the system screens (`u8g2gl-db1/wo5-system-screens`)

- [ ] **Committed probes first.** The PA reproduced WO4's TfL and Bus probes by hand, and they
      hold: raw 0 with layoutsim's columns and no credit line. But they exist only in `tmp/`,
      and the TfL and Bus expected entries mask whole regions (the list, the message line) at
      every time. Make each probe a **committed harness case**:
      - a named probe definition under `tools/parity/probes/`, giving the screen edit, the set
        conversion and the layout or mock override;
      - run by one option, such as `--probe <name>`, or `--probes` for all of them;
      - requiring raw 0, or its own short expected list.

      Each broad expected entry names the probe that backs it, and the harness refuses an
      entry whose named probe isn't at parity. Cover:
      - WO4's mechanics and credit-line probes for TfL and Bus;
      - WO2's and WO3's formation and no-services probes.
- [ ] **A reference for screens layoutsim can't draw.** Only Diagnostic has a layout JSON. For
      Splash, Loading, Message, Sleeping, Wizard, Help and Firmware update:
      - **Preferred:** build a firmware reference. Compile each legacy system board's own
        drawing code (`boards/systemBoard/*.cpp` with its widgets and fonts), with stubs for
        `appContext` and the rest it reaches, into a Wasm harness beside layoutsim's. Build
        output is git-ignored, and the source sits under `tools/parity/firmware-ref/`. Then
        `parity.mjs` compares against it as it compares against layoutsim. Say what each stub
        returns and why.
      - **If a board can't be compiled that way** without changing legacy source, stop for that
        board. Record why, and compare it against its screenshot in `docs/` by eye, saying so
        plainly. Don't rewrite legacy code to make it compile.
- [ ] **The screens:** `screen_diagnostic.xml`, `screen_splash.xml`, `screen_loading.xml`,
      `screen_message.xml`, `screen_sleeping.xml`, `screen_wizard.xml`, `screen_help.xml` and
      `screen_firmware_update.xml`. Each is complete, with the subjects and sample sets it needs.
      The application-driven behaviour WO1's inventory marked as board code becomes subjects the
      application sets: Sleeping's bouncing clock position, Firmware update's states and
      sentences, and Loading's progress. The sample sets give one representative state each,
      and a second set where a screen has a materially different state (for example a firmware
      update error).
- [ ] **New pieces:**
      - Splash's logo through `u8g2gl_xbm` (with `<convert>` if it comes from a PNG);
      - Loading's checkerboard bar, against `u8g2gl_progress_bar`'s stipple. Use a widget only
        if the built-in can't draw it;
      - the Message board's fourth line below the panel, matched as the firmware does it (gap 1
        applies).
- [ ] **Sample sets scoped to their screens**, if the converter or set format already allows it.
      Otherwise record gap 13's cost in cases and leave it.
- [ ] **Parity:** for each screen, its sets at t=0 and every second over 0–59 s, plus each
      animation (Sleeping's bounce, Loading's progress). Zero unexplained differing pixels
      against the firmware reference, and against layoutsim for Diagnostic. The filled-versus-
      outline corner boxes are a firmware-cause entry.
- [ ] **Earlier stages unchanged:** re-run the six departures screens and the probes after any
      shared change.
- [ ] **Checks:**
      - `validate` and `generate` with 0 errors, and a second `generate` leaves the files
        unchanged;
      - the widgets compile warning-free;
      - in the designer, headless, each screen with each set, and Run at parity. Screenshots go
        to `tmp/designer/`.

# Completion report

Write `uidesign/u8g2gl/docs/WO5-REPORT.md`, commit it, and give it as your final message. Give
it the same contents as WO4's report, plus:
- **the firmware reference:** how it's built, its stubs, and which boards it covers;
- **the probes:** their list, each one's result, and which expected entry each backs.

It is also **stage 3's gap report**, so add only the gaps that are new since stage 2.
