---
name: s-1-wo4
description: Work Order 4 of S-1 — scenario C, a layout + C++ widget with data rows, static children and a child-event handler, built from nothing through the designer and pinned end to end
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO5).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)); plan
[PLAN-S-1.md](PLAN-S-1.md), its WO4 row (Q3a) and its rules. Read PROJECT.md first: the owner's
approval of S-1 is in its status log (rule 00), with WO1–WO3 recorded.

**Read first:** the scenarios README and all three scenarios with their `support/` modules and
`test/scenarios/` fixtures; the designer's layout + C++ widget features as the e2e suite
exercises them (`new-widget.spec.ts`, `hybrid-widgets.spec.ts`, `hybrid-data.spec.ts`,
`hybrid-static.spec.ts`, `child-events.spec.ts`, `widget-run.spec.ts`) — to learn the UI paths,
not their hook use; `docs/design_spec.md` on hybrid widgets (`<view>`, `<data>`, static children,
`on_view_ready()`, `on_child_event()`); the DB-2 service list as a model of the shape (read only;
departures-board content never enters U8G2GL).

# Where you work

- **Worktree:** `../U8G2GL-s1wo4`, branch `u8g2gl-s1/wo4-hybrid`, stacked on WO3 (`97b437b5`,
  PR #102), no upstream. `extern/u8g2` is checked out. Its first commit is these PA records.
- **Boundary:** a new `designer/e2e/scenarios/hybrid.scenario.ts`; step helpers in
  `support/scenario-steps.ts`; `scenario-read.ts` and the lint's allow list only if a milestone
  truly needs a new read (say what and why); `test/scenarios/hybrid/` and its CMake line; the
  README; the ChangeLog's "Unreleased" entry.
  - **Not touched:** designer `src/`, the runtime, schema, generator, validator, CLI commands,
    test stubs and hosts.
  - **A step the UI cannot do, or a product bug, is a finding:** stop and report with evidence.
    Typing the widget's C++ in the designer's source editor **is** the user's path (that is how a
    person writes it), so it is allowed: type it through the editor with the keyboard, not by
    writing the file.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- Install, commits, scratch, ports, browsers, standards, the managed Emscripten, FetchContent
  pointed at the main checkout's googletest with downloads off, **suites one at a time**: as WO3.
  Use the single-poll pattern for any new wait (see `milestone`).

# The scenario

Invented content: a "Larkspur" greenhouse controller. A 128×64 display. A milestone after each
block:

1. `init` with no display → choose an SSD1306 128×64 → open `main`.
2. **New widget… of the layout + C++ kind**, `wd_zone_list`: a list of greenhouse zones, each row
   a name and a temperature.
   - Its `<view>`: a header label and a fixed set of row slots (e.g. 3 slots × 2 labels), built
     in the widget's layout through the Palette, as the service list is.
   - `<data>` rows (`name`, `temp`) on the widget, given values through its instance or sample
     data, whichever the designer offers.
   - A static child (`<column>` or the widget's own static element) declared through the panel, if
     the widget kind supports one; if not in the UI, that's a finding.
   - Its C++ class, typed in the source editor: fill the slots from the rows in `on_view_ready()`,
     and handle a child event (e.g. a button's `PRESS` or a label's `SCROLL_CYCLE`) in
     `on_child_event()` to change something visible (page the rows, or mark a row).
3. **The screen:** a title label, the widget placed once, and a button (or the event source)
   whose event the widget handles; a sample set giving 4+ zones (so paging or marking is
   visible).
4. **Layout only** toggle: check the canvas shows the plain layout when on and the C++ result
   when off (a milestone each way).
5. If the designer can run the widget's event (input preview or widget run), drive it through
   the UI and see the change on the canvas; if it can't, say so (testability, not a stop).
6. Save all, milestone, end-state checks: fixture (including the `.cpp`/`.hpp`), generated
   output, `parity.cpp`, `final-main.pbm`.

**Proof:** both caught-change demonstrations; 5 runs in a row, wall time and editor-build count.

**Versions:** none. No existing golden moves.

# Report

Tip commit; suite counts against WO3's (ctest 782, Wasm 9/9, CLI 3780, unit 489, e2e 256,
production 3/3, check-package PASS 0.43.0, scenarios 3); the scenario as built; every finding
with evidence; the caught changes; 5 runs; helpers added.

# Amendment, 2026-12-17 (owner: "Approve both")

- **The C++ is written by an "author's editor" step,** not typed in the designer (the designer
  does not edit C++, ui_spec §14; the earlier wording here was the PA's error). Add one helper,
  `editInAuthorsEditor(scenario, widget, { hpp, cpp })`, in `support/scenario-steps.ts`: it
  writes only `widgets/<widget>/<widget>.hpp` and `.cpp` on disk, as the author's own editor
  would after **Open in editor**. Never click Open in editor (it launches an external editor). The lint allows exactly that helper to write files, and only those two paths; extend the
  lint and its self-test accordingly (in Boundary). After it, the scenario waits for the designer
  to see the change (the canvas rebuilds) with a single-poll milestone.
- **`<data>` and the static child are declared through WO4a's panel controls,** merged into your
  branch from `u8g2gl-s1/wo4a-api-data` before you resume.
- Everything else in this order stands.
