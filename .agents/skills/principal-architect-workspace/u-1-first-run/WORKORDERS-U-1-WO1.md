---
name: u-1-wo1
description: Work Order 1 of U-1 — `u8g2gl init` writes a minimal project that validates clean; `design` names it on an empty folder
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO2–WO5: New screen, globals creation, Declare a subject, the rebuild trigger).

**Parent project:** `u-1-first-run` ([PROJECT.md](PROJECT.md)); plan [PLAN-U-1.md](PLAN-U-1.md).
Read PROJECT.md first: the owner's approval is in its status log (rule 00).

**Read first:** `cli/src/node/cli.ts` (how commands are dispatched, their help text and `--json`
output; `handleDisplayCommand` for the display catalogue lookup); `cli/src/node/design/design-command.ts`
(the "is not a U8G2GL project" refusal); the validator's name rule (`checkNameRule()`,
`cli/src/core/validator/validate-identifiers.ts`, design_spec §13.4); design_spec on the
project manifest, targets and `globals.xml`.

# Where you work

- **Worktree:** `../U8G2GL-u1`, branch `u8g2gl-u1/wo1-init`, from main `57b4847`, no upstream.
  Its first commit is these PA records. `extern/u8g2` is checked out.
- **Boundary:** a new `init` command in `cli/src/node/` (its own file, dispatched from `cli.ts`),
  the `design` refusal message, a shared default-font constant (below), tests under `cli/test/`,
  one designer e2e test, the CLI's help/README section for `init`, ChangeLog.
  - **Not touched:** the runtime, the schema, the generator's output, the designer's source
    (WO2 uses the shared constant; you only export it).
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. U8G2GL's managed
  Emscripten only.
- **Commits:** `git branch --show-current` as its own command before each; do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first,** one suite at a time (the PA saw at F-1's end: ctest 774, Wasm 9/9, CLI
  3675, designer unit 452, e2e 239, production 3/3, check-package PASS; WO3 of F-1 changed only
  tests, so expect those or slightly more). e2e needs `npm run build:e2e`, production
  `npm run build`. **Never run two suites at once.** Report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code; `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 only.

# The change

**`u8g2gl init [dir] [--name <name>] [--display <constructor>] [--json]`**

- `dir` defaults to the current folder and is created if it doesn't exist.
- Writes exactly three files, each well-formed and in the house XML style (4-space indent, XML
  declaration, as the test fixtures are):
  - `u8g2gl.xml`: `schema="0.7"`, `name`, `version="0.1.0"`, one target named `main`.
    - `name` defaults to the folder's name made valid under §13.4 (lower-cased, other characters
      `_`, prefixed where it would start with a digit or be reserved: reuse the designer's or
      validator's existing fix-up if one exists, rather than writing a third). An explicit
      `--name` that breaks the rule is refused, naming why.
    - With `--display`, the target's display is that constructor, checked against the display
      catalogue exactly as `u8g2gl display` resolves it; an unknown one is refused with the
      same suggestions `display` gives. Without it, the target has no display (the designer's
      "Change display…" sets it). If the validator requires a display on a target, **stop and
      report** rather than choosing one.
  - `globals.xml`: `<fonts>` declaring the default font (below), and nothing else.
  - `screens/screen_main.xml`: `<screen name="main">` with an empty `<view>`.
- **Default font:** export one constant, `DEFAULT_LABEL_FONT = 'u8g2_font_6x10_tr'`, from
  `cli/src/core/` (somewhere the designer already imports from), documented as the font a new
  project declares and the palette uses when a project declares none. `init` uses it. Do not
  change the designer's `insert-element.ts` (WO2 does).
- **Refuses, before writing anything:** a folder that already has `u8g2gl.xml`; any of the
  three files already existing (named). It never overwrites. Exit codes and `--json` output
  follow the existing commands' conventions.
- **Prints** what it wrote and the next step (`u8g2gl design <dir>`), and, without
  `--display`, that the display is chosen in the designer.
- **`design` on a folder with no `u8g2gl.xml`** keeps refusing, but its message adds the next
  step: `u8g2gl init <dir>`.
- **The result must validate:** `u8g2gl validate` on a fresh `init` reports 0 errors and
  0 warnings, with and without `--display`, and `u8g2gl generate` succeeds on the `--display`
  case. If the no-display case can't be warning-free, report exactly what it says.

**Tests:**
- CLI: each of the files written (exact text), the name fix-up, `--name` refused, `--display`
  resolved and refused, each refusal writes nothing, `--json` output, and validate/generate on
  the result.
- Designer e2e (Playwright, headless): `init` a temporary folder, start `design` on it, and the
  canvas shows the empty `main` screen with no errors; a label dropped from the palette is
  accepted (the default font is declared).

**Versions:** none in this WO. WO5 bumps the CLI to 0.42.0 for the whole PR set. No golden
moves.

**Docs:** README's getting-started starts with `init`; the CLI's help lists it; ChangeLog entry
under the unreleased heading.

# Report

Tip commit, suite counts (each against its baseline), the three files `init` writes for a
sample folder (pasted), what `validate` says with and without `--display`, where the name
fix-up came from, and anything you stopped on.
