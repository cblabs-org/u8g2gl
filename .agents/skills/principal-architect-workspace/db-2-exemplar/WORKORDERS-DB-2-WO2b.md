---
name: db-2-wo2b
description: Work Order 2b of DB-2 — in departures-board, wd_text, wd_progress_bar and wd_clock give way to U8G2GL's built-in label, progress bar and clock; quirks per the owner's direction; parity re-baselined
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO3–WO6: `wd_weather`, `wd_wifi_status`, `wd_location_filters`, `wd_message_pool`,
    `wd_service_list`, `wd_train_formation`, the board-code quirks in the samples, and the
    REPLICATION.md rewrite;
  - any change to U8G2GL. If a built-in falls short, **stop and report**; do not work around it
    in C++ (PLAN-DB-2: "Any gap found on the way is reported, not worked around");
  - anything in `../departures-board-db1` (it has an uncommitted change that is not yours), the
    main `../departures-board` checkout, `../U8G2GL-demo`, `../U8G2GL-db2` or either
    foundation repository.

**Parent project:** `db-2-exemplar`. Its records are in the U8G2GL worktree
`../U8G2GL-db2wo2`, at `.agents/skills/principal-architect-workspace/db-2-exemplar/`:
[PROJECT.md](PROJECT.md), [PLAN-DB-2.md](PLAN-DB-2.md), and this file.
- **Read first:** the whole of PROJECT.md and PLAN-DB-2.md. The owner's approval of WO2 is in
  PROJECT.md's status log, as is the owner's direction for this work: **"Don't assume that the
  original one we are replicating is completely accurate and perfect, we should not get too
  caught up with replicating every pixel. In the end I suspect our implementation will be
  cleaner and more symmetric."** That recorded approval is the permission departures-board's
  `.agents/rules/01-global-constraints.md` asks for (U8G2GL's rule 00).
- **Read departures-board's rules** (`.agents/rules/`) and `.agents/project_index.md`, and follow
  them: scratch files go in `.agents/tmp/`, and scripts and docs use repository-relative paths.
- **Read:** `uidesign/u8g2gl/docs/REPLICATION.md` (§3's widget table and §4's quirks),
  `uidesign/u8g2gl/tools/parity/README.md`, the three widgets you replace, and U8G2GL's
  `u8g2gl_label`, `u8g2gl_progress_bar` and `u8g2gl_clock` manifests and sources in
  `../U8G2GL-db2wo2` (runtime 0.21.0, CLI 0.35.0, including WO2a's new `dots`). How a
  layout-only widget passes its props into its `<view>` (`$prop`, `type="subject"` props) is in
  U8G2GL's design_spec §6.4 and §13.6.

# Where you work

- **Worktree:** create it yourself from the departures-board checkout:
  `git -C ../departures-board-db1 worktree add --no-track -b u8g2gl-db2/wo2b-simple-widgets ../departures-board-db2 564c8e0`.
  That is the DB-1 tip (`u8g2gl-db1/wo7-gaps-cleanup`). Then work only in `../departures-board-db2`.
- **Built outputs:** a new worktree has none of the git-ignored builds. Copy these from
  `../departures-board-db1` with `cp -Rp` (timestamps kept), changing nothing there:
  `tools/layoutsim/build/`, `tools/layoutsim/web/dist/`, `tools/bdfconv/bdfconv` and
  `modules/displayManager/fonts/fonts.cpp`.
- **Emscripten:** U8G2GL's managed install only. `parity.mjs` finds it through the CLI's own
  detection. If anything must be rebuilt with `em++`, run it under
  `node ../U8G2GL-db2wo2/scripts/with-toolchain.mjs …`. **Never** source departures-board's
  `tools/layoutsim/emsdk`, and download nothing. If no managed install is found, stop and report.
- **U8G2GL:** pass `--u8g2gl ../U8G2GL-db2wo2` to `parity.mjs`. Treat that worktree as read-only:
  its CLI `dist/` is built, and you must change no tracked file in it.
- **Boundary:** `uidesign/u8g2gl/**` only: screens, widgets, `globals.xml`, `generated/`,
  samples, `tools/parity/expected/` and `tools/parity/probes/`, and REPLICATION.md where this
  work order says. Nothing in `modules/`, the firmware, `tools/layoutsim/` or any other part of
  the repository.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Baseline first:** `parity.mjs --all` at `564c8e0`, recording every screen and set's verdict
  and raw count. The C++ line counts of `widgets/wd_text`, `widgets/wd_progress_bar` and
  `widgets/wd_clock` (`.cpp` and `.hpp`, excluding header comments; say how you counted).
- **Browsers:** none needed. If you run the designer, run it headless with `--no-open`. Never
  open a window, an editor, Finder or an OS file dialog on the owner's desktop.
- **Ports:** 5430–5439 for any design server you start. Never bind or stop 5321, 5399, 5401 or
  5402.

# The rule for differences (the owner's direction)

Where a built-in differs from the legacy board **only by a pixel accident**, the built-in
wins: record the difference; do not add a layout trick or a C++ shim to reproduce it. Keep only
the board's deliberate look: the 13 px row pitch (quirks 2, 26, 31), the formation's nose (13),
the steady seconds colon (20) and the solid progress bar (35). Boxes are sized properly, not
nudged a pixel.

# WO2b

**1. `wd_text` → `u8g2gl_label`** (every use, in every screen and widget view).
- `valign`, `align` and `bind_text` map directly; `truncate="true"` becomes `long_mode="dots"`.
- Right-aligned text ends flush with its box (quirk 6 **dropped**).
- Glyphs must draw as the board's do: same font, the board's transparent font mode if it needs
  setting (prefer one style in `globals.xml` to repeating an attribute).
- Delete `widgets/wd_text/`.

**2. `wd_progress_bar` → a layout-only widget** (a `<view>` and no class).
- A label for the message (centred, `dots`), above an unframed (`frame="false"`), solid, 2 px
  `u8g2gl_progress_bar` at the box's foot, its animation from the board's `animate_ms`.
- Its text and percent reach the children through the widget's props (`type="subject"` props
  where a screen binds them). Update the two screens' uses to match.
- `bind_flag_if_eq … flag="hidden"` on an instance must still hide the whole widget; check it.
- Keep the widget's name if the vocabulary allows it; delete its `.cpp` and `.hpp`.

**3. `wd_clock` → `u8g2gl_clock`** (every use).
- Every clock states its `align` (quirks 22 and 28 **fixed**).
- Right-aligned clocks end flush (quirk 17 **dropped**); the seconds sit on the digits' baseline
  (quirk 18, accepted).
- Gadec's and Replica's clock boxes are sized to hold the whole time, and `overflow="visible"`
  goes (quirk 21 **fixed**). If a box cannot grow without overlapping a neighbour, stop and
  report.
- Delete `widgets/wd_clock/`.

**4. SWR's "Plat" box** is sized to hold the word (quirk 23 **fixed**).

**5. Parity, re-baselined.**
- Run `parity.mjs --all`. Every difference left must be either **intended**, in a screen's
  `expected/<screen>.json` entry naming its cause (a dropped or fixed quirk by number, or "U8G2GL
  behaviour: …" for an accepted built-in difference), or a bug you fix.
- Entries that only existed to explain the removed widgets' behaviour go.
- A probe for each fixed quirk (21, 23) showing the fixed pixels; follow the existing probes'
  form.
- Nothing is left unexplained.

**6. Records.**
- REPLICATION.md §3's widget table: the three rows say what replaces each widget now. §4's quirk
  table: 6 and 17 marked dropped, 18 accepted, 21, 22, 23 and 28 marked fixed, each with "DB-2
  WO2b". Change nothing else in REPLICATION.md (WO6 rewrites it).
- Regenerate `generated/` with the CLI in `../U8G2GL-db2wo2`, and commit it.

# Report

When done, report to the PA:
- the branch's tip commit;
- the parity table before and after (every screen and set: verdict, raw count, unexplained);
- each `expected/` entry added or removed, with its cause;
- the C++ line counts before and after, and how you counted;
- every built-in shortfall you hit, and where you stopped because of it;
- each choice this work order left open;
- anything you noticed outside the Boundary, untouched.
