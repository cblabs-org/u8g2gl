# F-1: DB-2 follow-ups — plan for approval

Five pieces DB-2 left open. Four are code (WO1–WO4); housekeeping is separate and asks
before deleting anything.

## WO1 (U8G2GL): every built-in measures text as the label does

The label measures by the drawn width and centres the lit span (A14). Three built-ins and the
designer still use U8G2's `getUTF8Width()`, which counts a first glyph's left bearing twice:

| Where | Today | Change |
|---|---|---|
| `u8g2gl_button.cpp:175` | centres and right-aligns by `getUTF8Width()` | centre by the lit span, right-align by the drawn width (`u8g2gl_text_centred_offset()`, `u8g2gl_text_drawn_width()`) |
| `u8g2gl_progress_bar.cpp:306` | centres its percentage by `getUTF8Width()` | centre by the lit span |
| `u8g2gl_clock.cpp:272-360` | aligns the time by `getUTF8Width()`; digit columns from `"00"` | the time's alignment by the drawn width / lit span; the fixed digit columns stay advance-based (they are columns, not ink) |
| `wasm/bridge.cpp:2355` `measureText` | `getUTF8Width()` | `u8g2gl_text_drawn_width()`, so the designer's fit checks agree with the device |

- **Tests:** real U8G2 pixels per built-in (a centred text whose first glyph has a bearing is centred; right-aligned ends on the last column), and the designer's measure.
- **Versions:** visible output changes, so runtime **0.26.0**; the floor moves, so CLI **0.40.2** (the §13.9 rule).
- **The board:** re-run parity; its clocks may move by 1 px where a digit has a bearing. Each difference is classified as in WO6b.

## WO2 (U8G2GL): lift Q-16 — children in a container whose position is bound

Since runtime 0.25.0 a move carries a container's children, bound geometry included, and the
spec says the rule "can be lifted later without breaking anything". Lifting it:

- **Validator:** stop refusing children in a container with a bound `x`/`y` (the §7.2 error).
- **Generator:** nothing new expected (A13 already emits children relative to their container); tests prove it.
- **Designer:** the canvas shows the children following when the bound subject changes in a sample set; e2e test.
- **Docs:** §7.2 drops the rule; Q-16 is closed with what was built.
- **Schema:** this accepts more of the existing vocabulary, as A10/A12 did, within unreleased 0.7 — **no schema bump**.
- **Versions:** CLI **0.41.0**.

## WO3 (U8G2GL): the two intermittent tests

- `designer/e2e/samples.spec.ts:448` (CI, once): creating the conventional sets, `longest-plausible.json` never appeared (ENOENT), and the test ran out its 10 minutes.
- `cli/test/node/design/sample-sets.test.ts` (local, once).
- Find the cause in each (a race in writing the sets, or in the test's wait) and fix the cause. No retries, no longer timeouts. Prove it with repeated runs.

## WO4 (departures-board): the parity cache sees the U8G2GL code

`fingerprint()` (`tools/parity/parity.mjs:636`) hashes the probe and the project's sources but
not the U8G2GL tree, so after the runtime changed one run reused stale probe verdicts.

- Add the `--u8g2gl` tree's commit and any uncommitted changes under `src/`, `include/`, `cli/src/` and `wasm/` to the key.
- Fix the default `--u8g2gl` (still `../U8G2GL-db1cli`, too old): require it, with a clear message.
- Test: change a runtime file and confirm the probes re-run.

## Housekeeping (asks before deleting)

13 U8G2GL worktrees and 2 departures-board worktrees are left from E-4 to DB-2. I would list
each with its branch, whether that branch is on main or pushed, and whether its tree is clean,
and remove only those you approve. Kept regardless: `U8G2GL-demo` (your 5321 server) and
`departures-board-db1` (your uncommitted `screen_nr_replica.xml` change).

## Order

WO1 → WO2 → WO3 as one stack (each bumps versions, so they share `ChangeLog` and
`package.json`); one PR each. WO4 runs alongside in departures-board, and its parity check
then confirms WO1 on the board.

## Decisions

- **Q1:** WO1 also moves the clock's alignment (recommended), or leaves the clock alone.
- **Q2:** lift Q-16 within schema 0.7 with no bump (recommended), or hold it for a schema decision.
