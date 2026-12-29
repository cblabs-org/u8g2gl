# V-1: version 1.0.0, released quietly

Plan: `PLAN-V-1.md`. The order in its last section is the one that was approved.

## Status log

| Date | Event |
|---|---|
| 2026-12-29 | **Decomposition approved by the owner.** Asked "Approve the 1.0.0 plan in this new order?", the owner replied: **"Approve the plan"**. It covers WO1 (dev allow-list), WO2 (review of what 1.0 freezes, and the fix of issue 214) and WO3 (the move to 1.0.0 of the CLI, runtime and schema together). It does not settle any breaking change or the new terms: each goes to the owner separately. |
| 2026-12-29 | **WO2a built and verified by the PA** (0.47.39, issue 214). Worker: unit 715, served 300, static 339, scenarios 5. PA: diff read, unit 715, the new and input specs, settings scenario and its one changed picture, old beside new. WO1 moves to 0.47.40. |
| 2026-12-29 | **WO1 built and verified by the PA** (0.47.40). The PA read all of the gate and sent the first version back: it counted verified addresses only, which shuts out every GitHub account, so an entry may now be a GitHub account ID. Not yet tried against a real project: the token's audience, the GitHub ID claim and the refusal text (`OPS-NOTES-WO1.md`). |
