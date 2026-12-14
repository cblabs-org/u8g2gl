---
name: f-1-wo1
description: Work Order 1 of F-1 — every built-in measures text as the label does; runtime 0.26.0, CLI 0.40.2
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO2's Q-16, WO3's tests, anything in departures-board or another worktree).

**Parent project:** `f-1-db2-follow-ups` ([PROJECT.md](PROJECT.md)); plan [PLAN-F-1.md](PLAN-F-1.md).
Read PROJECT.md first: the owner's approval is in its status log (rule 00).

**Read first:** design_spec's label measurement paragraph (A14); `u8g2gl_label.h`
(`u8g2gl_text_drawn_width()`, `u8g2gl_text_left_bearing()`, `u8g2gl_text_centred_offset()`) and
how `u8g2gl_label.cpp` and `u8g2gl_glyph.cpp` use them; the tests that pin them
(`LabelAdvancePixels.*`, `test_label_dots`).

# Where you work

- **Worktree:** `../U8G2GL-f1`, branch `u8g2gl-f1/wo1-measure`, from main `3c049c2`, no upstream.
  Its first commit is these PA records. `extern/u8g2` is checked out.
- **Boundary:** `src/u8g2gl_button.cpp`, `src/u8g2gl_progress_bar.cpp`, `src/u8g2gl_clock.cpp`,
  `wasm/bridge.cpp` (`measureText`), their headers if needed, tests, docs, ChangeLog, versions.
  The shared measure functions may move to a common header if three files need them; say so.
  - **Not touched:** `extern/`, the schema, the generator (beyond the version), departures-board.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. U8G2GL's managed
  Emscripten only.
- **Commits:** `git branch --show-current` as its own command before each; do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first,** one suite at a time (the PA saw at `e5a1d4f`: ctest 760, Wasm 9/9, CLI
  3644, designer unit 452, e2e 236, production 3/3, check-package PASS). e2e needs
  `npm run build:e2e`, production `npm run build`; rebuild the editor Wasm after changing
  `src/`, `include/` or `wasm/`. **Never run two suites at once.** Report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code; `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 only.

# The change

| Where | Change |
|---|---|
| Button | centred text centres its lit span; right-aligned text ends on the box's last column inside border and padding (drawn width); left unchanged |
| Progress bar | its percentage centres its lit span |
| Clock | the time's alignment (left, centre, right of the whole hh:mm[:ss] group) uses the drawn width / lit span of what is drawn; the fixed digit columns (`"00"` widths, colons) stay advance-based, since they are columns, not ink |
| `measureText` (`wasm/bridge.cpp`) | returns `u8g2gl_text_drawn_width()`, so the designer's fit checks match the device; check every designer caller still reads it correctly |

- No object grows (the sizeof tests stay exact).
- **Tests on real U8G2 pixels,** each failing on the old code (say which you checked):
  - a centred button text and a progress percentage whose first glyph has a left bearing: right
    margin equals the left or is one more;
  - right-aligned button text ends on the last column inside border and padding;
  - the clock right-aligned and centred: the ink ends / is centred as the label's would be, and
    the digit columns don't move between times (e.g. 11:11 vs 10:00);
  - `measureText` equals `u8g2gl_text_drawn_width()` for a text with and without a bearing.
- **Versions:** runtime **0.26.0** (visible output changes); the runtime floor moves, so CLI
  **0.40.2** (§13.9; .agents/rules/03-versioning.md). Goldens should move only in the floor
  lines; list any other.
- **Docs:** design_spec's measurement paragraph names every built-in that uses the measure;
  ChangeLog entries for both.

# Report

Tip commit, suite counts, goldens moved (beyond the floor), each test's old-code failure, any
designer caller of `measureText` you changed, and anything you stopped on.
