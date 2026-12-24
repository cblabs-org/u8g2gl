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
