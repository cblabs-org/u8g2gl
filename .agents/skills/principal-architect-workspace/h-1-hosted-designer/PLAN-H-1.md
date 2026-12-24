# H-1: The hosted designer, `design.u8g2gl.com`, and its landing page

The owner's request (2026-12-23), after the hosting design's 20 open questions were
settled: "Once that is complete we will move to implementation planning." The design
is [`docs/hosting_design.md`](../../../../docs/hosting_design.md), which this plan
implements and never contradicts. Section numbers below (§N) are that document's.
Nothing is built until the owner approves this plan.

## What exists today (checked in the source, `origin/main` @ `8c6572cb`)

- **The designer is served-only.** `designer/src/main.tsx` reads a session (origin and
  token) from the URL and builds a `ServedProjectFileSystem` over the local design
  server. About eight modules call the server beyond the file system: font loading
  (`/api/font/builtin`, `wasm/asset-injector.ts`), project Wasm builds
  (`/api/build/`, `wasm/editor-wasm-controller.ts`), Run (`test-run/`), the toolchain
  installer, Open and Reveal (`ui/file-actions.ts`) and sample-set removal
  (`DELETE /api/file`, `workspace.ts`). The framework editor Wasm is already a static
  file (`./framework-wasm/`).
- **The core is isomorphic.** The validator, generator, resolver, font and image
  compilers and the catalogue run in the browser. `InMemoryProjectFileSystem` exists.
  There is no File System Access, IndexedDB or cloud code.
- **The designer never generates C++ itself.** Users run `u8g2gl generate`. The hosted
  "Generate and download" (§4) is new, built on core's `generate()` and
  `compileProjectAssets()` running in the browser **[verify bdfconv's Wasm runs in a
  browser worker as it does in Node]**.
- **No infrastructure exists.** No `infra/`, no Google Cloud projects, no deploy
  workflow. CI has `ci.yml` and `release-tag.yml` (the tag check only).
- **No release tag exists** of either component. The CLI is 0.46.x; the version
  module (`cli/src/core/version/semver.ts`, #122) is merged.
- **A-1** has WO1 done; WO2 (the ZIP library) and WO3 (the sketch layout), which H7
  needs, are still to come.

## Principles

1. **The design is the spec.** A work order that finds the design wrong stops and
   reports, as rule 01 requires; it never quietly diverges.
2. **No agent touches real cloud resources.** Agents write Terraform, functions and
   workflows and test them offline: `terraform validate`, `tflint`, `terraform test`
   with mock providers, the Firebase emulators, unit tests with fakes. **Every
   `terraform apply`, deploy, account, purchase and DNS change is the owner's**, run
   from documented commands. CI deploys only after the owner approves the workflow
   and, for prod, each run.
3. **Everything is code (R4).** The only exceptions are §13.5's external inputs, each
   listed in `infra/bootstrap/README.md` with the exact step.
4. **The served designer must not change.** Every designer work order keeps
   `npx u8g2gl design` behaving exactly as today, held by its existing unit, e2e and
   scenario suites.
5. **The demo can ship before the beta** (§20), and each has a launch gate below.

## Where things live

```
infra/
  bootstrap/        Terraform root: folder, projects, state, WIF, deploy SAs, DNS, budgets,
                    kill switch, backups, GitHub settings. Run by the owner (§13.1)
  workload/         Terraform root, one state per environment: Firebase, Hosting sites,
                    Identity Platform, Firestore, Storage, rules, functions, BigQuery,
                    monitoring. Applied by CI with WIF
  modules/          Shared Terraform modules, if two roots need one
services/           Cloud Run functions, TypeScript, one folder each, tested with Vitest:
  kill-switch/      Budget and usage Pub/Sub handler (§14)
  events/           The events endpoint (§9.1)
  accounts/         Blocking functions, account deletion (§8)
  projects/         Revision thinning, blob clean-up (§7.1)
landing/            The landing page, static (§5.3)
designer/           Gains a static build mode (H3) beside the served one
.github/workflows/  hosting-dev.yml, hosting-release.yml, infra-drift.yml
docs/hosting/       Runbook, restore procedure, kill-switch drill
```

`services/` and `landing/` are new top-level folders. `services/` follows the CLI's
TypeScript standards; neither ships in a component, so neither bumps a version.

## Work orders

The numbers follow the design's §20 outline, which the design already cites (H6 for
identity, H8 for readiness, H10 for the Arduino sketch). Work orders §20 had as one are
split with a letter: H1b (cost control), H4b (events), H9a (landing page) and H9b (docs).

Each is one PR to `main`, merged with a merge commit (rule 04). Sizes are rough: S under a
day of worker time, M one to two days, L more.

