---
name: h-1-h1
description: Work Order H1 of H-1 — the bootstrap Terraform root (folder, projects, state, Workload Identity, deploy accounts, Cloud DNS, GitHub environment), written and tested offline; nothing is applied
complexity: standard
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.
- **You never touch real cloud resources.** No `terraform apply`, `plan` against a real provider,
  `gcloud` command that changes anything, GitHub settings change, DNS change, account or purchase.
  Everything here is written and tested offline. The owner applies it later from the README you
  write.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval
("approved", 2026-12-23) is in its status log on main (rule 00). Check it there before starting;
if it isn't on main, stop and report.

**Read first:**
- [PLAN-H-1.md](PLAN-H-1.md): "Principles", "Where things live", H1, H1b and H2 (which build on
  yours), "What the owner does";
- `docs/hosting_design.md` §5 (addresses), §6, §11.2 (the compromised-pipeline row), §13 in full
  (13.1–13.6), §14 (only to leave room for H1b) and §19's Q5, Q6, Q10 and Q18 rows.

# Where you work

- **Worktree:** `../U8G2GL-h1wo1`, branch `u8g2gl-h1/h1-bootstrap`, from main after PR #126
  merged, no upstream. Your first commit is this work order.
- **Boundary:**
  - new `infra/bootstrap/` (the root, its `README.md`, its `tests/`);
  - new `infra/README.md` (a one-page map of the two layers and who runs each);
  - `.github/workflows/ci.yml`: one new `infra-checks` job only;
  - `.gitignore`: Terraform's local files (`.terraform/`, `*.tfstate*`, `*.tfplan`,
    `.terraform.lock.hcl` is **committed**, not ignored).
  - **Not touched:** `infra/workload/` (H2), the budgets and kill switch (H1b), `services/`,
    `designer/`, `cli/`, the runtime, other workflows. Anything outside the Boundary: **stop and
    report**.
- **Downloads:** Terraform and `tflint` are approved (PLAN-H-1.md, Approvals), from HashiCorp's
  and the tflint project's official releases, **pinned by version and checksum** in the CI job.
  Locally, use them if installed; if not, report it rather than installing anything system-wide.
  Providers are pinned in `.terraform.lock.hcl` (`terraform providers lock` for linux_amd64 and
  darwin_arm64).
- Scratch in your session scratchpad or `tmp/`. Load `u8g2gl-standards` for the README and file
  headers. Run `node scripts/check-home-paths.mjs` before each commit. Verify the branch before
  every commit. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other sessions use many `../U8G2GL-*` worktrees. Never touch them.

# The change

1. **Inputs, not hard-coded values.** Variables for: the organisation ID, the billing account ID,
   the GitHub owner and repository, the two domains, the region (default `europe-west2`, Q10) and
   a project-ID suffix (Q18: IDs are global). No real IDs are committed; the README says where
   the owner keeps theirs (a git-ignored `*.auto.tfvars`, ignored by your `.gitignore` change).
2. **Folder and projects (Q18).** The `u8g2gl` folder under the organisation; `u8g2gl-ops`,
   `u8g2gl-prod`, `u8g2gl-dev` in it, each linked to the billing account, with only the APIs each
   needs enabled. Leave clearly-marked places for H1b's budgets and H2's resources; don't
   implement them.
3. **State (§13.2).** The state bucket in the ops project: versioned, uniform access,
   Google-managed encryption, public access prevented. The root starts with local state; the
   README gives the exact first-run sequence (`init`, `apply`, then add the `gcs` backend and
   `terraform init -migrate-state`). No script renames files.
4. **Workload Identity Federation.** One pool and GitHub provider in the ops project, with an
   attribute condition limited to this repository. Two deploy service accounts, one per workload
   project:
   - **dev** may be impersonated from `refs/heads/main`;
   - **prod** only from `refs/tags/cli-v*` **and** the `production` GitHub environment.
   - Each gets roles **on its own project only**: never the folder, the organisation or the ops
     project (§11.2). List the exact roles in the README with why each is needed; prefer
     predefined roles narrower than Editor, and say plainly if one can't be avoided.
   - A third, **read-only** identity for the drift job (§13.3), Viewer-level on the folder.
5. **Cloud DNS (§5, §13.5).** One public zone per domain in the ops project, with every record
   the design names, as variables where a value comes from elsewhere (Firebase's verification
   and A records arrive with H2, so they are inputs with empty defaults here):
   - the apex and `www` for both domains, `design.` and the `dev.` names;
   - the Workspace alias's MX, SPF, DMARC and verification TXT records (§13.5);
   - DNSSEC on. The README's owner step is pointing the registrar at the zone's name servers.
6. **GitHub (§13.5, Q6).** Through the GitHub provider: the `production` environment with the
   owner as required reviewer and a deployment-branch policy allowing only `cli-v*` tags; a `dev`
   environment with no reviewer, limited to `main`. The provider's token is the owner's, supplied
   at apply time, never stored.
