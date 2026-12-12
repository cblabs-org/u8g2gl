---
name: db-2-wo4a
description: Work Order 4a of DB-2 — A8 child events for C++ extensions (one bubbling hook, the approved event list) and A9 the designer edits <bind> declarations and flag conditions; runtime 0.23.0, CLI 0.37.0
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO4b (the departures-board widgets) or WO5–WO6;
  - any event beyond [A8-EVENTS.md](A8-EVENTS.md)'s "Proposed" table, or an XML trigger for any
    new event;
  - anything in `../U8G2GL-demo` (the owner's design server runs from it), `../U8G2GL-db2`,
    `../U8G2GL-db2wo3` (#83, under review), any departures-board checkout, or either
    foundation repository.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). The plans are
[PLAN-DB-2.md](PLAN-DB-2.md), [PLAN-DB-2-WO4.md](PLAN-DB-2-WO4.md) and
[A8-EVENTS.md](A8-EVENTS.md).
- **Read first:** the whole of PROJECT.md, PLAN-DB-2-WO4.md and A8-EVENTS.md. The owner's
  approval of WO4 with A8 "as listed", A9 and the rename, and the owner's choice to set §1.5
  aside for this event list, are recorded in PROJECT.md's status log (rule 00).
- **Spec:** design_spec §12 (input, focus, `press`, `long_press`, `value_changed`, the dispatch
  order), the label's `long_mode` section, the progress bar's animation, the clock (§8.1's
  `time`, `U8G2GL_TIME_UNKNOWN`), and the layout + C++ widget sections.
- **Read the code you build on:** `u8g2gl_obj` (`on_press_input()`, `set_focused()`, the parent
  pointer), `u8g2gl_dispatch()`, `u8g2gl_label` (the marquee and dwell in `tick()`,
  `is_scroll_finished()`, the measurement under `needs_layout_`), `u8g2gl_progress_bar`
  (`render_animation_update()`), `u8g2gl_clock`; and in the designer, the widget API view
  (E-4) and the property panel.

# Where you work

- **Worktree:** `../U8G2GL-db2wo4`, on `u8g2gl-db2/wo4a-events`, based on WO3a's branch
  `u8g2gl-db2/wo3a-interfaces` @ `8525f0d` (runtime 0.22.0, CLI 0.36.0; PR #83, not yet merged),
  with no upstream set. Its first commit is these PA records. `extern/u8g2` is checked out.
- **Boundary:** the runtime (`u8g2gl_obj`, the dispatch, the label, progress bar, clock and
  switch where an event fires), the editor Wasm bridge only if a test needs it, the CLI only if
  generated code must change (it should not), the designer (A9), their tests and fixtures, the
  docs, ChangeLog and versions.
  - **Not touched:** `extern/`, the schema vocabulary, the foundation repositories, the
    departures-board repositories.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then in `designer/`. Fetch nothing else from the network.
- **Emscripten:** U8G2GL's managed install only (`npm run build:wasm`, and the CLI's
  `toolchain status`). **Never** source departures-board's emsdk, and download nothing.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** the worktree's `tmp/` (create `cli/tmp/` too: some CLI tests need it).
- **Baselines first,** the suites one at a time. At `8525f0d`'s code the PA saw: ctest 682, Wasm
  9/9, CLI 3562, designer unit 444, e2e 230 (one load-related failure in
  `design-hidden.spec.ts`, passing alone), production 3/3, check-package PASS.
  - **e2e** needs `npm run build:e2e`, never the production build; rebuild it before
    `test:e2e`, and run `npm run build` before `test:e2e:production`. Rebuild the editor Wasm
    after any change under `wasm/`, `include/` or `src/`.
  - **Goldens:** existing goldens must not change until the version bump; after it, regenerate
    the floor with `npm run build:runtime-version` in `cli/` first, and they move only in the
    floor.
  - **Never run two suites at once.** Re-run any failure alone before judging it, and report every
    failure you saw.
- **Standards:** load `u8g2gl-standards` before writing code. `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`. Never open a window, an editor, Finder or an OS
  file dialog, and never click "Open in editor".
- **Ports:** 5430–5439 only. Never bind or stop 5321, 5399, 5401 or 5402.

# A8: child events for C++ extensions

- **The hook:** `virtual bool on_child_event(u8g2gl_obj* source, <event type> event)` on
  `u8g2gl_obj`, default returning `false`. A vtable slot only: `sizeof` of every element is
  unchanged (prove it with the existing sizeof tests, host and wasm32).
- **Delivery:** when an event happens on an element, it is offered to that element's parent, then
  the parent's parent, and so on, until a hook returns `true` or the root is passed. The element
  itself is not offered its own event. One protected helper on `u8g2gl_obj` does the walk; every
  firing site calls it.
- **The event type:** one enum of event kinds. If the runtime already has one for `press`,
  `long_press` and `value_changed`, extend it; otherwise add one. Report which.
- **The events: exactly [A8-EVENTS.md](A8-EVENTS.md)'s "Proposed" table.**
  - `PRESS`, `LONG_PRESS`, `VALUE_CHANGED`: offered to the hook **after** the element's own
    response and its XML `event_cb` callbacks, so the existing order is untouched.
  - `FOCUS_GAINED`, `FOCUS_LOST`: on the focus ring's transitions (`set_focused()`), never for a
    re-focus of the same element.
  - `SCROLL_CYCLE` (label, `scroll` and `scroll_circular` only): `scroll_circular` text wraps
    round; `scroll` text arrives back at its start; text that fits completes each
    `static_dwell_ms`. Repeats every cycle. A new text, mode or size restarts the count.
  - `OVERFLOW_CHANGED` (label, every `long_mode`): its measured text starts or stops being wider
    than its box. Fired where the measurement happens; a handler may change state, which takes
    effect on the next frame. Report how that is guaranteed safe during a render.
  - `ANIMATION_DONE` (progress bar): its animated fill reaches its target. Not fired for an
    instant change (`animate_duration_ms` 0).
  - `MINUTE_CHANGED` (clock): the minute it shows changes, including the first known time.
  - `TIME_UNKNOWN` (clock): its time becomes unknown (`--:--`); not repeated while it stays so.
- **Tests:** ctest for each event (fires when it should, not when it shouldn't, bubbles past a
  container, stops at the first handler, the element itself not offered); a compiled layout +
  C++ fixture whose class handles `SCROLL_CYCLE` from a nested label; and the designer canvas
  running that class (an e2e test seeing the class react to the event).
- **Docs:** design_spec gains a short section "Child events for C++ extensions": the hook, the
  delivery, the table of events, and that new events are added to it, with the owner's decision
  to list the obvious ones now. Each manifest's help is unchanged (no attributes).

# A9: the designer edits `<bind>` declarations and flag conditions

- **`<bind>` declarations:** in the widget API view, a widget's `<bind>` rows can be added,
  edited and removed as its `<prop>` rows are: `name`, `type`, and either `setter=` or (on a
  layout + C++ widget) `prop=` chosen from the widget's props. Validation messages show as for
  props.
- **Flag conditions:** in the property panel, an element's `bind_flag_if_*` conditions can be
  listed, added, edited and removed: the variant (`eq`, `not_eq`, `gt`, `lt`), the subject (from
  the project's subjects, by type), `ref_value` (an enum subject's values offered by name, a
  bool's `true`/`false`), and `flag` (`hidden`, `disabled`). Only the variants valid for the
  chosen subject's type are offered.
- Every edit writes the XML the hand-written form would, round-trips on reload, and undoes.
- **Tests:** designer unit tests for the editing logic; e2e tests adding a `<bind prop=…>` to a
  layout + C++ widget, and adding a flag condition on an enum subject by value name and seeing the
  canvas follow a sample set.

# Docs and versions

- design_spec as above; the designer's docs for A9. The ChangeLog.
- Versions (rule 03): runtime 0.23.0, CLI 0.37.0, everywhere WO3a's release commit touched. The
  schema stays 0.7.
- **Final run:** every suite, one at a time, with results in your report.

# Report

When done, report to the PA:
- the branch's tip commit;
- every suite's count before and after, and every failure seen (even ones that passed alone);
- the goldens that moved, and why;
- the event type you used or added, and the `sizeof` figures;
- each choice you made that this work order did not settle;
- anything you found outside the Boundary, untouched.
