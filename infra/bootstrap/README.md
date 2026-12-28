# infra/bootstrap

The Terraform root the **owner** runs, once and then when the foundations change. It
creates what the workload layer stands on. Design: `docs/hosting_design.md` §13.
Applied and verified live on 2026-12-25–2026-12-28; remote state lives in
`gs://u8g2gl-ops-tfstate/bootstrap/default.tfstate` (`backend.tf` is committed) and
daily drift is checked by `.github/workflows/infra-drift.yml`.

## What it creates

| Resource (file) | What |
|---|---|
| `google_folder.u8g2gl` (`projects.tf`) | The `u8g2gl` folder under the organisation (Q18) |
| `google_project.ops`, `.workload["prod"]`, `.workload["dev"]` | `u8g2gl-ops`, `u8g2gl-prod`, `u8g2gl-dev` (plus the suffix), in the folder, each linked to billing, with only the APIs each needs |
| `google_storage_bucket.state` (`state.tf`) | The Terraform state bucket in ops: versioned, uniform access, public access prevented, Google-managed encryption (§13.2) |
| `google_iam_workload_identity_pool[_provider].github` (`identity.tf`) | One pool and one GitHub provider in ops, accepting only this repository |
| `google_service_account.deploy["dev"/"prod"]` | One deploy account per workload project, living in that project |
| `google_service_account.drift` | A read-only identity for the drift job (§13.3) |
| `google_dns_managed_zone.zone`, `google_dns_record_set.record` (`dns.tf`) | A public zone per domain in ops, DNSSEC on, with every record the design names |
| `github_repository_environment.production`, `.dev` (`github.tf`) | The environments, §13.5 and Q6 |
| `github_repository_ruleset.main` (`github.tf`) | The `protect-main` branch ruleset (PRs with merge commits only, no deletion or force-push, `ci-gate` required) |

Cost control (budgets, the topic, usage alerts and the kill-switch function) is
[described below](#cost-control-h1b). **Not here yet:** the backup bucket (§13.1, `state.tf`
marks its place) and the resources the workload layer owns, which are H2's.

### Who can become which account

The provider accepts a GitHub token only if the repository's **immutable IDs** match
(`github_repository_id` and `github_owner_id`) as well as its name. A name can be freed
and re-registered by someone else; an ID cannot. Then each run is given one **channel**,
computed in the provider's attribute mapping from the run's claims:

| Channel | The run is | May impersonate |
|---|---|---|
| `prod` | `.github/workflows/hosting-release.yml` of this repository, at a `refs/tags/cli-v*` tag, **and** in the `production` environment | the prod deploy account |
| `dev` | `.github/workflows/hosting-dev.yml` of this repository, at `refs/heads/main` | the dev deploy account |
| `none` | anything else: a pull request, another branch, another workflow file on a tag or on `main`, a tag outside the environment | nothing |

So a branch cannot reach prod, a tag cannot reach dev, and a different workflow file
(including one added in a pull request that gets merged to `main`) cannot reach either
account without an edit here. The two files' paths are the variables
`release_workflow_path` and `dev_workflow_path`. What the workflows need from you is in
`docs/hosting/runbook.md`.

The `production` environment adds the owner's approval and a `cli-v*` tag rule on top, in
GitHub itself. The drift identity is bound to one workflow file (`infra-drift.yml`) on
`main`, not to a channel.

### Roles

Each deploy account holds only what its workflow uses, **on its own workload project only**:
never the folder, the organisation or ops (§11.2). The workload root is applied by the owner
with their own credentials, so the accounts hold nothing for it. A later work order whose
workflow needs a role (Identity Platform, Firestore, BigQuery, functions) adds it then.

| Role | Account | Why |
|---|---|---|
| `roles/firebasehosting.admin` | dev and prod | Release to the two Hosting sites, and read the newest release to see that the kill switch has not disabled a site |
| `roles/run.viewer` | dev and prod | Look up the usage-events service, so Hosting can route `/api/events` to it. Read only; verified working in dev and prod with `HOSTING_EVENTS_REWRITE=true` |
| `roles/storage.objectCreator` **(conditioned)** | prod | Add a build to the release archive bucket. It cannot replace or delete an object |
| `roles/storage.objectViewer` **(conditioned)** | prod | Read the whole archive back, to assemble the site |

The two archive roles are limited by an IAM condition to `<prod project>-release-archive`.
No deploy account can grant roles, so none can widen its own access.

