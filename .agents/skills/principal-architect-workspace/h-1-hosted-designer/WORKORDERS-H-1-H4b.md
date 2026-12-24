---
name: h-1-h4b
description: Work Order H4b of H-1 — anonymous usage events from the hosted designer (a fixed list, no identifiers, no IP kept), the events service on Cloud Run, its BigQuery dataset, funnel views and identifier-stripping job, and a re-check of the privacy notice
complexity: architect
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.
- **You never touch real cloud resources.** No `terraform apply` or real `plan`, no deploy, no
  `gcloud`, `bq` or `gh` command that changes anything.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval of the
plan, H4b included ("approved", 2026-12-23), is in its status log on main (rule 00). Check it there
before starting; if it isn't on main, stop and report.

**Read first:**
- `docs/hosting_design.md` §9 (all of it), §10, §11.1 and §14;
- [PLAN-H-1.md](PLAN-H-1.md): "Principles" and H4b;
- the Completion Reports of H1b (kill switch), H2 (workload root), H4 (demo mode) and H5 (deploy
  workflows) beside this file;
- `designer/src/host/`, `designer/src/static/`, `designer/scripts/check-host-seam.mjs`,
  `designer/e2e/static/`;
- `services/kill-switch/` (the pattern for a service: layout, lint, tests, how Terraform packages it),
  `infra/bootstrap/kill_switch.tf`, `infra/bootstrap/cost_control.tf`, `infra/workload/`;
- `scripts/hosting/generate-firebase-json.mjs`, `docs/hosting/privacy-notice.md`,
  `landing/site.js`.

# Where you work

- **Worktree:** `../U8G2GL-h1wo4b`, branch `u8g2gl-h1/h4b-events`, from main, no upstream. Check
  `extern/u8g2` is checked out.
- **Boundary:**
  - new `services/events/`;
  - `infra/workload/` (the service, its identity, dataset, views, scheduled job, log exclusion and
    their tests) and `infra/workload/README.md`;
  - `infra/bootstrap/cost_control.tf` and its tests: **only** step 5's alert;
  - `designer/src/**`, `designer/e2e/static/**`, `designer/test/unit/**`,
    `designer/scripts/check-host-seam.mjs`, for the event client only;
  - `scripts/hosting/generate-firebase-json.mjs`, the generator's arguments in
    `.github/workflows/hosting-*.yml`, and their tests: only the `/api/events` rewrite;
  - `.github/workflows/ci.yml`: the events service's checks, beside the kill switch's;
  - `docs/hosting/privacy-notice.md`, `docs/hosting/runbook.md`;
  - `cli/package.json`, `cli/package-lock.json`, `ChangeLog` (the PATCH bump).
  - **Not touched:** `cli/src/`, `landing/` except step 7's generated `privacy.html`, `DESIGNER_CSP`
    (`connect-src 'self'` already covers this), the deploy accounts' roles (report what is needed).
    Anything else: **stop and report**.
