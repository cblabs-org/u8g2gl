# infra/workload: Firebase, Hosting, the release archive, monitoring and usage events

The workload root (`docs/hosting_design.md` 13.1). **One root, one state per
environment** (dev and prod), no Terraform workspaces. It holds, in the
environment's workload project: the Firebase project and a web app, the two
Hosting sites (`landing`, `designer`) with their custom domains, the release
archive bucket, the uptime checks, alert and dashboard, and the
[usage-events](#usage-events) service with its database.

It never touches the ops project, DNS or the state bucket, and grants only the
few roles the usage-events service needs, on this project: a test
(`tests/no-grants.test.mjs`) lists them and fails on any other (11.2). Hosting's DNS records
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
| Usage events | [below](#usage-events) | same |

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
   alerts go to. It is never committed. You apply this root yourself: no workflow does.
   The drift check reads the same two values from GitHub variables and secrets that
   you set (`docs/hosting/runbook.md`, "Drift check").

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

## Usage events

What the hosted demo records about its own use (`docs/hosting_design.md` 9), in `events.tf`
and `events_data.tf`. The service is `services/events/`; the list of events, and of every value
one may carry, is `services/events/src/event-list.ts`.

| Resource | What it is |
|---|---|
| `events` (standalone Cloud Run v2) | Checks each event and adds a row over plain `node:http` (no Functions Framework). Public, because a Hosting rewrite reaches it unauthenticated |
| Account `events` | Its only rights: `bigquery.tables.updateData` + `bigquery.tables.get` on the one table (`u8g2glEventsWriter`), and `bigquery.datasets.get` on the `usage` dataset (`u8g2glEventsDataset`), the three permissions `tabledata.insertAll` requires. It adds rows and reads metadata only; it cannot read, change or delete any row |
| Account `events-build` | Builds the container image: logs, push to the `events` Artifact Registry repo only, and reading Cloud Build's staging bucket |
| `events` (Artifact Registry) | Docker repository holding the `events` container images (keeps the 5 most recent versions) |
| `events-request-logs` (log exclusion) | Drops the service's request logs, which hold IP addresses, before they are stored |
| `usage.events` (BigQuery) | One row per event, partitioned by day, kept for good. Terraform cannot delete it |
| `usage.funnel_daily`, `usage.funnel_steps` | Views for the Looker Studio report: a row per day, version and campaign, and the same with a row per step |
| `Remove identifiers after 13 months` (scheduled query) | Off until `analytics_export_dataset` is set. For Google Analytics' export only: our own events have no identifier. Records stripped tables in `_stripped_tables` so history is not re-scanned daily |

To turn it on: apply once (creates Artifact Registry, IAM, BigQuery, and log exclusion), build and
push the container image, then set `events_image_digest` and apply again (see the runbook,
`docs/hosting/runbook.md`, "Turn on usage events"):

```bash
REPO=$(terraform -chdir=infra/workload output -raw events_repository)
BUILD_SA=$(terraform -chdir=infra/workload output -raw events_build_service_account)
gcloud builds submit services/events \
  --project "$PROJECT" \
  --region europe-west2 \
  --config services/events/cloudbuild.yaml \
  --service-account "projects/$PROJECT/serviceAccounts/$BUILD_SA" \
  --substitutions "_IMAGE=$REPO/events:latest"
gcloud artifacts docker images describe "$REPO/events:latest" --format='value(image_summary.digest)'
```

**Save the digest in the committed `dev.tfvars` or `prod.tfvars`**, as
`events_image_digest = "sha256:..."`, and merge that change. It is not a secret, and each
environment has its own. Never put it in the git-ignored `*.local.tfvars`: the drift check reads
only the committed file, so it would report that the service should be deleted.

### The most it can cost

Anyone can call a public address, so its size is fixed and the worst month is known. **Flooded
without a pause for 31 days, about $23, before free tiers:**

| Part | Working | Month |
|---|---|---|
| CPU | one instance × 0.1666 vCPU × 2,678,400 s = 446,221 vCPU-s × $0.0000336 | $14.99 |
| Memory | 0.25 GiB × 2,678,400 s = 669,600 GiB-s × $0.0000035 | $2.34 |
| Requests | at most about 4 a second: 2 stored, and refusals are held for half a second each, one at a time. 10.7 million × $0.40 a million | $4.29 |
| BigQuery writes | at most 2 rows a second, each billed as 1 KB: 5.1 GiB × $0.01 per 200 MiB | $0.26 |
| Replies, storage | | about $0.65 |

**Check the CPU and memory prices** on <https://cloud.google.com/run/pricing> for `europe-west2`:
they are the higher of its two price bands, and were not confirmed. In the lower band the total
is about $18. The rest of a flood is refused by Cloud Run before the service starts, which is not
billed. While one lasts, genuine events are mostly lost; the designer itself is unaffected.

$23 is under prod's $50 budget but **over dev's $15**, and this spending counts towards the budget
that disables the designer at 120% ($60 and $18). The spend cap, below, stops the events first.

### Owner step: the spend cap

The Google provider cannot set one (`infra/bootstrap/README.md`, "Native spend caps"). In the
console, once per environment: **Billing, Budgets & alerts, Create budget**, following
<https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps>:

- project: this environment's; service: **Cloud Run** (the service is a plain Cloud Run container,
  not a Cloud Run function);
- amount: **the whole monthly budget, $50 for prod and $15 for dev** (owner, 2026-12-24: the limits
  are there to prevent a catastrophe, not to trim ordinary spending); turn on the cap.

Ordinary use should stay inside the free tier. At the cap Google pauses Cloud Run in that project
until the month ends or you raise it: events stop, and the designer carries on. Billing data runs
some hours late, but a flood adds under $1 a day, so little is overspent.

**When H6 or H7 adds another Cloud Run service to this project, look at this cap again: it would
pause that one too.**

### If the public grant is refused

Organisations made since May 2024 have a policy, "Domain restricted sharing"
(`iam.allowedPolicyMemberDomains`), that refuses `allUsers`. If the apply fails on
`google_cloud_run_service_iam_member.events_public`:

1. Set `events_public_grant = false` in the committed `dev.tfvars` or `prod.tfvars`, and apply.
2. Turn off the caller check on this one service, which that policy does not cover:

   ```bash
   gcloud run services update events --no-invoker-iam-check --region europe-west2 --project "$PROJECT"
   ```

   Another policy (`run.managed.requireInvokerIam`), off by default, can refuse this. The
   alternative is an exception to the first policy, for this project only.
3. Run `terraform plan`. If it wants to undo step 2, tell the Principal Architect. Do the same if
   a later apply makes events stop with HTTP 403.

### Check it on dev

None of this SQL has run against BigQuery. After "Turn on usage events" on dev, in this folder:

```bash
DEV=<dev project>

# The table and the views: your test events, then the same as counts.
bq query --project_id="$DEV" --location=europe-west2 --use_legacy_sql=false \
  "SELECT * FROM \`$DEV.usage.events\` WHERE hour >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 DAY)"
bq query --project_id="$DEV" --location=europe-west2 --use_legacy_sql=false \
  "SELECT * FROM \`$DEV.usage.funnel_daily\` ORDER BY day DESC LIMIT 20"
bq query --project_id="$DEV" --location=europe-west2 --use_legacy_sql=false \
  "SELECT * FROM \`$DEV.usage.funnel_steps\` ORDER BY day DESC, position LIMIT 20"
```

The identifier job, on a made-up export with one old day and one of today's:

```bash
bq mk --project_id="$DEV" --location=europe-west2 --dataset "$DEV:analytics_0"
for DAY in 20200101 $(date -u +%Y%m%d); do
  sed "s/\${table}/$DEV.analytics_0.events_$DAY/" sql/made_up_export.sql |
    bq query --project_id="$DEV" --location=europe-west2 --use_legacy_sql=false
done

# Twice: the second run must change nothing and not fail.
for RUN in 1 2; do
  sed "s/\${export}/$DEV.analytics_0/g" sql/strip_identifiers.sql |
    bq query --project_id="$DEV" --location=europe-west2 --use_legacy_sql=false
done

bq query --project_id="$DEV" --location=europe-west2 --use_legacy_sql=false --format=prettyjson \
  "SELECT _TABLE_SUFFIX AS day, * FROM \`$DEV.analytics_0.events_*\` ORDER BY day"
```

In the 2020 row every value that starts with `ID` must be gone, `page_location` must end at
`/page`, and `event_name`, `page_title` and `source` must remain. Today's row must be untouched. Then
remove it: `bq rm -r -f -d "$DEV:analytics_0"`.

### When Google Analytics' export exists

1. Link it in Analytics (Admin, BigQuery links) to **this project**, location **London
   (`europe-west2`)**, **daily** export only, **without** advertising identifiers and **without** the
   user-data export. The job does not clean user tables, and fails on purpose if it finds one.
2. When the first `events_` table appears, set `analytics_export_dataset = "analytics_<number>"` in
   the committed `<env>.tfvars`, and apply.
3. **This is what makes the privacy notice's 13-month statement true**: do it within 13 months of
   the first export.

BigQuery keeps deleted and changed data recoverable for 7 days, so an identifier is truly gone
about a week after the job removes it. The job looks at every old table each day, 10 MB at least
apiece, which stays inside BigQuery's free terabyte a month for about nine years.

## What Terraform cannot do here

- The spend cap on the usage-events service (above).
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

  `--events-rewrite true` adds the route to the usage-events service.

## Who applies this root

You do, with your own credentials. The deploy accounts hold no role for it and cannot grant
roles (`infra/bootstrap/README.md`, "Roles"); their workflows release site content only. A
work order that has CI apply this root must add the roles it needs to `deploy_roles` then.

## Checks (offline, no credentials)

```bash
cd infra/workload
terraform init -backend=false -lockfile=readonly
terraform fmt -check -recursive . && terraform validate
tflint --init && tflint -f compact
terraform test                               # mock providers
cd ../.. && node --test infra/workload/tests/*.test.mjs scripts/hosting/*.test.mjs
```

CI runs the same in the `infra-checks` job.

## Where H6 and H7 add to this

- **Dashboard tiles:** append to `local.extra_dashboard_widgets` in
  `monitoring.tf`. Sign-ups (H6) and storage (H7) go there.
- **Alerts:** attach new policies to `google_monitoring_notification_channel.owner`
  (output `alert_notification_channel`).
- **The sign-in handler alert:** H6 sets `alert_on_auth_handler = true`.
