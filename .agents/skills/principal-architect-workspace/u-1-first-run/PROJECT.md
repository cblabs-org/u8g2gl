# U-1: The first-run path

**Status: APPROVED by the owner 2026-12-16 ("Approve as recommended"): Q1, Q2 and Q3 as recommended.**

**Plan:** [PLAN-U-1.md](PLAN-U-1.md).
**Base:** U8G2GL `origin/main` @ `57b4847` (#92 merged: F-1 complete). Schema 0.7 (unreleased),
runtime 0.26.0, CLI 0.41.0.
**Source:** the PA's user test of 2026-12-15 (a departures board built in the designer from an
empty folder), which found six steps that needed hand edits.

## Approved scope

- **WO1 (CLI, parser, validator, designer canvas):** `u8g2gl init` writes a minimal project;
  `design` on a folder with no manifest names it (Q1a). `--display` is optional (Q2a), made
  possible by the 2026-12-16 amendment below: a target may have no display yet.
- **WO2 (designer):** New screen…; a one-click fix for a screen with no `<view>`; any add to
  `globals.xml` creates the file; a label inserted with no fonts declares the default font.
- **WO3 (designer):** *Declare a subject…* from every binding control ([FD-5]); two edits, each
  undone in its own document, as *Browse fonts…* does (Q3a).
- **WO4 (designer):** a saved change to `globals.xml` or a screen rebuilds the project's editor;
  the canvas's refusal before saving says it will catch up on save.
- **WO5:** docs, CLI 0.42.0, and the user test repeated with no hand edits.

## Amendment, 2026-12-16: a target may have no display (Q2c)

The WO1 worker found that the parser and validator require `setup` on every `<target>`, so a
no-display `init` could never validate: Q2a as planned was impossible. The owner chose (c):