The **drift identity** (`gha-drift@u8g2gl-ops.iam.gserviceaccount.com`) holds
`roles/viewer`, `roles/resourcemanager.folderViewer`, `roles/iam.securityReviewer`
(Viewer cannot read IAM policies, which a plan must),
`roles/serviceusage.serviceUsageConsumer` (the plans name a quota project), and
`roles/firebaserules.viewer` (Viewer lacks `firebaserules.rulesets.get` and
`firebaserules.releases.get`) on the folder; `roles/billing.viewer` on the
**billing account** (budgets live there, outside the folder);
`roles/storage.objectViewer` on the state bucket; and, on both `dev` and `prod`,
`roles/secretmanager.secretAccessor` conditioned strictly to
`github-oauth-client-secret` and `google-oauth-client-secret` (using numeric project
numbers) plus the 1-permission custom role `u8g2glDriftIdpSecret`
(`firebaseauth.configs.getSecret` only, so Terraform can compare Identity Platform
OAuth secrets against Secret Manager without `ignore_changes`). It reads state
without writing it, so the drift job runs `terraform plan -detailed-exitcode -lock=false`.

### Day-to-day workload admin (`u8g2gl-admin`)

Owner credentials are reserved for `infra/bootstrap` (folder, billing, budgets, WIF,
kill switch, GitHub environments and ruleset). Day-to-day operations on
`infra/workload`, Cloud Build, BigQuery and dev drills use a dedicated keyless service
account, **`u8g2gl-admin@u8g2gl-ops.iam.gserviceaccount.com`**, created once in
`u8g2gl-ops` with short-lived access tokens (1 hour maximum, registered in Key Manager
with no key file on disk). Its IAM grants are scoped strictly to `u8g2gl-dev`,
`u8g2gl-prod`, and the `workload/` prefix of `u8g2gl-ops-tfstate` — never `ops`,
billing, or `bootstrap/` state.

## Cost control (H1b)

The ladder of `docs/hosting_design.md` §14, written offline. Files: `variables_cost.tf` (every
figure is a variable), `cost_control.tf` (budgets, topic, channels, usage alerts) and
`kill_switch.tf` (the function and its accounts). The function's code is
`services/kill-switch/`. The drill that proves it is `docs/hosting/kill-switch-drill.md`.

