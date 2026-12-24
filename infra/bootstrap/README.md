# infra/bootstrap

The Terraform root the **owner** runs, once and then when the foundations change. It
creates what the workload layer stands on. Design: `docs/hosting_design.md` §13.
Nothing here has been applied: it is written and tested offline.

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
account without an edit here. **Those two workflow files do not exist yet: H5 writes
them.** Until then no run can become a deploy account, which is the safe state. Their
paths are the variables `release_workflow_path` and `dev_workflow_path`.

The `production` environment adds the owner's approval and a `cli-v*` tag rule on top, in
GitHub itself. The drift identity is bound to one workflow file (`infra-drift.yml`) on
`main`, not to a channel.

### Roles

Each deploy account holds these **on its own workload project only**: never the folder,
the organisation or ops (§11.2). They are predefined roles, narrower than Editor, and none
is Editor or Owner.

| Role | Why |
|---|---|
| `roles/browser` | Read the project itself, which Terraform does on every run |
| `roles/firebase.admin` | Create the Firebase project resources, Hosting sites and custom domains, and deploy to Hosting |
| `roles/identityplatform.admin` | Configure Identity Platform and its sign-in providers (H6) |
| `roles/datastore.owner` | Create the Firestore database and its indexes (H7) |
| `roles/storage.admin` | Create buckets (the release archive, project storage) and their IAM |
| `roles/run.admin` | Deploy the Cloud Run functions (second-generation functions are Cloud Run services) |
| `roles/cloudfunctions.developer` | Deploy functions through the Cloud Functions API |
| `roles/cloudscheduler.admin` | The scheduled jobs: BigQuery stripping (§9.2), revision thinning (§7.1) |
| `roles/pubsub.editor` | Topics the functions and schedules use |
| `roles/bigquery.admin` | The events dataset, tables and views (§9) |
| `roles/secretmanager.admin` | Secret containers for the OAuth secrets (H6); the secret values are the owner's |
| `roles/monitoring.editor` | Uptime checks, the dashboard and alert policies (§16.1) |
| `roles/logging.configWriter` | Log sinks and metrics |
| `roles/artifactregistry.writer` | The images functions are built into |
| `roles/iam.serviceAccountAdmin` | Create the functions' own service accounts |
| `roles/iam.serviceAccountUser` | Run functions as those accounts |
| `roles/resourcemanager.projectIamAdmin` **(conditioned)** | Bind roles to the functions' accounts. **This is the one role that cannot be avoided,** because the workload root must grant roles. It carries an IAM condition allowing it to grant only the roles in `deploy_grantable_roles` (`variables.tf`), so it cannot grant Owner or Editor, or itself anything wider |

Several of these (`firebase.admin`, `storage.admin`, `bigquery.admin`, `datastore.owner`)
are broad within their product. Narrower predefined roles do not cover creating the
resources H2 and later work orders will create, and custom roles would have to be
guessed before those resources exist. If a role proves unneeded when H2 is written, H2
removes it here.

The **drift identity** holds `roles/viewer` and `roles/iam.securityReviewer` on the folder
(Viewer cannot read IAM policies, which a plan must) and `roles/storage.objectViewer` on
the state bucket. It reads state without writing it, so the drift job runs
`terraform plan -detailed-exitcode -lock=false`.

## Cost control (H1b)

The ladder of `docs/hosting_design.md` §14, written offline. Files: `variables_cost.tf` (every
figure is a variable), `cost_control.tf` (budgets, topic, channels, usage alerts) and
`kill_switch.tf` (the function and its accounts). The function's code is
`services/kill-switch/`. The drill that proves it is `docs/hosting/kill-switch-drill.md`.