- `setup` is no longer required on a `<target>`. A target without it is a **warning** ("no
  display yet: choose one in the designer's display picker, or set `setup`"), and its geometry is
  not checked, as for a project with no target.
- `generate` **refuses** such a target with an error.
- Additive within the unreleased schema 0.7: no schema bump.
- The designer's canvas, for a target with no display, shows "Choose a display to start" with a
  button opening the display picker, instead of drawing.
- The project-name fix-up moves from the designer's `derivedName()` into shared core code, and
  the designer uses it (PA ruling: implementation, no design change).

## Work orders

| WO | Branch | Status |
|---|---|---|
| WO1 | `u8g2gl-u1/wo1-init` | done and PA-verified 2026-12-16 (`a9c3be6d`) |
| WO2 | `u8g2gl-u1/wo2-screens` (stacked on WO1) | done and PA-verified 2026-12-16 (`efe45b02`) |
| WO3 | `u8g2gl-u1/wo3-declare-subject` (stacked on WO2) | done and PA-verified 2026-12-16 (`e40c6d37`) |
| WO4 | `u8g2gl-u1/wo4-rebuild-on-save` (stacked on WO3) | done and PA-verified 2026-12-16 (`e3aca036`) |
| WO5 | `u8g2gl-u1/wo5-release` (stacked on WO4) | done and PA-verified 2026-12-16 |

## Status log

| Date | Event |
|---|---|
| 2026-12-15 | Owner asked for "an end to end user-test from the designer": build a departures board in a new blank project with widgets and sample data. The PA did, and reported 6 blockers and 11 friction findings. Owner, verbatim, on planning the blockers: "Yes, plan them". |
| 2026-12-16 | PA proposed U-1 (PLAN-U-1.md), correcting blocker 5 (subjects *can* be added in `globals.xml`'s form; the gap is the binding-control shortcut). Owner, verbatim: "Approve as recommended". WO1 issued. |
| 2026-12-16 | WO1 worker stopped before coding: the parser and validator require a display on every target, so Q2a can't validate. PA confirmed in source and offered (a) `--display` required, (b) no target, (c) a target may have no display. Owner, verbatim: "The problem with requiring a display on the CLI is that the user must know all the display types and the whole purpose of the picker is to help navigate that.  I think we should aim for option (c), don;t you?" PA set out (c): warning not error, `generate` refuses, canvas offers the picker. Owner, verbatim: "approved". WO1 revised. |
| 2026-12-16 | WO1 delivered (`fea93100`). PA verification: every suite passed one at a time (ctest 774, Wasm 9/9, CLI 3728, unit 452, e2e 240, production 3/3, check-package PASS), no golden moved. By hand on the built CLI, `init` / `validate` / `generate` / the refusals behaved as ordered, but in the designer a no-display project's editor build failed ("build failed", a red `U8G2GL_EDITOR_BUILD` error), which the worker's e2e had not waited for. PA ruling: no display is a waiting state, not a failure. Fixed in `a9c3be6d` (job code `no-display`, indicator "waiting for a display"; e2e now waits for the build, proven to fail on the old job). PA re-verified: every suite passed (CLI 3731, unit 454, e2e 240, the rest unchanged); in the browser a fresh `init` opens with "waiting for a display" and only the warning; choosing the SSD1322 256×64 and saving gives no problems and a current build; a palette label inserts with the default font. |
| 2026-12-16 | WO1 pushed; PR #93 opened. WO2 issued, stacked on WO1. |
| 2026-12-16 | WO2 delivered (`b4a291ab`). PA verification: every suite passed one at a time (ctest 774, Wasm 9/9, CLI 3731, unit 468, e2e 245, production 3/3, check-package PASS), no golden moved. In the browser New screen… (duplicate refused, `home` written and opened), the `globals.xml` form creating the file on a first subject, and the canvas Add `<view>` all worked; but from a fresh load the Problems-row Add `<view>` silently did nothing and the canvas showed a blank frame, because the e2e opened the screen first. Sent back; fixed in `efe45b02` (the fix loads and opens the screen; the canvas names the first screen missing its `<view>` on load; the e2e now starts from a fresh load and was shown to fail on `b4a291ab`). PA re-verified: every suite passed (e2e 246, the rest unchanged); in the browser, from a fresh load, the canvas explains the problem and the Problems-row fix opens, edits and saves the screen. A stale editor-build error after the save remains: WO4's rebuild trigger. |
| 2026-12-16 | WO2 pushed; PR #94 opened, stacked on #93. WO3 issued, stacked on WO2. |
| 2026-12-16 | WO3 delivered (`e40c6d37`). PA verification: every suite passed one at a time (ctest 774, Wasm 9/9, CLI 3731, unit 478, e2e 250, production 3/3, check-package PASS), no golden moved. In the browser, on a fresh `init` project with one label, from a fresh load: the label's `bind_text` offers Declare a subject…, suggesting `label_1_text`, string, `max_len` 32 shown as 33 bytes of RAM; Declare then Save all wrote the subject to `globals.xml` and the binding to the screen, and `validate` passes with 0/0. The canvas then showed "binding 'bind_text' refused": the editor is not rebuilt after a `globals.xml` change, which is user-test blocker 6 and WO4's fix. Accepted deviation: the no-globals e2e asserts no *new* error, as the fixture's label starts with an undeclared font. Enum subjects are not offered by the affordance (declaring one needs its values); they stay in the `globals.xml` form. |
| 2026-12-16 | WO3 pushed; PR #95 opened, stacked on #94. WO4 issued, stacked on WO3. |
| 2026-12-16 | WO4 worker stopped before code: the canvas's refusal text has no code, and a full binding pool shares its text with registry and type refusals. PA ruling (implementation, within the approved design): recognise it by context (binding or flag-directive refusal text, a model with no errors, the project's own module loaded) and word the message as "the editor build is out of date for this scene: save to rebuild", which stays true for the one known false positive (an out-of-date widget registry). Other refusals keep today's message. |
| 2026-12-16 | WO4 delivered (`e3aca036`). PA verification: every suite passed one at a time (ctest 774, Wasm 9/9, CLI 3731, unit 483, e2e 253, production 3/3, check-package PASS), no golden moved. The one changed existing test (`font-injection.spec.ts`, which asserted no build on a globals save) now asserts what it was for, a font drawn by injection with the framework module loaded; PA accepted it. A same-hash save costs ~25 ms on the server and swaps nothing. In the browser, the WO3 case replayed on a fresh `init` project: Declare a subject… on `bind_text` showed "The canvas's editor build is out of date for this scene: save to rebuild." with Save; Save rebuilt the editor (hash changed, "current"), the banner cleared, Problems empty, the label drawn bound. User-test blocker 6 is fixed. |
| 2026-12-16 | WO5 (PA): CLI 0.42.0 (`cli/package.json`, lockfile, ChangeLog entry dated `cli v0.42.xx`); runtime and schema unchanged. Docs needed no change: `cli/README.md` getting-started already uses `init` (WO1) and ui_spec/ui_flows carry every U-1 feature (WO1–WO4). PA verification, one suite at a time: ctest 774, Wasm 9/9, CLI 3731, unit 483, e2e 253, production 3/3, check-package PASS (`u8g2gl-0.42.0.tgz`); no golden moved. **User test re-run** from an empty folder with no file edited by hand: `init` → Choose a display → header, a Layout widget with two subject props, a scrolling message, five subjects all made with Declare a subject…, the `morning_peak` sample set; the canvas drew the board, `validate` 0/0, `generate` exit 0. Blockers 1 and 4–7 exercised and gone; 2–3 not needed on this path (WO2's own checks cover them). Four small new findings for U-2 (R1–R4) in `evidence/USER-TEST-RERUN.md`. |
