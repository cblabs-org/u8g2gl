# V-1: version 1.0.0, released quietly

Plan: `PLAN-V-1.md`. The order in its last section is the one that was approved.

## Status log

| Date | Event |
|---|---|
| 2026-12-29 | **Decomposition approved by the owner.** Asked "Approve the 1.0.0 plan in this new order?", the owner replied: **"Approve the plan"**. It covers WO1 (dev allow-list), WO2 (review of what 1.0 freezes, and the fix of issue 214) and WO3 (the move to 1.0.0 of the CLI, runtime and schema together). It does not settle any breaking change or the new terms: each goes to the owner separately. |
| 2026-12-29 | **WO2 review done** (`REVIEW-WO2.md`, 16 findings; the PA reproduced 1, 2, 4, 6, 8, 9 and 11). |
| 2026-12-29 | **Breaking changes approved by the owner.** Asked "Approve the breaking changes as I recommend them?", with three PRs listed, the owner replied: **"Approve as listed"**. WO2b strict project files: findings 1, 3 to 7, 12 (a warning) and 16. WO2c screen behaviour and C++: 2 (hidden if any condition holds), 10 (`border`, a width in pixels, is the one name), 13, 14 (header layout documented as fixed), 15. WO2d command line: 8 and 9. **Not taken: 11**, since the `filled` defaults match U8g2's own drawing commands; document that instead. |
