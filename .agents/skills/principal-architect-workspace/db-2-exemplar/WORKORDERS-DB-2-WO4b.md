---
name: db-2-wo4b
description: Work Order 4b of DB-2 — in departures-board, wd_location_filters becomes layout + C++ (the class only measures the name), wd_message_pool becomes wd_message_carousel (layout + C++ on SCROLL_CYCLE, no pool field); contracts in INTERFACES.md
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO5–WO6: `wd_service_list`, `wd_train_formation`, the board-code quirks in the
    samples, and the REPLICATION.md rewrite;
  - any change to U8G2GL. If a built-in or WO4a's events fall short, **stop and report**;
  - any change to the firmware or `modules/`: data-layer rules are written down as a contract;
  - anything in `../departures-board-db1` (it has an uncommitted change that is not yours), the
    main `../departures-board` checkout, `../U8G2GL-demo`, `../U8G2GL-db2` or either
    foundation repository.

**Parent project:** `db-2-exemplar`. Its records are in the U8G2GL worktree
`../U8G2GL-db2wo4`, at `.agents/skills/principal-architect-workspace/db-2-exemplar/`:
[PROJECT.md](PROJECT.md), [PLAN-DB-2.md](PLAN-DB-2.md), [PLAN-DB-2-WO4.md](PLAN-DB-2-WO4.md),
[A8-EVENTS.md](A8-EVENTS.md), and this file.
- **Read first:** PROJECT.md (the owner's "Approve as listed" of WO4 is in its status log, with
  the owner's directions on display-level interfaces and on pixel parity) and PLAN-DB-2-WO4.md.
  That recorded approval is the permission departures-board's
  `.agents/rules/01-global-constraints.md` asks for (U8G2GL's rule 00).
- **Read departures-board's rules** (`.agents/rules/`) and `.agents/project_index.md`: scratch in
  `.agents/tmp/`, repository-relative paths in scripts and docs.
- **Read:** `uidesign/u8g2gl/docs/REPLICATION.md` (§3, §4), `docs/INTERFACES.md` (WO3b),
  `tools/parity/README.md`, the two widgets you replace, WO3b's `wd_wifi_status` (the layout +
  C++ pattern to follow), and in `../U8G2GL-db2wo4` (runtime 0.23.0, CLI 0.37.0): design_spec's
  "Child events for C++ extensions", the label's `long_mode`, `scroll_px_per_sec`,
  `initial_delay_ms` and `static_dwell_ms`, and the `events-project` fixture (`wd_ticker`).

# Where you work

- **Worktree:** `../departures-board-db2`, on `u8g2gl-db2/wo4b-scrolling`, created by the PA from
  WO3b's tip `05b5f5a`, with no upstream set. Work only there.
- **Emscripten:** U8G2GL's managed install only; anything rebuilt with `em++` runs under
  `node ../U8G2GL-db2wo4/scripts/with-toolchain.mjs …`. **Never** source departures-board's
  emsdk, and download nothing.
- **U8G2GL:** `parity.mjs --u8g2gl ../U8G2GL-db2wo4`, and its CLI to generate. Read-only.
- **Boundary:** `uidesign/u8g2gl/**`: screens, widgets, `globals.xml`, `generated/`, samples,
  `tools/parity/expected/`, `tools/parity/probes/`, `tools/samples/` where the rows change,
  REPLICATION.md where this work order says, and `docs/INTERFACES.md`.
- **Commits:** `git branch --show-current` as its own command before every commit; **do not
  push**.
- **Baseline first:** `parity.mjs --all --u8g2gl ../U8G2GL-db2wo4` at `05b5f5a`, every verdict and
  raw count; C++ line counts of the two widgets by WO2b's method.
- **Browsers:** none needed; any designer headless with `--no-open`. Ports 5430–5439 only; never
  5321, 5399, 5401 or 5402.

# WO4b

**1. `wd_location_filters` becomes layout + C++.**
- Props unchanged in meaning: `font`, `location`, `filters` (strings, bound through A5's
  `prop=`), `max_location_pct`, `initial_delay_ms`, `scroll_step_ms` replaced by the label's
  `scroll_px_per_sec` (default 25, the board's 1 px per 40 ms).
- The view: two built-in labels, the name (`long_mode="dots"`) and the filters
  (`long_mode="scroll_circular"`, the widget's delay and speed passed through).
- The class only measures: the name's width plus 4, at most `max_location_pct` of the box, sets
  the name label's width and the filters label's x and width. Measure where the display is
  available (the class's own render, or the label's `OVERFLOW_CHANGED` if that suffices); report
  which, and whether a change shows on the same frame or the next. No drawing code, no
  `db_legacy_*`.

**2. `wd_message_pool` becomes `wd_message_carousel`, layout + C++.**
- Rename the widget and every use (the 6 screens).
- `<data>` rows carry only `text`: `pool` goes. Sample sets and `tools/samples/` drop it,
  keeping the messages in the order the board showed them.
- Props: `font`, `text` (shown first), `interleaved` (bound through `prop=`), `max_messages`,
  `max_message_chars`, and the label's `initial_delay_ms`, `scroll_px_per_sec`,
  `static_dwell_ms` passed through.
- The view: one built-in label, `long_mode="scroll_circular"`.
- The class holds the rows (the `<data>` ingestion as today), and on `SCROLL_CYCLE` from its
  label sets the next message: the interleaved text between messages when set, as now. No
  drawing code, no `db_legacy_*`.

**3. Contracts in `docs/INTERFACES.md`:**
- the location and filters texts: what each is, and how the board composes the filters text
  ("via …", "to … [Plat N]") from its configuration;
- the carousel's messages: listed in the order to show them (the data source's messages, then the
  global ones), and what `interleaved` carries on each board.

**4. Parity,** under the owner's rule (WO2b's work order): every difference left is intended, in an
`expected/` entry naming its cause, or a bug you fix. Expected and recorded, not reproduced: the
gap before a wrapped text comes round becomes the built-in's; a message moves on when the label
completes its cycle. Probes for the carousel advancing and the filters scrolling, if none covers
them. Nothing unexplained. `validate` passes with only the known warnings.

**5. Records.** REPLICATION.md §3: the two rows (the carousel under its new name). Nothing else
there. Regenerate `generated/` with `../U8G2GL-db2wo4`'s CLI, and commit it.

# Report

When done, report to the PA:
- the branch's tip commit;
- the parity table before and after;
- each `expected/` entry added or removed, with its cause;
- the C++ line counts before and after, and how you counted;
- every shortfall in U8G2GL you hit, and where you stopped because of it;
- each choice this work order left open;
- anything you noticed outside the Boundary, untouched.
