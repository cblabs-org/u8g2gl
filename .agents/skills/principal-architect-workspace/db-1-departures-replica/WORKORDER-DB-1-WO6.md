---
name: db-1-wo6
description: Work Order 6 of DB-1 — REPLICATION.md, the project's final report, plus sample-set time windows in the parity harness
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond `u8g2gl-db1/wo6-replication`.
- Do not push.
- Do not start other work. That means none of the following:
  - fixing the legacy quirks;
  - any change to U8G2GL;
  - anything in `../U8G2GL-e4`, which you must never touch.

**Parent project:** `db-1-departures-replica` ([PROJECT.md](PROJECT.md)). Its status log records
the owner's approval and rulings, and the PA's verification of WO5.

# Where you work

`../departures-board-db1`. Cut `u8g2gl-db1/wo6-replication` from `aea0e4e`. Everything you write
stays under `uidesign/u8g2gl/`. WO2's constraints apply unchanged.

# WO6 — REPLICATION.md, and time windows (`u8g2gl-db1/wo6-replication`)

- [ ] **Time windows for sample sets.** A plain run of `--screen sleeping --set sleeping-bounced`
      at t = 0 reports 510 unexplained pixels (the PA saw this), because that set is the clock
      after the firmware's first bounce at 60 s.
      - Let a set declare the times it's valid for, in the harness's own data rather than the
        sample-set file. For example, a `windows` map in `tools/parity/`.
      - The harness then either refuses or skips a time outside the window, and says which and
        why. It must never report a mismatch for a time outside the window.
      - Apply windows to every set that needs one, and say which those are.
- [ ] **`docs/REPLICATION.md`**, the owner's summary of DB-1. Write it for someone who wasn't
      here: short, plain, with tables. Cover:
      1. **The result:** what matches, against which reference, and the frame and probe counts.
         Cover the two references (layoutsim for the six departures screens and Diagnostic, and
         the compiled firmware reference for the other seven) and why there are two.
      2. **How to run it:** the one-command check of everything (screens, sets, probes) and how
         long it takes. Add a `--all` option if none exists.
      3. **What it took:**
         - each widget, what it replaces, and why it's C++;
         - the subjects the application must set, which is the application-code side of the
           migration;
         - the row 0 split.
      4. **The quirks:** all 42 in one table, numbered as in the reports, each with its source
         line, what fixing it would change, and **your recommendation** (fix, keep, or doesn't
         matter). The owner decides.
      5. **The gaps in U8G2GL:** the final table across all stages, with gap 2 marked withdrawn
         and why. Name the PA's draft plan DB1-GAPS as covering gaps 1, 3 and 9.
      6. **Lessons**, including the font-height one: a reference has to be checked against the
         firmware's own setup code.
      7. **What a real migration still needs:**
         - the application code that sets the subjects;
         - the foundation integration, which is held (R10);
         - hardware testing.
- [ ] **Check:** run the one-command check and record its output in the report. Every frame
      must show 0 unexplained and every probe must be at parity.

# Completion report

Commit REPLICATION.md and give a short report as your final message: the commits, the
one-command check's output, and the time windows you added.
