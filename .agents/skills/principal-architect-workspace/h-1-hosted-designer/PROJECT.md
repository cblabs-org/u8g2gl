# H-1: The hosted designer and its landing page

**Status: APPROVED by the owner, 2026-12-23.** The decomposition in [PLAN-H-1.md](PLAN-H-1.md)
is approved, including its four decisions (rule 00, rule 01).

**Plan:** [PLAN-H-1.md](PLAN-H-1.md).
**Design:** [`docs/hosting_design.md`](../../../../docs/hosting_design.md), all 20 open questions
decided by the owner on 2026-12-23 (PRs #119, #124, #126).
**Base:** U8G2GL `origin/main` @ `8c6572cb`, plus #126.
**Source:** the owner, 2026-12-23: "write a complete hosting design doc … then we can go
through open questions. Once that is complete we will move to implementation planning", then
"Yes, draft H-1".

## Approved scope

Fifteen work orders, numbered as the design's §20 outline, with four split by a letter:

- **Toward the demo:** H1 bootstrap, H1b cost control, H2 workload, H3 static designer build,
  H4 demo mode, H4b events, H5 releases, H9a landing page and its privacy notice.
- **Toward the beta:** H6 identity, H7 project storage, H10 Arduino sketch download, H8 beta
  readiness, H9b docs and specs.
- **Two launch gates:** the demo opens when its eight work orders and the owner's steps are
  done; the beta only when H10's `arduino-cli` compile job passes (Q14).
- **No agent applies Terraform, deploys, creates an account or changes DNS.** Those are the
  owner's, from documented commands.

## Owner decisions (2026-12-23)

All four of PLAN-H-1.md's "Decisions for the owner" are approved: the plan as a whole; the CI
downloads (Terraform, `tflint`, `actionlint`, `firebase-tools`, pinned by version and checksum)
and the deploy workflows; the new top-level folders `infra/`, `services/` and `landing/`; and a
demo-first launch.

## Work-order ledger

| WO | Topic | Status |
|---|---|---|
| H1 | Bootstrap layer | In progress, worker in `../U8G2GL-h1wo1` ([WORKORDERS-H-1-H1.md](WORKORDERS-H-1-H1.md)) |
| H1b | Cost control and the kill switch | Approved; work order written ([WORKORDERS-H-1-H1b.md](WORKORDERS-H-1-H1b.md)); starts after H1 merges |
| H2 | Workload layer | Approved; work order written ([WORKORDERS-H-1-H2.md](WORKORDERS-H-1-H2.md)); starts after H1 merges |
| H3 | Static designer build | In progress, worker in `../U8G2GL-h1wo3` ([WORKORDERS-H-1-H3.md](WORKORDERS-H-1-H3.md)) |
| H4 | Demo mode | Approved |
| H4b | Events, demo half | Approved |
| H5 | Releases and deploy workflows | Approved |
| H9a | Landing page and its privacy and cookie notice | Approved |
| H6 | Identity | Approved |
| H7 | Project storage | Approved |
| H10 | Download as an Arduino sketch | Approved; waits for A-1 WO2 and WO3 |
| H8 | Beta readiness | Approved |
| H9b | Docs and specs | Approved; tutorial part waits for D-1 |

## Status log

| Date | Event |
|---|---|
| 2026-12-23 | Plan drafted after the owner's "Yes, draft H-1". The design's references to work orders updated to the plan's numbers (notice to H9a, tutorials to H9b), and two stale lines fixed (§8.4's Q17 row, §13.6's project names). |
| 2026-12-23 | **Owner approved the decomposition.** Asked "Do you approve the H-1 plan as drafted, including the CI downloads, deploy workflows, new folders and demo-first launch?", the owner replied, verbatim: "approved". |
| 2026-12-24 | H1 and H3 workers started from main @ `164d35fb`. Work orders H1b and H2 written; both start after H1 merges and can then run side by side (H1b in `infra/bootstrap/` and `services/`, H2 in `infra/workload/`). |
