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

**Not here yet:** budgets, Pub/Sub topics, the kill-switch function and the backup bucket
(§13.1) are H1b's, and the resources the workload layer owns are H2's. `projects.tf`,
`state.tf` and `identity.tf` carry marked places for them.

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
addresses (step 11), H1b lands, or `deploy_grantable_roles` is amended. The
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
| Budgets, Pub/Sub topics, kill-switch functions | **H1b** (placeholder in `projects.tf` and `identity.tf`) |
| The backup bucket | **H1b** (placeholder in `state.tf`) |
| GitHub settings: the `production` environment, its reviewer, release-tag-only deploys | `github_repository_environment.production` and `github_repository_environment_deployment_policy.production_tags` |
