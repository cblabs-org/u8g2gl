# Kill-switch drill (dev)

The owner's rehearsal of the cost kill switch (`docs/hosting_design.md` §14), run **against
dev only**, by publishing test messages to the kill-switch topic. It proves, in order:

1. the topic reaches the function and a message below step 2 does nothing;
2. step 2 (`disable-site` and `lock-firestore`) and step 3 (`unlink-billing`) in **dry-run** log what they would do and change nothing;
3. a usage message does step 2 (`disable-site` and `lock-firestore`);
4. step 2 for real: the **designer** site goes dark, the landing site stays up, Firestore rules switch to deny-all (`lock-firestore`), a repeat does nothing, and you can restore both;
5. step 3 for real: dev's billing is unlinked, and you can re-link it (then restore both site and Firestore rules);
6. the real alert path: the Monitoring channel delivers to the topic.

**Run this drill on dev before prod's first deploy.** Prod's kill switch is live by default
(dev starts in dry-run), so the function must be proven here first. Nothing here touches prod. Do the real steps (4 and 5) in one sitting, on a dev project you
are happy to see go dark for a few minutes, and **put dry-run back on at the end** (step 8).

Steps 1–8 passed on `dev` on 2026-12-25–2026-12-27 before the first production release, and
the full drill with **`lock-firestore`** (PR #221) passed on `dev` on 2026-12-28. Re-run this
drill on `dev` after changing kill-switch code or IAM, or when H7 adds the storage lock. Every
command below is yours to run; if one does not behave as written, stop and tell the Principal
Architect.

## Before you start

You need: the bootstrap applied with cost control (`infra/bootstrap/README.md`, "Cost
control"); `gcloud` signed in as you (or `u8g2gl-admin` for non-bootstrap commands);
`GITHUB_TOKEN` (fine-grained PAT, Administration: Read and write) for any bootstrap
`terraform apply`; `jq`; and the live dev designer address (`https://design.dev.u8g2gl.com`).

```bash
cd infra/bootstrap
export OPS=$(terraform output -json project_ids | jq -r .ops)
export DEV=$(terraform output -json project_ids | jq -r .dev)
export TOPIC=$(terraform output -raw kill_switch_topic)
export DEV_BUDGET=$(terraform output -json kill_switch_budget_names | jq -r .dev)
export SITE="${DEV}-designer"          # or your designer_site_ids override
export BILLING_ACCOUNT=...             # your billing account ID, as in owner.auto.tfvars
echo "$OPS $DEV $TOPIC '$DEV_BUDGET' $SITE"
```

The dev budget is **$15**, so 50% is `7.5`, 120% is `18` and 200% is `30`. This helper publishes a
budget message at a given cost, and another prints the function's recent log:

```bash
publish_cost () {   # publish_cost 18  -> a message saying dev has spent $18 of its $15
  gcloud pubsub topics publish "$TOPIC" --project "$OPS" --message \
    "{\"budgetDisplayName\":\"$DEV_BUDGET\",\"costAmount\":$1,\"budgetAmount\":15,\"currencyCode\":\"USD\"}"
}
kslog () {          # the function's last ten minutes, newest first
  gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="kill-switch"' \
    --project "$OPS" --freshness=10m --limit=20 \
    --format='table(timestamp.date("%H:%M:%S"),severity,jsonPayload.message,jsonPayload.step,jsonPayload.reason,jsonPayload.error)'
}
```

Logs take up to a minute to appear. The first message after a quiet period also waits for a
cold start.

## 1. A message below step 2 does nothing

```bash
publish_cost 7.5      # 50%
sleep 45; kslog
```

**Expect:** one INFO line, `below the first action threshold`, with a reason of
`budget at 50% of its limit`. No `DRY RUN` and no `ACTED` line.

## 2. Step 2 and step 3, dry-run

Dev starts with `kill_switch_dry_run = { dev = true }`. Confirm it:

```bash
gcloud run services describe kill-switch --project "$OPS" --region europe-west2 \
  --format='value(spec.template.spec.containers[0].env)' | tr ',' '\n' | grep -o '"dryRun":[a-z]*'
```

**Expect:** `"dryRun":true` for dev (the other is prod's setting).

```bash
publish_cost 18     # 120%: step 2
sleep 45; kslog
publish_cost 30     # 200%: steps 2 and 3
sleep 45; kslog
```

**Expect:** for 120%, two WARNING `DRY RUN: would act` lines: `disable-site` then
`lock-firestore`. For 200%, three: `disable-site`, `lock-firestore`, then `unlink-billing`.
Nothing says `ACTED`. Check nothing moved:

```bash
gcloud billing projects describe "$DEV" --format='value(billingEnabled)'     # True
curl -s -o /dev/null -w '%{http_code}\n' https://design.dev.u8g2gl.com/       # 200
TOKEN=$(gcloud auth print-access-token)
curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $DEV" \
  "https://firebaserules.googleapis.com/v1/projects/$DEV/releases/cloud.firestore" | jq -r .rulesetName
```

## 3. A usage message is step 2

The Monitoring incident shape, with the policy label the function reads:

```bash
gcloud pubsub topics publish "$TOPIC" --project "$OPS" --message \
  "{\"version\":\"1.2\",\"incident\":{\"state\":\"open\",\"policy_name\":\"Drill\",\"condition_name\":\"Drill\",\"policy_user_labels\":{\"u8g2gl_project\":\"$DEV\"}}}"
sleep 45; kslog
```

**Expect:** two WARNING `DRY RUN: would act` lines: `disable-site` and `lock-firestore`, reason `usage alert Drill (Drill)`.

Then three refusals, which must **not** act. Publish each and check the log:

```bash
# The ops project, named as a usage alert would.
gcloud pubsub topics publish "$TOPIC" --project "$OPS" --message \
  "{\"incident\":{\"state\":\"open\",\"policy_user_labels\":{\"u8g2gl_project\":\"$OPS\"}}}"
# A project that is not on the list.
gcloud pubsub topics publish "$TOPIC" --project "$OPS" --message \
  '{"incident":{"state":"open","policy_user_labels":{"u8g2gl_project":"not-one-of-ours"}}}'
# Garbage.
gcloud pubsub topics publish "$TOPIC" --project "$OPS" --message 'not json at all'
sleep 45; kslog
```

**Expect:** three WARNINGs: `message refused` (ops), `message refused` (unknown),
`message dropped` (garbage). No retries: the function does not repeat them.

## 4. Step 2 for real

Turn dry-run off for dev. In `infra/bootstrap/owner.auto.tfvars` add (or change):

```hcl
kill_switch_dry_run = { prod = false, dev = false }
```

```bash
# Requires GITHUB_TOKEN (Administration R/W) exported in this shell.
cd infra/bootstrap
GOOGLE_BILLING_PROJECT="$OPS" USER_PROJECT_OVERRIDE=true terraform apply     # read the plan: only the function's environment changes
```

Look at the live site first, so you know what you are about to break:

```bash
curl -s -o /dev/null -w 'designer %{http_code}\n' https://design.dev.u8g2gl.com/
curl -s -o /dev/null -w 'landing  %{http_code}\n' https://dev.u8g2gl.com/
```

Now fire step 2:

```bash
publish_cost 18
sleep 45; kslog
```

**Expect:** two WARNING `ACTED` lines: `disable-site` then `lock-firestore`. Then, within a minute:

```bash
curl -s -o /dev/null -w 'designer %{http_code}\n' https://design.dev.u8g2gl.com/    # 404: as if it never existed
curl -s -o /dev/null -w 'landing  %{http_code}\n' https://dev.u8g2gl.com/            # 200: the landing page stays up
TOKEN=$(gcloud auth print-access-token)
curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $DEV" \
  "https://firebasehosting.googleapis.com/v1beta1/sites/$SITE/releases?pageSize=2" \
  | jq '.releases[] | {type, releaseTime, version: .version.name}'
RS=$(curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $DEV" \
  "https://firebaserules.googleapis.com/v1/projects/$DEV/releases/cloud.firestore" | jq -r .rulesetName)
curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $DEV" \
  "https://firebaserules.googleapis.com/v1/$RS" | jq -r '.source.files[0].content'
```

**Expect:** the newest Hosting release is `"type": "SITE_DISABLE"`, and the active
`cloud.firestore` ruleset is the kill switch's deny-all rules (`allow read, write: if false;`).
*(On a project with no `cloud.firestore` release yet — e.g. `prod` before accounts are enabled —
a 404 is treated as already locked.)*

Repeat it, to see idempotence:

```bash
publish_cost 19.5
sleep 45; kslog
```

**Expect:** `already done, nothing to do` for both `disable-site` and `lock-firestore`, and no
second Hosting release or ruleset in the checks above.

### Restore the site

The previous release is the second in that list. Put it back (the `version` of the entry that is
**not** `SITE_DISABLE`):

```bash
PREV=$(curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $DEV" \
  "https://firebasehosting.googleapis.com/v1beta1/sites/$SITE/releases?pageSize=5" \
  | jq -r '[.releases[] | select(.type != "SITE_DISABLE")][0].version.name')
echo "$PREV"        # sites/<site>/versions/<id>
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $DEV" -H "Content-Type: application/json" \
  "https://firebasehosting.googleapis.com/v1beta1/sites/$SITE/releases?versionName=$PREV" -d '{}' | jq .type
curl -s -o /dev/null -w 'designer %{http_code}\n' https://design.dev.u8g2gl.com/    # 200 again
```

Or run the dev deploy workflow, which publishes a fresh release. It **refuses to deploy over a
`SITE_DISABLE` release** unless you say so: `gh workflow run hosting-dev.yml --ref main -f restore=true`
(a push to `main` never does). The release workflow always refuses, so restore prod with the
commands above.
After a **real** event, restore only once the cause is understood: a site back up while the
traffic is still arriving will be disabled again by the next message.

### Restore Firestore rules

Re-apply `infra/workload` for the environment (`TF_DATA_DIR=.terraform-dev` for dev,
`.terraform-prod` for prod). Terraform detects that `projects/$DEV/releases/cloud.firestore` no
longer points to the managed ruleset, replaces the release (briefly fail-closed for ~1–3s), and
restores `infra/workload/firestore.rules`:

```bash
ENV=dev   # or: prod
env TF_DATA_DIR=".terraform-${ENV}" terraform -chdir=infra/workload apply \
  -var-file="${ENV}.tfvars" -var-file="${ENV}.local.tfvars"
env TF_DATA_DIR=".terraform-${ENV}" terraform -chdir=infra/workload plan -detailed-exitcode \
  -var-file="${ENV}.tfvars" -var-file="${ENV}.local.tfvars"   # exit 0: No changes.
```

## 5. Step 3 for real

This unlinks dev's billing. Dev's resources stop. **Google may delete resources of a project
whose billing stays off [verify the timing, §14], so re-link within the minutes of this
drill.** Dev's state is rebuilt by Terraform and the deploy workflow, but do not leave it.

```bash
publish_cost 30
sleep 60; kslog
gcloud billing projects describe "$DEV" --format='value(billingEnabled,billingAccountName)'
```

**Expect:** `ACTED` for `unlink-billing` (and `already done` for `disable-site` and
`lock-firestore` if you did not restore them), then `False` and no account name. Prod and ops
are untouched; check:

```bash
gcloud billing projects describe "$OPS" --format='value(billingEnabled)'                # True
gcloud billing projects describe "$(cd infra/bootstrap && terraform output -json project_ids | jq -r .prod)" --format='value(billingEnabled)'   # True
```

Repeat it, to see idempotence:

```bash
publish_cost 31.5; sleep 45; kslog      # already done, for all three steps
```

### Re-link billing

```bash
gcloud billing projects link "$DEV" --billing-account "$BILLING_ACCOUNT"
gcloud billing projects describe "$DEV" --format='value(billingEnabled)'     # True
```

Services take a few minutes to resume. Then restore the site as in step 4 if it is still
disabled, restore Firestore rules as in step 4 ("Restore Firestore rules"), and run a bootstrap
plan (with `GOOGLE_BILLING_PROJECT="$OPS" USER_PROJECT_OVERRIDE=true` and `GITHUB_TOKEN`): it
must show **no changes** (the project's billing is in Terraform, and you have put it back).

## 6. The real alert path

The budgets and the Monitoring policies publish to the same topic. Check the Monitoring half is
wired, without causing real traffic:

1. Cloud console, Monitoring, Alerting, **Edit notification channels**, `Kill-switch topic`,
   **Send test notification**.
2. `kslog` a minute later.

**Expect:** a WARNING `message dropped`, reason `incident has no u8g2gl_project policy label`.
That proves the channel reaches the topic and the function (a test notification names no policy).
The owner-email channel's test notification should arrive in your inbox too.

The labelled path, from a real policy, is proved when a policy actually fires. To force one in
dev without traffic, lower a threshold for ten minutes:

```bash
# Requires GITHUB_TOKEN (Administration R/W) exported in this shell.
cd infra/bootstrap
GOOGLE_BILLING_PROJECT="$OPS" USER_PROJECT_OVERRIDE=true \
  terraform apply -var 'usage_thresholds={prod={hosting_bytes_per_hour=26843545600,storage_bytes=107374182400,function_requests_per_hour=100000},dev={hosting_bytes_per_hour=5368709120,storage_bytes=10737418240,function_requests_per_hour=1}}'
```

Then call the dev `events` service a few times (or open `https://design.dev.u8g2gl.com`). **Expect**,
within the metric's delay (minutes for function requests; see the README on Hosting), an email
and a `usage alert ... Function requests, dev` line in the log. Then run the same `terraform apply`
without `-var` to put the threshold back.

If the label is missing from a real incident, the function drops it with the reason above and
**the usage path does nothing**: tell the Principal Architect, because the payload field's name
was taken from documentation, not observed.

## 7. Also check once

- A budget email arrived at the owner's address when the budgets were created, or by the first
  50% crossing. Budget emails need no drill: they come from Cloud Billing, not from this code.
- Cloud console, Billing, Budgets: both budgets exist, filtered to one project each, with
  thresholds 50, 90, 100, 120 and 200%.

## 8. Put dry-run back

```hcl
kill_switch_dry_run = { prod = false, dev = true }
```

```bash
# Requires GITHUB_TOKEN (Administration R/W) exported in this shell.
cd infra/bootstrap
GOOGLE_BILLING_PROJECT="$OPS" USER_PROJECT_OVERRIDE=true terraform apply
```

Repeat step 2's `publish_cost 18` and confirm you see `DRY RUN` again for both `disable-site`
and `lock-firestore`. With `dev = true` restored in `owner.auto.tfvars`, `infra-drift.yml`
remains green (no `BOOTSTRAP_TFVARS` update is needed unless you left a permanent change in
`owner.auto.tfvars`).

## Record it

When it has run, add a dated line to the project's status log (the Principal Architect does
this): which steps passed, and anything that did not behave as written. Full drill with
`lock-firestore` passed on `dev` on 2026-12-28. Repeat again at the beta gate (H8) with the
storage lock (H7).