| Resource | What |
|---|---|
| `google_billing_budget.workload["prod"/"dev"]` | One budget per workload project, filtered to that project: **$50** and **$10** (Q4). Rules at 50%, 90%, 100% (emails) and 120% and 200% (the function's steps). Each publishes every update to the topic, and emails the owner |
| `google_pubsub_topic.kill_switch` | The one topic, in ops |
| `google_monitoring_notification_channel.owner_email` | Email to `owner_alert_email`, which has **no default** and is never committed |
| `google_monitoring_notification_channel.kill_switch_topic` | A Pub/Sub channel to the topic; only Monitoring's service agent may publish to the topic |
| `google_monitoring_alert_policy.usage["env/kind"]` | Hosting bytes sent, Storage bytes and Cloud Run function requests, per environment, each to the topic and to the owner |
| `google_monitoring_monitored_project.workload` | Puts the workload projects in **ops's** metrics scope, so the policies can live in ops |
| `google_cloudfunctions2_function.kill_switch` | The function: Node 22, built from `services/kill-switch/`, **one instance at most**, internal ingress, triggered by the topic |

**Why the alert policies are in ops.** The deploy accounts hold `roles/monitoring.editor` on
their own workload projects (they must, for H2's uptime checks), so a policy there could be
deleted by a compromised pipeline, silently removing step 2's usage path (§11.2). In ops it is
out of their reach. The same goes for the budgets, topic, function and accounts: the deploy
accounts hold **no role on ops**, which `tests/kill_switch.tftest.hcl` asserts.

### The function's identity

Three service accounts in ops. Only the first does anything:

| Account | Holds | Why |
|---|---|---|
| `kill-switch` (the function runs as it) | On **each workload project**: the custom role `u8g2glKillSwitchHosting` (`firebasehosting.releases.create`, `firebasehosting.releases.list`, `firebasehosting.sites.get`, `resourcemanager.projects.get`) and the predefined `roles/billing.projectManager`. **Nothing on ops, and nothing on the topic** | Publish a `SITE_DISABLE` release and read the newest release (so a repeat is a no-op); read the project's billing info and unlink it (`resourcemanager.projects.deleteBillingAssignment`). It needs no read on the topic: Eventarc delivers the message to it |
| `kill-switch-trigger` | `roles/eventarc.eventReceiver` on ops; `roles/run.invoker` on the function | A Cloud Run function cannot be triggered by Pub/Sub without an account that may invoke it |
| `kill-switch-build` | `roles/cloudbuild.builds.builder` on ops | Cloud Build builds the function (`npm install`, `tsc`) as this account, so it need not use a default account that holds broad roles |

**The custom role** exists because the only predefined role with `firebasehosting.releases.create`
is `roles/firebasehosting.admin`, which also creates and deletes sites. **Its permission names
are the least-verified thing in this root:** Google's IAM reference lists only
`firebasehosting.sites.*`; the `releases` names come from the REST reference and are not in
that table. A wrong name is refused loudly at `apply`, not silently; if it is, fix the name
in `kill_switch.tf` (`kill_switch_hosting_permissions`). `roles/billing.projectManager` also
carries the permission to *re-link* billing; no predefined role is narrower, and a custom role
holding `deleteBillingAssignment` alone would be a second thing to verify.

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
| `monthly_budget_usd` | prod 50, dev 10 | Q4 |
| `budget_alert_thresholds`, `step_two_ratio`, `step_three_ratio` | 50/90/100%, 1.2, 2.0 | Q4 |
| `budget_currency` | `USD` | Must match the billing account's currency |
| `usage_thresholds` | prod 25 GiB/h Hosting, 100 GiB Storage, 100k requests/h; dev 5 GiB, 10 GiB, 10k | **Starting figures, not decided**: Q4 fixes only the budgets. Tune after a month of data |
| `enable_hosting_usage_alert` | `true` | See above |
| `kill_switch_dry_run` | prod `false`, dev `true` | Dev is dry-run until the owner turns it off (the drill). Prod live from the first apply |
| `designer_site_ids` | `<project>-designer` | H2 creates the sites; its IDs must match |
| `kill_switch_max_instances` | 1 | |

### Run the drill on dev before prod's first deploy

Prod's kill switch is **live** by default (`kill_switch_dry_run`: prod `false`, dev `true`), by the
owner's decision. Run `docs/hosting/kill-switch-drill.md` on dev **before prod's first
deploy**, so the function is proven before it can act on real money.

### First apply of cost control

On an existing bootstrap, `terraform apply` adds all of this. Three things to know:

1. **Budgets need a quota project.** The Budgets API rejects a call without one when you run
   as a user. Before `apply`: `export GOOGLE_BILLING_PROJECT=<the ops project ID>` and
   `export USER_PROJECT_OVERRIDE=true`. The ops project's `billingbudgets` API is enabled by
   this same root, so on a **brand-new** bootstrap run
   `terraform apply -target=google_project_service.ops` first, then the full `apply`.
2. **Monitoring's service agent** (`service-<ops project number>@gcp-sa-monitoring-notification`)
   may not exist until the first Pub/Sub channel is made, and Terraform grants it
   `pubsub.publisher` on the topic. If the first apply refuses that grant, apply again.
   **[verify]**
3. **Billing publishes to the topic as Cloud Billing itself.** Google's documentation says the
   budget's creator needs rights on the topic and Billing needs no grant. If budget messages
   never arrive in the drill, this is the first suspect. **[verify]**

### After a step fires

You will have an email (steps 1 and 2: the budget or usage alert) and a log line.

| What happened | How to see it | What to check | How to undo |
|---|---|---|---|
| **Step 2**: the designer site is disabled | `gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="kill-switch"' --project OPS --freshness=1d`: an `ACTED` line, `step: disable-site`, with the reason. The site returns 404; the landing page is up | **Why** the spend rose: Billing, Reports, by service, for that project, and Hosting's usage page. Do not restore while the traffic is still arriving: the next message disables it again | Publish the previous release back: `docs/hosting/kill-switch-drill.md`, "Restore the site", or run the dev or release deploy workflow (H5) |
| **Step 3**: the project's billing is unlinked | `ACTED`, `step: unlink-billing`; `gcloud billing projects describe PROJECT` shows `billingEnabled: false`. Everything in that project has stopped; ops, backups and the other environment have not | The cause, as above. **Act within the hours Google allows before resources may be deleted [verify the timing, §14]** | `gcloud billing projects link PROJECT --billing-account ACCOUNT`; services resume in minutes; then restore the site as above and run `terraform plan` (it must be clean) |
| The function itself failed | An `ERROR` `step failed` line, with the HTTP status. Pub/Sub redelivers, so a transient fault clears itself | If it repeats, the function's roles or the API enablement (ops needs `firebasehosting` and `cloudbilling` enabled) | Fix and let the redelivery land, or publish the message again by hand (it is idempotent) |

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
| 5 | Make a GitHub token | A fine-grained token for this repository with **Administration: read and write** (environments need it), exported as `GITHUB_TOKEN` for the apply only. It is never stored, and never written to a file |
| 6 | Write your values | `cp terraform.tfvars.example owner.auto.tfvars`, then fill it in. `*.auto.tfvars` is git-ignored |
| 7 | First run | The commands below |
| 8 | Add the Workspace alias | In the Workspace admin console, add `u8g2gl.com` as a domain alias. Google shows a verification TXT value: put it in `workspace_verification_txt` and apply again. The MX, SPF and DMARC records are already managed here |
| 9 | Point the registrar at Cloud DNS | For each domain, set the name servers to the `name_servers` output. Then add the `ds_records` output at the registrar to switch DNSSEC on. Do this **once** for each domain |
| 10 | Accept the Firebase terms | If Terraform cannot (§13.5, "verify"), H2 says exactly where to click |
| 11 | After H2 | Put Firebase's A records into `hosting_a_records` (and any verification or challenge records into `additional_records`), then apply again |

### Step 4: the creator roles

As a Workspace super-admin, replacing the placeholders. `YOUR_GOOGLE_ACCOUNT` is the
account you will run Terraform as:

```bash
ORG=$(gcloud organizations list --format='value(ID)')

gcloud organizations add-iam-policy-binding "$ORG" \
  --member="user:YOUR_GOOGLE_ACCOUNT" --role=roles/resourcemanager.folderCreator
gcloud organizations add-iam-policy-binding "$ORG" \
  --member="user:YOUR_GOOGLE_ACCOUNT" --role=roles/resourcemanager.projectCreator

# Linking projects to billing needs the billing user role on the account.
gcloud billing accounts add-iam-policy-binding BILLING_ACCOUNT_ID \
  --member="user:YOUR_GOOGLE_ACCOUNT" --role=roles/billing.user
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
terraform plan                     # read it: three projects, a folder, a bucket, DNS
terraform apply

# Move the state into the bucket it just created.
cp backend.tf.example backend.tf   # then put the state_bucket output in it
terraform init -migrate-state      # answer yes
terraform plan                     # must show no changes
```

Once `terraform plan` shows no changes, remove the local `terraform.tfstate` and its
`.backup`, and commit `backend.tf` (it holds a bucket name, not a secret).

## Later runs

```bash
cd infra/bootstrap
export GITHUB_TOKEN=...
terraform plan
terraform apply
```

Run it after: a Workspace verification value arrives (step 8), H2 supplies Firebase's
addresses (step 11), cost control lands (its first-apply notes are above), or `deploy_grantable_roles` is amended. The
`terraform output` command prints `name_servers`, `ds_records`, `project_ids`,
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
| The owner's Folder Creator, Project Creator and Billing User grants | The bootstrap cannot grant its own runner its rights | Step 4 |
| The GitHub token that applies this root | It is the owner's credential and is never stored | Step 5 |
| `u8g2gl.com` as a Workspace domain alias | The Workspace admin console | Step 8 (its DNS records are managed here) |
| The Firebase terms of service for a new project | **Unverified** whether `google_firebase_project` covers it | Step 10, resolved in H2 |
| The GitHub OAuth apps, one per environment, and their secrets | The GitHub provider cannot create OAuth apps | Before H6, with its own steps |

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
| GitHub settings: the `production` environment, its reviewer, release-tag-only deploys | `github_repository_environment.production` and `github_repository_environment_deployment_policy.production_tags` |
