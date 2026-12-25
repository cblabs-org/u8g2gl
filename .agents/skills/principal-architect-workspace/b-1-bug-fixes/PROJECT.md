# B-1: fixes from the open-bug review

Plan: [PLAN-B-1.md](PLAN-B-1.md).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Approved by the owner**, in their words: "Yes, plan both PRs and then implement them and stage the PRs. Spin up AI agents to do that. Then go and review the other new issues and investigate them." This answered the PA's report of the findings in the plan and its question whether to plan both PRs or only the two serious fixes. It approves implementing both without a further gate. |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-B-1-WO1.md](WORKORDERS-B-1-WO1.md), [WORKORDERS-B-1-WO2.md](WORKORDERS-B-1-WO2.md), side by side from `main` @ `981866d3`. |
| 2026-12-25 | **WO2 built** on `u8g2gl-b1/wo2-small-fixes`, runtime 0.29.9 and CLI 0.47.20, not pushed. All six tasks. The goldens change only in the 37 `u8g2gl_generated_config.h` files: the floor, and `U8G2GL_UI_HAS_INPUT` (1 in five, 0 in 32). Without `U8G2GL_DEBUG`, 20 of the 21 runtime objects compile byte for byte as before (host, `-Os`); the log's, untouched, did not build in that check. Vitest is 4.1.12, not 5, as the smallest major with no notice: it applies the time limit to synchronous tests, so `cli/vitest.config.ts` raises it, and `esbuild`, which two CLI tests run, is now a dependency of its own. `npm audit` is clean but for `uuid` under `functions-framework`, whose only offered fix is a downgrade; it is in the deployed kill switch, not in anything users install. Two edits fell just outside the boundary because the CLI suite needs them: the recorded clock manifest in `cli/test/cst/`, and DOMPurify's version in `THIRD-PARTY-NOTICES.md`. Terraform was only format-checked. |
