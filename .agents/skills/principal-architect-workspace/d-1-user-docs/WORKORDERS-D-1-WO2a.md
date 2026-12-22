---
name: d-1-wo2a
description: Work Order 2a of D-1 — rewrite the anchors section, and close reference gaps 1, 2, 4, 5, 7 and 9 on #115's branch
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch, push, or start other work.

**Parent project:** `d-1-user-docs` ([PROJECT.md](PROJECT.md)). The owner's words ("yes fix that
and the 9 gaps in 115") are the last row of its status log (rule 00). This order follows on from
your own WO2 report, so its gap numbers are yours.

# Where you work

- **Worktree:** `../U8G2GL-d1`, branch `u8g2gl-d1/wo2-element-reference` (PR #115), at its tip.
  The PA pushes.
- **Boundary:**
  - `docs/reference/`, `docs/design_spec.md` (the named sections only), and `scripts/gen-reference.*`;
  - the manifests' `help` / `description` text;
  - the validator (two new diagnostics, and exporting the common-attribute list), with tests;
  - goldens or fixtures only if a diagnostic or a manifest's text changes them;
  - `cli/package.json`, the lockfile and the ChangeLog for the version.
  - **Not touched:** gaps 3 (`<target_override>`), 6 (manifest events) and 8 (`bind_text` on
    `u8g2gl_obj`). The PA is settling those with the owner, and they come as a later order if at
    all. Runtime, generator output and the designer are also out of bounds. If a change would move
    generated output, **stop and report**.
- The same conditions as WO2: `npm ci` only, **suites one at a time**, branch check before every
  commit, `check-home-paths`, and the commit trailer.

# The change

1. **Rewrite "Anchors and centring"** in `attributes.md`. The owner found it unclear: it uses
   `right` with `y` and doesn't say why. Lead with the idea: each axis independently picks the edge
   it measures from.
   - **A table:** one row per axis; columns for near edge (`x` / `y`), far edge (`right` /
     `bottom`) and centre (`hcenter` / `vcenter`).
   - **A worked example:** a 30-wide clock with `right="0" y="0"` becomes `x=226` on a 256-wide
     display and `x=98` on a 128-wide one. Check both numbers against `generate`.
   - **Why it exists:** one screen file serves several display sizes (§7.2, §7.3).
   - Then the two-of-three rule, and the gotchas as now.

   Apply the same treatment to `common.md`'s anchor entries, if the generator writes them.
2. **Gap 1:** fix §5.1's `<target name="default">` example, and list targets in §13.4's naming
   rules, as the validator already enforces.
3. **Gap 2:** fix §8.4's stale `value_changed` example on a label, in line with §12.3.
4. **Gap 4:** a validator **error** for `$name` used outside a widget's view, with a message that
   says where `$` is allowed (§8.3). Check first that no committed fixture or golden uses it; if
   one does, stop and report.
5. **Gap 5:** a validator **warning** for `focus_style` on a drawing element, or on an element in
   no focus ring.
6. **Gap 7:** export the validator's common-attribute list, and have `gen-reference.mjs` read it in
   place of its own copy.
7. **Gap 9:** rewrite the terse or wrong help text you listed, plus any others you find. That
   covers box `width`, obj `font` and obj `disabled`. Text only: no prop, type, default or enum
   changes. Regenerate the element pages.
8. Update the reference pages wherever 4, 5 and 7 change what they say, with checked examples for
   the new diagnostics.

**Version:** CLI **0.45.5**, since the manifests' text and the validator ship in the npm package,
with a ChangeLog entry. Runtime and schema are unchanged, and no golden output moves.

# Report

What changed, per gap. Each new diagnostic shown firing, then quiet on a valid project. The
worked-example numbers as `generate` produced them. Every suite's result, run one at a time: ctest
only if a golden moved, otherwise CLI, `gen-reference`, designer unit and check-package. Your
commit SHAs.
