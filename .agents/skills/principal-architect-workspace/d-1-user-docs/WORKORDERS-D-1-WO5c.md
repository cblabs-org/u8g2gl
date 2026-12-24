# D-1 WO5c — focus inverts every built-in unless a focus style says otherwise

**Parent:** D-1 (user documentation), [PROJECT.md](PROJECT.md). The owner's approval is
the 2026-12-24 row of its status log, quoted verbatim. Read it before starting:
it is your authorization (`.agents/rules/00-operating-model.md`).

**Branch:** `u8g2gl-d1/wo5c-focus-invert`, already created from `main` in the
worktree `../U8G2GL-d1wo5c`. Commit there. Do not push, do not create other
branches, do not open PRs.

## Why

WO5b (#128) made every built-in honour `invert` and gave `u8g2gl_obj` one rule,
`draws_inverted(bool on_focus)`. Only the button and the switch pass `true`, so
only they show focus unasked; a label, glyph, bitmap, clock or progress bar in a
focus ring with no `focus_style` looks the same focused and unfocused. Tutorial
3 found it. The owner chose inversion as the default cue, and a rule that lets a
focus style give a different cue (a frame, a bold face) without inversion
forced on top.

## The rule (exactly this)

While the element is **not disabled**, it draws inverted when either:

1. its resolved style sets `invert` (from its own style, or merged in from its
   `focus_style` while focused), or
2. it is **focused and its ring entry has no `focus_style`**.

So:

| Focused element | Looks like |
|---|---|
| no `focus_style` | inverted (every built-in, not only the button and switch) |
| `focus_style` that sets `invert` | inverted, plus whatever else the style sets |
| `focus_style` that does not set `invert` (e.g. only `border`, or only `font`) | that style alone, **not** inverted |
| disabled | never inverted (unchanged) |

The one behaviour change for existing elements: a button or switch whose
`focus_style` does not set `invert` stops inverting when focused. There are no
external users (owner, 2026-12-23: clean breaks, no shims), so make the change
outright.

## Do

1. **Runtime.**
   - Record whether focus came with a style. `u8g2gl_obj::set_focused(bool,
     const u8g2gl_style*)` already receives it. Use a free bit of the existing
     `uint8_t flags_` (0x20 is free; name it in `u8g2gl_types.h` beside the
     others, set and cleared only by the runtime with `U8G2GL_FLAG_FOCUSED`).
     **No new per-object bytes**: check `sizeof(u8g2gl_obj)` is unchanged (the
     size-of tests will say).
   - `draws_inverted()` takes no argument and states the rule above once. Every
     built-in's `render()` calls it the same way; remove the `on_focus`
     parameter and its callers' `true`/`false`.
   - Update the header comments and Doxygen (`u8g2gl_obj.h`, the two `.cpp`
     step comments in the button and switch) to the new rule.
2. **Tests** (`test/test_invert_pixels.cpp` and the focus tests): for each of
   label, glyph, XBM, clock, progress bar, button and switch, pixel-check
   - focused, no focus style → inverted;
   - focused, focus style with only `border` → not inverted, frame drawn;
   - focused, focus style with `invert` → inverted;
   - focused and disabled → not inverted;
   - unfocused → normal.
   Fix any existing test that asserted the old button/switch behaviour with a
   non-inverting focus style, and say which in your report.
3. **Spec and reference.** `docs/design_spec.md` §12.2 "What focus looks like"
   states the new rule and the table; add a dated line naming the owner's
   decision (2026-12-24, D-1 WO5c). Update `focus_style`'s text in the element
   reference source and regenerate the reference (`scripts/gen-reference.mjs`;
   its CI check must stay green). If the designer shows help text for
   `focus_style`, update it to match.
4. **Versions** (`.agents/rules/03-versioning.md`): runtime **0.28.3** in all
   three places; CLI **0.46.5** (0.46.4 is taken by #129, not yet merged);
   the runtime stamp `cli/src/data/runtime-version.json`; regenerate every
   golden and committed `generated/` fixture whose floor moves (floor only, no
   generator change). ChangeLog entries for runtime 0.28.3 and CLI 0.46.5 in
   the existing form.
5. **Records.** Append a "WO5c done" row to PROJECT.md with what you ran and
   the counts.

## Verify (one suite at a time)

- `cd cli && npm ci && npm run build && npx vitest run` — all pass. If some
  fail only on port binding, rerun those files alone and report both runs.
- ctest, configured with
  `-DFETCHCONTENT_FULLY_DISCONNECTED=ON -DFETCHCONTENT_SOURCE_DIR_GOOGLETEST=<the
  main checkout's ../U8G2GL/build/_deps/googletest-src>` — all pass. Never write
  that absolute path into a committed file.
- `node --test scripts/*.test.mjs`; `node scripts/check-home-paths.mjs`;
  `node scripts/check-source-headers.mjs`; `node scripts/build-arduino-library.mjs --host-compile`.
- The Wasm editor build if the designer's Wasm tests exist locally
  (`designer`: its own test script); report if you could not run it.

## Strict boundary box

- **In:** `src/` (the focus rule, the flag, comments), `test/`, `docs/design_spec.md`
  §12.2, the element reference source and its generated pages, designer help
  text for `focus_style` only, version files, goldens and generated fixtures
  (floor only), ChangeLog, this project's records.
- **Out:** no schema change, no new style property, no new attribute, no
  generator logic change, no tutorial edits (tutorial 3's shots are retaken in
  WO5 after this merges), no PlatformIO or `pio`, no downloads beyond `npm ci`,
  no port 5321 (use 5430–5439 if you need one), nothing in `.claude/`.
- Stop and report if the rule cannot be done without a new byte per object, or
  if it needs a schema change.

## Report

What changed (file by file, briefly), the `sizeof` check, every suite's counts,
any test whose expectation you changed and why, and anything you could not run.
