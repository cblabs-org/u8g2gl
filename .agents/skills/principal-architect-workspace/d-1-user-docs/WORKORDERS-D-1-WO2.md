---
name: d-1-wo2
description: Work Order 2 of D-1 — a generated reference page per built-in element, plus hand-written project-file and attribute references, kept current by CI
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.

**Parent project:** `d-1-user-docs` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the owner's
approval ("Approve all three") is in its status log (rule 00). Then read
[PLAN-D-1.md](PLAN-D-1.md): "Principles", WO2, and the Arduino addendum.

**Read first:**
- the 16 manifests in `include/u8g2gl/manifests/`;
- the schema modules under `cli/src/core/schema/`;
- design_spec §5–§13, `docs/ui_spec.md` where it names attributes;
- `docs/reference/cli.md`, WO1's output, for tone and layout.

# Where you work

- **Worktree:** `../U8G2GL-d1`, branch `u8g2gl-d1/wo2-element-reference`, from main
  (`035f7f41`), no upstream. `extern/u8g2` is checked out.
- **Boundary:**
  - `scripts/gen-reference.mjs` and its test;
  - `docs/reference/` (new pages and an index);
  - a CI step in `.github/workflows/ci.yml` that fails when the generated pages are stale. Add it
    to an existing job; don't add a job;
  - manifest `help` / `description` text only, where a gap must be filled to make a page useful.
    List every manifest you touch in your report. That's text only: no prop, type, default or
    enum change.
  - **Not touched:** runtime, CLI behaviour, generator, validator, designer, schema. A manifest
    change only moves generated output if the generator emits help text; check, and if any golden
    would move, stop and report. A fact you can't reconcile between the manifest, the validator
    and design_spec: **stop and report**; don't pick one.
- `npm ci` from the lockfile only, no other downloads. Scratch in your session scratchpad or
  `tmp/`. Load `u8g2gl-standards`. Run `node scripts/check-home-paths.mjs` before each commit.
  **Suites one at a time.** Verify the branch with `git branch --show-current` before every commit.
  Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other workers use `../U8G2GL-d1wo3` and `../U8G2GL-a1`; another session uses `../U8G2GL-w1` and
  `../U8G2GL-w3`. Never touch them.

# The change

1. **`scripts/gen-reference.mjs`** writes `docs/reference/elements/<element>.md` for each built-in
   element, from its manifest:
   - what it is for;
   - every prop with its type, default, allowed values and help;
   - which props can be bound (and how);
   - events it fires;
   - its static children, if any;
   - one minimal XML example that passes `validate`. Your test proves it by running the
     validator on each.

   One generated page, `common.md`, covers the attributes every element shares (position, size,
   align, style, conditions, focus) and the style properties, from the schema modules. Output is
   deterministic, with a header saying it's generated and how to regenerate it. `--check` exits 1
   when a page is stale.
2. **Hand-written pages:**
   - `project-files.md`: each file (`u8g2gl.xml`, `globals.xml`, screens, widgets, sample sets),
     with its elements and attributes;
   - `attributes.md`: sigils, binding forms, conditions, events, the focus ring and layout
     helpers.

   Every fact is cross-checked against design_spec §5–§13 and the validator, and links to the spec
   section for the why. Examples are real: run them.
3. **`docs/reference/README.md`**, an index linking the CLI reference, these pages, and the
   generated element pages.
4. **The CI step**, `node scripts/gen-reference.mjs --check`.

**Version:** none. Docs, a script and a CI step ship in neither component. If you touched a
manifest's help text, check whether the npm package or library ships it. If it does, stop and ask
before bumping.

# Report

- the pages written;
- the stale check shown failing, then passing;
- the validator run over every example;
- every gap you found (missing help, undocumented attributes, spec and code disagreements), each
  marked filled or reported;
- every suite's result;
- your commit SHAs.
