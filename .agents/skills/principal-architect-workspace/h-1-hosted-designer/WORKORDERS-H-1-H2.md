---
name: h-1-h2
description: Work Order H2 of H-1 — the workload Terraform root (Firebase, both Hosting sites and domains, the release archive, monitoring), one state per environment, and the generated firebase.json headers; written and tested offline, nothing applied or deployed
complexity: standard
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.
- **You never touch real cloud resources.** No `terraform apply`, no `plan` against a real
  provider, no `firebase deploy`, no `gcloud` or `gh` command that changes anything. The owner
  runs the first `plan` and `apply` against dev from the README you write.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval
("approved", 2026-12-23) is in its status log on main (rule 00). Check it there before starting;
if it isn't on main, stop and report.

**Starts after H1 merges.** Read H1's Completion Report in
[WORKORDERS-H-1-H1.md](WORKORDERS-H-1-H1.md) first: the project IDs, the deploy accounts and the
DNS record inputs it left for you.

**Read first:**
- [PLAN-H-1.md](PLAN-H-1.md): "Principles", "Where things live", H2, H5 (which deploys what you
  build), "What the owner does";
- `docs/hosting_design.md` §5 (addresses and sites), §6, §11.1 (headers, demo policy), §12
  (version paths, the archive), §13.1, §13.6 (environments), §16.1 (monitoring) and §19's Q1, Q6,
  Q9, Q10 and Q12 rows.

# Where you work

- **Worktree:** `../U8G2GL-h1wo2`, branch `u8g2gl-h1/h2-workload`, from main after H1 merged,
  no upstream.
- **Boundary:**
  - new `infra/workload/` (the root, its `README.md`, its `tests/`, one backend configuration
    file per environment);
  - new `scripts/hosting/` for the `firebase.json` generator, with its test;
  - `infra/README.md`: the workload section only;
  - `.github/workflows/ci.yml`: extend `infra-checks` to the workload root and the generator's
    test.
  - **Not touched:** `infra/bootstrap/` (H1b works there beside you; if the workload needs
    something from bootstrap, stop and report), `services/`, `designer/`, `cli/`, deploy
    workflows (H5). Anything outside the Boundary: **stop and report**.
- **Downloads:** Terraform and `tflint` as H1 pinned them. No new npm dependencies for the
  generator: plain Node. `firebase-tools` is not needed in this work order.
- Scratch in your session scratchpad or `tmp/`. Load `u8g2gl-standards`. Run
  `node scripts/check-home-paths.mjs` before each commit. Verify the branch before every commit.
  Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other sessions use many `../U8G2GL-*` worktrees, including H1b in `../U8G2GL-h1wo1b`. Never
  touch them.

# The change

1. **Inputs, not remote state.** The root takes the environment's project ID, region and domain
   names as variables. **Don't read the bootstrap state** (`terraform_remote_state`): that would
   need the deploy account to read the ops project's state bucket, which §11.2 forbids. The
   README says where the values come from (bootstrap outputs, kept as GitHub environment
   variables for CI).
2. **One state per environment.** `backend-dev.hcl` and `backend-prod.hcl` for the `gcs`
   backend, each with its own prefix in the state bucket; no Terraform workspaces. The README
   gives the exact `init` and `plan` commands for each.
3. **Firebase (§5, Q1).** The Firebase project on the workload project, a web app, and two
   Hosting sites, `landing` and `designer`, with custom domains:
   - prod: `u8g2gl.com` and `www.u8g2gl.com` on `landing`, `design.u8g2gl.com` on `designer`;
   - dev: `dev.u8g2gl.com` and `design.dev.u8g2gl.com`;
   - the `.org` redirects are on `landing` too.
   Output the DNS records Firebase asks for (verification and A/AAAA or CNAME), in the shape
   H1's DNS inputs expect, and document the owner's step of copying them into the bootstrap
   variables and re-applying bootstrap. Note in the report any Firebase step Terraform can't do
   (for example accepting terms), so §13.5 can list it.
4. **The release archive (§12, Q12).** A bucket in the workload project for every released
   designer build: versioned, uniform access, not public, objects never deleted by lifecycle
   (old `/vX.Y.Z/` paths must stay servable). Region `europe-west2` (Q10).
5. **Monitoring (§16.1).** Uptime checks on `/` for both sites and on the designer's
   `/__/auth/` handler path; an alert on uptime failure to the owner's notification channel
   (a variable, never committed); a dashboard for traffic and errors. Leave sign-ups and storage
   panels to H6 and H7, with a marked place.
6. **`firebase.json` generator (`scripts/hosting/`).** A script that writes the Hosting
   configuration for both sites, for H5 to deploy:
   - the designer's headers exactly as §11.1 gives them **for the demo**: the CSP with no Google
     endpoints at all (H8 widens it for the beta), HSTS, `nosniff`, the referrer and
     permissions policies, and COOP;
   - permanent caching (`immutable`, a year) for hashed files and `no-cache` for `index.html`
     at each version path;
   - the landing site's own looser policy placeholder (H9a fills it), and the `/designer`
     redirect to the designer domain;
   - a test that checks every header against §11.1 and that the designer's policy names no
     outside origin.
7. **Tests, offline.** `terraform fmt -check`, `validate`, `tflint` and `terraform test` with
   mock providers, covering at least: both sites and every custom domain for each environment;
   the archive is versioned, private and has no deleting lifecycle rule; uptime checks exist for
   both sites; nothing in the root grants a role on the ops project or the folder.

