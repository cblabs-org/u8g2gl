# U-3: messages and generated code in plain words

**Asked for by the owner, 2026-12-25:** "clear messages, board run, beta release in that order".

## The problem

277 strings on main (`f825d0c0`) cite design-spec sections (`(§7.2)`) or decision ids (`[D-18]`):

- **About 140 messages and help texts:** the validator, resolver, generator refusals and font/image errors, the
  help shown for project settings, and about 25 in the designer.
- **About 115 comments the generator writes** into `generated/`: 289 cited lines across the four shipped examples.

A few messages lean on the citation to make sense: "§7.2 requires every…", "§8.4's variants are…",
"limited to §10's style properties", "§13.10 generates only into…", "§13.4 fixes every generated identifier".

## PR 1: messages (WO1, CLI next PATCH)

1. Remove the citations from every message, hint and help text in `cli/src` and `designer/src`.
2. Rewrite each message that leaned on one, so it states the rule itself.
3. Reword internal jargon in the same strings where it blocks the reader ("over-constrain", "before emission").
   No other rewording. Codes, severities, positions and conditions do not change.
4. Update the tests that pin the old text, `docs/reference/` (regenerated) and any quoted output in the docs.
5. A guard test reads every string in both source trees and fails on a citation, so they cannot come back.

Source comments keep their citations: they are for contributors. `docs/reference/` keeps its linked ones: a reader
can follow them.

## PR 2: comments in generated code (WO2, CLI next PATCH after PR 1)

1. Remove the citations from generated comments; reword the few that leaned on one.
2. Regenerate the goldens, fixtures and the four examples. **Comments only:** a check strips comments from the old
   and new output and requires the rest to be identical.
3. Extend `no-ticket-numbers.test.ts` to refuse them.

Why now: after the beta, the same change would show up as a diff in every user's committed `generated/`.
No firmware change: no byte of flash or RAM moves.

## Not included

- Schema, runtime and generated behaviour.
- A web page per error code: worth having, but a feature of its own.

## Checks

CLI suite and lint, designer unit, e2e, scenarios, static and production; ctest and Wasm for PR 2 (regenerated
fixtures); reference, tutorial and example checks. The PA reads every changed message, old beside new.

## Risk

Low. The likeliest mistake is a message that loses a fact along with its citation; reading them all side by side is
the check for that. PR 2 touches about 375 files, nearly all regenerated.
