# U-1: The first-run path (fixes from the 2026-12-15 user test)

**Base:** `main` @ `57b4847` (F-1 complete). CLI 0.41.0, runtime 0.26.0, schema 0.7.
**Source:** `usertest/USER-TEST-FINDINGS.md`, blockers 1–6. Blocker 5 was corrected after
the test: `globals.xml`'s form *does* add subjects, so 5 is a discoverability gap, not a hard
block.

**Goal:** a user can go from an empty folder to a bound, previewed screen without writing XML
by hand, and the canvas never sticks on a stale build.

## Work orders (one stack, one PR each)

### WO1 — `u8g2gl init` (CLI) · blockers 1, 4, 7

- `u8g2gl init [dir] [--name <name>] [--display <constructor>]` writes a minimal project that
  validates with no errors or warnings:
  - `u8g2gl.xml`: schema 0.7, `name` (default: the folder name, fixed to §13.4's rule),
    `version="0.1.0"`, and one target. With `--display`, the target has that display (checked
    against the display catalogue, as `display` does); without it, the target has none and the
    designer's "Change display…" sets it.
  - `globals.xml`: `<fonts>` declaring the palette's default label font, so the first label
    insert works.
  - `screens/screen_main.xml`: `<screen name="main"><view /></screen>`.
- **Refuses**, before writing anything: a folder that already has `u8g2gl.xml`; a file it
  would write that exists. It never overwrites.
- `design` on a folder with no `u8g2gl.xml` keeps refusing, but its message names
  `u8g2gl init` as the next step.
- Help text, `--json` output, tests in the CLI suite; e2e: `init` then `design` opens a
  working canvas.

### WO2 — New screen, and no dead ends on `globals.xml` (designer) · blockers 2, 3, 4

- **New screen…** in the Explorer (beside New widget…), asking for a name, refusing the same
  names New widget… refuses, and writing `screens/screen_<name>.xml` with an empty `<view>`.
  The new screen opens on the canvas.
- **A screen with no `<view>`** gets a one-click fix on its Problems row and on the canvas's
  message ("Add `<view>`"), as one undo stop.
- **Any add to `globals.xml`** (font, subject, style, constant, image) **creates the file
  when it doesn't exist**, instead of failing with an Output line. The Explorer shows
  `globals.xml` (with its form) even before it exists, so its **+ String subject** and the
  rest are always reachable.
- **A label inserted into a project with no fonts** declares the palette default in
  `globals.xml` as part of the insert, rather than being refused.

### WO3 — Declare a subject from the binding control (designer) · blocker 5, [FD-5]

- Every `bind_*` control, and a widget instance's `subject` prop, ends with
  **Declare a subject…** (filtered to the compatible type, as the list is).
- It asks for the name and, for a string, `max_len` with its RAM cost shown
  (`max_len + 1` bytes, §8.2 and §9.2). For an enum it asks for the values.
- It adds the subject to `globals.xml` (creating the file if needed, as WO2) and binds the
  control to it.
- **Undo:** two edits in two documents, each undone in its own document, and the dialog says so
  before it writes. This follows the precedent E-2k2 set for *Browse fonts…* (ui_spec §14
  excludes cross-file undo), and leaves [FD-6]'s cross-document edit group as a separate
  question.
- ui_flows F3 and ui_spec are updated to record [FD-5] as delivered.

### WO4 — The canvas rebuilds when it must (designer) · blocker 6

- **Cause:** `affectsEditorBuild()` rebuilds the project's editor only when a file under
  `widgets/` or `u8g2gl.xml` changes on disk. But the generated capacities (bindings, objects,
  styles) also depend on `globals.xml` and the screens, so a new binding can outgrow the loaded
  build, and the canvas then shows "binding refused" until something unrelated rebuilds it.
- **Fix:** a saved change to `globals.xml` or any `screens/*.xml` also requests a build. The
  build is already keyed by a hash that includes the generated config, so a save that changes
  no capacity reuses the cached objects and links nothing new; the swap only happens when the
  hash differs.
- **Before saving:** when the canvas refuses a scene because the loaded build is too small,
  its message says the canvas will catch up on save (and offers Save), rather than reading
  like an error in the user's XML.
- Tests: a designer unit test for the trigger rule, and an e2e test that declares a subject,
  binds a label, saves, and sees the canvas draw the bound text without any other change.

### WO5 — Records, docs, version, the user test re-run

- **Versions:** CLI **0.42.0** (a new command). Runtime and schema unchanged; no golden moves.
- **Docs:** README's getting-started uses `init`; ui_spec's Explorer and binding sections.
- **The proof:** I repeat the user test from an empty folder on the built CLI, this time
  without touching any file by hand, and record each step that the UI now covers.

## Out of scope (from the same report, for a later batch)

The 11 friction findings: keyboard insert from the palette (9), renaming elements (10),
whitespace in fields (12), the stale tooltip (13), the doubled `>` (14), accessible names
(15), ⌘S for the Fonts view (8), the widget preview with sample props (16), an overflow warning
for sample text (17), and renaming a just-created prop (11). I'd plan them as U-2 once U-1 is
in.

## Decisions for the owner

- **Q1. Where a new project starts.** (a) `u8g2gl init` in the CLI, with `design` pointing to
  it — **recommended**: small, scriptable, testable. (b) Also a start page in the designer
  when `design` opens an empty folder, which needs the server to create files in a folder that
  is not yet a project.
- **Q2. A display at `init`.** (a) Optional `--display`; without it the target has no
  display and the designer's picker sets it — **recommended**, since the picker is good.
  (b) Make `--display` required.
- **Q3. Undo for *Declare a subject…*.** (a) Two edits, each undone in its own document, as
  *Browse fonts…* already does — **recommended**. (b) Build [FD-6]'s cross-document edit
  group first, which is a larger change to the undo model.
