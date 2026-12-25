# U-3: messages and generated code in plain words

Plan: [PLAN-U-3.md](PLAN-U-3.md). Follows U-2, whose two PRs merged as #165 and #166 (2026-12-25).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Plan approved by the owner**, in their words: "yes, proceed", to "Do you approve U-3 as planned, both PRs, or only the first one, for messages and help text?". Read as both PRs, as planned. The order was theirs too: "clear messages, board run, beta release in that order". |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-U-3-WO1.md](WORKORDERS-U-3-WO1.md), [WORKORDERS-U-3-WO2.md](WORKORDERS-U-3-WO2.md). WO2 starts from WO1's tip. |
| 2026-12-25 | **WO1 built** on `u8g2gl-u3/wo1-messages`, CLI 0.47.15: no message, suggestion, help text or designer note cites a section or decision; those that leaned on one state the rule. `cli/test/architecture/plain-messages.test.ts` refuses a citation in either tree, exempting the eleven `emit/` files whose generated comments are WO2's. No golden moved. Awaiting the PA's review. |
