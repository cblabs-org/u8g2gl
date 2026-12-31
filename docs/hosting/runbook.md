# Hosted designer: runbook

What the owner does to deploy, roll back and restore the hosted designer
(`docs/hosting_design.md` §12, §14, §16.3). Bootstrap, dev and prod workloads, the dev kill-switch
drill, usage events, drift checks, and the first production release (`cli-v0.47.24-beta.1`) were
run and verified against Google Cloud and GitHub on 2026-12-25–2026-12-28. If a command does not
behave as written, stop and tell the Principal Architect.

## Quick reference: which procedure do I follow?

| Task | What to run | Terraform / secrets needed? |
|---|---|---|
| **Normal runtime, CLI, or website release** | From the **repository root**, follow [RELEASING.md](../RELEASING.md): tag `runtime-v*` first (`runtime-release.yml` creates a draft GitHub Release with the Arduino ZIP), then `cli-v*` (approve `production` in `hosting-release.yml` and `npm-release.yml`, then approve the staged release with your passkey on npmjs.com) | No — neither Terraform nor drift secrets change |
| **Usage events or `CAMPAIGN_TAGS` change** | Merge the `services/events/` PR, rebuild and push the container image as `u8g2gl-admin` (`infra/workload/README.md`, "Usage events"), update `events_image_digest` in committed `infra/workload/{dev,prod}.tfvars`, apply `infra/workload` (`TF_DATA_DIR=.terraform-<env>`), merge the `.tfvars` PR, and confirm `infra-drift.yml` is green | Yes — `infra/workload` only (committed `.tfvars`) |
| **Workload Terraform change (`dev` or `prod`)** | Use `TF_DATA_DIR=.terraform-<env>` with `terraform init -backend-config=backend-<env>.hcl -backend-config=bucket=u8g2gl-ops-tfstate -lockfile=readonly` and apply as keyless `u8g2gl-admin` (1h token max; scoped to `u8g2gl-dev`/`u8g2gl-prod` and `workload/*` state) | Yes — `infra/workload` only |
| **Bootstrap Terraform or `owner.auto.tfvars` change** | Apply `infra/bootstrap` as owner identity with `GOOGLE_BILLING_PROJECT=u8g2gl-ops USER_PROJECT_OVERRIDE=true` and write-scoped `GITHUB_TOKEN` (required on **every** bootstrap `plan`/`apply`, because `github.tf` manages environments and `protect-main`). Re-sync `gh secret set BOOTSTRAP_TFVARS < infra/bootstrap/owner.auto.tfvars` whenever `owner.auto.tfvars` changes | Yes — re-sync secrets so `infra-drift.yml` stays green |
| **Enable accounts, rotate OAuth secrets, or toggle `allow_signups`** | See [Accounts and OAuth secrets](#accounts-and-oauth-secrets) | Yes — Secret Manager + `infra/workload` (`dev.tfvars` / `prod.tfvars`) |
| **Rollback or kill-switch recovery** | Jump to [Roll back a release](#roll-back-a-release) or [After the kill switch](#after-the-kill-switch) | Only if re-linking billing |

### Verified setup notes

- **Identity split:** Owner identity is reserved for `infra/bootstrap` (org, billing, folder,
  GitHub environments, and the `protect-main` branch ruleset). Day-to-day `infra/workload`,
  Cloud Build, BigQuery, and kill-switch drill commands run via the keyless `u8g2gl-admin` service
  account (1h max token lifetime, registered in Key Manager), scoped only to `u8g2gl-dev`,
  `u8g2gl-prod`, and `workload/*` state.
- **External DNS:** Authoritative DNS for `u8g2gl.com` and `u8g2gl.org` remains on Squarespace
  to preserve live email/MX/SPF/DKIM records. Firebase Hosting custom domains use direct A, TXT,
  and CNAME records; the Cloud DNS zones in `u8g2gl-ops` are unused, and
  `BOOTSTRAP_DNS_TFVARS_JSON` is intentionally unset.
- **Branch protection & automated releases:** `main` is protected by the `protect-main` ruleset
  (ID `30656171`, managed in `infra/bootstrap/github.tf`): pull requests required with merge
  commits only, no deletion or force-push, no second reviewer required, and the `ci-gate` status
  check from GitHub Actions required (docs-only PRs pass cleanly when heavy jobs are skipped).
  `allow_update_branch` is enabled. Automated draft GitHub Releases (`runtime-release.yml`) and
  OIDC staged npm publishing (`npm-release.yml`, `NPM_RELEASE_ENABLED=true`) are live.
- **Verified milestones:** First prod release `runtime-v0.29.10-beta.1` / `cli-v0.47.24-beta.1`
  (`hosting-release.yml` run `52163894277`), second beta `cli-v0.47.30-beta.1`, third beta
  `cli-v0.47.36-beta.1` (with npm `latest` updated, `0.47.30-beta.1` deprecated, and live
  `terms.html` / `llms.txt`), GitHub Private Vulnerability Reporting enabled, dev kill-switch
  drill Steps 1–8 passed (re-verified on 2026-12-28 with `lock-firestore` from PR #221), and
  B2 accounts & Firestore live on both `dev` (`allow_signups = false`, existing accounts kept
  working) and `prod` (`allow_signups = true`, `hosting-release.yml` passing `--accounts true`).

## What deploys what

| Workflow | When | As | Deploys |
|---|---|---|---|
| `release-tag.yml` | any `runtime-v*` or `cli-v*` tag (including `dev`) | read-only (`GITHUB_TOKEN`) | nothing: runs tag checks and, for `cli-v*`, `check-package.mjs` |
| `hosting-dev.yml` | every push to `main`, or by hand | dev deploy account | both dev sites, built from `main` or, by hand, a patch branch |
| `hosting-release.yml` | a `cli-v*` tag (not `dev`) | prod deploy account, **after you approve** | both prod sites; the designer assembled from the release archive |
| `runtime-release.yml` | a `runtime-v*` tag (not `dev`) | `GITHUB_TOKEN` (no extra secrets) | a **draft** GitHub Release carrying the Arduino library ZIP and notes |
| `npm-release.yml` | a `cli-v*` tag (not `dev`) | npm Trusted Publishing (OIDC), **after you approve** (when `NPM_RELEASE_ENABLED=true`) | stages the packed `u8g2gl` tarball via `npm stage publish --provenance` for final passkey approval on npmjs.com |
| `infra-drift.yml` | daily, or by hand | read-only drift identity | nothing: it runs `terraform plan` |

You apply both Terraform roots yourself. No workflow applies anything.

## GitHub variables, secrets, and environments

Complete inventory of what GitHub Actions expects. Set values with `gh variable set` or
`gh secret set`.

### Environments

| Environment | Protection | Allowed refs |
|---|---|---|
| `dev` | No reviewer | Branch `main` |
| `production` | Owner required reviewer | Tag pattern `cli-v*` |

Both environments are managed by `infra/bootstrap/github.tf`, alongside the `protect-main`
branch ruleset.

### Repository variables

| Variable | Purpose | Live value |
|---|---|---|
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | WIF provider resource name (`terraform output -raw workload_identity_provider`) | Set |
| `GCP_OPS_PROJECT_ID` | Ops project ID for drift checks (`u8g2gl-ops`) | `u8g2gl-ops` |
| `GCP_DEV_PROJECT_ID` | Dev project ID for drift checks (`u8g2gl-dev`) | `u8g2gl-dev` |
| `GCP_PROD_PROJECT_ID` | Prod project ID for drift checks (`u8g2gl-prod`) | `u8g2gl-prod` |
| `GCP_DRIFT_SERVICE_ACCOUNT` | Read-only drift SA email (`gha-drift@u8g2gl-ops.iam.gserviceaccount.com`) | Set |
| `GCP_STATE_BUCKET` | Remote Terraform state bucket (`u8g2gl-ops-tfstate`) | `u8g2gl-ops-tfstate` |
| `HOSTING_DEV_ENABLED` | Enables `hosting-dev.yml` deploys on `main` | `true` |
| `HOSTING_DRIFT_ENABLED` | Enables daily/manual `infra-drift.yml` runs | `true` |
| `NPM_RELEASE_ENABLED` | Enables `npm-release.yml`'s `publish` job (OIDC `npm stage publish`) | `true` |

### Environment variables (`dev` and `production`)

| Variable | Purpose | Live value |
|---|---|---|
| `GCP_PROJECT_ID` | Target workload project ID | `u8g2gl-dev` / `u8g2gl-prod` |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | Deploy SA email (`gha-deploy@<project>.iam.gserviceaccount.com`) | Set |
| `HOSTING_EVENTS_REWRITE` | Adds the `/api/events` rewrite to `firebase.json` | `true` / `true` |

### Repository secrets

| Secret | Purpose | Notes |
|---|---|---|
| `BOOTSTRAP_TFVARS` | Contents of `infra/bootstrap/owner.auto.tfvars` | Re-sync whenever `owner.auto.tfvars` changes |
| `ALERT_EMAIL` | Workload `alert_email` for `infra-drift.yml` | Re-sync if changed |
| `DRIFT_GITHUB_TOKEN` | Fine-grained PAT with **Administration: Read** on this repo | Required so `infra-drift.yml` can read environments and `protect-main` |
| `BOOTSTRAP_DNS_TFVARS_JSON` | Contents of `infra/bootstrap/hosting-dns.auto.tfvars.json` | **Cloud DNS path only** — intentionally unset under external DNS (Squarespace) |

Two limits to know:

- **A release is not deployed to dev first.** The dev account trusts only `hosting-dev.yml` on
  `main`. The release run serves the new build in the Firebase Hosting emulator and smoke-tests
  it instead, before it asks for your approval.
- **The prod landing page deploys with a release**, from the tagged commit. A merge to `main`
  updates only the dev one.

## Lend the dev sites to a patch

For an urgent fix to a released version while `main` already holds the next phase
([release strategy](../release_strategy.md#an-urgent-fix-to-a-released-version)). The run always
starts from `main`; `ref` says what it builds, a `patch/X.Y` branch or a `cli-v*` tag:

```bash
gh workflow run hosting-dev.yml --ref main -f ref=patch/1.1
```

Hold merges into `main` meanwhile: each one deploys `main` over the patch. To give the dev sites
back, run it without `ref`:

```bash
gh workflow run hosting-dev.yml --ref main
```

## The first dev deploy

Before you start:

1. The bootstrap is applied (`infra/bootstrap/README.md`). If it was applied before the deploy
   roles were narrowed, apply it again.
2. The dev workload is applied (`infra/workload/README.md`, "The first dev plan and apply").
   DNS does not have to be ready: the smoke test uses the `web.app` addresses.
3. `gh` is signed in as you, in a clone of the repository.

Then:

```bash
cd infra/bootstrap
PROVIDER=$(terraform output -raw workload_identity_provider)
DEV_SA=$(terraform output -json deploy_service_accounts | jq -r .dev)
DEV=$(terraform output -json project_ids | jq -r .dev)
cd ../..

gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER --body "$PROVIDER"
gh variable set GCP_DEPLOY_SERVICE_ACCOUNT --env dev --body "$DEV_SA"
gh variable set GCP_PROJECT_ID --env dev --body "$DEV"
gh variable set HOSTING_DEV_ENABLED --body true     # until this, the workflow does nothing

gh workflow run hosting-dev.yml --ref main
gh run watch
```

The run is good when its smoke test passes. Then look yourself:

- `https://<dev project>-landing.web.app` (and `https://dev.u8g2gl.com`) shows the landing page;
- `https://<dev project>-designer.web.app` (and `https://design.dev.u8g2gl.com`) and `.../v<version>/` show the designer.

The first real dev deploy succeeded on 2026-12-25 (run `51851930117`) with
`roles/firebasehosting.admin` and `roles/run.viewer` (no HTTP 403s). External-DNS verification
worked for `dev.u8g2gl.com` and `design.dev.u8g2gl.com` while keeping Squarespace DNS
authoritative for email/DKIM.

## The first release

Set the production variables once:

```bash
cd infra/bootstrap
PROD_SA=$(terraform output -json deploy_service_accounts | jq -r .prod)
PROD=$(terraform output -json project_ids | jq -r .prod)
cd ../..
gh variable set GCP_DEPLOY_SERVICE_ACCOUNT --env production --body "$PROD_SA"
gh variable set GCP_PROJECT_ID --env production --body "$PROD"
gh variable set NPM_RELEASE_ENABLED --body true     # once npm Trusted Publishing is linked
```

The prod workload must be applied, and the kill-switch drill run on dev. Creating the tag is
yours (`docs/RELEASING.md`). Pushing a non-`dev` `cli-v*` tag starts **both**
`hosting-release.yml` and `npm-release.yml`, and both pause at the `production` environment
for your approval:

- In `hosting-release.yml`, review the `build` and `rehearsal` jobs before approving.
- In `npm-release.yml`, approve to run `npm stage publish --provenance`, then complete passkey
  approval under **Staged Packages** on npmjs.com (`docs/RELEASING.md`).

Push release tags one at a time, and let each run finish. GitHub keeps only one production job
waiting; a third cancels the second. A cancelled build is not in the archive: run it again.

Re-running an **older** tag's release is safe for the designer (the site is assembled by version
order, not by which run came last), but it deploys that tag's landing page.

## What a failed deploy leaves behind

| Failed at | Left behind | What to do |
|---|---|---|
| `build` or `rehearsal` | Nothing | Fix on `main`, release the next PATCH or pre-release |
| The kill-switch check | Nothing | [After the kill switch](#after-the-kill-switch) |
| Archiving | Some files under `builds/<version>/`, no marker: never served | Re-run the job |
| `firebase deploy` | The build in the archive; the sites as they were, or one of the two updated | Re-run the job |
| The smoke test | The new release is **live** | Re-run if it was a slow edge; otherwise roll back |

### A half-archived build

`... is already in the archive with other content` means an earlier upload stopped halfway and
this run's build differs from it. The version has no `complete/` marker, so nothing serves it.
As the project's owner, remove the partial files and re-run:

```bash
gcloud storage rm "gs://<prod project>-release-archive/builds/<version>.tar.gz"
```

Never do this for a version that has a marker.

## Roll back a release

**Fastest:** Firebase console, the prod project, Hosting, the site, release history, **Rollback**
on the previous release. It is instant and needs no build. The next release deploys over it.

**To withdraw a bad build for good**, remove its marker and redeploy the rest from the archive,
with your own credentials, from a clone of the repository (Node 22.18 or later):

```bash
PROD=<prod project>; BUCKET="$PROD-release-archive"; GOOD=<the version to treat as current>
gcloud storage rm "gs://$BUCKET/complete/<bad version>"       # /v<bad version>/ goes too

rm -rf build/archive build/hosting
ACCESS_TOKEN=$(gcloud auth print-access-token) \
  node scripts/hosting/release-archive.mjs fetch --bucket "$BUCKET" --out build/archive
DOCUMENTS_REF=$(node scripts/hosting/document-links.mjs ref --builds build/archive)
node scripts/hosting/assemble-designer-site.mjs --builds build/archive --current "$GOOD" \
  --out build/hosting/designer --landing landing --landing-out build/hosting/landing \
  --documents-ref "$DOCUMENTS_REF"
node scripts/hosting/generate-firebase-json.mjs \
  --landing-site "$PROD-landing" --designer-site "$PROD-designer" \
  --designer-origin https://design.u8g2gl.com --documents-ref "$DOCUMENTS_REF" \
  --landing-public landing --designer-public designer --out build/hosting/firebase.json \
  --events-rewrite "$(gh variable get HOSTING_EVENTS_REWRITE --env production 2>/dev/null || echo false)"
(cd scripts/hosting/deploy-tools && npm ci --ignore-scripts)
scripts/hosting/deploy-tools/node_modules/.bin/firebase deploy --only hosting \
  --project "$PROD" --config build/hosting/firebase.json
```

The bucket is versioned, so a removed marker can be recovered. Check out the commit whose
landing page you want first.

## After the kill switch

The steps, how to see which fired, and what to check are in
`infra/bootstrap/README.md`, "After a step fires". The rehearsal is
[the drill](kill-switch-drill.md). **Find the cause first:** a site restored while the traffic is
still arriving is disabled again.

| Step | What happened | Restore |
|---|---|---|
| 1 | An email only | Nothing to restore |
| 2 | The designer site is disabled (`disable-site`) **and** Firestore rules are replaced with deny-all (`lock-firestore`, no client access; no data changed) | **Site:** Dev: `gh workflow run hosting-dev.yml --ref main -f restore=true`. Prod: publish the previous release again, as in the drill, "Restore the site". **Firestore rules:** re-apply `infra/workload` (`TF_DATA_DIR=.terraform-<env>`) as in the drill, "Restore Firestore rules" (replaces `cloud.firestore`, ~1–3s fail-closed), then confirm `terraform plan -detailed-exitcode` exits `0` |
| 3 | The project's billing is unlinked (`unlink-billing`, after step 2) | `gcloud billing projects link <project> --billing-account <account>`, then step 2's site and Firestore-rules restores, then `terraform plan` in `infra/bootstrap` and `infra/workload` (no changes) |
| Firestore lock | Live and drilled on `dev` (PR #221); skipped safely (404) when no `cloud.firestore` release exists (e.g. `prod` before accounts are enabled) | Saved-project storage lock remains deferred (H7) |

The deploy workflows **refuse** to deploy over a disabled site: a push to dev and a release both
stop. So restore prod first, then re-run a release that stopped.

## Turn on usage events

The hosted demo already sends its events; until this is done they get a 404, which it ignores. Do
dev first, then prod. **The order matters:** step 1 must come first, or a flood of events could
disable the designer.

1. **Apply the bootstrap** (`infra/bootstrap`). It takes the service out of the alert that disables
   the designer, adds one that only emails, and lets the deploy accounts look the service up.
2. **Apply the workload** (`infra/workload`) to create Artifact Registry, BigQuery, IAM, and the
   log exclusion. Then build and push the `events` container image (`infra/workload/README.md`,
   "Usage events"), set `events_image_digest` to the pushed digest in the **committed** `dev.tfvars`
   or `prod.tfvars`, apply again, and merge that change: from the git-ignored file, the drift check
   would not see it. If the apply fails on `events_public`, see "If the public grant is refused" in `infra/workload/README.md`.
3. **Set the spend cap** in the console: `infra/workload/README.md`, "Owner step: the spend cap".
4. **Test the service directly.** The first must answer 204, the second 400:

   ```bash
   URL=$(terraform -chdir=infra/workload output -raw events_url)
   BODY='{"event":"first_edit","version":"0.0.0","browser":"other","screen":"large"}'
   curl -si "$URL" -H 'Content-Type: application/json' -d "$BODY" | head -1
   curl -si "$URL" -H 'Content-Type: application/json' -d '{"event":"made_up"}' | head -1
   ```

   A 403 means the public grant is missing. A 204 with no row in `usage.events` a minute later
   means it could not write: its log gives the reason.
5. **Turn the route on, and deploy:**

   ```bash
   gh variable set HOSTING_EVENTS_REWRITE --env dev --body true      # prod: --env production
   gh workflow run hosting-dev.yml --ref main                        # prod: the next release
   ```

   With `true` set and no service, the deploy is refused and the sites stay as they were. To
   turn the route off, set it to `false` and deploy.
6. **Use the demo once** at `https://design.dev.u8g2gl.com` (the `web.app` address sends nothing),
   then run the queries in `infra/workload/README.md`, "Check it on dev".
7. **Look for your own IP address.** Google's console is the only place this can be checked:
   - Logs Explorer: `resource.labels.service_name="events" AND log_id("run.googleapis.com/requests")`
     must find nothing. Any other entry from the service must be only about its starting, stopping
     or failing.
   - Trace Explorer, service `events`: Cloud Run samples some requests, which cannot be turned off.
     If a trace shows an IP address or a browser's user agent, tell the Principal Architect before
     doing prod: the privacy notice would be wrong.

**Never link Hosting to Cloud Logging** (Firebase console, Project settings, Integrations). It is off
by default. On, it would record the IP address of every visitor to both sites, events included,
and the privacy notice would be wrong.

### Add a campaign

The service keeps a campaign tag only if it is on a list, and stores anything else as `other`,
because a stranger can put anything in an address. To add one:

1. Add its values to `CAMPAIGN_TAGS` in `services/events/src/event-list.ts` and merge the PR.
   Never add a value that could stand for one person.
2. Build and push the updated `events` container image as `u8g2gl-admin` — `dev` first, then
   `prod` — and read each new `sha256:...` digest (`infra/workload/README.md`, "Usage events").
   Terraform does **not** build the container image.
3. Update `events_image_digest` in committed `infra/workload/dev.tfvars` and `prod.tfvars`,
   apply each environment (`TF_DATA_DIR=.terraform-<env>`), merge the `.tfvars` PR, and confirm
   `infra-drift.yml` is green. Do this **before** the links go out: an event already stored as
   `other` cannot be mended.
4. Link to `https://design.u8g2gl.com/?utm_source=...&utm_medium=...&utm_campaign=...`.

The designer itself needs no release: it passes the tags on as they are.

### Usage events are being flooded

The email is "Usage events requests, (environment) (email only)". Nothing needs doing: the designer
is safe, and the cost is capped. Genuine events are being lost, so that day's counts mean little.
To stop it answering at all, which also stops the cost:

```bash
gcloud run services remove-iam-policy-binding events --region europe-west2 --project <project> \
  --member=allUsers --role=roles/run.invoker
```

`terraform apply` in `infra/workload` puts it back.

## Drift check

Once, after both workloads are applied and `infra/bootstrap/backend.tf` is committed.

The bootstrap gives the drift identity what it needs, including viewer on the billing account.
If the bootstrap was applied before that, apply it again (you need Billing Account
Administrator).

Then the variables and secrets, from `infra/bootstrap`:

```bash
cd infra/bootstrap
DRIFT=$(terraform output -raw drift_service_account)
gh variable set GCP_DRIFT_SERVICE_ACCOUNT --body "$DRIFT"
gh variable set GCP_STATE_BUCKET --body "$(terraform output -raw state_bucket)"
for env in ops dev prod; do
  gh variable set "GCP_$(echo $env | tr a-z A-Z)_PROJECT_ID" \
    --body "$(terraform output -json project_ids | jq -r .$env)"
done
gh secret set BOOTSTRAP_TFVARS < owner.auto.tfvars
# Cloud DNS path only (omit when keeping external DNS such as Squarespace):
# gh secret set BOOTSTRAP_DNS_TFVARS_JSON < hosting-dns.auto.tfvars.json
gh secret set ALERT_EMAIL          # the workload's alert_email
gh secret set DRIFT_GITHUB_TOKEN   # fine-grained PAT with Administration: Read
gh variable set HOSTING_DRIFT_ENABLED --body true
gh workflow run infra-drift.yml --ref main
```

**Set the secrets again whenever you change those files**, or the job reports your own change as
drift. **`DRIFT_GITHUB_TOKEN` is required** for the bootstrap drift job: create a fine-grained token
with read access to this repository's **Administration** (covers both environments and the
`protect-main` branch ruleset) and store it as the secret `DRIFT_GITHUB_TOKEN`. The default
`github.token` cannot read repository environments or rulesets.

The repository is public, so the plan in a failed run's log is public. Secrets are masked;
resource names and settings are not.

## Accounts and OAuth secrets

Beta phase 1 accounts use Identity Platform with GitHub and Google sign-in only (no passwords,
email links, phone, or anonymous accounts). Public client IDs live in the committed
`infra/workload/<env>.tfvars`; client secrets live in that environment's Google Secret Manager
(`github-oauth-client-secret` and `google-oauth-client-secret`) and are read directly by
Terraform and `infra-drift.yml` (masked as `(sensitive value)`).

### Set up OAuth apps for an environment

1. **GitHub OAuth App** (organisation **`cblabs-org`** → **Settings** → **Developer settings** →
   **OAuth Apps** → **New OAuth App**):
   - **Application name:** `U8G2GL Designer (dev)` on dev, `U8G2GL Designer` on prod.
   - **Homepage URL:** `https://<designer_domain>` (`https://design.dev.u8g2gl.com` on dev,
     `https://design.u8g2gl.com` on prod).
   - **Application description:** `U8G2GL hosted designer (dev environment)` on dev,
     `U8G2GL hosted designer` on prod.
   - **Authorization callback URL:** `https://<designer_domain>/__/auth/handler`.
   - **Enable Device Flow:** leave **unchecked**.
   - **Logo (optional):** transparent PNG exported from `docs/brand/logo/u8g2gl-icon.svg`
     (256×256 works well; the badge background hex colour is **`#111214`**).
   - Click **Register application**, copy the public **Client ID**, generate a **Client Secret**,
     and confirm with 2FA/passkey.
   - Commit the public Client ID only in `infra/workload/<env>.tfvars` as `github_oauth_client_id`
     (do **not** duplicate Client IDs into docs) and store the Client Secret in `<project>` Secret
     Manager as `github-oauth-client-secret` (**Automatic** replication, no trailing newline or
     spaces).
2. **Google Auth Platform** (in `<project>`, `console.cloud.google.com/auth/overview`):
   - **Get started** (if not yet configured): **App name** `U8G2GL (Dev)` on dev or `U8G2GL` on
     prod; **User support email** your support address; **Audience** **External**; **Contact
     information** your Workspace email.
   - **Branding:**
     - **App logo:** transparent PNG (120×120 px, ≤ 1 MB) exported from
       `docs/brand/logo/u8g2gl-icon.svg` to avoid white corners (badge background **`#111214`**).
       Uploading a logo on a published External app can trigger Google brand review, though basic
       non-sensitive scopes continue working.
     - **App home page:** `https://u8g2gl.com`.
     - **Application privacy policy link:** `https://u8g2gl.com/privacy.html`.
     - **Application terms of service link:** `https://u8g2gl.com/terms.html`.
       *(Both links are optional while dev is in Testing mode, but required before publishing prod.)*
     - **Authorised domains:** add `u8g2gl.com`.
     - Click **Save** and complete/verify the branding details before moving on to Audience or
       publishing.
   - **Data Access:** request **only** the basic non-sensitive scopes (`userinfo.email`,
     `userinfo.profile`, `openid`). Add no sensitive or restricted scopes → **Update** → **Save**.
   - **Audience:** on dev you may stay in **Testing** mode with test users added (or publish once
     branding is verified). On **prod**, click **Publish app** so **Publishing status** reads
     **In production** (any Google account can sign in, not limited to test users).
   - **Client (Web application):**
     - **Name:** `U8G2GL Designer (dev)` on dev, `U8G2GL Designer` on prod.
     - **Authorised JavaScript origins:** `https://<designer_domain>` (plus `http://localhost` on
       **dev only** — never add `localhost` on prod).
     - **Authorised redirect URI:** `https://<designer_domain>/__/auth/handler`.
   - Commit the public Client ID only in `infra/workload/<env>.tfvars` as `google_oauth_client_id`
     and store the Client Secret in `<project>` Secret Manager as `google-oauth-client-secret`
     (**Automatic** replication, no trailing newline or spaces).
3. Enable `enable_accounts = true`, `alert_on_auth_handler = true`, and the desired
   `allow_signups` (`true` to open, `false` to keep closed) in `infra/workload/<env>.tfvars`,
   plan and apply `infra/workload` for that environment (`TF_DATA_DIR=.terraform-<env>`), and
   merge the PR.
4. Capture the public web SDK config and confirm drift is clean:

   ```bash
   TF_DATA_DIR=.terraform-<env> terraform -chdir=infra/workload output -json firebase_web_config
   gh workflow run infra-drift.yml --ref main
   ```

Key settings (enforced in `infra/workload/auth.tf` and `firestore.tf`):

- **`allow_duplicate_emails = false`:** enforces one account per email address across GitHub and
  Google so an untrusted GitHub login cannot hijack a Google-verified email.
- **Firestore backup retention:** daily backups kept `604800s` (7 days) and weekly Sunday backups
  kept `2419200s` (28 days) — **28 days maximum retention** for the privacy notice.
- **Firestore deletion protection:** `DELETE_PROTECTION_ENABLED` on `(default)` in
  `europe-west2`, with `deletion_policy = "ABANDON"` in Terraform.

### Key and credential rotation

Most pipelines (`hosting-dev.yml`, `hosting-release.yml`, `npm-release.yml`, and
`infra-drift.yml`) use keyless OIDC/Workload Identity Federation (and npm Trusted Publishing for
npm) and have **no static secrets** to rotate. The credentials that do require rotation are:

1. **OAuth client secrets (`github-oauth-client-secret` and `google-oauth-client-secret`)** —
   zero-downtime rotation:
   1. Generate a new client secret on the GitHub OAuth App or Google Web OAuth client.
   2. Add it as a new enabled version on `github-oauth-client-secret` or
      `google-oauth-client-secret` in `<project>` Secret Manager (no trailing newline or spaces).
   3. Run `terraform plan` and `terraform apply` in `infra/workload` for that environment
      (`TF_DATA_DIR=.terraform-<env>`) so Identity Platform loads the latest enabled version.
   4. Test sign-in with that provider, then disable and destroy the old Secret Manager version and
      revoke the old secret in GitHub or Google Cloud.
   5. Confirm `infra-drift.yml` passes cleanly.
2. **`DRIFT_GITHUB_TOKEN` (fine-grained GitHub PAT, `Administration: Read` only):**
   1. Before expiry, create a replacement fine-grained token scoped solely to
      `cblabs-org/u8g2gl` with **Administration: Read** (reads environments and `protect-main`).
   2. Update the secret: `gh secret set DRIFT_GITHUB_TOKEN`.
   3. Trigger `gh workflow run infra-drift.yml --ref main` and confirm the `bootstrap` job passes,
      then revoke the old PAT.
3. **Local operator credentials (`gcloud` and `u8g2gl-admin`):**
   - Refresh expired local Google credentials with `gcloud auth login && gcloud auth
     application-default login`.
   - `u8g2gl-admin` issues short-lived 1-hour tokens through Key Manager; it has no long-lived
     service-account key file to rotate.

### Close or reopen new sign-ups

Set `allow_signups = false` in `infra/workload/<env>.tfvars` (or pass `-var allow_signups=false`
for an emergency toggle) and apply `infra/workload` for that environment. While closed, Identity
Platform sets `disabled_user_signup = true` and keeps `disabled_user_deletion = false`, so new
account creation is blocked while existing users can still sign in and delete their own accounts.
Restore `allow_signups = true` and apply again to reopen.

*(If abuse occurs on **prod**, set `allow_signups = false` in `prod.tfvars`, apply immediately,
and notify the owner. **Dev** stays `allow_signups = false` unless explicitly opened for a test.)*

## Routine maintenance

Periodic checks to keep hosting, accounts, and cost controls healthy:

| Cadence | Check | What to do if something looks wrong |
|---|---|---|
| Daily (automated) | `infra-drift.yml` (`bootstrap`, `workload (dev)`, `workload (prod)`) | Inspect the failed job log; secrets are masked. Never ignore persistent drift |
| Monthly | Billing budgets (`$50` prod / `$15` dev) and Cloud Run spend caps | Investigate unexpected spikes; check kill-switch logs and `usage.events` |
| Monthly | Firestore backup schedules (7d daily, 28d weekly Sunday) & deletion protection | Verify both schedules show recent runs and `DELETE_PROTECTION_ENABLED` holds |
| Before expiry | `DRIFT_GITHUB_TOKEN` expiration date | Rotate using [Key and credential rotation](#key-and-credential-rotation) |
| Quarterly | OAuth app branding & secret hygiene | Confirm `privacy.html` and `terms.html` links load, no unused OAuth secrets remain enabled, and rotate secrets if anyone with access departs |
| Quarterly / on alert | Dependency & toolchain pins (Terraform providers, `scripts/hosting/deploy-tools` Firebase CLI, pinned GitHub Action SHAs, `services/events` & `services/kill-switch` deps) | Update in a PR through CI; test `dev` before tagging a release |
| After `services/events/` changes | Rebuilt container image digests in committed `dev.tfvars` & `prod.tfvars` | Follow [Add a campaign](#add-a-campaign) and confirm `infra-drift.yml` is green |
| After kill-switch code changes | Re-deploy via `infra/bootstrap` and re-run [the dev drill](kill-switch-drill.md) | Do **not** run the drill against `prod` without explicit owner approval |