### Toward the demo

| WO | What | Done when | Depends on | Size |
|---|---|---|---|---|
| **H1** | **Bootstrap layer.** `infra/bootstrap/`: the `u8g2gl` folder and three projects (Q18); the state bucket with local-state-then-migrate (§13.2); the Workload Identity pool bound to this repository, `main` and `cli-v*` tags; one deploy service account per workload project, with roles on that project only; Cloud DNS zones for both domains, with every record: Hosting, the redirects, and the Workspace alias's MX, SPF, DMARC and verification records (§13.5); the GitHub `production` environment with the owner as required reviewer, through the GitHub provider. The README lists every external input with its exact command. | `terraform validate`, `tflint` and `terraform test` (mocked providers) pass in CI; the README's owner steps are complete; a reviewer can trace every §13.1 bootstrap item to a resource | — | L |
| **H1b** | **Cost control (§14).** In the bootstrap root: a budget per workload project at Q4's figures, Pub/Sub topics, usage alerts (Hosting bytes, Storage bytes, function calls). In `services/kill-switch/`: step 2 publishes a `SITE_DISABLE` release of the `designer` site, and step 3 unlinks billing from that one workload project. Idempotent, logged, and unable to touch the ops project. A drill procedure in `docs/hosting/kill-switch-drill.md`, run by the owner against dev by publishing a test message. | Unit tests cover each step and threshold with faked Google APIs, including "never the ops project"; the function's own identity has only the two permissions it needs; whether Hosting usage reaches Cloud Monitoring fast enough is answered **[verify]**, and the design updated if not | H1 | M |
| **H2** | **Workload layer.** `infra/workload/`: the Firebase project and web app, both Hosting sites with custom domains, the `firebase.json` headers generated in CI (§11.1, demo policy), the release archive bucket, uptime checks and the monitoring dashboard (§16.1), one state per environment. | Validate, tflint and mocked tests pass; the generated headers match §11.1 for the demo, with no Google endpoints yet; a plan against dev is in the PR, run by the owner | H1 | M |
| **H3** | **Static designer build.** A host seam: one `DesignerHost` the designer is given, with a served and a static implementation, so no module calls `/api/*` directly. A static Vite build (`npm run build:static`) that serves built-in fonts as generated files, loads the framework Wasm, hides Open, Reveal, the toolchain and Run, and replaces a project Wasm build with the hand-off screen (§4). Bundled samples. The bundle size measured and limited in CI. | All existing designer suites pass unchanged in served mode; a static e2e suite opens each sample, edits it and sees the canvas redraw; a test loads the static build and asserts **no request leaves its origin**; the first-visit size is reported in the PR and the CI limit set just above it; CLI PATCH bump | — (runs beside H1) | L |
| **H4** | **Demo mode.** First, a Wasm loader that runs under §11.1 (H3 found `new Function` needs `'unsafe-eval'`): load the editor as an ES module instead. Then the in-memory project, seeded from a sample or empty, with "Nothing is kept" (§10); **Generate and download a zip** on core's `generate()` in the browser; "Keep this project" offering the zip; a disabled "Join the beta" until the beta opens. | Static e2e: open a sample, change it, download, and the zip's `generated/` equals `u8g2gl generate` on the same project, byte for byte; no outside requests; CLI PATCH bump | H3 | M |
| **H4b** | **Understanding users, demo half (§9).** `services/events/` with its fixed event list, validation, size limit, rate limit, no IP kept (request logs included) and a native spend cap, and left out of the kill switch's request alert so a flood can't take the designer offline; the BigQuery dataset, and the scheduled job that strips identifiers after 13 months (§9.2); the designer's cookie-free event client; BigQuery views for the funnel, which the Looker Studio report reads. | Unit tests refuse every malformed event and keep no IP; an emulator or fake test writes and strips rows; the static e2e sees the events fire and still no request off its origin except `/api/events` on its own; the report itself is the owner's (it can't be code), pointed at the views | H2, H4 | M |
| **H5** | **Releases (§12).** `hosting-dev.yml`: every merge to `main` deploys both sites to dev (Q6). `hosting-release.yml`: on a `cli-v*` tag, `release-version.mjs check`, pack the CLI, take the designer and Wasm **from the packed artefact**, upload to the archive, assemble `/`, `/beta/`, `/vX.Y.Z/` and `/vX.Y/` (Q9, Q12), deploy to dev, smoke-test, wait for the owner's approval, deploy to prod. `infra-drift.yml` runs `terraform plan -detailed-exitcode` daily, read-only (§13.3). Rollback in the runbook. **Narrows the deploy accounts' roles** to what the workflows use (H1 left them broad until the resource list existed). | The site assembly is a tested script (fixture tags in, a tree out, every rule in Q9 and Q12 covered); workflows pass `actionlint`; the first real dev deploy is run by the owner and recorded | H2, H3 | M |
| **H9a** | **The landing page and its notice (§5.3, Q19).** `landing/`: what U8G2GL is, Try it now, Join the beta (says "coming soon"), Use it locally, the Learn section, real-hardware photos; Google Analytics behind a consent banner (Q7); the **privacy and cookie notice**, drafted for the owner, naming the owner as controller with a project contact address (§10). | The page passes an accessibility check and a link check; Analytics loads only after consent, tested; the notice draft is in the PR for the owner, marked "not reviewed by a lawyer" unless the owner says otherwise | — (any time; deploys with H5) | M |
| **H9c** | **The landing page's brand** (added 2026-12-24, after the owner approved `docs/brand/` in #149). `landing/` restyled to the brand guidelines and ordered as the landing-page plan: new hero, how it works, all four tutorials with their finished screens, the credit to Oli Kraus and U8g2, proof points, the CB Labs credit, the link-preview image. Consent and the security policy don't change. | The landing tests pass in three engines, light and dark; every proof point has its evidence; the consent tests pass unchanged; the owner approves the screenshots | H9a, and #151 (text one row low) for the screens | M |

**Demo launch gate.** H1, H1b, H2, H3, H4, H4b, H5, H9a and H9c merged; the owner has applied the bootstrap and workload,
run the kill-switch drill on dev, approved the notice, checked the ICO fee, and created
the first `cli-v<next>-beta.1` tag (Q9). The demo is then live at `design.u8g2gl.com`
with the landing page, and Join the beta says "coming soon".

### Toward the beta

| WO | What | Done when | Depends on | Size |
|---|---|---|---|---|
| **H6** | **Identity (§8).** Identity Platform with GitHub, Google and email links, one setup per environment (Q5); `authDomain` on the designer's own domain (§8.5); `services/accounts/` blocking functions (refuse passwords, the single `beforeCreate` control point, open sign-up); App Check; enumeration protection; the sign-in screens with **GitHub and Google first** and the spam-folder note (Q17); the optional "What are you building on?" question and the separate, unticked email consent; account deletion (§8.9). The Firebase SDK loads only when sign-in is chosen. | Emulator tests for every blocking-function rule and for deletion removing `users/{uid}/**` and `projects/{uid}/**`; the demo path still makes no outside request; the default email action handler works with no REST patch, or the PR says what's needed **[verify the phantom-key question]**; delivery of a sign-in email to Gmail, Outlook and iCloud is checked by the owner and recorded | H2, H4 | L |
| **H7** | **Project storage (§7).** `DirectoryProjectFileSystem` for Chromium; `CloudProjectFileSystem` with the per-user content-addressed layout (Q11), the write rule on the version rank (Q12, `toRank()`), conflict handling; Firestore and Storage rules, deployed by Terraform; `services/projects/` revision thinning and blob clean-up (Q11); the backup bucket in the ops project (H1 left only a marker) and scheduled exports to it (§16.2); the kill switch's storage lock step (§14). Both new file systems pass the existing `ProjectFileSystem` contract tests. | The contract suite passes for both; rules emulator tests cover another user's data, size and count limits, write-once blobs, immutable revisions and a lower `writerRank`; the thinning and clean-up jobs are tested against fixtures, including the 7-day grace; a restore from backup is rehearsed by the owner on dev and recorded | H6 | L |
| **H10** | **Download as an Arduino sketch (Q14).** The `.ino`, the generated files in A-1 WO3's layout and a README naming the two libraries; a CI job that downloads a sketch from the dev build and compiles it with `arduino-cli` for an ESP32 against the release's ZIP library. | The CI job passes on every merge; the downloaded sketch equals what A-1 WO3's `init` and `generate` produce for the same project | H4, **A-1 WO2 and WO3** | M |
| **H8** | **Beta readiness.** The CSP widened to exactly the sign-in and storage endpoints, measured (§11.1); the terms of use, the full privacy notice and the record of processing, drafted for the owner (Q19); the runbook (§16.3); Join the beta switched on; a full kill-switch drill on dev including the storage lock. | Every §11.2 mitigation is traced to a test or a recorded drill; the notices are in the PR for the owner; the drill and the restore test are recorded with dates | H6, H7, H10 | M |
| **H9b** | **Docs and specs.** The `[UD-2]` amendment in `ui_spec.md` (served-first stands; a hosted static designer now exists alongside it); the tutorials' browser route: "Start in your browser" for tutorials 1–3, their finished projects as demo samples, their scenarios run against the static build (Q20); the README's "Try it in your browser" link. | The `[UD-2]` amendment is approved by the owner (Tier 1); the tutorial scenarios pass against both builds in CI | H4 (tutorials), D-1's tutorials 2–3 | M |

**Beta launch gate.** H6, H7, H8, H9b and H10 merged; the owner has approved the notices and the terms,
seen the drill and the restore test recorded, and approved the first prod deploy with
Join the beta switched on. **H10's compile job must be passing (Q14).**

## Order and parallel work

```
H1 ──┬── H1b
     └── H2 ──┬── H4b
H3 ──┬── H4 ──┘    └── H5 (needs H3 too)
     │
H9a (any time)

H2 + H4 ── H6 ── H7 ──┐
H4 + A-1 WO2/WO3 ── H10 ── H8
H4 + D-1 ── H9b
```

- **Start together:** H1 (`infra/`) and H3 (`designer/`) touch disjoint files. H9a
  (`landing/`) can run at any time.
- **Overlap to manage:** H3, H4, H4b, H6, H7 and H10 all change the designer and each bump the
  CLI's PATCH, so they run one after another, never side by side.
- **H4b and H9c can run side by side** (`designer/` and services against `landing/`). They share only
  the generated `landing/privacy.html`, which is regenerated, never merged by hand.
- **Outside dependencies:** H9c waits for #151; H10 waits for A-1 WO2 and WO3; H9b's tutorial part waits
  for D-1's tutorials 2–3.

## What the owner does

These are never done by an agent. Each has its exact command or steps in the README or
runbook of the work order that needs it.

| When | Owner action |
|---|---|
| Before H1 is applied | Confirm both domains are registered; grant themselves Folder Creator and Project Creator on the organisation; note the billing account ID |
| After H1 merges | Run the bootstrap `apply`; point the registrar's name servers at Cloud DNS; add `u8g2gl.com` as a Workspace domain alias; accept the Firebase terms if Terraform can't (§13.5) |
| After H1b merges | Run the kill-switch drill on dev |
| H5 | Approve the new deploy workflows; approve each prod deploy |
| Before the demo | Review the privacy and cookie notice; check the ICO fee; create `cli-v<next>-beta.1` |
| Before H6 is applied | Create the two GitHub OAuth apps (one per environment) and store their secrets as the README says |
| Before the beta | Check email delivery; review the terms and full notice; run the restore test and the full drill; approve the prod deploy that opens Join the beta |

## Approvals this plan asks for

- **CI downloads:** Terraform, `tflint`, `actionlint`, `firebase-tools` (with the Java
  runtime its emulators need) and, for H10, `arduino-cli` and the ESP32 core (already
  approved with A-1's WO4; H10 reuses it). All from their official sources, pinned by
  version and checksum.
- **New deploy workflows** with Workload Identity Federation to Google Cloud (H5).
  They can deploy to dev on their own and to prod only after the owner approves the
  run.
- **New top-level folders** `infra/`, `services/` and `landing/`.

## Versions

H3, H4, H4b (the event client), H6, H7 and H10 change the designer, which ships in the
CLI, so each PR bumps the CLI's PATCH once (rule 03). Generated output does not change
in any of them; H4's zip is checked against `u8g2gl generate` instead. `infra/`,
`services/`, `landing/` and the workflows ship in neither component and bump nothing.
No runtime or schema change. The first beta tag is the owner's (Q9).

## Risks

| Risk | What this plan does about it |
|---|---|
| H3's host seam touches many designer modules | It goes first among the designer work, alone, held by the full served suites; behaviour in served mode must not change |
| `generate()` or the font compiler doesn't run in a browser worker | H4 checks first and reports before building on it; if bdfconv's Wasm can't run there, the demo zip falls back to the font sources plus a note to run `u8g2gl generate` |
| Hosting usage reaches Cloud Monitoring too slowly for step 2 | H1b measures it; if so, step 2 for Hosting is budget-driven only, as §14 allows, and the design says so |
| The first-visit size is larger than the design's 3 MB guess (Monaco) | H3 measures it; the cost estimate (§15) is updated with the real figure before the demo launch gate |
| Infrastructure grows past the product, as IndexCreator's did | No custom shell machinery: plain Terraform roots, documented owner commands, and nothing in §13.4 |

## Decisions for the owner

- **Q1, the plan as a whole:** approve the fifteen work orders, the two launch gates and the order.
- **Q2, the CI downloads and the deploy workflows** listed under Approvals.
- **Q3, the new top-level folders** `infra/`, `services/` and `landing/`, or other names.
- **Q4, a demo-first launch:** open the demo as soon as its gate is met (recommended),
  or hold everything until the beta gate.
