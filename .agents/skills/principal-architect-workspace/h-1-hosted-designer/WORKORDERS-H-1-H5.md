---
name: h-1-h5
description: Work Order H5 of H-1 — the deploy workflows (dev on every merge, prod from a cli-v tag after the owner's approval), the tested site assembly, the daily drift check, the runbook, and the narrowed deploy-account roles; nothing is deployed by an agent
complexity: standard
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.
- **You never deploy or touch real cloud resources.** No `firebase deploy`, no `terraform apply`
  or real `plan`, no workflow run, no tag. The workflows you write run only after they merge,
  and prod only after the owner approves each run.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval
("approved", 2026-12-23, including the deploy workflows) is in its status log on main (rule 00).
Check it there before starting; if it isn't on main, stop and report.

**Read first:**
- [PLAN-H-1.md](PLAN-H-1.md): "Principles", H5, "What the owner does";
- the Completion Reports of H1, H1b, H2 and H3 beside this file: the trust rules (which
  workflow file, ref and environment each deploy account accepts), the outputs, the role list
  and its broad entries, the kill switch's "site disabled" release, the static build;
- `docs/hosting_design.md` §5, §11.2 (the compromised-pipeline row), §12 (releases and version
  paths), §13.3 (drift), §16.3 (runbook) and §19's Q6, Q9 and Q12 rows;
- `.agents/rules/03-versioning.md`, `scripts/release-version.mjs`, `.github/workflows/release-tag.yml`,
  `scripts/check-package.mjs`, `infra/bootstrap/identity.tf`, `infra/workload/outputs.tf`,
  `scripts/hosting/generate-firebase-json.mjs`.

# Where you work

- **Worktree:** `../U8G2GL-h1wo5`, branch `u8g2gl-h1/h5-releases`, from main, no upstream.
- **Boundary:**
  - new `.github/workflows/hosting-dev.yml`, `hosting-release.yml`, `infra-drift.yml` (these
    exact names: H1's trust rules accept only them);
  - new scripts and tests under `scripts/hosting/`; `generate-firebase-json.mjs` only to wire it
    in, not to change its policy;
  - new `docs/hosting/runbook.md`;
  - `infra/bootstrap/`: **only** the deploy accounts' role list and its tests (step 6);
  - `.github/workflows/ci.yml`: one `actionlint` step in `infra-checks`, nothing else.
  - **Not touched:** `release-tag.yml` (read it, call it or mirror its checks), `designer/`,
    `landing/` (H9a is writing it; deploy whatever is there, and an empty placeholder page if
    nothing is), `services/`, `infra/workload/`. Anything else: **stop and report**.
- **Downloads (approved):** `actionlint` and `firebase-tools`, pinned by version and checksum or
  lockfile. Third-party actions (for example `google-github-actions/auth`) are **pinned by full
  commit SHA** with the version in a comment, as `ci.yml` does.
- Load `u8g2gl-standards`. Run `node scripts/check-home-paths.mjs` before each commit. Verify the
  branch before every commit. Commits end `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Testing, per the owner's rule (2026-12-24):** your own tests and `actionlint` locally; leave
  the full suites to CI. If main moves, merge it in (never rebase).
- H4 works in `../U8G2GL-h1wo4` (`designer/`) and H9a in `../U8G2GL-h1wo9a` (`landing/`). Never
  touch them.

# The change

1. **Site assembly (`scripts/hosting/assemble-designer-site.mjs`).** Given the release archive's
   list of designer builds (one per `cli-v*` tag, by full version) and the one being released,
   produce the tree Hosting serves, per Q9 and Q12:
   - `/vX.Y.Z/` (and `/vX.Y.Z-beta.N/` etc.) for every archived build;
   - `/vX.Y/` → the newest **stable** PATCH of that MINOR, or the newest pre-release if it has
     no stable yet;
   - `/` → the newest stable; **until a stable exists, the newest beta**, with the beta banner
     turned on;
   - `/beta/` → the newest beta or rc above the newest stable, else the stable;
   - `dev` tags are never deployed (rule 03).
   Use the version module's ordering (`cli/src/core/version/semver.ts`) through the built CLI or
   a thin import, not a second implementation. **Test it** with fixture tag lists in, trees out,
   covering every rule above, including "no stable yet", a beta newer than the stable, an rc,
   and a MINOR with only pre-releases.
2. **`hosting-dev.yml`.** On every push to `main`: build the static designer from source and the
   landing page, generate `firebase.json`, authenticate with Workload Identity as the **dev**
   deploy account (environment `dev`), deploy both dev sites, then smoke-test `/` on each and
   one version path. Concurrency: one dev deploy at a time, newer cancels older.
3. **`hosting-release.yml`.** On a `cli-v*` tag (never `dev`):
   - run `release-version.mjs check` and the package check, as `release-tag.yml` does;
   - pack the CLI and take the designer and Wasm **from the packed artefact**, so the hosted
     designer is byte for byte what npm users get (§12);
   - upload that build to the release archive under its full version;
   - assemble (step 1), deploy to **dev** first, smoke-test;
   - a `production` job (environment `production`, which needs the owner's approval) deploys the
     same assembled tree to prod and smoke-tests it.
   - Never deploy over a `SITE_DISABLE` release the kill switch published: check the live
     release first, and fail with a clear message pointing at the runbook.
4. **`infra-drift.yml`.** Daily and on demand: as the read-only drift identity, `terraform plan
   -detailed-exitcode -lock=false` on bootstrap and on each workload environment; fail on drift
   and print the plan. It never applies.
5. **Runbook (`docs/hosting/runbook.md`).** Roll back a release (redeploy the previous assembled
   tree from the archive); restore after each kill-switch step (link the drill); what a failed
   deploy leaves behind; rotating the GitHub OAuth secret (a stub until H6); the first dev deploy,
   step by step, for the owner to run once the bootstrap and workload are applied.
6. **Narrow the deploy accounts' roles.** H1 granted broad per-product admin roles until the real
   resource list existed. Now the workflows deploy only Hosting releases and upload to the
   archive bucket, and the owner applies the workload root by hand. Reduce each deploy account to
   what the workflows need, plus the roles H2 listed for the workload root **only if** CI applies
   it (it doesn't yet, so leave those to the owner's own credentials and say so). Keep the
   `deploy_grantable_roles` condition. Update the tests and the README's role table, with why
   each role stays. Roles later work orders will need (BigQuery, Firestore, Identity Platform,
   functions) are added by those work orders, not kept "just in case".
7. **CI.** Add `actionlint` (pinned) to `infra-checks`, run over every workflow file.

**Done when:** the assembly tests pass; `actionlint` passes on all workflows; the bootstrap
Terraform tests pass with the narrowed roles; the runbook lets the owner do the first dev deploy
without asking.

**Version:** none. Workflows, `scripts/hosting/`, `docs/hosting/` and `infra/` ship in neither
component.

# Before you commit

You can't reach the owner directly. When the checklist is done, write the Completion Report,
then stop and report to the Principal Architect: the assembly rules with their tests, the
workflows' triggers and permissions, the narrowed role list (before and after), and test
results. The PA shows the owner and tells you whether to commit.

# Completion Report

Append the template's Completion Report here when done: status, changes, decisions, anything
that can't be checked until a real run, dead ends, out-of-scope findings, blockers.

## Status

**Built, verified offline, approved by the owner ("Yes, go ahead", relayed by the Principal
Architect) and committed, not pushed.** Branch `u8g2gl-h1/h5-releases` (main had not moved when
last fetched). The sections below describe the first build; "After the owner's answer" at the
end supersedes them where they differ.
Nothing was deployed, run, tagged, pushed or planned against a real provider.

## Where the work order could not be followed

1. **A release cannot be deployed to dev first** (step 3; design §12 step 5). H1's trust rules
   give the dev account only to `hosting-dev.yml` at `main`, and the GitHub `dev` environment
   accepts only `main`. Changing them is outside this boundary. Instead a `rehearsal` job serves
   the new build in the Firebase Hosting emulator with the real headers and smoke-tests it, before
   the approval. A real dev stage needs a change to `identity.tf`'s channel and to `github.tf`.
2. **The designer's JavaScript cannot come from the packed artefact** (step 3; §12 step 2). The
   package holds the served build; H3 compiles the static build separately. The framework Wasm and
   its loader are taken from the installed package and compared byte for byte; the JavaScript is
   built from the same tagged commit.
3. **"The previous assembled tree from the archive"** (step 5): the archive holds builds, not
   trees. The tree is recomputed from them; the runbook rolls back by Firebase's release history,
   or by removing a build's marker and reassembling.

## Changes

- `scripts/hosting/`: `assemble-designer-site.mjs`, `release-archive.mjs`,
  `check-live-release.mjs`, `smoke-test.mjs`, two test files, `deploy-tools/` (firebase-tools
  16.0.1 with its lockfile). `generate-firebase-json.mjs` is unchanged.
- `.github/workflows/`: `hosting-dev.yml`, `hosting-release.yml`, `infra-drift.yml`; one
  `actionlint` 1.7.12 step in `ci.yml`'s `infra-checks`.
- `infra/bootstrap/`: `identity.tf`, `tests/identity.tftest.hcl`, `README.md` (role table).
- `docs/hosting/runbook.md`.

## Decisions

- **Deploy roles.** Both accounts: `firebasehosting.admin`. Prod also: `storage.objectCreator` and
  `storage.objectViewer`, limited to the archive bucket, so it cannot delete or replace a build.
  The conditioned `projectIamAdmin` stays because the work order says to keep the condition, **but
  no workflow uses it** and its grantable list includes `storage.objectAdmin`, with which the prod
  account could give itself delete rights. Removing it is recommended.
- The archive is used through the Storage JSON API: `ifGenerationMatch=0` on every upload, a
  marker with SHA-256 per file written last.
- The beta banner is added by the assembly to the page at `/` only; no designer change.
- Pre-stable, `/` serves the newest beta (the newest rc only if there is no beta), and `/beta/`
  the newest beta or rc. So with an rc and no stable, the two differ.
- Dev runs are also `workflow_dispatch`, with a `restore` input; both workflows otherwise refuse
  to deploy over `SITE_DISABLE`.
- Dev and drift do nothing until `HOSTING_DEV_ENABLED` / `HOSTING_DRIFT_ENABLED` are `true`, so
  merges do not fail before the owner has applied anything.
- The prod landing site deploys with a release: no trust rule lets a `main` run reach prod.

## Verification (local)

- `node --test scripts/hosting/*.test.mjs infra/workload/tests/no-grants.test.mjs`: 27 passed.
- `actionlint` 1.7.12 (checksum-verified): clean on all workflows, shellcheck and pyflakes off.
- `terraform fmt`, `validate`, `test` (39 passed), `tflint` 0.66.0: clean.
- A real static build with the framework Wasm, assembled, served by the Hosting emulator with the
  generated `firebase.json`: the smoke test passed; `/beta` and `/v0.47` redirect to the slash
  form; the banner fits without scrolling. **The canvas was blank** (H3's `'unsafe-eval'` finding).
- `check-home-paths` passes. The full suites were left to CI.

## Only a real run can show

- That `firebasehosting.admin` alone is enough for `firebase deploy` with Workload Identity.
- The IAM condition on the archive roles, and the Storage and Hosting REST calls (faked here).
- The environment variables, the approval, and `gcloud auth print-access-token` after the auth
  action.
- The emulator's ports (5000 and 5005) on a GitHub runner; locally 5000 was taken.
- Whether the drift identity can plan both roots even with the two extra grants, and whether
  `github.token` can read the environments.
- Hosting's limits and deploy time as the archive grows: one build is about 1,650 files and 21 MB,
  and the site holds a copy per path.

## Out-of-scope findings

1. The drift identity lacks `billing.viewer` and `serviceusage.serviceUsageConsumer`; the runbook
   has the owner grant them. They belong in bootstrap.
2. The new script tests run in the hosting workflows, not in pull-request CI (the boundary allowed
   one `ci.yml` step). Widening `infra-checks`' `node --test` line would fix it.
3. Stale text outside the boundary: `infra/README.md` and design §13.1 say CI applies the workload
   root; `infra/workload/README.md` says bootstrap sets the GitHub variables;
   `kill-switch-drill.md` says a deploy workflow restores a site (dev now needs `restore`, and a
   release refuses).
4. H9a: `landing/` is copied as it is (without tests, README and package files) and the same copy
   goes to dev and prod, so a per-environment domain setting cannot differ by build.
5. `npm audit` reports 7 moderate findings in firebase-tools' dependencies.

## After the owner's answer

**Decisions:** (1) the rehearsal replaces a dev stage and the trust rules stay; the Principal
Architect records it in design §12. (2) The JavaScript built from the tagged commit, with the
Wasm from the packed artefact, is accepted. (3) The conditioned `projectIamAdmin` grant is
removed from both accounts, with `deploy_grantable_roles`.

**Deploy roles now:** `firebasehosting.admin` (dev and prod); `storage.objectCreator` and
`storage.objectViewer` on the archive bucket (prod). No account can grant roles. Decision 3
replaces the work order's "keep the `deploy_grantable_roles` condition".

**Extended boundary, done:**
- Drift account: `serviceusage.serviceUsageConsumer` on the folder and `billing.viewer` on the
  billing account (`google_billing_account_iam_member`; budgets belong to the account, so a
  folder or project grant cannot reach them). The runbook's manual grants are gone. The owner
  now needs Billing Account Administrator to apply bootstrap (README step 4).
- `infra-checks` runs `scripts/hosting/*.test.mjs`, with `setup-node` moved before that step
  (the tests import TypeScript).
- Stale text fixed in `infra/README.md`, `infra/workload/README.md`, the drill, the bootstrap
  README and a comment in `cost_control.tf`.

This resolves out-of-scope findings 1, 2 and 3, except design §13.1.

**Verification:** `terraform fmt`, `validate`, `test` (40 passed) and `tflint` clean; script and
no-grants tests 27 passed; `actionlint` clean; `check-home-paths` passes. The workload root and
kill-switch code were not changed, and their suites were left to CI.

**Also unverified until a real apply:** that `billing.viewer` lets a plan read the account's own
IAM binding.

