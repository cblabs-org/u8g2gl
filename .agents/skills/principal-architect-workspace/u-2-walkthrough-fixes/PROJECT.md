# PROJECT U-2: fixes from the newcomer walk-through

- **Plan:** [PLAN-U-2.md](PLAN-U-2.md)
- **WO1** command line, PR 1; **WO2** designer, PR 2. One worker each, side by side.
- **Source:** D-1 WO7 (`../d-1-user-docs/WALKTHROUGH-WO7.md`) and issue #125.

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Plan approved by the owner**, in their words: "Approve both PRs", to "Approve U-2 as planned, both PRs?". The focused switch's look is left alone. |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-U-2-WO1.md](WORKORDERS-U-2-WO1.md), [WORKORDERS-U-2-WO2.md](WORKORDERS-U-2-WO2.md). |
| 2026-12-25 | **WO2 built** on `u8g2gl-u2/wo2-designer`, CLI 0.47.14: items 3 to 10, one commit each, with a test per item in `designer/e2e/walkthrough-fixes.spec.ts` seen to fail first. No golden moved. Item 7 needed no compromise: the tag gives way to the name, and a table's name column stays put while the others scroll. |
