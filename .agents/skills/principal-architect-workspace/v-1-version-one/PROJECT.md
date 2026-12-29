# V-1: version 1.0.0, released quietly

Plan: `PLAN-V-1.md`. The order in its last section is the one that was approved.

## Status log

| Date | Event |
|---|---|
| 2026-12-29 | **Decomposition approved by the owner.** Asked "Approve the 1.0.0 plan in this new order?", the owner replied: **"Approve the plan"**. It covers WO1 (dev allow-list), WO2 (review of what 1.0 freezes, and the fix of issue 214) and WO3 (the move to 1.0.0 of the CLI, runtime and schema together). It does not settle any breaking change or the new terms: each goes to the owner separately. |
| 2026-12-29 | **WO2 review done** (`REVIEW-WO2.md`, 16 findings; the PA reproduced 1, 2, 4, 6, 8, 9 and 11). |
| 2026-12-29 | **Breaking changes approved by the owner.** Asked "Approve the breaking changes as I recommend them?", with three PRs listed, the owner replied: **"Approve as listed"**. WO2b strict project files: findings 1, 3 to 7, 12 (a warning) and 16. WO2c screen behaviour and C++: 2 (hidden if any condition holds), 10 (`border`, a width in pixels, is the one name), 13, 14 (header layout documented as fixed), 15. WO2d command line: 8 and 9. **Not taken: 11**, since the `filled` defaults match U8g2's own drawing commands; document that instead. |
| 2026-12-29 | **WO2a built and verified by the PA** (0.47.39, issue 214). Worker: unit 715, served 300, static 339, scenarios 5. PA: diff read, unit 715, the new and input specs, settings scenario and its one changed picture, old beside new. WO1 moves to 0.47.40. |
| 2026-12-29 | **WO2e added, approved by the owner.** Asked "Build #216, saved panel layouts, in its own small PR?", with the steady local port described, the owner replied: **"Yes, build it"**. Issue 186 waits until after 1.0. |
| 2026-12-29 | **WO1 built and verified by the PA** (0.47.40). The PA read all of the gate and sent the first version back: it counted verified addresses only, which shuts out every GitHub account, so an entry may now be a GitHub account ID. Not yet tried against a real project: the token's audience, the GitHub ID claim and the refusal text (`OPS-NOTES-WO1.md`). |
| 2026-12-29 | **WO2e built; verified by the PA** (0.47.41, issue 216). The PA read all of the change and both pictures. Port 28264 when `--port` is not given. Reported by the worker and not fixed here: with no file open, pressing a canvas element opens its file and moves the canvas mid-press. |
| 2026-12-29 | **WO2b built and reviewed by the PA** (0.47.42; findings 1, 3 to 7, 12, 16, and 11 as documentation). The PA ran it on copies of the owner's projects: no errors, three warnings each. A project made by an earlier `init --display` is refused, so the PA sent back its double message: now one error with the line to write, and a Move button in the designer. `bind_text_fmt` still has no field in the designer's panel. |
| 2026-12-29 | **WO2b in review** (CLI suite 4,938, served 309, hosted 355). **WO2c issued** (`WORKORDERS-V-1-WO2C.md`), under the approval of the breaking changes above. |
| 2026-12-29 | **The quiet release is out as `cli-v0.47.42-beta.1`,** with accounts open on prod (ops report); 0.47.39 was tagged and its release cancelled. Owner, on testing the live accounts: "I tested the sign-ins". |
| 2026-12-29 | **WO2c reviewed.** RAM rises on none of the seven footprint scenarios (down 16 to 80 bytes in settings and greenhouse); flash up 216 to 388 bytes. PA: code read, both moved pictures compared, borders, conditions and old spellings tried by hand; CLI suite 4,977, unit 743, hosted 355 passed. **For WO3:** the edits `03-versioning.md` needs (drop the two-argument runtime macro; link `docs/reference/compatibility.md`; refresh `test/compatibility/` only when a break is allowed). |
