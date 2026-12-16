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
| WO1 | `u8g2gl-u1/wo1-init` | issued 2026-12-16; revised the same day (Q2c) |
| WO2 | — | — |
| WO3 | — | — |
| WO4 | — | — |
| WO5 | — | — |

## Status log

| Date | Event |
|---|---|
| 2026-12-15 | Owner asked for "an end to end user-test from the designer": build a departures board in a new blank project with widgets and sample data. The PA did, and reported 6 blockers and 11 friction findings. Owner, verbatim, on planning the blockers: "Yes, plan them". |
| 2026-12-16 | PA proposed U-1 (PLAN-U-1.md), correcting blocker 5 (subjects *can* be added in `globals.xml`'s form; the gap is the binding-control shortcut). Owner, verbatim: "Approve as recommended". WO1 issued. |
| 2026-12-16 | WO1 worker stopped before coding: the parser and validator require a display on every target, so Q2a can't validate. PA confirmed in source and offered (a) `--display` required, (b) no target, (c) a target may have no display. Owner, verbatim: "The problem with requiring a display on the CLI is that the user must know all the display types and the whole purpose of the picker is to help navigate that.  I think we should aim for option (c), don;t you?" PA set out (c): warning not error, `generate` refuses, canvas offers the picker. Owner, verbatim: "approved". WO1 revised. |
