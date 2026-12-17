---
name: s-1-wo2a
description: Work Order 2a of S-1 — the Properties panel gives every element a Style field, so a declared style can be applied without XML
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO2's scenario resumes after you, in its own worktree).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the
owner's approval of WO2a ("Yes, add it") is the last row of its status log (rule 00), with the
finding that led to it.

**Read first:** `designer/src/panel/panel-layout.ts` (fields come from manifest props; `style=`
is not one), `designer/src/panel/property-panel.tsx` (the `focus_style` picker, ~line 600, is the
pattern to follow), `designer/src/panel/editors.tsx` (the `style` editor used by widget props
typed `style`), `panel-controller.ts`; how the validator and the reference finder treat `style=`
on an element (they accept it); the style card's "Used by"; ui_spec's property-panel section.

# Where you work

- **Worktree:** `../U8G2GL-s1wo2a`, branch `u8g2gl-s1/wo2a-style-field`, from `5d9ef229` (main's
  #98 plus S-1's WO2 records), no upstream. `extern/u8g2` is checked out. Its first commit after
  that is these PA records.
- **Boundary:** designer `src/` and its tests; ui_spec / ui_flows text; `cli/package.json` and
  lockfile version; the ChangeLog.
  - **Not touched:** the runtime, schema, generator, validator, CLI commands, manifests, the
    scenario harness. (If the field truly needs a manifest or validator change, stop and report.)
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- Install (`npm ci` in `cli/` then `designer/`; nothing else fetched), commits (`git branch
  --show-current` before each; no push), scratch (`tmp/`), ports (5430–5439), headless browsers,
  the managed Emscripten only, `u8g2gl-standards`, `check-home-paths`, and **suites one at a
  time**: as in WO1's order. Baselines first.

# The change

1. **A Style field on every element** that may take `style=` (every element the validator
   accepts it on; check, don't assume), in the element's own section near the top. A list of the
   project's declared styles plus "none"; choosing writes or removes `style="…"`; one undo step.
   A name that is not declared shows as itself, flagged (as the `focus_style` picker does).
   Widget instances and elements inside a widget's `<view>` included.
2. **A required prop a style supplies.** When the element's style sets a value for a required
   prop (a label's `font`), the panel does not treat that prop as missing: its Reset can remove
   the element's own attribute, and the field shows the inherited value as the style's. Match
   the validator, which already accepts a label whose font comes from its style.
3. Nothing else in the panel changes.

**Tests:**
- Unit: which elements get the field; writing and clearing `style=`; the undeclared-name case;
  the required-font-from-style rule.
- e2e (fresh load): select a label, choose a declared style, see `style=` in the buffer and the
  canvas draw with the style's font; Reset the label's `font`, see no problem and the same
  drawing; choose "none", see `style=` gone; undo each step. Show the e2e failing on `5d9ef229`.

**Version:** CLI 0.43.0 (a designer feature), with a ChangeLog entry. Runtime and schema
unchanged. No golden's content moves except its CLI version stamp, if any carries it.

# Report

Tip commit; suite counts against baseline; which elements get the field and how you decided;
how a style-supplied required prop is shown; the new e2e's failure on the old code; anything you
stopped on.
