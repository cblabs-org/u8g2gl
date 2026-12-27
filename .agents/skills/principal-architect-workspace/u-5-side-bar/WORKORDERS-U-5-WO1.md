---
name: u-5-wo1
description: Work Order 1 of U-5 — the designer's side bar with named views, a Project menu and Help, the newcomer's three fixes, and the tutorials that show them
complexity: architect
---

# Role
Senior engineer, execution-focused worker, not the Principal Architect. Don't change the design,
create branches, push or start other work.

**Parent project:** `u-5-side-bar` ([PROJECT.md](PROJECT.md)); the owner's approval (2026-12-27) is
in its status log. **Precondition:** PR #206 is on `origin/main` and merged into this branch. If
either is missing, stop and report.

**Read first:** `.agents/rules/`; [PLAN-U-5.md](PLAN-U-5.md); `docs/ui_spec.md` §6, §11.2, §12;
`designer/src/ui/{activity-bar,activity-views,app,demo-bar,folder-bar,open-folder-page,open-zip-page,status-bar}`;
`designer/src/ui/{demo-text,folder-text}.ts`; `designer/src/static/`; `docs/tutorials/README.md`.
Load the `u8g2gl-standards` skill.

# Where you work
- This worktree, branch `u8g2gl-u5/wo1-side-bar`.
- **Boundary:** `designer/**`; `cli/src/node/init-command.ts` and its tests (the "Next:" line only);
  `docs/tutorials/**`, `docs/quickstart.md`, `docs/ui_spec.md`; `examples/` only through its
  script; `cli/package.json`, its lock and `ChangeLog` (**0.47.27**).
- **Not touched:** the generator, the schema, the runtime, `infra/`, `services/`, `landing/`,
  workflows. No new dependency, usage event or sign-in code.
- Ports 5450-5459; never 5321. No downloads beyond `npm ci`.

# The change
1. **The bar.** Top: **Menu**, a line, then the views **Project**, **Add**, **Data**, **Fonts**.
   Bottom: **Help**. Each is an icon with its name under it, and the name is its accessible name.
   - Icons from the existing Lucide sprite's source: a folder tree, a plus in a square, a table, the
     letter T, a menu, a question mark in a circle. Judge them at real size; say if you choose others.
   - Assets, Flow and Search are gone from the bar. Panel titles match the new names.
   - A second click on the open view closes the panel and gives its width to the canvas;
     `aria-expanded` says so. The view and open state are remembered in the browser; storage that
     is refused or holds nonsense falls back silently. Anything that needs a view reopens it.
   - The Fonts panel gets a width at which its search and rows fit without scrolling sideways.
   - Leave one obvious place at the bottom for B3's **Account**. Draw nothing there now.
2. **The Project menu**, a real menu (arrows, Home, End, Escape, focus returned), offering what works
   in each place, from one pure function that unit tests cover:
   - Demo: New, Open a sample (each by name), Open a zip…, Open a folder… (only where
     `foldersOffered()`), Save all, Download .zip with generated code.
   - Folder: the same openings, Reopen/Forget as they exist, Save all, Generate.
   - Local (`u8g2gl design`): Save all. WO2 adds Generate.
   - Each item calls the action that exists today, with its warnings about unsaved work. Leaving a
     project with unsaved or undownloaded work always warns.
   - The top bar keeps the project's name, whether it is saved, the privacy sentence and **one**
     main button (Download, or Generate). "Keep this project" and its dialog stay reachable. Remove
     what the menu now holds. The local designer gains no top bar.
3. **Help menu:** quickstart, tutorials, reference, Messages explained, report a problem. New tab,
   `noopener`. The demo still contacts nobody until one is clicked.
4. **The newcomer's fixes.**
   - A project with no C++ widgets shows no amber "no toolchain" and no install button. It says
     plainly that the built-in renderer is drawing. With a C++ widget, exactly as now.
   - `init`'s "Next:" line works for someone using `npx`: when it was run by npx, print
     `npx u8g2gl@<the tag or version it was run with, if it can be known, else latest> design …`.
     Find a reliable sign of npx; if there is none, print one line that is right either way.
   - The display picker fits its pane at 1024x768: nothing cut off or covered.
   - "1 elements" becomes "1 element".
5. **Words and pictures.** Tutorials, quickstart and `ui_spec.md` use the new names. Retake the
   tutorial pictures by the documented command and **look at every changed one beside its old
   version**: pictures have silently shifted step before. Delete the quickstart's and tutorial 1's
   "no toolchain" notes if they are no longer true, and correct whatever else has become false.

# Tests
What the menu offers in each place; keyboard use; collapse and memory; the narrow window (1024x768)
and the small-screen page; nothing leaves the demo's origin; first visit under its limit; the
toolchain status with and without a C++ widget; `init` under npx and not. Existing tests change
only their names for things; a changed expectation is explained in the report.

# Before you report
Type-check, lint, CLI and designer unit suites, the static suite in three engines, the served specs
you touch, the scenarios, and the anchor, example, reference and home-path checks. Independent
suites side by side, at most four heavy jobs. Verify the branch before each commit; commit in
reviewable steps ending `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. **Never push.**
Append a Completion Report, with first-visit size before and after, and anything unverified.
