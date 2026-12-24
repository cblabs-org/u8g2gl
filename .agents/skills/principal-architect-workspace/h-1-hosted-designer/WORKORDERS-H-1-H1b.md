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

**Status:** Built and verified offline; owner approved ("yes, all three") with prod live by default and dev dry-run; committed locally, not pushed. Nothing applied, planned or published.

**Owner-approved notes:** (1) the native spend cap is a console step because provider 6.50.0 has no `spendCap` field: an exception to R4 for section 13.5. (2) The backup bucket is unassigned and will move to H7. The README and drill both say to run the drill on dev before prod's first deploy.

**Changes**
- New `services/kill-switch/`: `src/{config,messages,google-api,handler,index}.ts`, four Vitest suites (42 tests), `package.json` + lockfile (runtime: `@google-cloud/functions-framework` 5.0.5 and `google-auth-library` 11.4.1, exact; dev: the CLI's TypeScript, Vitest, ESLint set, pinned to the CLI's locked versions), `tsconfig*.json`, `eslint.config.js`.
- New in `infra/bootstrap/`: `variables_cost.tf`, `cost_control.tf`, `kill_switch.tf`, `tests/cost.tftest.hcl`, `tests/kill_switch.tftest.hcl`; README "Cost control (H1b)" section, including "After a step fires".
- New `docs/hosting/kill-switch-drill.md`.
- Changed outside the above (wiring, each necessary): `infra/bootstrap/projects.tf` (ops APIs for pubsub, monitoring, billingbudgets, functions, run, build, artifact registry, eventarc, firebasehosting, logging); `versions.tf` (+ `hashicorp/archive` provider, to zip the source) and `.terraform.lock.hcl` (both platforms); `identity.tf` and `README.md` (placeholder comment/rows only); `terraform.tfvars.example` (owner_alert_email); the four existing `tests/*.tftest.hcl` (new required variable, an archive mock, overrides for the three new accounts); `tests/state.tftest.hcl` (one assertion relaxed, see Decisions); `.github/workflows/ci.yml` (`infra-checks`: path filter now includes `services/kill-switch/`, plus setup-node and an `npm ci / lint / build / test` step appended at the end).

**Verification:** `terraform fmt -check`, `validate`, `tflint` (0.66.0, Google ruleset 0.41.0, from H1's checksum-verified scratchpad binary) clean; `terraform test` 38 passed (24 H1 + 14 new); a mutation (binding the billing role on ops) is caught. Kill switch: `npm run lint` (eslint + tsc), `npm run build`, `npm test` (42) pass. `check-home-paths` and `check-source-headers` pass.

**Decisions**
- Function identity `kill-switch` (ops): on each workload project only, custom role `u8g2glKillSwitchHosting` (`firebasehosting.releases.create` to publish the SITE_DISABLE release; `firebasehosting.releases.list` to read the newest release so a repeat does nothing; `firebasehosting.sites.get`; `resourcemanager.projects.get` to read billing info) and predefined `roles/billing.projectManager` (carries `deleteBillingAssignment`, the unlink permission). Nothing on ops, nothing on the topic (Eventarc delivers; no read is needed). Custom role because only `roles/firebasehosting.admin` has `releases.create`, and it also creates/deletes sites. **The `releases` permission names are not in Google's IAM reference table (only `sites.*` are); unverified, a wrong one fails loudly at apply.**
- Two further accounts the spec did not list, because a Cloud Run function cannot be built or triggered without them: `kill-switch-trigger` (`eventarc.eventReceiver`; `run.invoker` on the function) and `kill-switch-build` (`cloudbuild.builds.builder`). Both on ops only. Flagged for the owner.
- Alert policies live in **ops** (metrics scope over both workload projects), not in the workload projects: the deploy accounts hold `monitoring.editor` there and could delete them (section 11.2).
- Dry-run defaults: dev true, prod false (per the work order's "on by default in dev"). The owner may prefer prod true until the drill.
- Cloud Monitoring answer: `firebasehosting.googleapis.com/network/sent_bytes_count` (GA, DELTA, `firebase_domain`) reaches Monitoring, but Google's list gives **no sampling or visibility note** for it; the only Hosting metric with one, `monthly_sent`, is sampled every 8 hours with up to 70 minutes more delay. Source: https://docs.cloud.google.com/monitoring/api/metrics_gcp_d_h. Speed cannot be learned offline, so the alert is built behind `enable_hosting_usage_alert` (default true) and the drill measures it; the design's section 14 [verify] stays open until then.
- Native spend cap: it is a budget with a `spendCap` field (one project, one service, fixed 50/80/100% rules); the pinned Google provider (6.50.0) has no such field. Only the max instance count (1) is in Terraform; the cap is an owner console step (README). A cap the function reaches would pause the kill switch itself, so it must be generous.
- Usage thresholds are starting figures of mine (Q4 gives only budgets); variables, to tune.
- `tests/state.tftest.hcl` asserted ops has no `firebasehosting` API; the function must call that API as an ops account (a call needs the API enabled in the caller's project), so the assertion now forbids the other Firebase APIs. Alternative if the owner prefers ops stay Firebase-free: send `X-Goog-User-Project` and add `serviceusage.services.use` to the custom role (but then step 2 fails once billing is unlinked).
- A step that fails against Google throws so Pub/Sub redelivers (retry policy RETRY); malformed, unknown and ops-targeting messages are logged and dropped, never thrown. At 200% the function disables the site first, then unlinks.

**Not verified / limits (all unverifiable offline):** the `releases` permission names; the Monitoring incident field `policy_user_labels` (taken from documentation; if absent, the usage path does nothing and says so in the log); that the budget's Pub/Sub publish needs no IAM grant; Monitoring's notification service agent existing at first apply (README: apply twice if refused); `ALLOW_INTERNAL_ONLY` ingress with an Eventarc trigger; the Hosting REST SITE_DISABLE call (shape from the discovery document) and the Billing unlink body (from the REST reference); the 404 behaviour of a disabled site and Google's billing-off deletion timing (design [verify]). The drill is the check for all of these.

**Dead ends / out of scope:** the backup bucket (section 13.1) is not in H1b's work order; its marker stays in `state.tf` and the README says "Not built". The drift identity (folder Viewer) may not be able to read budgets in `terraform plan`; not examined. The storage-lock step is H7's.

**Merge note:** H2 also appends to `infra-checks` in `ci.yml`; expect a trivial conflict at the end of that job.
