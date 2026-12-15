# F-1: DB-2 follow-ups

**Status: APPROVED by the owner 2026-12-14 ("Approve as recommended"): Q1 and Q2 as recommended.**

**Plan:** [PLAN-F-1.md](PLAN-F-1.md).
**Base:** U8G2GL `origin/main` @ `3c049c2` (#89 merged: DB-2 complete). Schema 0.7 (unreleased),
runtime 0.25.1, CLI 0.40.1. departures-board `u8g2gl-db2/wo6b-exemplar` @ `496c005`.

## Approved scope

- **WO1 (U8G2GL):** the button, the progress bar's percentage, the clock's time alignment (Q1)
  and the designer's `measureText` measure text as the label does (drawn width; centring by the
  lit span). The clock's fixed digit columns stay advance-based. Runtime 0.26.0, CLI 0.40.2.
- **WO2 (U8G2GL):** lift Q-16: children are allowed in a container whose position is bound,
  within schema 0.7 with no schema bump (Q2). CLI 0.41.0.
- **WO3 (U8G2GL):** fix the cause of the two intermittent sample-set tests
  (`designer/e2e/samples.spec.ts:448`, `cli/test/node/design/sample-sets.test.ts`). No retries,
  no longer timeouts.
- **WO4 (departures-board):** the parity probe cache key includes the `--u8g2gl` tree; `--u8g2gl`
  becomes required.
- **Housekeeping:** the PA lists the old worktrees; each removal waits for the owner's approval.
- **Order:** WO1 → WO2 → WO3 stacked, one PR each; WO4 alongside.

## Status log

| Date | Event |
|---|---|
| 2026-12-14 | PA proposed F-1 (PLAN-F-1.md) with two decisions: Q1, WO1 also moves the clock's alignment; Q2, lift Q-16 within schema 0.7 with no bump. Owner, verbatim: "Approve as recommended". WO1 issued ([WORKORDERS-F-1-WO1.md](WORKORDERS-F-1-WO1.md)) on `u8g2gl-f1/wo1-measure` from `3c049c2`; WO4 issued ([WORKORDERS-F-1-WO4.md](WORKORDERS-F-1-WO4.md)) on departures-board `u8g2gl-f1/wo4-parity-cache` from `496c005`. |
| 2026-12-14 | WO4 worker reported (departures-board `4189120`). PA verified: its 7 tests pass; `parity.mjs` without `--u8g2gl` exits 1 with the message; parity 39 comparisons, 3294 frames, 0 unexplained, 21 probes. Accepted: the `U8G2GL_ROOT` fallback removed (nothing used it). Pushed `u8g2gl-f1/wo4-parity-cache` (no PR, like the DB branches). |
| 2026-12-14 | WO1 worker reported (`721f72f8`). Its reading of the clock accepted: the group is aligned by the drawn width / lit span of `"00"` (the columns' template), so digits never move between times. PA verified, suites one at a time: ctest 767, Wasm 9/9, CLI 3643/3644 (the one failure `sample-sets.test.ts`, WO3's known intermittent test; 3/3 alone), unit 452, e2e 236, production 3/3, check-package PASS 0.40.2; goldens moved only in floor lines. departures-board parity against this tree: 39 comparisons, 0 unexplained, 21 probes — the board's clocks did not move. Also seen by the worker: `cli/test/integration/generate.test.ts:165` needs `cli/tmp/` to exist (added to WO3). |
| 2026-12-14 | WO1 pushed and opened as #90. WO2 issued ([WORKORDERS-F-1-WO2.md](WORKORDERS-F-1-WO2.md)) on `u8g2gl-f1/wo2-q16`, stacked on WO1. |
| 2026-12-15 | WO2 worker reported (`8901d4db`) and stopped on a gap: an object whose position is bound inside a container bound on the same axis is placed wrong (init registers the parent's binding first, so its move happens before the child's binding exists; the child is off by the parent's first move, on device and canvas). PA decision (within the approved Q-16 lift; no schema, no RAM): option (b). The generator spells such a child's binding origin from its container's current corner (`<container>.get_x() + relative`), and the editor scene carries the same, so the bridge and the editor host resolve it the same way. WO2's Boundary is extended to `wasm/bridge.cpp` and `test/editor_host` for this only, and to the stale `bind_x` comment in `include/u8g2gl/u8g2gl_obj.h` (documentation only; no runtime version change). Accepted: `U8G2GL_BOUND_POSITION_HAS_CHILDREN` kept as reserved and never emitted; the four generator changes, driven by `bound-container-golden.test.ts`. |
| 2026-12-15 | #90 (WO1) merged at its final head `1a0f0a54` (`2146396`). WO2 worker reported (`929253a3`): the nested origin fix as decided (origin = nearest container's corner when an ancestor binds the same axis; right at any depth); editor scene format 7 → 8; tests fail before the fix (C++, editor host, and an input-preview e2e — sample-set switching never showed the bug). PA verified, suites one at a time: ctest 774, Wasm 9/9, CLI 3675, unit 452, e2e 239, production 3/3, check-package PASS 0.41.0. Goldens: 13 editor scenes move only in their version line; no other fixture's firmware golden moved. |
| 2026-12-15 | WO2 pushed and opened as #91. WO3 issued ([WORKORDERS-F-1-WO3.md](WORKORDERS-F-1-WO3.md)) on `u8g2gl-f1/wo3-flakes`, stacked on WO2; it also takes `generate.test.ts:165` (needs `cli/tmp/`) and `design-hidden.spec.ts:144`, both seen by WO1's worker. |
| 2026-12-15 | #91 (WO2) merged at its final head `c44e777f` (`50621a2`). WO3 worker reported (`5045340d`): all four causes were in the tests — the macOS watcher not yet live (sample-sets.test.ts; helper `untilWatcherLive` shared from served.test.ts), a poll callback that threw ENOENT (samples.spec.ts; `readOnceWritten()`), a missing `cli/tmp/` (generate.test.ts), and a hash read before the canvas redrew (design-hidden.spec.ts); each reproduced under load before and passing repeatedly after. No product code changed, so no version bump. Accepted: the same poll fix on the duplicate test in samples.spec.ts. PA added the two design-server.test.ts watch tests the worker found with the same watcher race (`3876678f`; 60/60 in 6 parallel loops). PA verified, suites one at a time: ctest 774, Wasm 9/9, CLI 3675, unit 452, e2e 239, production 3/3, check-package PASS 0.41.0 — no failures. F-1 complete once this merges. |
