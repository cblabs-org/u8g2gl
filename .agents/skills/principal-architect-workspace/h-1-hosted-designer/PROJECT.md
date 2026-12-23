# H-1: The hosted designer and its landing page

**Status: DRAFT, for the owner's approval.** Nothing is built until the owner approves the
decomposition in [PLAN-H-1.md](PLAN-H-1.md) (rule 01, rule 00).

**Plan:** [PLAN-H-1.md](PLAN-H-1.md).
**Design:** [`docs/hosting_design.md`](../../../../docs/hosting_design.md), all 20 open questions
decided by the owner on 2026-12-23 (PRs #119, #124, #126).
**Base:** U8G2GL `origin/main` @ `8c6572cb`, plus #126.
**Source:** the owner, 2026-12-23: "write a complete hosting design doc … then we can go
through open questions. Once that is complete we will move to implementation planning", then
"Yes, draft H-1".

## Proposed scope

Fifteen work orders, numbered as the design's §20 outline, with four split by a letter:

- **Toward the demo:** H1 bootstrap, H1b cost control, H2 workload, H3 static designer build,
  H4 demo mode, H4b events, H5 releases, H9a landing page and its privacy notice.
- **Toward the beta:** H6 identity, H7 project storage, H10 Arduino sketch download, H8 beta
  readiness, H9b docs and specs.
- **Two launch gates:** the demo opens when its eight work orders and the owner's steps are
  done; the beta only when H10's `arduino-cli` compile job passes (Q14).
- **No agent applies Terraform, deploys, creates an account or changes DNS.** Those are the
  owner's, from documented commands.

## Decisions awaiting the owner

See PLAN-H-1.md, "Decisions for the owner": the plan as a whole, the CI downloads and deploy
workflows, the new top-level folders, and a demo-first launch.

## Work-order ledger

| WO | Topic | Status |
|---|---|---|
| H1 | Bootstrap layer | Proposed |
| H1b | Cost control and the kill switch | Proposed |
| H2 | Workload layer | Proposed |
| H3 | Static designer build | Proposed |
| H4 | Demo mode | Proposed |
| H4b | Events, demo half | Proposed |
| H5 | Releases and deploy workflows | Proposed |
| H9a | Landing page and its privacy and cookie notice | Proposed |
| H6 | Identity | Proposed |
| H7 | Project storage | Proposed |
| H10 | Download as an Arduino sketch | Proposed; waits for A-1 WO2 and WO3 |
| H8 | Beta readiness | Proposed |
| H9b | Docs and specs | Proposed; tutorial part waits for D-1 |

## Status log

| Date | Event |
|---|---|
| 2026-12-23 | Plan drafted after the owner's "Yes, draft H-1". The design's references to work orders updated to the plan's numbers (notice to H9a, tutorials to H9b), and two stale lines fixed (§8.4's Q17 row, §13.6's project names). |
