# infra/

Terraform for the hosted designer (`docs/hosting_design.md` §13). Two layers, two
identities. Neither is applied by a workflow or an agent without explicit owner
approval; `infra-drift.yml` runs read-only plans daily.

| Folder | Layer | Who runs it | What it holds | State |
|---|---|---|---|---|
| [`bootstrap/`](bootstrap/README.md) | Bootstrap | **The owner** (Google owner account + `GITHUB_TOKEN`, with `GOOGLE_BILLING_PROJECT=u8g2gl-ops USER_PROJECT_OVERRIDE=true`) | The `u8g2gl` folder, the `ops`/`prod`/`dev` projects, the state bucket, Workload Identity Federation, deploy and drift accounts, Cloud DNS zones, budgets, usage alerts, the kill-switch function, GitHub environments, and the `protect-main` branch ruleset. The backup bucket remains deferred | `gs://u8g2gl-ops-tfstate/bootstrap/default.tfstate` |
| [`workload/`](workload/README.md) | Workload | Day-to-day: keyless **`u8g2gl-admin`** service account (1h max token, scoped to `dev`/`prod` and `workload/*` state). First-time setup may use the owner account | Firebase, both Hosting sites and custom domains, the release archive bucket, uptime checks, alerts, dashboard, the `events` Cloud Run + BigQuery usage-events service (H4b, live in dev and prod), and Identity Platform (GitHub + Google) + Firestore `(default)` in `europe-west2` + scheduled backups + `firestore.rules` (B2, live on `dev`; `prod` remains `enable_accounts = false` until requested). Saved cloud projects and storage rules remain deferred | `gs://u8g2gl-ops-tfstate/workload/dev` and `workload/prod` |

The split is the security boundary. The deploy accounts the bootstrap creates release
site content only, with roles on **their own project only**, so a bad deploy cannot
reach DNS, the state, the budgets or the kill switch (`hosting_design.md` §11.2,
§13.1). The workflows are described in [`docs/hosting/runbook.md`](../docs/hosting/runbook.md).

Both layers are checked offline in CI by the `infra-checks` job: `terraform fmt`,
`validate`, `tflint`, `terraform test` with mock providers, Node IAM/no-grants tests,
and Firestore security rules emulator tests. No check touches a real cloud resource.

## End-to-end setup order

For a fresh environment or when auditing the live setup, follow these guides in order:

1. **[`infra/bootstrap/README.md`](bootstrap/README.md)** — apply foundations (folder, projects, state bucket, WIF, budgets, kill switch, GitHub environments and `protect-main` ruleset), migrate state to GCS, and create the keyless `u8g2gl-admin` service account.
2. **[`infra/workload/README.md`](workload/README.md)** — apply `dev` (then `prod`), verify custom-domain DNS records, build and deploy the `events` usage-events image, set the Cloud Run spend cap, and enable beta phase 1 accounts on `dev` (GitHub OAuth App + Google Auth Platform Web Client + Secret Manager secrets + `enable_accounts = true`; see [`docs/hosting/runbook.md`](../docs/hosting/runbook.md), "Accounts and OAuth secrets").
3. **[`docs/hosting/kill-switch-drill.md`](../docs/hosting/kill-switch-drill.md)** — run the kill-switch drill on `dev` before the first `prod` deploy (and after any kill-switch or IAM change).
4. **[`docs/hosting/runbook.md`](../docs/hosting/runbook.md)** — configure GitHub variables/secrets, run the first dev deploy, enable usage events (`HOSTING_EVENTS_REWRITE`), and enable daily drift checks (`infra-drift.yml`).
5. **[`docs/RELEASING.md`](../docs/RELEASING.md)** — tag and release the runtime (draft GitHub Release + Arduino ZIP), CLI (staged npm publish via OIDC + passkey), and production websites.

## The workload layer and DNS

`workload/` takes its project ID, region and domain names as variables and reads no
other root's state. Hosting's DNS verification and certificate records follow one of
two paths ([the hand-over](workload/README.md#the-dns-hand-over-between-the-two-roots)):

- **External DNS (live setup for `u8g2gl.com` and `u8g2gl.org`):** Squarespace remains
  authoritative to preserve live email/MX/SPF/DKIM records. Add Firebase's
  `dns_required_updates` A, TXT and CNAME records there directly, and leave
  `BOOTSTRAP_DNS_TFVARS_JSON` unset.
- **Cloud DNS:** copy `bootstrap_dns_inputs` into the bootstrap's
  `hosting-dns.auto.tfvars.json` (`hosting_a_records` and `additional_records`) and
  re-apply bootstrap.

`scripts/hosting/generate-firebase-json.mjs` writes the Hosting headers (§11.1) that
`hosting-dev.yml` and `hosting-release.yml` deploy.
