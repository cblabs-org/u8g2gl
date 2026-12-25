# U-3: messages and generated code in plain words

Plan: [PLAN-U-3.md](PLAN-U-3.md). Follows U-2, whose two PRs merged as #165 and #166 (2026-12-25).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Plan approved by the owner**, in their words: "yes, proceed", to "Do you approve U-3 as planned, both PRs, or only the first one, for messages and help text?". Read as both PRs, as planned. The order was theirs too: "clear messages, board run, beta release in that order". |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-U-3-WO1.md](WORKORDERS-U-3-WO1.md), [WORKORDERS-U-3-WO2.md](WORKORDERS-U-3-WO2.md). WO2 starts from WO1's tip. |
| 2026-12-25 | **WO1 built** on `u8g2gl-u3/wo1-messages`, CLI 0.47.15: no message, suggestion, help text or designer note cites a section or decision; those that leaned on one state the rule. `cli/test/architecture/plain-messages.test.ts` refuses a citation in either tree, exempting the eleven `emit/` files whose generated comments are WO2's. No golden moved. Awaiting the PA's review. |
| 2026-12-25 | **WO1 verified by the PA.** All 191 changed strings read beside the old: no fact lost. CLI 4,340, lint, designer unit 555, e2e 276 in three browsers, scenarios 5, static 85 (2 skipped), production 3; reference, examples, headers and home-path checks clean; no golden moved. Tutorial pictures retaken: 21 changed or renamed, each looked at. Shorter panel text brought one more control into view, which renumbered two of tutorial 4's vignettes (`api.v11` to `v12`, `v21` to `v22`). §15.4's migration table reworded to match its message. Left: `landing/img/designer.png` still shows the old wording (hosting work's page). |
| 2026-12-25 | **WO2 built** on `u8g2gl-u3/wo2-generated-comments`, CLI 0.47.16: no comment in generated code cites a section or decision, firmware or editor. 339 regenerated C++ files compared token by token (clang's lexer, comments and white space dropped) with WO1's tip: all identical. `no-ticket-numbers.test.ts` refuses a citation in output and in the committed goldens; WO1's exemption list is gone. Awaiting the PA's review. |
| 2026-12-25 | **WO2 verified by the PA.** All 90 changed comment strings read beside the old: plain trims, no fact lost. Task 3 confirmed twice, by the worker with clang's lexer and by the PA with a separate tokenizer: 339 regenerated C++ files, code identical in every one. CLI 4,340 and lint, ctest 1,003 (1 skipped, 32-bit only), designer unit 555, script tests, reference, examples, tutorial, header and home-path checks pass. Browser suites left to CI: no designer source changed. Known and left: old generated output in `test/xtensa*/` corpora keeps its citations. |