7. **Tests, offline.** `terraform fmt -check`, `terraform validate`, `tflint` (with the Google
   ruleset) and `terraform test` with **mock providers** (`mock_provider`), covering at least:
   - prod's deploy account can't be impersonated from a branch, and dev's can't from a tag;
   - no deploy account holds a role on the folder, organisation or ops project;
   - the state bucket is versioned and not public;
   - every DNS record the design lists exists;
   - changing the suffix changes every project ID.
8. **`infra-checks` CI job:** runs step 7 on any change under `infra/`. No credentials, no
   network beyond downloading the pinned tools and providers.
9. **`infra/bootstrap/README.md`:** what the root creates; every external input from §13.5 with
   the exact owner step (domain registration, the billing account ID, the owner's
   Folder Creator and Project Creator grant with its `gcloud` commands, the GitHub token, the
   Workspace alias, the registrar's name servers); the first-run and later-run commands; and
   what can't be Terraform, stated as a list. Use the owner's name only, never an email or a
   home path.

**Done when:** step 7 passes locally and in CI; a reviewer can trace every §13.1 bootstrap item
and every §13.5 input to a resource or a README step; no real identifier is committed.

**Version:** none. `infra/` ships in neither component.

# Before you commit

Show the owner the README and the role list, and ask whether they're happy with the changes
before committing.

# Completion Report

**Status:** Built and verified offline and committed locally (not pushed) after the owner reviewed it ("Yes, make both fixes and commit", relayed by the coordinator).

**Changes** (branch `u8g2gl-h1/h1-bootstrap`, uncommitted):
- New `infra/bootstrap/`: `versions.tf`, `variables.tf`, `projects.tf`, `state.tf`, `identity.tf`, `dns.tf`, `github.tf`, `outputs.tf`, `backend.tf.example`, `terraform.tfvars.example`, `.tflint.hcl`, `.terraform.lock.hcl` (google 6.50.0, github 6.13.0; linux_amd64 and darwin_arm64), `README.md`, and `tests/` (4 files, 24 mock-provider runs).
- New `infra/README.md`.
- `.github/workflows/ci.yml`: one new `infra-checks` job (Terraform 1.15.3 and tflint 0.66.0, each pinned by version and sha256; skips itself when nothing under `infra/` changed).
- `.gitignore`: Terraform local files and `*.auto.tfvars`; the lock file is committed.

**Verification:** `terraform fmt -check`, `validate`, `tflint` (Google ruleset 0.41.0) and `terraform test` (24 passed) all pass locally on Terraform 1.15.3. A mutation (letting a branch reach prod) is caught by the tests. `check-home-paths` passes. No real identifier is committed.

**Decisions:**
- One pool and provider, as specified. Which run may become which account is decided by one computed attribute, `attribute.channel` (prod: `refs/tags/cli-v*` AND the production environment, read from the OIDC subject; dev: `refs/heads/main`; otherwise none). The drift account is bound to its one workflow file on main.
- Role that could not be narrowed: `roles/resourcemanager.projectIamAdmin`, because the workload root must grant roles to function accounts. It carries an IAM condition (`hasOnly` the roles in `deploy_grantable_roles`), so it cannot grant Owner or Editor. Several others (`firebase.admin`, `storage.admin`, `bigquery.admin`, `datastore.owner`) are broad within their product. H2 should prune.
- The workload projects' APIs are enabled here, because the deploy accounts cannot enable them.
- Drift account: folder `roles/viewer` plus `roles/iam.securityReviewer`, and `objectViewer` on the state bucket; it must plan with `-lock=false`.
- Cloud DNS apex TXT values merge into one record set, so Firebase's TXT can't collide with SPF.

**Not verified / limits:**
- Nothing was applied or planned against real providers. The first-run sequence, the IAM condition syntax, the CEL channel expression and the `tag_pattern` environment policy are validated by the providers' schemas and mocks only. They are not exercised against Google or GitHub.
- The Firebase terms question (§13.5) and the Google OAuth client are left as owner steps, flagged unverified.
- `tflint` and `actionlint` are not installed locally. I ran tflint from a checksum-verified release unpacked in the session scratchpad (nothing installed system-wide). `actionlint` was not run; the workflow was only YAML-parsed.

**Dead ends / out of scope:** none beyond the above. H1b and H2 places are marked by comments only.

**Owner review fixes:**
1. The Workload Identity provider is pinned to the repository's immutable IDs: `attribute_condition` checks `assertion.repository_id` and `assertion.repository_owner_id` (new variables `github_repository_id`, `github_owner_id`, no defaults, numeric-validated) as well as the name; both IDs are mapped into attributes. The README says how the owner finds them.
2. Each deploy account is bound to its own workflow file through `job_workflow_ref`: prod only for `hosting-release.yml` at a `cli-v*` tag in the production environment, dev only for `hosting-dev.yml` at `refs/heads/main`. Paths are variables. Those workflow files do not exist until H5; the README says so.
New mock tests cover: wrong IDs refused, prod from another workflow on a tag refused, dev from another workflow on main refused, dev workflow on a tag matches neither. As before, the CEL is tested as exact text (only Google can evaluate it), not executed.
