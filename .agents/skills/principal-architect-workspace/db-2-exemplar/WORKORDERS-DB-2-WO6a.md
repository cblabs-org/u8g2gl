---
name: db-2-wo6a
description: Work Order 6a of DB-2 — A13 moving a container moves its contents, A14 the label measures text as it draws it; runtime 0.25.0, CLI 0.40.0
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO6b (the departures-board service list, samples and REPLICATION.md; its worker
    starts after you);
  - storing positions relative to the parent, or adding a parent pointer or cached position to
    `u8g2gl_obj` (the owner chose A13's approach: positions stay absolute, a move carries the
    descendants);
  - anything in another U8G2GL worktree, any departures-board checkout, or either foundation
    repository.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). Plan:
[PLAN-DB-2-WO6.md](PLAN-DB-2-WO6.md).
- **Read first:** PROJECT.md. The owner's approval of WO6 with A13 and A14 ("Approve as planned"),
  and the owner's point that things in a container should be placed relative to it, are in its
  status log (rule 00).
- **Spec:** design_spec [A-3], [D-7], [D-18], [D-20], §6.5 "Run-time geometry", §7 (7.1, 7.2,
  bound geometry), §11.3, §13.5.
- **Read the code you build on:** `u8g2gl_obj` (`set_x`, `set_y`, `set_coords`, `set_w`, `set_h`,
  `set_parent_index`, the coordinate contract), `u8g2gl_tree`, `u8g2gl_core` (`u8g2gl_screen`,
  `u8g2gl_event_scope`, the active screen, `ui_handler`), the geometry bindings, the generator's
  `placement.ts` and `draw-args.ts` (bound positions relative to the container's origin), the
  editor bridge, and `u8g2gl_label` (every `getUTF8Width()` call).

# Where you work

- **Worktree:** `../U8G2GL-db2wo6`, on `u8g2gl-db2/wo6a-containers`, from the records branch
  `u8g2gl-db2/pa-records-wo5b` (PR #87, records only, on main @ `abb4370`: runtime 0.24.0, CLI
  0.39.0), with no upstream set. Its first commit is these PA records. `extern/u8g2` is checked
  out.
- **Boundary:** the runtime (`include/`, `src/`), the editor Wasm bridge, the CLI where generated
  code or the editor scene must change, the designer only if the canvas needs it, their tests and
  fixtures, the docs, ChangeLog and versions.
  - **Not touched:** `extern/`, the schema, the foundation and departures-board repositories.
  - If a step seems to need anything outside the Boundary, or a design choice this work order
    doesn't settle, **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else.
- **Emscripten:** U8G2GL's managed install only. Never source departures-board's emsdk; download
  nothing.
- **Commits:** `git branch --show-current` as its own command before every commit; **do not
  push**.
- **Scratch:** the worktree's `tmp/` (create `cli/tmp/` too).
- **Baselines first,** one suite at a time. At main `abb4370` the PA saw: ctest 731, Wasm 9/9, CLI
  3617, designer unit 452, e2e 235, production 3/3, check-package PASS.
  - e2e needs `npm run build:e2e`; production needs `npm run build` first; rebuild the editor Wasm
    after changes under `wasm/`, `include/` or `src/`.
  - Existing goldens move only in the runtime floor, unless A14 changes what a fixture draws:
    then list each one and why.
  - **Never run two suites at once.** Re-run any failure alone, and report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code. `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 only; never 5321, 5399, 5401 or 5402.

# A13: moving a container moves its contents

- Moving an object, by `set_x`, `set_y` or `set_coords` with a changed x or y, moves every
  descendant by the same delta. Resizing (`set_w`, `set_h`, or `set_coords` with the same x and y)
  moves nothing else. Positions stay stored absolute; `get_x()`/`get_y()` keep their meaning; no
  object's size changes (prove it with the exact sizeof tests).
- Descendants are found through the screen's tree: the current `u8g2gl_event_scope` where one is
  open, otherwise the active screen. An object not on that tree moves alone; say how that case is
  reached and that it is safe.
- It must hold wherever a move happens, each tested on compiled code and, where reachable, in the
  editor: a layout + C++ class moving a view container from `tick()` and from `on_view_ready()`;
  a bound container geometry (`bind_x`/`bind_y`) when the subject changes; the application
  calling a setter between frames; and init. Nested containers move together.
- Bound child positions: they are already relative to their container's origin (§7.2,
  `draw-args.ts`). Check what happens to a bound child when its container moves, keep it relative
  to the container, and test it. If that needs a generator change, make it and say so.
- Check every built-in's internal use of `set_x`/`set_coords` on itself (labels' marquee, the
  clock, the progress bar, focus, the editor bridge) for anything that relied on children staying
  put; report what you found.
- design_spec §6.5 "Run-time geometry", §7 and `u8g2gl_obj.h`'s coordinate contract: child
  positions are written relative to their container, resolved at build time, and stay relative
  when the container moves. Record the change against [A-3]/[D-7] plainly.
- Tests: compiled ctests of each case above; a Wasm or e2e test of the canvas following a moved
  container.

# A14: the label measures text as it draws it

- Every width the label measures (dots, the shortened text with "...", alignment, the marquee's
  extent, overflow) uses the glyphs' advance widths, matching what is drawn, instead of
  `getUTF8Width()` (which counts a left bearing at both ends).
- Test in real U8G2 pixels: in a 16 px column with `underground_10`-like metrics (pick a U8G2 font
  in `extern/` whose first glyph has a left bearing), "1 min" shortens to "1..." and the drawn
  text fits; centre and right alignment are by the drawn width.
- List every golden or test that changes because of it, and why.

# Docs and versions

- design_spec and the headers as above. The ChangeLog.
- Versions (rule 03): runtime 0.25.0, CLI 0.40.0. The schema stays 0.7.
- **Final run:** every suite, one at a time.

# Report

When done, report to the PA:
- the branch's tip commit;
- every suite's count before and after, and every failure seen;
- the goldens that moved, and why;
- how descendants are found in each case, and the built-ins you checked;
- each choice this work order did not settle;
- anything you found outside the Boundary, untouched.
