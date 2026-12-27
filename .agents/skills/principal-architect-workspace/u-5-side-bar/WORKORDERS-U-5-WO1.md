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

# Completion Report (2026-12-27)

Branch `u8g2gl-u5/wo1-side-bar`, not pushed. CLI 0.47.27. No new dependency, usage event or sign-in
code, and nothing outside the boundary changed.

**Built.** All five items. The bar, its memory and its closing panel; the project menu, from the pure
`projectMenu()`; Help; one main button in each top bar; the four newcomer's fixes; the words, and 68
retaken pictures, each compared with its old version: all show the same step.

**First visit** (Brotli): 1,231,776 B before, 1,233,686 B after; limit 1,250,000. Repeat visit:
65,361 B before, 65,359 B after.

**Checks.**

| Check | Result |
|---|---|
| Type-check; CLI lint | clean |
| CLI suite | 4,629 passed |
| Designer unit suite | 597 passed |
| Static suite | Chromium 147; Firefox 47 and WebKit 47 (their `@cross-browser` part) |
| Served suite, whole, Chromium | 275 tests: 272 passed in the full run, 3 after the notes below |
| Served suite, Firefox and WebKit | 14 tests: 12 passed in the full run, 2 after the notes below |
| Scenarios | 5 served, 3 online |
| Anchors, UI-only (and self-test), examples, reference, home paths, host seam, runtime headers | clean |

The full run's failures, each passing when run again:

- `problem-help` (all three engines): the bar is 20 px wider and the test sets the Problems panel's width
  through the window's. Its windows are 20 px wider; the panel widths and assertions are unchanged.
- `widget-collections`: it pressed Project while Project was open, which now closes it. Press removed.
- `outlines`: no fault in the code. It started while another check of mine was rebuilding `cli/dist`.

**Changed expectations** in existing tests, besides names: the two above; the bar's button says
`aria-expanded`, not `aria-pressed`; openings are chosen from the menu, not the top bars; a project
with no C++ widget expects the built-in renderer's text and no install offer.

**Decisions.**

- *New* opens the empty project, so *Open a sample* does not list it.
- npx is recognised by the CLI's own path (`_npx/<hash>/node_modules`), and the tag is read from that
  folder's `package.json`; `latest` if it is not there.
- *Browse fonts…* opens Fonts, then puts back the view or the closed panel that was there.
- The picker's size rows are shorter (`128×64 NONAME`): Firefox and Safari do not wrap a list box's
  rows. The bytes and tiles are in the tooltip and in step 3.
- In a narrow picker the chosen display's facts follow the list and are scrolled to, not kept over it.

**For the owner or a later work order.**

- At 1400 px wide and 3× zoom, a widget's free-frame drag handle loses about 3 px at the canvas's edge
  (`hybrid/03-view.png`): the bar takes 20 px more. It is still visible.
- `init`'s later lines (`Then: u8g2gl generate …`) still have no `npx`: only "Next:" was in scope.
- The CLI installed in a project and run by `npx` is not recognised as npx.
- The memory is per origin, so the local designer forgets it when its port changes.
- The old names remain outside the boundary: `docs/reference/`, `scripts/gen-reference.mjs`,
  `docs/brand/tutorial-template.md`, `docs/hosting/runbook.md`, `docs/ui_flows.md`,
  `docs/design_spec.md` and some CLI comments.

**Not verified.** Real Safari and real Windows or Linux browsers; the hosted site; a screen reader; a
real folder dialog (the tests stub the picker). npx was tried with an npx-shaped install, not a
published package.