- **Dependencies:** the npm packages the service needs (Google's Functions Framework and BigQuery
  client, and the kill switch's lint and test tools), exact versions, with a lockfile. **None in the
  designer.** Anything beyond that: stop and ask. Don't download a BigQuery emulator.
- Ports 5470–5479 only. Load `u8g2gl-standards`. Run `node scripts/check-home-paths.mjs` before each
  commit. Verify the branch before every commit. Commits end
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- **Testing, per the owner's rule (2026-12-24):** type-check, unit and static suites and your
  service's own tests locally; the served suites are CI's. If main moves, merge it in (never
  rebase), and check the CLI version by eye.
- H9c works in `../U8G2GL-h1wo9c` (`landing/`). Never touch it, or any other worktree.

# The change

1. **One event list, in one file**, which both the service and the client are tested against. A new
   field or event is reviewed against §9.2's coarseness rule; say so at the top of the file.

   | Event | Extra field (fixed values only) |
   |---|---|
   | `demo_opened` | `sample`: a bundled sample's ID, or `empty` |
   | `sample_opened` | `sample`, as above |
   | `first_edit` | none; once per page load |
   | `project_downloaded` | `result`: `ok` or `refused` |
   | `handoff_shown` | `reason`: `cpp_widget`, `run` or another the code really has |
   | `command_copied` | none; the hand-off's `npx` command |
   | `join_beta_clicked` | none; accepted now, sent once the button is enabled |

   Every event also carries, as coarse values:
   - the designer version;
   - browser family and screen size band, each from a short list;
   - the referring site's **host name only**;
   - `utm_source`, `utm_medium`, `utm_campaign` and `utm_content`, from an **allow-list** in the same
     file. Any other value is stored as `other`: a campaign tag is text a stranger controls, and
     could carry an identifier. `utm_content` allows `hero`, `ways-in` and `tutorial-1` to
     `tutorial-3`. The runbook says how the owner adds a campaign.

   **No identifier of any kind**, session or page-load IDs included. The funnel is therefore counts
   and proportions, never one visitor's path (§9.2).
2. **The client, through the host seam.**
   - Only the static host sends events. **The local designer (`npx u8g2gl design`) never does**, and
     a test proves it.
   - It sends only when served from `design.u8g2gl.com` or `design.dev.u8g2gl.com`, so a fork's own
     copy sends nothing. Tests get in through an explicit hook that isn't in the production build.
   - `POST /api/events` on its own origin, with no cookies or credentials, and nothing stored on the
     device.
   - Failure is silent and never delays or breaks the page: no retry queue, no visible error.
   - `check-host-seam.mjs` allows this one route in the one new file, and still fails for any other.
3. **The service, `services/events/`.** Validates everything on its own, trusting nothing from the
   client:
   - exact event names, fields and values; unknown fields refused; a small body limit; `POST` and the
     right content type only; no CORS headers;
   - **the server sets the time**, cut to the hour;
   - older designer versions stay online for good at `/vX.Y.Z/`, so events may be added to the list
     but never renamed or given a new meaning;
   - a global rate limit per instance, and a low instance limit, so the monthly cost has a ceiling.
     Work that ceiling out and report it, BigQuery writes included. Don't store or log IP addresses
     in order to rate-limit;
   - writes to BigQuery; if that fails, the event is lost and the visitor never knows.
4. **No IP address is kept anywhere, logs included.** Cloud Run's automatic request logs record the
   caller's IP address and user agent, which would break the notice's promise. Exclude this
   service's request logs from storage in Terraform, make sure the service's own logs never contain a
   request, and test both. Check whether Firebase Hosting or Cloud Functions logs hold them too, and
   report what you find.
5. **A flood of events must never take the designer offline.** Today the "Function requests" usage
   alert counts every Cloud Run service in the project and triggers the kill switch, which disables
   the designer site. With a public endpoint, anyone could use it to switch the demo off cheaply.
   Take this service out of that alert, and rely on the instance limit, the rate limit and the native
   spend cap; add an email-only alert for it. Tests show that the alert leaves this service out and
   still covers every other one.
6. **Terraform (workload root), applied by the owner.** In `europe-west2`:
   - the service, with an identity that can only add rows to the one table;
   - the dataset and table, partitioned by date, with no expiry;
   - **views** for the funnel, by day, campaign and version, for the owner's Looker Studio report;
   - the scheduled job that removes identifiers after 13 months (§9.2). Our own events have none
     yet, so today it covers only Google Analytics' export (`user_pseudo_id`, and any other
     identifier you find in the export's schema). It stays off until the owner supplies the export's
     dataset name;
   - public access to the service, as a Hosting rewrite needs it. Report whether an organisation
     policy could block that;
   - the native spend cap as a console step in the README (§13.5).
   - **The Hosting rewrite is off by default** and turned on by one setting per environment, because
     a deploy that names a service which doesn't exist yet would fail. The runbook gives the order.
     Report whether the deploy account needs another role for it; don't add one.
7. **The privacy notice** (`docs/hosting/privacy-notice.md`): compare every statement about the
   designer with what the code now does, and correct the notice, not the code, unless the code breaks
   §9. List each change for the owner. Then regenerate `landing/privacy.html` with
   `landing/scripts/build-privacy.mjs`; if H9c changes that file first, merge main and regenerate.
   It stays marked "Draft. Not reviewed by a lawyer."
8. **Version.** Bump `cli/package.json` to the next unreleased PATCH once, with a `ChangeLog` line
   (rule 03). Generated output must not change.

**Done when:**
- unit tests refuse every malformed event, and show nothing from the request but the listed fields
  is written;
- a fake BigQuery client shows rows written. The view and stripping SQL can't be run offline, so list
  the exact commands the owner runs on dev to check them;
- the static suite sees each event fire, sees no other new request and nothing leaving the origin,
  and passes with the endpoint missing, slow or failing;
- the Terraform tests pass for both roots;
- the first-visit size stays under the CI limit of 1,250,000 B (it was 1,225,651 B before H4 merged
  main). If it doesn't, stop and report; don't raise the limit.

# Before you commit

You can't reach the owner directly. You may commit on your branch as you go. When the checklist is
done, write the Completion Report, then stop and report to the Principal Architect: the final event
list, an example stored row, where IP addresses could still appear, the cost ceiling, the changes to
the notice, the owner's steps in order, the size, and test results.

# Completion Report

**Status: complete, awaiting review.** Branch `u8g2gl-h1/h4b-events`, main @ `7d8523ed` merged in, CLI
0.47.7, not pushed. Nothing was applied, planned against a real provider, or deployed.

## What was built

- **`services/events/`**: the list (`src/event-list.ts`), validation, rate limit, BigQuery write.
- **The client**: `designer/src/host/usage-events.ts` (sending) and `designer/src/static/demo-usage.ts`
  (when). Only `StaticHost` has a recorder, and only at the two hosted addresses.
- **Workload root**: `events.tf`, `events_data.tf`, `sql/`. **Bootstrap**: `events` left out of the
  function alert, and an email-only alert for it.
- **Hosting route**: `--events-rewrite`, from the environment variable `HOSTING_EVENTS_REWRITE`, off
  by default. The release rehearsal never turns it on.
- The privacy notice, the runbook ("Turn on usage events", "Add a campaign", "Usage events are being
  flooded"), CI, 0.47.7.

## Decisions to review

1. **`front-door.ts` answers before Google's Functions Framework does.** Shown by experiment: the
   framework parses every body first, and logs the text of a malformed one.
2. **No test hook.** The WORKORDER allowed one; instead the static suite opens the real host name with
   every request answered locally, so it tests the build that ships.
3. **`sample_opened` is told from `demo_opened` by a `#chosen` fragment**, added by the chooser and
   removed on arrival. The referrer cannot tell: `index.html` sends none.
4. **One small instance, one request at a time.** A flood therefore crowds out genuine events. The
   designer is unaffected.
5. **The service's role is custom, with one permission** (`bigquery.tables.updateData`).
6. **`no-grants.test.mjs` was narrowed** from "no grant" to an exact list of grants and roles.

## Test results (after merging main)

| Suite | Result |
|---|---|
| `services/events` lint, build, tests | clean; 115 passed (run before the merge, which does not touch it) |
| Designer type-check; unit | clean; 553 passed |
| Static suite, three engines | 82 passed, 2 skipped (the size test, Chromium only) |
| Terraform: bootstrap; workload | 41 passed; 25 passed (before the merge, which does not touch them) |
| Landing, hosting scripts and workload source scans | 60 passed |
| CLI | 4129 passed (before the merge); no golden changed |
| First visit | 1,225,929 B of 1,250,000 B |

Removing the bootstrap exclusion makes its test fail, as it should. **Not run:** `tflint` and
`actionlint` (not installed here; CI runs them), and the served suites (CI's).

## What only a real run can check

- All the SQL: `infra/workload/README.md`, "Check it on dev".
- That the one permission is enough to add rows, and the build account's roles are enough to build.
- That no address appears in Logs or Trace Explorer: runbook, step 8. Cloud Run samples traces and
  that cannot be turned off; what they hold is not documented.
- Whether the organisation refuses `allUsers`.
- The CPU and memory prices for `europe-west2` in the cost ceiling.
- Whether the drift identity can read the source archive object.
- In Firefox, that the referring site arrives: Playwright gives it none for a page it answers itself.
  A page from a real server had one.

## Dead ends

- Telling a chosen sample by its referrer (decision 3).
- Searching the local designer's build for `/api/events`: its own file-change stream has that path.
  The test looks for the sender's other text instead.

## Outside the boundary

**Touched, slightly:** `ci.yml`'s path filter now covers all of `services/` and the two hosting
workflows, and it runs every `infra/workload/tests/*.test.mjs`. Nothing else.

**Needed, not done:**

- `roles/run.viewer` in `deploy_roles` (`infra/bootstrap/identity.tf`), before the route is turned on.
- `infra/bootstrap/README.md`'s table does not mention the new alert.
- `bigquerydatatransfer.googleapis.com` is not in the bootstrap's API list; the workload root enables
  it itself when the identifier job is turned on.

**Blockers:** none.
