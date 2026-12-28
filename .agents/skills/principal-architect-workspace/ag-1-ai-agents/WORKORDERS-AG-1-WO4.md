# AG-1 WO4: `u8g2gl render --focus`

**Parent:** AG-1. **Approval:** `PROJECT.md` status log, 2026-12-28: asked "Add a focus option to u8g2gl render before
the release?", the owner replied "Yes, add it".
**Branch:** `u8g2gl-ag1/wo4-focus`, stacked on WO3 (#231). Commit here; never push. **Version:** CLI 0.47.36, one bump.

## What it does
`u8g2gl render [path] --focus <element>` draws a screen as the device shows it with that element focused.
- It draws one screen: the one named by `--screen`, or the only screen whose focus ring holds that name. When several
  do, it refuses and lists them.
- The highlight is the runtime's own: `focus_style`, or inverting without one. Nothing is imitated in TypeScript.
- Refused, each with a message that says what to do: a name no screen has; an element that is not in the ring; one that
  is hidden or disabled with the data being drawn; a screen with no ring. Misspellings get a suggestion.
- It works with `--samples`, `--at`, `--scale`, `--out` and `--json`, which records the focused element. Drawing with
  no `--focus` must not change by one pixel.
- Moving the focus must have no other effect in the picture: no callbacks, no screen change, no value altered. A
  switch or progress bar must draw the same value as without it.

## The guide and manual
- `docs/agents.md`: replace the `invert="true"` workaround with `--focus` in both places. Under 2,500 words.
- `docs/reference/cli.md`, `--help`, the ChangeLog, and the note that pictures show no focus.

## Boundary
As WO2: `cli/`, `docs/` (not `docs/hosting/`), `ChangeLog`, `scripts/check-package.mjs`, tests, and designer tests if a
shared module needs one. No `src/`, `wasm/` or `designer/src/`. Stop and report if it needs more.

## Tests
Default and named styles; a layout widget's inner button; the second stop, not only the first; each refusal; a
focused picture against the designer's own input preview or test-run path for the same state, if one can be driven from
a unit test. Drawing tests need `build-wasm/`, which CI's `cli-tests` lacks: put them where the module exists.

## Suites and report
CLI, lint, scripts, `check-package`, reference and home-path checks, designer unit and typecheck. Report results as
printed, sample output of each refusal, a picture path, and anything not tested.