| Resource | What |
|---|---|
| `google_billing_budget.workload["prod"/"dev"]` | One budget per workload project, filtered to that project: **$50** and **$15** (Q4). Rules at 50%, 90%, 100% (emails) and 120% and 200% (the function's steps). Each publishes every update to the topic, and emails the owner |
| `google_pubsub_topic.kill_switch` | The one topic, in ops |
| `google_monitoring_notification_channel.owner_email` | Email to `owner_alert_email`, which has **no default** and is never committed |
| `google_monitoring_notification_channel.kill_switch_topic` | A Pub/Sub channel to the topic; only Monitoring's service agent may publish to the topic |
| `google_monitoring_alert_policy.usage["env/kind"]` | Hosting bytes sent, Storage bytes and Cloud Run function requests, per environment, each to the topic and to the owner |
| `google_monitoring_monitored_project.workload` | Puts the workload projects in **ops's** metrics scope, so the policies can live in ops |
| `google_cloudfunctions2_function.kill_switch` | The function: Node 22, built from `services/kill-switch/`, **one instance at most**, internal ingress, triggered by the topic |

**Why the alert policies are in ops.** A policy in a workload project is within reach of
whatever holds monitoring rights there (a later pipeline that applies that project might), and
deleting it would silently remove step 2's usage path (§11.2). In ops it is out of reach. The same goes for the budgets, topic, function and accounts: the deploy
accounts hold **no role on ops**, which `tests/kill_switch.tftest.hcl` asserts.

### The function's identity

Three service accounts in ops. Only the first does anything:

| Account | Holds | Why |
|---|---|---|
| `kill-switch` (the function runs as it) | On **each workload project**: the custom role `u8g2glKillSwitchHosting` (`firebasehosting.sites.update`, `firebasehosting.sites.get`, `resourcemanager.projects.get`), the custom role `u8g2glKillSwitchFirestoreRules` (`firebaserules.rulesets.create`, `firebaserules.rulesets.get`, `firebaserules.releases.get`, `firebaserules.releases.update`), and the predefined `roles/billing.projectManager`. **Nothing on ops, and nothing on the topic** | Publish a `SITE_DISABLE` release and read the newest release (so a repeat is a no-op); replace the `cloud.firestore` security rules release and nothing wider; read the project's billing info and unlink it (`resourcemanager.projects.deleteBillingAssignment`). It needs no read on the topic: Eventarc delivers the message to it |
| `kill-switch-trigger` | `roles/eventarc.eventReceiver` on ops; `roles/run.invoker` on the function | A Cloud Run function cannot be triggered by Pub/Sub without an account that may invoke it |
| `kill-switch-build` | `roles/logging.logWriter` and `roles/artifactregistry.writer` on ops, plus `roles/storage.objectViewer` conditioned to `kill-switch-src` and `gcf-v2-*`/`run-sources-*` | Cloud Build builds the function (`npm install`, `tsc`) without access to the `ops` Terraform state bucket |

**The custom roles** exist because the predefined roles are wider than needed:
`roles/firebasehosting.admin` also creates and deletes sites, and `roles/firebaserules.admin`
grants broader rules management. Firebase Hosting exposes `firebasehosting.sites.*` IAM
permissions (not `firebasehosting.releases.*`), so `u8g2glKillSwitchHosting` uses
`firebasehosting.sites.update`, `firebasehosting.sites.get`, and
`resourcemanager.projects.get` (verified during the dev kill-switch drill, Steps 1–8, to
cover `sites.releases.list` and `sites.releases.create`). `u8g2glKillSwitchFirestoreRules`
grants only the four `firebaserules` permissions needed to create and activate a ruleset
release (`firebaserules.googleapis.com` is also enabled on `u8g2gl-ops`).
`roles/billing.projectManager` also carries the permission to *re-link* billing; no
predefined role is narrower, and a custom role holding `deleteBillingAssignment` alone
would be a second thing to verify.

### Where each step's data comes from

| Step | Fires on | The function sees |
|---|---|---|
| 1 | Budget at 50, 90, 100% | Emails only (no action) |
| 2 | Budget at 120%, **or** an open usage-alert incident | A budget message `{budgetDisplayName, costAmount, budgetAmount}`, or a Monitoring incident whose policy label `u8g2gl_project` names the project |
| 3 | Budget at 200% | The same budget message; it disables the site first, then unlinks billing |

A budget message names no project, only the budget's display name, so the function maps
budget to project from its configuration (`KILL_SWITCH_CONFIG`, written by Terraform from these
same names). The cost ratio is `costAmount / budgetAmount`, so any message past 120% acts, not
just the one that crossed it. The function acts only on projects in that configuration; it
rejects the ops project even if someone put it there.

### Does Firebase Hosting's traffic metric reach Cloud Monitoring?

**Yes, and the metric is GA, but how fast is not documented, and that is the open point.**
Google's metrics list for `firebasehosting.googleapis.com` has `network/sent_bytes_count`
(DELTA, bytes, resource `firebase_domain`, launch stage GA), with **no** "sampled every ...
visible after ..." note. Its siblings that do carry one are slow: `network/monthly_sent`
is "sampled every 28800 seconds" and "not visible for up to 4200 seconds", i.e. up to about
9 hours late, no better than the budget. Source:
<https://docs.cloud.google.com/monitoring/api/metrics_gcp_d_h> (section `firebasehosting`).

What was done: the Hosting usage alert **is** built, on `sent_bytes_count`, summed over an
hour. It is harmless if slow (it then fires no sooner than the budget would). It cannot be
measured offline, so the drill's step 6 and the first real week tell. If it proves no
faster than the budget, set `enable_hosting_usage_alert = false`: step 2 for Hosting is then
budget-driven only, which §14 already allows, and §14's **[verify]** can be closed with the
measured delay. Until measured, treat the budget as Hosting's only trusted trigger and the
alert as a bonus. The Storage metric (`storage/total_bytes`) is sampled about daily, and the
function-request metric is Cloud Run's (typically a few minutes); neither is a fast trigger
for a flood, only for a build-up.

### Native spend caps are NOT in Terraform, so one owner step remains

§14 says the events function now, and the compile service later, carry a native spend cap. A
spend cap is a **budget with a `spendCap` field** (Cloud Billing Budget API), limited to one
project and one service, with exactly three rules (50, 80, 100%) and no Pub/Sub. The
`google_billing_budget` resource in the Google provider (6.50.0, pinned) has **no field for it**,
so it cannot be written here without a local script, which §13.4 rules out. What *is* set in
Terraform is the maximum instance count (`kill_switch_max_instances`, default 1). The owner
adds the cap once, in the console, per Google's page
<https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps>:
**project `u8g2gl-ops`, service Cloud Run functions, a generous amount** (a few dollars: **a
cap this function reaches would pause the kill switch itself**, so set it far above any
plausible use of a function that runs a few times a month). When the provider gains the
field, move it into this root.

### Inputs

| Variable | Default | |
|---|---|---|
| `owner_alert_email` | none | Required. In `owner.auto.tfvars`, never committed |
| `monthly_budget_usd` | prod 50, dev 15 | Q4 |
| `budget_alert_thresholds`, `step_two_ratio`, `step_three_ratio` | 50/90/100%, 1.2, 2.0 | Q4 |
| `budget_currency` | `USD` | Must match the billing account's currency |
| `usage_thresholds` | prod 25 GiB/h Hosting, 100 GiB Storage, 100k requests/h; dev 5 GiB, 10 GiB, 10k | **Starting figures, not decided**: Q4 fixes only the budgets. Tune after a month of data |
| `enable_hosting_usage_alert` | `true` | See above |
| `kill_switch_dry_run` | prod `false`, dev `true` | Dev is dry-run until the owner turns it off (the drill). Prod live from the first apply |
| `designer_site_ids` | `<project>-designer` | H2 creates the sites; its IDs must match |
| `kill_switch_max_instances` | 1 | |

### Run the drill on dev before prod's first deploy

Prod's kill switch is **live** by default (`kill_switch_dry_run`: prod `false`, dev `true`), by the
owner's decision. `docs/hosting/kill-switch-drill.md` passed Steps 1–8 on dev before the first
prod release; re-run it on any new environment or after changing kill-switch code or IAM.

### First apply of cost control

On an existing bootstrap, `terraform apply` adds all of this. Three things to know:

1. **Budgets need a quota project.** The Budgets API rejects a call without one when you run
   as a user. Before `apply`: `export GOOGLE_BILLING_PROJECT=<the ops project ID>` and
   `export USER_PROJECT_OVERRIDE=true`. The ops project's `billingbudgets` API is enabled by
   this same root, so on a **brand-new** bootstrap run
   `terraform apply -target=google_project_service.ops` first, then the full `apply`.
2. **Monitoring's service agent** (`service-<ops project number>@gcp-sa-monitoring-notification`)
   is created by GCP only after the first Pub/Sub notification channel exists in the project.
   `cost_control.tf` now creates `kill_switch_topic` before `monitoring_publisher`, and the usage
   alert policies depend on `monitoring_publisher`.
3. **Billing publishes to the topic as Cloud Billing itself.** Google's documentation says the
   budget's creator needs rights on the topic and Billing needs no grant. If budget messages
   never arrive in the drill, this is the first suspect. **[verify]**

### After a step fires

You will have an email (steps 1 and 2: the budget or usage alert) and a log line.

| What happened | How to see it | What to check | How to undo |
|---|---|---|---|
| **Step 2**: the designer site is disabled | `gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="kill-switch"' --project OPS --freshness=1d`: an `ACTED` line, `step: disable-site`, with the reason. The site returns 404; the landing page is up | **Why** the spend rose: Billing, Reports, by service, for that project, and Hosting's usage page. Do not restore while the traffic is still arriving: the next message disables it again | Publish the previous release back: `docs/hosting/kill-switch-drill.md`, "Restore the site", or, in dev, run `hosting-dev.yml` with `restore` (`docs/hosting/runbook.md`) |
| **Step 3**: the project's billing is unlinked | `ACTED`, `step: unlink-billing`; `gcloud billing projects describe PROJECT` shows `billingEnabled: false`. Everything in that project has stopped; ops, backups and the other environment have not | The cause, as above. **Act within the hours Google allows before resources may be deleted [verify the timing, §14]** | `gcloud billing projects link PROJECT --billing-account ACCOUNT`; services resume in minutes; then restore the site as above and run `terraform plan` (it must be clean) |
| The function itself failed | An `ERROR` `step failed` line, with the HTTP status. Pub/Sub redelivers, so a transient fault clears itself | If it repeats, the function's roles or the API enablement (ops needs `firebasehosting`, `firebaserules`, and `cloudbilling` enabled) | Fix and let the redelivery land, or publish the message again by hand (it is idempotent) |

A budget's spend resets at the start of the month, but nothing re-enables a disabled site or an
unlinked project for you. That is deliberate.

## Owner steps

Everything the bootstrap cannot create (§13.5), in the order it is needed.

| # | Step | Detail |
|---|---|---|
| 1 | Confirm both domains are registered | `u8g2gl.com` and `u8g2gl.org`, at your registrar. Nothing else is needed from them until step 9 |
| 2 | Find the billing account ID | Google Cloud console, Billing, "Account ID". Terraform cannot create a billing account. It goes in `billing_account_id` |
| 3 | Find the organisation ID | `gcloud organizations list` |
| 4 | Grant yourself the creator roles | A one-time grant, made as the Workspace super-admin, because the bootstrap cannot grant its own runner its rights (see below) |
| 5a | Find the repository's immutable IDs | `gh api repos/OWNER/REPO --jq '.id, .owner.id'` prints the repository ID, then the owner ID. They go in `github_repository_id` and `github_owner_id`, which have no defaults |
| 5 | Make a GitHub token | A fine-grained token for this repository with **Administration: Read and write** (covers both environments and the `protect-main` branch ruleset), exported as `GITHUB_TOKEN` on **every** bootstrap `plan` and `apply`. It is never committed or stored in Terraform |
| 6 | Write your values | `cp terraform.tfvars.example owner.auto.tfvars`, then fill it in. `*.auto.tfvars` is git-ignored |
| 7 | First run | The commands below |
| 8 | Add the Workspace alias | In the Workspace admin console, add `u8g2gl.com` as a domain alias. Google shows a verification TXT value: put it in `workspace_verification_txt` and apply again. The MX, SPF and DMARC records are already managed here |
| 9 | Point the registrar at Cloud DNS | For each domain, set the name servers to the `name_servers` output. Then add the `ds_records` output at the registrar to switch DNSSEC on. Do this **once** for each domain. **If the domains already host live email/DKIM at an external registrar (e.g. Squarespace), keep that registrar authoritative** and add Firebase's `dns_required_updates` records there directly instead of switching NS |
| 10 | Accept the Firebase terms | Verified on dev and prod; if a new project fails on terms in `infra/workload`, open `https://console.firebase.google.com` and accept them for that project |
| 11 | After H2 *(Cloud DNS path only)* | Skip this when an external registrar (e.g. Squarespace) stays authoritative for DNS/email. If using Cloud DNS, put Firebase's A records into `hosting_a_records` (and any verification or challenge records into `additional_records`), then apply again |

### Step 4: the creator roles

As a Workspace super-admin, replacing the placeholders. `YOUR_GOOGLE_ACCOUNT` is the
account you will run Terraform as:

```bash
ORG=$(gcloud organizations list --format='value(ID)')

gcloud organizations add-iam-policy-binding "$ORG" \
  --member="user:YOUR_GOOGLE_ACCOUNT" --role=roles/resourcemanager.folderCreator
gcloud organizations add-iam-policy-binding "$ORG" \
  --member="user:YOUR_GOOGLE_ACCOUNT" --role=roles/resourcemanager.projectCreator

# Linking projects, creating budgets and granting the drift identity its
# read access all act on the billing account.
gcloud billing accounts add-iam-policy-binding BILLING_ACCOUNT_ID \
  --member="user:YOUR_GOOGLE_ACCOUNT" --role=roles/billing.admin
```

The creator of a folder or project becomes its admin, which covers the IAM bindings
Terraform adds. If an apply is refused on a folder binding anyway, grant
`roles/resourcemanager.folderIamAdmin` on the folder too.

## First run

State starts local; it moves into the bucket the first apply creates. No script renames
anything.

```bash
cd infra/bootstrap
gcloud auth application-default login
export GITHUB_TOKEN=...            # step 5; this shell only

terraform init

# On a brand-new bootstrap, enable the ops APIs first (before setting
# GOOGLE_BILLING_PROJECT, because u8g2gl-ops does not exist yet).
terraform apply -target=google_project_service.ops

# The Budgets API requires a quota project for user credentials.
export GOOGLE_BILLING_PROJECT=u8g2gl-ops
export USER_PROJECT_OVERRIDE=true

terraform plan                     # read it: three projects, a folder, a bucket, DNS, GitHub rules
terraform apply

# Move the state into the bucket it just created.
cp backend.tf.example backend.tf   # then put the state_bucket output in it
terraform init -migrate-state      # answer yes
terraform plan                     # must show no changes
```

Once `terraform plan` shows no changes, remove the local `terraform.tfstate` and its
`.backup`, and commit `backend.tf` (it holds a bucket name, not a secret).

## Later runs

`backend.tf` is committed, so a fresh checkout connects directly to remote state.
Both `GOOGLE_BILLING_PROJECT` and `GITHUB_TOKEN` are required on **every** bootstrap
`plan` and `apply` (the Budgets API needs a quota project, and `github.tf` refreshes
the environments and the `protect-main` branch ruleset):

```bash
cd infra/bootstrap
gcloud auth application-default login          # owner account
export GOOGLE_BILLING_PROJECT=u8g2gl-ops
export USER_PROJECT_OVERRIDE=true
export GITHUB_TOKEN=...                        # fine-grained PAT: Administration R/W

terraform init -input=false -lockfile=readonly
terraform plan -input=false -out=tfplan
# Inspect the plan carefully before applying:
terraform apply -input=false tfplan
rm -f tfplan
```

Run it after: a change to `infra/bootstrap/`, a Workspace verification value (step 8),
Firebase DNS updates under Cloud DNS (step 11), or a change to `owner.auto.tfvars`.
**Whenever you change `owner.auto.tfvars`, re-sync the drift secret immediately** so
`infra-drift.yml` stays green:

```bash
gh secret set BOOTSTRAP_TFVARS < infra/bootstrap/owner.auto.tfvars
```

The `terraform output` command prints `name_servers`, `ds_records`, `project_ids`,
`state_bucket`, `workload_identity_provider` and the service account emails the workflows
need.

## Offline checks

These need no credentials and run in CI (`infra-checks`):

```bash
cd infra/bootstrap
terraform fmt -check -recursive
terraform init -backend=false -lockfile=readonly
terraform validate
tflint --init && tflint            # with the Google ruleset, .tflint.hcl
terraform test                     # mock providers
```

`.terraform.lock.hcl` is committed and pins the providers for `linux_amd64` and
`darwin_arm64`. Refresh it with
`terraform providers lock -platform=linux_amd64 -platform=darwin_arm64`.

## What cannot be Terraform

| Thing | Why | Where it is handled |
|---|---|---|
| The billing account | Terraform cannot create one | Step 2, a variable |
| Domain registration | The registrar | Step 1 |
| The registrar's name servers and DS record | The registrar | Step 9 |
| The owner's Folder Creator, Project Creator and Billing Account Administrator grants | The bootstrap cannot grant its own runner its rights | Step 4 |
| The GitHub token that applies this root | It is the owner's credential and is never stored | Step 5 |
| `u8g2gl.com` as a Workspace domain alias | The Workspace admin console | Step 8 (its DNS records are managed here) |
| The Firebase terms of service for a new project | Verified on dev and prod; console acceptance may still be required for a brand-new project | Step 10 |
| The keyless `u8g2gl-admin` service account and its Key Manager registration | One-time setup outside bootstrap so day-to-day workload/Cloud Build/BigQuery commands avoid owner credentials | "Day-to-day workload admin (`u8g2gl-admin`)" above |
| The GitHub OAuth Apps, Google Auth Platform consent screen/Web Clients, and Secret Manager secret versions | External consoles; secrets are stored as `github-oauth-client-secret` and `google-oauth-client-secret` in each project's Secret Manager | Live on `dev`; deferred on `prod` (`docs/hosting/runbook.md`, "Accounts and OAuth secrets") |

## §13.1 bootstrap items, traced

| §13.1 item | Where |
|---|---|
| The U8G2GL folder | `google_folder.u8g2gl` |
| The ops project | `google_project.ops` |
| The state bucket | `google_storage_bucket.state` |
| The workload projects and their billing link | `google_project.workload` |
| The Workload Identity pool and GitHub provider | `google_iam_workload_identity_pool[_provider].github` |
| A deploy account per workload project | `google_service_account.deploy` and `google_project_iam_member.deploy*` |
| Cloud DNS zones and records for both domains | `google_dns_managed_zone.zone`, `google_dns_record_set.record` |
| Budgets, Pub/Sub topics, kill-switch functions | **H1b**: `cost_control.tf`, `kill_switch.tf`, `services/kill-switch/` |
| The backup bucket | **Not built**: H1b's work order does not include it (placeholder in `state.tf`) |
| GitHub settings: the `production` environment, its reviewer, release-tag-only deploys, and the `main` branch ruleset | `github_repository_environment.production`, `github_repository_environment_deployment_policy.production_tags`, and `github_repository_ruleset.main` |