**Done when:** step 7 and the generator's test pass locally and in CI; the README lets the owner
run the first dev `plan` without asking; the DNS hand-over between the two roots is documented
end to end.

**Version:** none. `infra/` and `scripts/hosting/` ship in neither component.

# Before you commit

You can't reach the owner directly. When the checklist is done, write the Completion Report,
then stop and report to the Principal Architect, who shows the owner the README and the
generated headers and tells you whether to commit.

# Completion Report

**Status:** Built and verified offline. **Uncommitted**, awaiting the owner's review through the Principal Architect. Branch `u8g2gl-h1/h2-workload`. Nothing applied, planned against a real provider, deployed or pushed.

**Changes:**
- New `infra/workload/`: `versions.tf` (google and **google-beta** ~> 6.0, empty `gcs` backend), `variables.tf`, `firebase.tf`, `archive.tf`, `monitoring.tf`, `dns_handover.tf`, `outputs.tf`, `backend-dev.hcl`, `backend-prod.hcl`, `dev.tfvars`, `prod.tfvars` (public domain names only), `local.tfvars.example`, `.gitignore`, `.tflint.hcl`, `.terraform.lock.hcl` (google and google-beta 6.50.0; linux_amd64 and darwin_arm64), `README.md`, and `tests/` (5 `.tftest.hcl` files, 15 mock-provider runs, plus `no-grants.test.mjs`).
- New `scripts/hosting/generate-firebase-json.mjs` and its test (8 cases).
- `infra/README.md`: the workload row and a short workload section.
- `.github/workflows/ci.yml`, `infra-checks`: one new step ("Workload root"), plus the change-filter regex now also matches `scripts/hosting/` and `docs/hosting_design.md`.

**Verification (local, Terraform 1.15.3):** `fmt -check`, `validate`, `tflint` 0.66.0 with the Google ruleset 0.41.0, `terraform test` (15 passed), `node --test` on the generator and no-grants tests (12 passed), `init -lockfile=readonly` from a clean directory, `check-home-paths`. A mutation (adding a delete lifecycle rule to the archive) is caught by the tests. `actionlint` not run (not installed); the workflow edit is one `run` step.

**Decisions:**
- **google-beta is required.** The Firebase project, web app, Hosting site and custom domain resources exist only there. It does not affect bootstrap.
- **Site IDs are `<project_id>-landing` and `<project_id>-designer`**, not bare `landing`/`designer`: Hosting site IDs are unique across all of Firebase. `project_id` is validated to at most 22 characters for the 30-character limit. H5 reads them from the `hosting_site_ids` output.
- **`wait_dns_verification = false`**, because the records are published by another root and waiting would deadlock the first apply.
- **DNS hand-over:** one output, `bootstrap_dns_inputs`, shaped as bootstrap's `hosting_a_records` (dev keys `dev_landing`/`dev_designer`, prod `landing`/`designer`) and `additional_records` (TXT quoted, CNAME dot-terminated, zone and relative name worked out). Records Firebase marks `REMOVE` are dropped; those marked `NONE` are kept, so a re-apply of bootstrap never deletes a verified record. An A record at a `www` name is left out on purpose: bootstrap publishes `www` as a CNAME to the apex, and a name cannot hold both.
- **Sign-in handler alert is off by default** (`alert_on_auth_handler = false`). The check always runs, but I could not confirm `/__/auth/handler` answers on a project with no Identity Platform configured, so its alert condition waits for H6. `alerts_enabled` defaults true; the README's first apply passes `false` until DNS and the first deploy exist.
- The uptime check path is `/__/auth/handler`, not `/__/auth/`.
- No `prevent_destroy` on the archive (it breaks `terraform test` teardown); `force_destroy = false` refuses to delete a non-empty bucket instead.
- Cache rules by path, none overlapping: `**/assets/**` immutable; `/`, `**/`, `**/*.html` and `**/framework-wasm/**` `no-cache`. The landing site's CSP is a marked placeholder.
- Designer CSP for the demo is 11.1's with every `https://` source removed, so `frame-src` stays `'self'`. The test parses 11.1 itself, so any later change to the doc fails it until the generator follows.

**Deploy-role list for this root** (so bootstrap's `deploy_roles` can be narrowed; this root grants no role, so `deploy_grantable_roles` needs no change):
`roles/firebase.admin`, `roles/storage.admin`, `roles/monitoring.editor`, `roles/browser`; possibly `roles/monitoring.dashboardEditor` and `roles/serviceusage.serviceUsageConsumer` if the first two lack them. Not needed here: `bigquery.admin`, `datastore.owner`, `identityplatform.admin`, run, functions, Pub/Sub, Secret Manager. Whether a narrower Firebase set (`firebasehosting.admin` plus the management role) suffices is unverified.

**Not verified (only Google can tell):**
- Provider schemas and mocks only: nothing exercised against Google. The shape of `required_dns_updates` is taken from the schema; the handover test uses overridden values.
- Hosting header `source` globs for `/` and `**/` (trailing-slash paths) and non-overlap behaviour.
- The Hosting metric `firebasehosting.googleapis.com/network/total_sent_bytes_count` and its `domain` label in the dashboard.
- That a `www` redirect domain verifies through the bootstrap's CNAME alone.
- That `google_firebase_project` covers the Firebase terms (13.5 still lists it as an owner step).
- The alert condition (a documented multi-region pattern) not exercised.

**Out of scope / for others:** no change to `infra/bootstrap/` was needed. The `infra-checks` filter line and the end of the job are where H1b's edits may collide; both are small. `actionlint` and the `check-source-headers` scope (runtime only) do not cover the new files.
