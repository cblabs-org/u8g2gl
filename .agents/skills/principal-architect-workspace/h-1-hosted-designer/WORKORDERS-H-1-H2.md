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

Append the template's Completion Report here when done: status, changes, decisions, anything
Terraform couldn't do, dead ends, out-of-scope findings, blockers.
