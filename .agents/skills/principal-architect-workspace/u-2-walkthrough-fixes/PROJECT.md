# PROJECT U-2: fixes from the newcomer walk-through

- **Plan:** [PLAN-U-2.md](PLAN-U-2.md)
- **WO1** command line, PR 1; **WO2** designer, PR 2. One worker each, side by side.
- **Source:** D-1 WO7 (`../d-1-user-docs/WALKTHROUGH-WO7.md`) and issue #125.

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Plan approved by the owner**, in their words: "Approve both PRs", to "Approve U-2 as planned, both PRs?". The focused switch's look is left alone. |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-U-2-WO1.md](WORKORDERS-U-2-WO1.md), [WORKORDERS-U-2-WO2.md](WORKORDERS-U-2-WO2.md). |
| 2026-12-25 | **WO1 implemented** (worker, `u8g2gl-u2/wo1-cli`, CLI 0.47.13): `findProject()` applies one rule to a named folder and the current one; `generate`'s report and `--help` cite no spec section or decision id; the classed-element note appears only when it affects an element. No golden moves. The validator's and generator's diagnostics still cite `§` and `[D-n]`: listed in the worker's report, not changed. |
| 2026-12-25 | **WO1 verified by the PA:** diff read; CLI 4,333 tests and lint pass; the built CLI finds the project in all three layouts, from outside, inside and as `.`, `--json` clean; the report cites nothing internal. `d18-unified-element-model.md` amended: the text report states the unsaved objects only when a project has some. One run of `gen-reference.test.mjs` failed while both workers' suites were running, its output not kept; five runs since, three beside the CLI suite, passed. **Left for the owner:** about 140 `validate` and designer messages still cite spec sections. |
