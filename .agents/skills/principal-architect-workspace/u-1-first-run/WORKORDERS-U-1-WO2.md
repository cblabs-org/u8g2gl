---
name: u-1-wo2
description: Work Order 2 of U-1 — New screen…; a one-click fix for a screen with no <view>; any add to globals.xml creates it; a label with no fonts declares the default font
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO3's Declare a subject…, WO4's rebuild trigger, WO5's version bump).

**Parent project:** `u-1-first-run` ([PROJECT.md](PROJECT.md)); plan [PLAN-U-1.md](PLAN-U-1.md).
Read PROJECT.md first: the owner's approval is in its status log (rule 00).

**Read first:** `designer/src/ui/new-widget.ts` and `new-widget-form.tsx` (New widget…'s name
rules, refusals and how it writes files: New screen… follows the same pattern);
`designer/src/ui/explorer.tsx`; `designer/src/fonts/fonts-view.tsx` `addBuiltin()` (the
"could not be added to globals.xml" failure) and `designer/src/forms/` (`ProjectFormController`,
the `add` edit); `designer/src/editing/insert-element.ts` (the font default, line ~175);
`DEFAULT_LABEL_FONT` from WO1 (`cli/src/core/fonts/default-font.ts`); the validator's diagnostic
for a screen with no `<view>`; ui_spec on the Explorer and §7.2.

# Where you work

- **Worktree:** `../U8G2GL-u1wo2`, branch `u8g2gl-u1/wo2-screens`, stacked on WO1
  (`7a1899c7`, PR #93), no upstream. `extern/u8g2` is checked out. Its first commit is these
  PA records.
- **Boundary:** designer source and tests for the four changes below, the design server's file
  routes only if a new file write needs them (say so), ui_spec text, ChangeLog's "Unreleased"
  entry.
  - **Not touched:** the runtime, the schema, the generator, the validator's rules (you may read
    its codes), the CLI commands.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. U8G2GL's managed
  Emscripten only.
- **Commits:** `git branch --show-current` as its own command before each; do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first,** one suite at a time (PA at WO1's tip: ctest 774, Wasm 9/9, CLI 3731,
  designer unit 454, e2e 240, production 3/3, check-package PASS). e2e and production use the
  harness's port 0, as they are. **Never run two suites at once.** Report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code; `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 for anything you start by hand.

# The changes

1. **New screen…** in the Explorer, beside New widget…, in the same style.
   - Asks for a name; refuses, naming why and before writing, what New widget… refuses (the
     §13.4 name rule via the validator's own check, a name a screen already has, a file that
     exists). Decide and state whether the user types `home` or `screen_home`: the file is
     `screens/screen_<name>.xml` and the element is `<screen name="<name>">`, matching what
     `init` writes (`screen_main.xml`, `name="main"`).
   - Writes the screen with an empty `<view>`, in the house XML style, never overwriting.
   - The new screen opens on the canvas.
2. **A screen with no `<view>`** gets a one-click fix, "Add `<view>`", on its Problems row and in
   the canvas's message for that case. It inserts an empty `<view>` as one undo stop in that
   screen's document. Use the validator's existing diagnostic code to recognise the case; do not
   change the rule.
3. **Any add to `globals.xml` creates the file when it doesn't exist** (font, subject, style,
   constant, image: every add the `globals.xml` form or the Fonts view makes), as
   `<globals>` holding just what was added, instead of failing with an Output line. The Explorer
   lists `globals.xml` with its form even when the file doesn't exist yet, so **+ String subject**
   and the rest are reachable; opening it does not write the file until something is added.
   Undo of the first add leaves the file in place but empty of that entry: say so in ui_spec if
   that is the behaviour, or report if the document model needs something else.
4. **A label (or any element with a font prop) inserted into a project that declares no font**
   declares `DEFAULT_LABEL_FONT` in `globals.xml` (creating it, as 3) and uses it, instead of
   falling back to `BUILTIN_FONTS[0]` and being refused. Two edits in two documents, each undone
   in its own document, as *Browse fonts…* does (ui_spec §14); say so in ui_spec.

**Tests:** designer unit tests for each pure part (names, refusals, file text); e2e (headless)
covering each of the four in a project with no `globals.xml` and a screen missing its `<view>`
(write the fixture by hand in the test's temporary folder): New screen…, the Add `<view>` fix,
adding a font and a subject to a missing `globals.xml`, and a label inserted with no fonts
declared. Each e2e must assert the file on disk and that Problems holds no error afterwards.
Show each new e2e failing on the code before your change (say how).

**Versions:** none (WO5). No golden moves.

**Docs:** ui_spec's Explorer section, §7.2's neighbour for New screen…, the property/insert
behaviour, and §14's list of two-document edits.

# Report

Tip commit, suite counts against baseline, the name choice for New screen…, every file-write path
you added or reused, each new test's failure on the old code, and anything you stopped on.
