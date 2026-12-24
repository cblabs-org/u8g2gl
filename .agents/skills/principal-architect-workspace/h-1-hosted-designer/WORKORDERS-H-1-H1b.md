---
name: h-1-h1b
description: Work Order H1b of H-1 — budgets, usage alerts and the kill-switch function (steps 2 and 3 of §14), written and tested offline, plus the owner's drill procedure; nothing is applied
complexity: standard
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.
- **You never touch real cloud resources.** No `terraform apply`, no `plan` against a real
  provider, no `gcloud` or `gh` command that changes anything, no Pub/Sub message to a real
  topic. Everything is written and tested offline. The owner applies it and runs the drill.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval
("approved", 2026-12-23) is in its status log on main (rule 00). Check it there before starting;
if it isn't on main, stop and report.

**Starts after H1 merges.** You build on `infra/bootstrap/` as H1 left it. Read H1's Completion
Report in [WORKORDERS-H-1-H1.md](WORKORDERS-H-1-H1.md) first: its variable names, its marked
place for budgets, and any decision it recorded.

**Read first:**
- [PLAN-H-1.md](PLAN-H-1.md): "Principles", H1b, "Risks" (the Cloud Monitoring row);
- `docs/hosting_design.md` §14 in full (the ladder, native spend caps, Q4's thresholds),
  §11.2 (the compromised-pipeline row), §13.1, §16.3;
- the owner's standing rule: alerts first, then an automatic, targeted stop, and unlinking
  billing only as the last step. Never an alert-only design.

# Where you work

- **Worktree:** `../U8G2GL-h1wo1b`, branch `u8g2gl-h1/h1b-cost-control`, from main after H1
  merged, no upstream.
- **Boundary:**
  - `infra/bootstrap/`: new files for budgets, Pub/Sub, usage alerts, the function's deployment
    and its identity, plus its tests and README section. Change H1's files only where you must
    wire into them, and say so in the report;
  - new `services/kill-switch/` (TypeScript, its own `package.json`, lockfile, Vitest tests);
  - new `docs/hosting/kill-switch-drill.md`;
  - `.github/workflows/ci.yml`: extend `infra-checks` to cover `services/kill-switch/` (lint,
    type-check, tests).
  - **Not touched:** `infra/workload/` (H2 runs beside you there), the storage-lock step (H7),
    `designer/`, `cli/`, the runtime. Anything outside the Boundary: **stop and report**.
- **Dependencies for `services/kill-switch/`:** only `@google-cloud/functions-framework` and
  `google-auth-library` at run time, calling the Billing and Firebase Hosting REST APIs
  directly; TypeScript, Vitest and the repository's existing lint set-up for development. Pin
  exact versions and commit the lockfile. Anything else: stop and ask.
- Scratch in your session scratchpad or `tmp/`. Load `u8g2gl-standards`; follow the CLI's
  TypeScript standards in `services/`. Run `node scripts/check-home-paths.mjs` before each
  commit. Verify the branch before every commit. Commits end
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other sessions use many `../U8G2GL-*` worktrees, including H2 in `../U8G2GL-h1wo2`. Never
  touch them.

# The change

1. **Budgets (Q4).** One budget per workload project, filtered to that project, in the billing
   account. Thresholds as variables with Q4's defaults: prod $50, dev $10; alert rules at 50%,
   90% and 100%; Pub/Sub notifications to one topic in the ops project. Email goes to the
   owner through a Monitoring notification channel whose address is a variable with no default
   (never committed).
2. **Usage alerts (§14).** Cloud Monitoring alert policies per workload project for Hosting
   bytes sent, Storage bytes and function invocations, publishing to the same topic. Thresholds
   are variables. **Find out whether Firebase Hosting's traffic metric reaches Cloud Monitoring,
   and how quickly** (the design marks it **[verify]**), from Google's documentation. If it
   doesn't, or too slowly, leave the Hosting usage alert out, make Hosting's step 2
   budget-driven only, and say so in the report so the design can be updated.
3. **The function (`services/kill-switch/`).** Triggered by the topic. For each message:
   - work out which workload project it concerns and how far past budget it is;
   - **step 2, at 120% or a usage alert:** publish a `SITE_DISABLE` release of that project's
     `designer` site only; the landing site stays up;
   - **step 3, at 200%:** unlink billing from that one workload project;
   - **never act on the ops project** or any project outside a configured allow-list, whatever
     the message says;
   - idempotent (a repeated message does nothing more), logged with the reason, and safe on a
     malformed message (log and drop, never throw into a retry loop);
   - a dry-run setting, on by default in dev until the owner turns it off.
4. **Its identity.** A service account in the ops project holding only:
   - on each workload project, the permission to create Hosting releases and to unlink that
     project's billing;
   - nothing on the ops project beyond reading its own topic.
   List the roles in the README with why each is needed; use a custom role if no predefined
   role is narrow enough. **The deploy accounts from H1 must have no permission over the
   budgets, the topic, the function or its identity** (§11.2): add a mocked test that checks it.
5. **Deployment.** The function is built from `services/kill-switch/` and deployed by the
   bootstrap root (a source archive and a Cloud Run function), with the native spend cap and
   a maximum instance count set.
6. **Tests, offline.**
   - Vitest, with the Google APIs faked: each threshold leads to exactly the right action; the
     ops project and unknown projects are refused; repeats are no-ops; malformed messages are
     dropped; dry-run acts on nothing.
   - `terraform test` with mock providers: every budget, threshold and alert exists for both
     environments with Q4's figures; the function's identity has only step 4's roles; the
     deploy accounts can't touch any of it.
7. **The drill (`docs/hosting/kill-switch-drill.md`).** The owner's procedure for dev: publish a
   test message at each threshold, see the alert, see the designer site disabled, see billing
   unlinked (step 3, dry-run first, then real if the owner chooses), and restore each. Exact
   commands, expected results, and how to restore. Add the matching "after a step fires"
   section to the bootstrap README, which §16.3's runbook will link.

**Done when:** step 6 passes locally and in CI; the Cloud Monitoring question is answered with a
source; the drill is complete enough for the owner to run without asking.

**Version:** none. `infra/`, `services/` and `docs/hosting/` ship in neither component.

# Before you commit

You can't reach the owner directly. When the checklist is done, write the Completion Report,
then stop and report to the Principal Architect, who shows the owner the role list and the
drill and tells you whether to commit.

# Completion Report

Append the template's Completion Report here when done: status, changes, decisions (the custom
role, if any; the Cloud Monitoring answer), dead ends, out-of-scope findings, blockers.
