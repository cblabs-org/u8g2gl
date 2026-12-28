# H-1: The hosted designer and its landing page

**Status: APPROVED by the owner, 2026-12-23.** The decomposition in [PLAN-H-1.md](PLAN-H-1.md)
is approved, including its four decisions (rule 00, rule 01).

**Plan:** [PLAN-H-1.md](PLAN-H-1.md).
**Design:** [`docs/hosting_design.md`](../../../../docs/hosting_design.md), all 20 open questions
decided by the owner on 2026-12-23 (PRs #119, #124, #126).
**Base:** U8G2GL `origin/main` @ `8c6572cb`, plus #126.
**Source:** the owner, 2026-12-23: "write a complete hosting design doc … then we can go
through open questions. Once that is complete we will move to implementation planning", then
"Yes, draft H-1".

## Approved scope

Fifteen work orders, numbered as the design's §20 outline, with four split by a letter:

- **Toward the demo:** H1 bootstrap, H1b cost control, H2 workload, H3 static designer build,
  H4 demo mode, H4b events, H5 releases, H9a landing page and its privacy notice.
- **Toward the beta:** H6 identity, H7 project storage, H10 Arduino sketch download, H8 beta
  readiness, H9b docs and specs.
- **Two launch gates:** the demo opens when its eight work orders and the owner's steps are
  done; the beta only when H10's `arduino-cli` compile job passes (Q14).
- **No agent applies Terraform, deploys, creates an account or changes DNS.** Those are the
  owner's, from documented commands.

## Owner decisions (2026-12-23)

All four of PLAN-H-1.md's "Decisions for the owner" are approved: the plan as a whole; the CI
downloads (Terraform, `tflint`, `actionlint`, `firebase-tools`, pinned by version and checksum)
and the deploy workflows; the new top-level folders `infra/`, `services/` and `landing/`; and a
demo-first launch.

## Work-order ledger

| WO | Topic | Status |
|---|---|---|
| H1 | Bootstrap layer | **Done**, PR #131 ([WORKORDERS-H-1-H1.md](WORKORDERS-H-1-H1.md)) |
| H1b | Cost control and the kill switch | **Done**, PR #138 ([WORKORDERS-H-1-H1b.md](WORKORDERS-H-1-H1b.md)) |
| H2 | Workload layer | **Done**, PR #137 ([WORKORDERS-H-1-H2.md](WORKORDERS-H-1-H2.md)) |
| H3 | Static designer build | **Done**, PR #136, CLI 0.47.1 ([WORKORDERS-H-1-H3.md](WORKORDERS-H-1-H3.md)) |
| H4 | Demo mode | **Done**, PR #148, CLI 0.47.4 ([WORKORDERS-H-1-H4.md](WORKORDERS-H-1-H4.md)) |
| H4b | Events, demo half | Done, #156 ([WORKORDERS-H-1-H4b.md](WORKORDERS-H-1-H4b.md)) |
| H5 | Releases and deploy workflows | **Done**, PR #145 ([WORKORDERS-H-1-H5.md](WORKORDERS-H-1-H5.md)) |
| H9a | Landing page and its privacy and cookie notice | **Done**, PR #144 ([WORKORDERS-H-1-H9a.md](WORKORDERS-H-1-H9a.md)) |
| H9c | The landing page's brand | Done, #154 ([WORKORDERS-H-1-H9c.md](WORKORDERS-H-1-H9c.md)) |
| H6 | Identity | Approved |
| H7 | Project storage | Approved |
| H10 | Download as an Arduino sketch | Approved; waits for A-1 WO2 and WO3 |
| H8 | Beta readiness | Approved |
| H4c | Open a zip in the demo | Done, #195 |
| H9b | Docs and specs | In progress: phone fixes and sample names first, then the tutorials' browser route, held until `design.u8g2gl.com` is live |

## Status log

| Date | Event |
|---|---|
| 2026-12-23 | Plan drafted after the owner's "Yes, draft H-1". The design's references to work orders updated to the plan's numbers (notice to H9a, tutorials to H9b), and two stale lines fixed (§8.4's Q17 row, §13.6's project names). |
| 2026-12-23 | **Owner approved the decomposition.** Asked "Do you approve the H-1 plan as drafted, including the CI downloads, deploy workflows, new folders and demo-first launch?", the owner replied, verbatim: "approved". |
| 2026-12-24 | H1 and H3 workers started from main @ `164d35fb`. Work orders H1b and H2 written; both start after H1 merges and can then run side by side (H1b in `infra/bootstrap/` and `services/`, H2 in `infra/workload/`). |
| 2026-12-24 | H1 (#131), H3 (#136), H2 (#137) and H1b (#138) merged. The owner merged the batch before CI finished and asked that conflicts be fixed fast and the full suite run once on the final set. Findings carried forward: H3's Wasm loader needs `'unsafe-eval'` (fix in H4); the first visit measures 1.2 MB, not 3 MB (§15 updated); the native spend cap is a console step (§13.5); the deploy roles are narrowed in H5; the backup bucket moves to H7. Work orders H4, H5 and H9a written; they touch disjoint files and can run side by side. |
| 2026-12-24 | H9a (#144), H5 (#145) and H4 (#148) merged. The brand guidelines the owner asked for merged as #149. Asked "Shall I write the work orders for the landing page restyle and H4b?", the owner replied "yes to both" (and, on a separate question, "dropped labels should match their font", which the branding session is doing). Work orders H4b and H9c written. **H9c is new to the plan:** the owner has approved writing it, not yet starting it, and its worker waits for a go-ahead recorded here. |
| 2026-12-24 | **Owner approved starting H9c**, which was new to the plan, and H4b. Asked "Once you've merged #151 and #152, shall I start the H9c (landing page restyle) and H4b (usage events) workers?", the owner replied "152 is merged, start the H9c and H4b workers". Both start from main @ `7548ca12`. This entry is the first commit on H9c's branch and reaches main with its PR. |
| 2026-12-24 | H9c built and reviewed. The PA sent two pictures back (the hero board predated #151; the designer picture showed an empty label) and both were replaced. Asked "Are you happy with the landing page, so that I can have it committed, push the `u8g2gl-h1/h9c-landing-brand` branch and open its pull request against `main`?", the owner replied "153 merged, landing page looks great". |
| 2026-12-24 | H4b built and reviewed. Asked "Shall I add read-only Cloud Run access for the dev and prod deploy accounts, then push the `u8g2gl-h1/h4b-events` branch and open its pull request against `main`?", the owner replied "yes do that please.  Also keep the budget at 50 / 15 monthly budget.  Don't tie them too close they are there to prevent catastrophic costs, and 50/15 is easily manageable". So **dev's budget (Q4) goes from $10 to $15**, and the events service's spend caps are the whole monthly budget, not the $10 and $3 first proposed. |
| 2026-12-25 | Both sites live on dev. The owner reported that on a phone each tutorial's picture reads as belonging to the title before it, and that the tutorials start only from a local install. Asked "Shall I build this as two pull requests against `main`: first the title order, project names and phone message, then the online tutorial route, held until `design.u8g2gl.com` is live?", the owner replied "yes, please proceed". The phone message is new to the plan: at phone size the designer shows no canvas. |
| 2026-12-25 | H9b's first pull request opened (#192). The browser route built on top of it: tutorials 1 to 3 gain "In your browser" beside the local route, the landing page and tutorials link to each finished project, and the three scenarios also run on the static designer in CI. **Finding:** the online download differs from the shipped example only in the project's name and the version stamp, so a reader can reach a board without the CLI by putting it into a copy of the example. Held until `design.u8g2gl.com` is live. Left of H9b: the `[UD-2]` amendment, which needs the owner's approval. |
| 2026-12-25 | #192 merged. **Owner approved H4c, opening a zip in the demo,** which was new to the plan. Asked "Shall I build this as planned, including the "project opened" usage event and its privacy notice line, and open a pull request against `main`?", the owner replied "proceed". The zip is chosen before the designer starts because a workspace cannot change project once made, and storing the zip across a reload would break "Nothing is kept". Limits: 10 MB zipped, 25 MB and 1,000 files unpacked. **Deploy order:** the events service before the designer, or `project_opened` is refused until it is. |
| 2026-12-25 | #195 merged. The owner asked: "195 is merged, update the tutorials in 193". Tutorials 1 to 3 now say how to stop and carry on later with **Open a zip…**. |
| 2026-12-27 | **Owner approved beta phase 1** (`PLAN-H-1-BETA-PHASE-1.md`: B1 to B5, replacing H6, H7, H8 and H10 for the first beta; cloud projects become phase 2). Asked "Approve the phase 1 beta plan, with GitHub and Google sign-in only?", with the choices "Approve as planned" and "Add email sign-in", the owner replied, verbatim: "Approve as planned". So Q17's email links wait; Q14 (the Arduino download) still gates the beta. |
| 2026-12-27 | **Roles, until further notice** (the owner: "I would like you to take care of the development here, and then give me bridge prompts for the agent looking after the hosting setup and distribution ... act as the developer here and the other agent will act as the ops and hosting admin"). B2 (`infra/`) goes to the ops agent by bridge prompt; B1, B3, B4 and B5 are the developer's. |
| 2026-12-27 | B1 issued (`WORKORDERS-H-1-B1.md`). |
| 2026-12-27 | **Emailed one-time codes:** asked "When should emailed sign-in codes arrive?" (right after the beta opens, or before it opens), the owner replied: "Right after opening". Google offers emailed links only, so codes need a small server, an email service and their own plan. The beta opens with GitHub and Google. |
| 2026-12-27 | **An account button** (the owner: "if we allow signups then we should allow people to delete their accounts and log out as a minimum"). Already in B3; it also shows everything held and turns beta emails off, and B2 must leave user deletion on while sign-ups are closed. |
| 2026-12-27 | **B1 built and verified by the PA.** Suites re-run: CLI 4,624, designer unit 584, static Chromium 140. Write path read line by line. Accepted: Generate refuses to replace a file with no GENERATED marker, where the CLI overwrites it. **Not proven: the browser's own folder picker and a real folder on disk**; the owner tries that on dev, on a copy of a project. |
| 2026-12-28 | **B2 done on dev (ops); B3 issued.** B3 is part of beta phase 1, which the owner approved ("Approve as planned"). On placement, the owner, after opening the dev designer: "ok - so I just logged onto design.dev.u8g2gl.com and I can;t see any button to create an account.   We should have this up front right?" So a **Sign in** button is always at the top right, in place of the plan's quieter "Join the beta" and side-bar Account button. The owner then passed on the ops handoff that B2 is complete on dev, and B3 starts from it. Work order: `WORKORDERS-H-1-B3.md`. |
| 2026-12-28 | **B3 built and verified by the PA.** Re-run on top of main: CLI 4,678, designer unit 624, static 303 in three engines, accounts emulator suite 18, hosting and landing checks 35. Account state and provider read line by line; the served build holds none of the sign-in library. No real GitHub or Google sign-in yet: the owner tries it on dev once ops adds `--accounts true` to the dev deployment. The kill switch's Firestore lock (#221) and the draft terms and privacy text (#222) are merged. |
| 2026-12-28 | **B3 merged (#223, `44c186e5`); B4 issued.** B4 is part of beta phase 1, which the owner approved ("Approve as planned"). Asked "Start the Arduino work now, while you test sign-in?", the owner: "Start it now". Work order: `WORKORDERS-H-1-B4.md`. |
| 2026-12-28 | **B4 built and verified by the PA.** Re-run: CLI 4,709, designer unit 638, static 326 in three engines, accounts emulator suite 18, online scenarios 3, scripts, hosting and landing checks 279. The four sketches the browser tests downloaded compile for an ESP32. PA's own fix: the downloaded sketch's opening comment told the author to run `u8g2gl generate` and named `init`, though the code comes with it; the affected suites were run again after it. Not tested: a real folder picker, the Arduino IDE itself, a board, a build at a real release tag. |
| 2026-12-28 | **B4 merged (#228); B5 issued.** B5 is the last part of beta phase 1, which the owner approved ("Approve as planned"). Asked "Start preparing the sign-up opening while ops runs the release?", after being asked to try real sign-ins on dev, the owner replied: "I've tested the sign-ups on dev". They did not say which providers, or whether a folder and account deletion were included; the launch gate names all of these, so that is to be confirmed before opening. Work order: `WORKORDERS-H-1-B5.md`. It must not merge before `cli-v0.47.36-beta.1` is tagged, nor before the owner approves the terms. |
| 2026-12-28 | **Who runs it, in the notices** (the owner): "I would (a) prefer to use my github handle rather than my name (with a link to my profile) and I am not really trading as CB Labs, it is just my organisation in github for public projects." And: "yes, keep my name once in the privacy notice". "Trading as" is gone from the notices, the website and the brand guide. |
| 2026-12-28 | **B5 built and verified by the PA** (0.47.37). PA additions: the designer's tab icon (the owner's question), `utm_content=beta` in the events list, a test that signing in sets no cookies, and a test that lost a late usage event. Re-run: CLI 4,803, designer unit 708, static 332 in three engines, accounts emulator 18 (no cookies in any engine), online scenarios 3, events 117, landing and hosting 75. `cli-v0.47.36-beta.1` is live, so B5 may merge once the owner approves the terms. **0.47.37 must not be tagged until accounts are on in prod.** Open: the terms promise to ask members again when they change, and the designer cannot yet; needed before the first change after opening. The 3-year inactive-account emails are not built. |
| 2026-12-28 | **Opening:** the owner, on keeping prod sign-ups closed until later: "I actually want to open up the sign-ups when we post on the u8g2 discussion, so may as well do it now". Asked "Do you approve the terms of service and privacy notice as they now stand?" (#233: draft 2, minimum age 13, the law of England and Wales, "Not reviewed by a lawyer" left at the top), the owner: "Approve both". #233 may merge; 0.47.37 is tagged once ops has accounts on in prod. |
| 2026-12-28 | **#233 merged (B5). B6 approved and issued:** asked "Build the 'terms have changed' step for members next?", described as showing what changed and a link to the new terms, with agree or sign out, and signing out not deleting the account, the owner: "Yes, build it". `WORKORDERS-H-1-B6.md`. It must not merge before `cli-v0.47.37-beta.1` is tagged. |
| 2026-12-28 | **B6 built and verified by the PA** (0.47.38). Re-run: CLI 4,803, designer unit 715, static 339 in three engines, accounts emulator 21, online scenarios 3, scripts, hosting and landing 319, `check-package`. Two unit tests failed beside the CLI suite and passed alone: the CLI's tests rebuild the `cli/dist` the other suite runs; noted in `docs/testing.md`. Known limit, from the next change of terms: an old release address asks for its own, older version. |
