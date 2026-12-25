# B-1: fixes from the open-bug review

Plan: [PLAN-B-1.md](PLAN-B-1.md).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Approved by the owner**, in their words: "Yes, plan both PRs and then implement them and stage the PRs. Spin up AI agents to do that. Then go and review the other new issues and investigate them." This answered the PA's report of the findings in the plan and its question whether to plan both PRs or only the two serious fixes. It approves implementing both without a further gate. |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-B-1-WO1.md](WORKORDERS-B-1-WO1.md), [WORKORDERS-B-1-WO2.md](WORKORDERS-B-1-WO2.md), side by side from `main` @ `981866d3`. |
| 2026-12-25 | **WO1's boundary extended by one field**, by the PA: the optional `attributeNameLocs` on `WidgetNode` (`cli/src/core/schema/widget-node.ts`), which the marker fix needs. |
| 2026-12-25 | **WO1 built**, CLI 0.47.19, not yet verified by the PA. Repeated sections are `U8G2GL_DUPLICATE_SECTION` in all four file kinds; an out-of-date `dist/` refuses to run (#183); a marker sits under the attribute's name or value, whichever is at fault; an empty `globals.xml` is reported; `cli.md` shows no version. No golden moved. |
