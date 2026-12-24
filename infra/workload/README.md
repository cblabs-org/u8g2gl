# infra/workload: Firebase, Hosting, the release archive and monitoring

The workload root (`docs/hosting_design.md` 13.1). **One root, one state per
environment** (dev and prod), no Terraform workspaces. It holds, in the
environment's workload project: the Firebase project and a web app, the two
Hosting sites (`landing`, `designer`) with their custom domains, the release
archive bucket, and the uptime checks, alert and dashboard.

It never touches the ops project, DNS, the state bucket or any IAM binding: a
test (`tests/no-grants.test.mjs`) fails if it does (11.2). Hosting's DNS records
are **published by the bootstrap root**; this root only says which records it
needs ([the hand-over](#the-dns-hand-over-between-the-two-roots)).

**Nothing here was applied or planned against a real provider.** The first
`plan` and `apply` are yours, on dev, below.

## What it builds, per environment

| | prod | dev |
|---|---|---|
| `landing` site | `u8g2gl.com`; `www.u8g2gl.com`, `u8g2gl.org`, `www.u8g2gl.org` redirect to it | `dev.u8g2gl.com` |
| `designer` site | `design.u8g2gl.com` | `design.dev.u8g2gl.com` |
| Site IDs | `<project_id>-landing`, `<project_id>-designer` (a bare `landing` is taken across all of Firebase) | same |
| Release archive | `<project_id>-release-archive`: `europe-west2`, versioned, uniform access, public access prevented, **no lifecycle rule** | same |
| Uptime checks | landing `/`, designer `/`, designer `/__/auth/handler`, every 5 minutes | same |
| Alert | one policy, email to `alert_email`; the sign-in handler joins it with `alert_on_auth_handler = true` (H6) | same |
| Dashboard | Hosting bytes sent by domain; uptime checks passing | same |

## Before the first plan

1. **The bootstrap is applied** (`infra/bootstrap/README.md`), so the workload
   projects exist with their APIs enabled and billing linked.
2. **You can act in the dev project.** Your own account, as the bootstrap's
   owner, is enough: `gcloud auth application-default login`.
3. **Accept the Firebase terms** if the console asks (open
   `https://console.firebase.google.com`, choose the dev project). Terraform
   cannot accept them (`docs/hosting_design.md` 13.5; unverified whether
   `google_firebase_project` covers it: if the first apply fails on terms,
   this is why).
4. **Two files, per environment, in `infra/workload/`.** `dev.tfvars` and
   `prod.tfvars` (committed) hold the public domain names. Your own values go in
   a git-ignored file:

   ```bash
   cp local.tfvars.example dev.local.tfvars
   ```

   `project_id` is this environment's entry in the bootstrap output
   `project_ids` (`terraform output project_ids`). `alert_email` is the address
   alerts go to. It is never committed. In CI (H5) the same two values come from
   the GitHub environment's variables, which the bootstrap sets.

## The first dev plan and apply

```bash
cd infra/workload
export TF_DATA_DIR=.terraform-dev          # one working directory per environment
STATE_BUCKET=$(cd ../bootstrap && terraform output -raw state_bucket)

terraform init -backend-config=backend-dev.hcl -backend-config="bucket=${STATE_BUCKET}"
terraform plan  -var-file=dev.tfvars -var-file=dev.local.tfvars -var alerts_enabled=false -out=../../tmp/workload-dev.tfplan
terraform apply ../../tmp/workload-dev.tfplan
```

`alerts_enabled=false` for now: until DNS points at Hosting and a site has been
deployed, every check fails and the alert would fire. Turn it on at the end
(step 5 below).

Prod is the same, with `TF_DATA_DIR=.terraform-prod`, `backend-prod.hcl`,
`prod.tfvars` and `prod.local.tfvars`. **Do not apply prod until dev has run
through the hand-over once.**

## The DNS hand-over between the two roots

The two roots never read each other's state. The records Firebase needs (its
ownership TXT, its certificate challenge, the Hosting addresses) are only known
after the custom domains exist, and they are published by the bootstrap root,
which owns the zones. The order, for an environment:

1. **Apply the workload root.** The custom domains are created and wait for DNS
   (`wait_dns_verification = false`, so this does not block).
2. **Read what it needs:**

   ```bash
   terraform output -json bootstrap_dns_inputs > ../../tmp/dns-dev.json   # and dns-prod.json
   terraform output dns_required_updates                                   # Firebase's own list, to read
   ```

   `bootstrap_dns_inputs` has exactly the shape of two bootstrap variables:
   `hosting_a_records` (its keys are `dev_landing`/`dev_designer` in dev,
   `landing`/`designer` in prod) and `additional_records` (ownership TXT,
   challenge CNAMEs, already quoted, dot-terminated and placed in the right
   zone).
3. **Give it to the bootstrap root.** Merge the environments you have applied
   into one git-ignored variables file there, then re-apply bootstrap:

   ```bash
   jq -s '{hosting_a_records: (map(.hosting_a_records) | add),
           additional_records: (map(.additional_records) | add)}' \
     ../../tmp/dns-dev.json ../../tmp/dns-prod.json \
     > ../bootstrap/hosting-dns.auto.tfvars.json
   cd ../bootstrap && terraform apply
   ```

   (With only dev applied, pass just `dns-dev.json`.) Re-merge both files every
   time: the variables replace, they do not add. Bootstrap publishes an A record
   for a name only when it has addresses, and merges Firebase's TXT values into
   the apex TXT set beside SPF.
4. **Wait for Firebase.** Back here, `terraform apply` again refreshes the
   domains, and `terraform output custom_domains` shows each `host_state` and
   `ownership_state`. Verification and the certificate can take from minutes to a
   few hours after the records resolve.
5. **Turn the alert on:** `-var alerts_enabled=true` (it defaults to on, so just
   drop the override), after the first deploy (H5) has put a page on both sites.

What `bootstrap_dns_inputs` deliberately leaves out: an **A record at a `www`
name** (bootstrap already publishes `www` as a CNAME to the apex, and a name
cannot hold both). If Firebase will not verify a `www` redirect domain from the
CNAME alone, tell the Principal Architect: it is a bootstrap change.

## What Terraform cannot do here

- Accept the Firebase terms of service (above).
- Anything about the sign-in handler, Identity Platform or OAuth: H6.
- Deploy site content or headers: H5 does, from `firebase.json`, generated by
  `scripts/hosting/generate-firebase-json.mjs`:

  ```bash
  node scripts/hosting/generate-firebase-json.mjs \
    --landing-site "$(terraform -chdir=infra/workload output -json hosting_site_ids | jq -r .landing)" \
    --designer-site "$(terraform -chdir=infra/workload output -json hosting_site_ids | jq -r .designer)" \
    --designer-origin https://design.u8g2gl.com
  ```

## Roles the deploy account needs for this root

For the bootstrap to narrow its list afterwards (`deploy_roles` in
`infra/bootstrap/identity.tf`). This root grants no role, so nothing is needed
from `deploy_grantable_roles`.

| Role | For |
|---|---|
| `roles/firebase.admin` (or `roles/firebase.managementServiceAgent` plus `roles/firebasehosting.admin`, unverified) | `google_firebase_project`, the web app, the Hosting sites and custom domains |
| `roles/storage.admin` | creating and configuring the archive bucket (`storage.buckets.create`, `.update`, `.getIamPolicy`) |
| `roles/monitoring.editor` | uptime checks, the notification channel, the alert policy |
| `roles/monitoring.dashboardEditor` (if `monitoring.editor` lacks dashboards: unverified) | the dashboard |
| `roles/browser` | reading the project during refresh (already held) |
| `roles/serviceusage.serviceUsageConsumer` (if `firebase.admin` lacks it: unverified) | `user_project_override` makes the APIs bill the project |

Not needed by this root, left broad for H4b, H6 and H7 to decide:
`bigquery.admin`, `datastore.owner`, `identityplatform.admin` and the function
and Pub/Sub roles.

## Checks (offline, no credentials)

```bash
cd infra/workload
terraform init -backend=false -lockfile=readonly
terraform fmt -check -recursive . && terraform validate
tflint --init && tflint -f compact
terraform test                               # mock providers
cd ../.. && node --test infra/workload/tests/no-grants.test.mjs scripts/hosting/generate-firebase-json.test.mjs
```

CI runs the same in the `infra-checks` job.

## Where H6, H7 and H4b add to this

- **Dashboard tiles:** append to `local.extra_dashboard_widgets` in
  `monitoring.tf`. Sign-ups (H6) and storage (H7) go there.
- **Alerts:** attach new policies to `google_monitoring_notification_channel.owner`
  (output `alert_notification_channel`).
- **The sign-in handler alert:** H6 sets `alert_on_auth_handler = true`.
