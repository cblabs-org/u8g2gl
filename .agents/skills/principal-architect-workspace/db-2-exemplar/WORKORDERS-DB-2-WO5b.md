---
name: db-2-wo5b
description: Work Order 5b of DB-2 — in departures-board, wd_service_list becomes layout + C++ (a fixed pool of row slots, paging in its class), wd_train_formation stays C++ with quirks 11/12 fixed and the clip guard, quirk 43 fixed by box sizes, db_legacy/ deleted; contracts in INTERFACES.md
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO6: the board-code quirks in the samples, and the REPLICATION.md rewrite;
  - any change to U8G2GL. If a built-in, A10 or A12 falls short, **stop and report**;
  - any change to the firmware or `modules/`: data-layer rules are written down as a contract;
  - anything in `../departures-board-db1` (it has an uncommitted change that is not yours), the
    main `../departures-board` checkout, any U8G2GL worktree's files, or either foundation
    repository.

**Parent project:** `db-2-exemplar`. Its records are in the U8G2GL worktree `../U8G2GL-db2wo5`, at
`.agents/skills/principal-architect-workspace/db-2-exemplar/`: [PROJECT.md](PROJECT.md),
[PLAN-DB-2.md](PLAN-DB-2.md), [PLAN-DB-2-WO5.md](PLAN-DB-2-WO5.md), and this file.
- **Read first:** PROJECT.md (the owner's "Approve as planned" of WO5 is in its status log, with
  the owner's directions on display-level interfaces and on pixel parity) and PLAN-DB-2-WO5.md.
  That recorded approval is the permission departures-board's
  `.agents/rules/01-global-constraints.md` asks for (U8G2GL's rule 00).
- **Read departures-board's rules** (`.agents/rules/`) and `.agents/project_index.md`: scratch in
  `.agents/tmp/`, repository-relative paths in scripts and docs.
- **Read:** `uidesign/u8g2gl/docs/REPLICATION.md` (§3, §4), `docs/INTERFACES.md`,
  `tools/parity/README.md`, the two widgets you change, `db_legacy/`, WO4b's
  `wd_message_carousel` and `wd_location_filters` (the layout + C++ pattern to follow), and in
  `../U8G2GL-db2wo5` (runtime 0.24.0, CLI 0.39.0): design_spec §6.5 (`<data>` and static
  children on layout + C++ widgets, construction order: a layout worked out from static children
  is applied in `on_view_ready()`), the `hybrid-static-project` fixture, `u8g2gl_clip_scope`
  (`u8g2gl_core.h`), and how the tree clips children to their parent's box.

# Where you work

- **Worktree:** `../departures-board-db2`, on `u8g2gl-db2/wo5b-list-formation`, created by the PA
  from WO4b's tip `6221c2c`, with no upstream set. Work only there.
- **Emscripten:** U8G2GL's managed install only; anything rebuilt with `em++` runs under
  `node ../U8G2GL-db2wo5/scripts/with-toolchain.mjs …`. **Never** source departures-board's
  emsdk, and download nothing.
- **U8G2GL:** `parity.mjs --u8g2gl ../U8G2GL-db2wo5`, and its CLI to generate. Read-only.
- **Boundary:** `uidesign/u8g2gl/**`: screens, widgets (including deleting `db_legacy/`),
  `globals.xml`, `generated/`, samples, `tools/parity/expected/`, `tools/parity/probes/`,
  `tools/samples/` if the rows change, REPLICATION.md where this work order says, and
  `docs/INTERFACES.md`.
- **Commits:** `git branch --show-current` as its own command before every commit; **do not
  push**.
- **Baseline first:** `parity.mjs --all --u8g2gl ../U8G2GL-db2wo5` at `6221c2c`, every verdict and
  raw count; C++ line counts of the two widgets and `db_legacy/` by WO2b's method (`.cpp` +
  `.hpp` after the leading header comment, blank lines included).
- **Browsers:** none needed; any designer headless with `--no-open`. Ports 5430–5439 only; never
  5321, 5399, 5401 or 5402.

# WO5b

**1. `wd_service_list` becomes layout + C++.**
- Interface unchanged: rows of string `cells` through `<data>` (A10), per-instance `<column
  width align>` static children (A12), `font`, `row_pitch`, `scroll_dwell_ms`,
  `scroll_duration_ms`, `max_rows`, `max_cols`, `max_cell_chars`. `align`'s help text loses "one
  pixel short" (quirk 6 was dropped in WO2).
- The view: a fixed pool of 3 row slots, each a plain container holding 5 built-in labels (one per
  column). `long_mode="dots"` on the cells, as the board's truncation intends.
- The class only: in `on_view_ready()`, sets each cell label's x, width and `align` from the
  `<column>`s (a column of width 0, or beyond the instance's columns, hides its cells); fills the
  slots' labels from the rows (using `refresh_text()` where a buffer is rewritten in place); moves
  the slots' y to page a row at a time and sweep back to the first page, with the dwell and
  duration as today; hides slots it does not need. Clipping is the tree's, inside the list's box
  (quirk 4, fix). No drawing code, no `db_legacy_*`.

**2. `wd_train_formation` stays C++-only, cleaned up.**
- Interface unchanged.
- Quirk 11 (fix): the facility icons cycle every 1.5 s, as intended.
- Quirk 12 (fix): one coach width, used by both the marquee decision and the drawing.
- Quirk 13 (keep): the nose's rise.
- Its marquee clips with `u8g2gl_clip_scope` instead of `setClipWindow()` left unrestored (gap 8).
- No `db_legacy_*`: draw with U8G2 directly where it used them.

**3. Quirk 43 (fix), by box sizes:** Gadec's list at 13 px (y 41–53, one row), the clock from y 54
(its font fits). Nothing reproduces the old blanking.

**4. Delete `db_legacy/`** once nothing uses it.

**5. Contracts in `docs/INTERFACES.md`:** the service rows' cells per board (NR 5: ordinal, time,
destination, platform, expected; TfL and Bus 4), row 0 vs the list, and the formation's coaches.

**6. Parity,** under the owner's rule: every difference left is intended, in an `expected/` entry
naming its cause, or a bug you fix. Probes for the fixes: paging stays inside the list's box
(quirk 4), the icons cycle (quirk 11), the Gadec boxes (quirk 43). Nothing unexplained. `validate`
passes with only the known warnings (say if the count changes, and why).

**7. Records.** REPLICATION.md §3: the two widget rows, and the quirks 4, 11, 12, 43 rows in §4
marked fixed in DB-2. Nothing else there. Regenerate `generated/` with `../U8G2GL-db2wo5`'s CLI,
and commit it.

# Report

When done, report to the PA:
- the branch's tip commit;
- the parity table before and after;
- each `expected/` entry added or removed, with its cause;
- the C++ line counts before and after, and how you counted;
- every shortfall in U8G2GL you hit, and where you stopped because of it;
- each choice this work order left open;
- anything you noticed outside the Boundary, untouched.
