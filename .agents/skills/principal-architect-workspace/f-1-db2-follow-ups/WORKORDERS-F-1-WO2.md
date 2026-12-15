---
name: f-1-wo2
description: Work Order 2 of F-1 — lift Q-16, children in a container whose position is bound; CLI 0.41.0
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect. Do not
change the design, create any branch beyond this one, push, or start other work (WO3's tests,
departures-board, other worktrees).

**Parent project:** `f-1-db2-follow-ups` ([PROJECT.md](PROJECT.md)); plan [PLAN-F-1.md](PLAN-F-1.md).
Read PROJECT.md first: the owner's approval, with Q2 (lift Q-16 within schema 0.7, no schema
bump), is in its status log (rule 00).

**Read first:** design_spec §7.1, §7.2 (the bound-geometry rules and "In schema 0.4, a container
whose own position is bound may have no children"), §13.5, and §21 Q-16; the validator's
`checkBoundContainers()` (`cli/src/core/validator/validate-geometry.ts`) and the diagnostic
`BOUND_POSITION_HAS_CHILDREN` (`cli/src/core/schema/diagnostic.ts`); A13 in the runtime
(`u8g2gl_obj` `set_x`/`set_y`/`set_coords`, `carry_descendants`, `shift_position_origins`) and the
generator's container-relative positions (`placement.ts`, `draw-args.ts`, `screen.ts`).

# Where you work

- **Worktree:** `../U8G2GL-f1`, branch `u8g2gl-f1/wo2-q16`, stacked on WO1
  (`u8g2gl-f1/wo1-measure`, PR #90: runtime 0.26.0, CLI 0.40.2). Its first commit is these PA
  records. No upstream.
- **Boundary:** the CLI validator and diagnostics, the generator only if a test shows it must
  change, the designer only if the canvas must, their tests and fixtures, docs, ChangeLog,
  versions. **Not touched:** `extern/`, the schema version, the runtime (A13 already carries
  children; if a test shows the runtime must change, stop and report), departures-board.
- **Same rules as WO1:** `npm ci` only; managed Emscripten; `git branch --show-current` before each
  commit; no pushing; one suite at a time with baselines first (the PA saw at WO1's tip: ctest
  767, Wasm 9/9, CLI 3644 with `sample-sets.test.ts` intermittent, unit 452, e2e 236,
  production 3/3, check-package PASS); `u8g2gl-standards` before code; `check-home-paths`;
  Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog; ports
  5430–5439 for anything you start yourself.

# The change

- **Validator:** a container whose `x`/`y` is bound may have children. Retire
  `U8G2GL_BOUND_POSITION_HAS_CHILDREN` (remove it, or keep the code reserved and never emitted —
  say which and why). `BOUND_GEOMETRY_ANCHORED_CHILD` (a bound **size** with anchor-positioned
  children) is unchanged: anchors still resolve once at build time.
  - A bound-position container's anchored children (`hcenter`, `vcenter`, alignment anchors) are
    fine: they resolve against its size, which is fixed, and a move carries them. Check and test.
  - Covers a widget instance with a bound position too (its view's elements are its children).
- **Tests, each showing the children follow the container:**
  - CLI: the old refusal's tests become acceptance tests; a generator fixture with a bound-`x`
    container holding a label, a drawn element and a nested container (goldens added, not
    moved);
  - compiled C++ (the generated fixture or a ctest): set the subject, the container and every
    descendant move by the delta, drawn elements included;
  - the designer: the canvas shows the children following when the bound subject changes in a
    sample set (e2e), and the diagnostic no longer appears.
- **Docs:** §7.2 drops the rule and says what holds instead; Q-16 is closed with what was built
  (A13 and this); the diagnostic list updated.
- **Schema:** no bump (Q2). **Versions:** CLI **0.41.0**; runtime unchanged.

# Report

Tip commit, suite counts, goldens added or moved, what you did with the diagnostic code, and
anything you stopped on.
