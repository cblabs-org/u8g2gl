---
name: db-2-wo6b
description: Work Order 6b of DB-2 — in departures-board, the service list moves slots only (A13), the board-code quirks 25/27/30/33/36/37 in the samples and contracts, and REPLICATION.md rewritten as U8G2GL's exemplar
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - any change to U8G2GL. If a built-in, A13 or A14 falls short, **stop and report**;
  - any change to the firmware or `modules/`: the data layer's behaviour is written down as a
    contract and shown in sample sets;
  - repeaters, Q-16, or anything past DB-2;
  - anything in `../departures-board-db1` (it has an uncommitted change that is not yours), the
    main `../departures-board` checkout, any U8G2GL worktree's files, or either foundation
    repository.

**Parent project:** `db-2-exemplar`. Its records are in the U8G2GL worktree `../U8G2GL-db2wo6`, at
`.agents/skills/principal-architect-workspace/db-2-exemplar/`: [PROJECT.md](PROJECT.md),
[PLAN-DB-2.md](PLAN-DB-2.md), [PLAN-DB-2-WO6.md](PLAN-DB-2-WO6.md), and this file.
- **Read first:** PROJECT.md (the owner's "Approve as planned" of WO6 is in its status log, with
  the owner's directions on display-level interfaces, pixel parity and containers) and
  PLAN-DB-2-WO6.md. That recorded approval is the permission departures-board's
  `.agents/rules/01-global-constraints.md` asks for (U8G2GL's rule 00).
- **Read departures-board's rules** (`.agents/rules/`) and `.agents/project_index.md`: scratch in
  `.agents/tmp/`, repository-relative paths in scripts and docs.
- **Read:** `uidesign/u8g2gl/docs/REPLICATION.md`, `docs/INTERFACES.md`, `tools/parity/README.md`,
  every widget, and in `../U8G2GL-db2wo6` (runtime 0.25.0, CLI 0.40.0): design_spec §6.5
  "Run-time geometry" and §7.2 (a moved container carries its contents), the label's measurement
  note (A14), and DB-2's PROJECT.md for the history of A1–A14.

# Where you work

- **Worktree:** `../departures-board-db2`, on `u8g2gl-db2/wo6b-exemplar`, created by the PA from
  WO5b's tip `e1a3603`, with no upstream set. Work only there.
- **Emscripten:** U8G2GL's managed install only (`node ../U8G2GL-db2wo6/scripts/with-toolchain.mjs
  …`). **Never** source departures-board's emsdk, and download nothing.
- **U8G2GL:** `parity.mjs --u8g2gl ../U8G2GL-db2wo6`, and its CLI to generate. Read-only.
- **Boundary:** `uidesign/u8g2gl/**`: screens, widgets, `globals.xml`, `generated/`, samples,
  `tools/parity/**`, `tools/samples/`, `docs/`.
- **Commits:** `git branch --show-current` as its own command before every commit; **do not
  push**.
- **Baseline first:** `parity.mjs --all --u8g2gl ../U8G2GL-db2wo6` at `e1a3603` (A13 and A14
  may already move pixels here: report the baseline against WO6a as well as WO5b's figures).
- **Browsers:** none needed; any designer headless with `--no-open`. Ports 5430–5439 only; never
  5321, 5399, 5401 or 5402.

# WO6b

**1. The service list on A13.** The class moves a row slot only; its labels follow. Remove the
per-label moves. Report the C++ lines before and after by WO2b's method.

**2. A14's effects.** Re-baseline any cell or message whose "..." changed now that the label
measures text as drawn (e.g. TfL's "1 min" in its 16 px column now "1..."): remove the probe
edits or expected entries that recorded the old measuring, and record what changed.

**3. The board-code quirks, as the data layer's behaviour** (written into `INTERFACES.md` as the
contract the application must meet, and shown in the sample sets; per REPLICATION.md §4's
recommendations): 25 (SWR shows only the no-data label when there are no services), 27 (TfL/Bus
credit line comes round each cycle of the messages), 30 ("1 min", not "1 mins"), 33 (the restart
line is on the panel), 36 (the build serial), 37 (the firmware update board starts in a defined
state). Where a fix is a screen or sample change, make it; where it is only application code,
write the contract and mark the quirk "contract" in §4.

**4. REPLICATION.md rewritten as U8G2GL's exemplar,** for a reader evaluating U8G2GL:
- what the board is, and the ladder: layout only → layout + C++ → C++ only, with each widget on
  its rung and why;
- each widget before (C++ lines, drawing code) and after (what is layout, what the class does);
- the U8G2GL features DB-2 added (A1–A14), each with the widget that needed it;
- the interface rule and a pointer to `INTERFACES.md`;
- the owner's parity rule, the parity table, and the remaining expected entries grouped by cause;
- the quirk table, each marked fixed, kept, contract or doesn't-matter;
- the C++ line totals, DB-1 → DB-2.
Remove the stale text (db_legacy, `pool`, "ported line for line"). Keep it accurate to the code.

**5. Parity** by the owner's rule, nothing unexplained; `validate` with only the known warnings.
Regenerate `generated/` with `../U8G2GL-db2wo6`'s CLI and commit it.

# Report

When done, report to the PA:
- the branch's tip commit;
- the parity table before and after;
- each `expected/` entry added or removed, with its cause;
- the C++ line counts, per widget and in total, DB-1 → DB-2;
- each quirk's final mark;
- every shortfall in U8G2GL you hit;
- each choice this work order left open;
- anything you noticed outside the Boundary, untouched.
