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
