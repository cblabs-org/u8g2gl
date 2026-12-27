# H-1 beta, phase 1: sign-up and your own folder

**Status: approved by the owner on 2026-12-27 ("Approve as planned"); see PROJECT.md.
Amends PLAN-H-1's "Toward the beta" (H6, H7, H8, H10). Design: `docs/hosting_design.md`.

## The owner's direction (2026-12-27)
- "to have people use the hosted service to actually open their own stuff, then it would b egood to have the sign-up for the beta."
- "Happy to keep open a zip in the demo for now. Let's plan the path to opening the beta sign-up and opening a local folder. Cloud project storage can come as a phase 2."

## What users get
| | Demo (no account) | Beta phase 1 (free account) | Phase 2 |
|---|---|---|---|
| Samples, empty project, Open a zip, download | yes | yes | yes |
| Open your own folder; save into it | no | Chrome, Edge | the same |
| Start a new Arduino sketch or PlatformIO project in a folder | no | Chrome, Edge | the same |
| Generate C++ straight into the folder | no | Chrome, Edge | the same |
| Arduino sketch as a zip | yes | yes | yes |
| Cloud projects | no | no | every browser |

Firefox and Safari have no API for saving into a folder, and both vendors oppose it.
There the page says so *before* asking anyone to sign up: use Chrome or Edge, the
local designer, or zips; cloud projects come later.
C++ widgets on the canvas and Run stay with the local designer.

## The gate is a product choice, not a lock
The designer is static files from a public MIT repository, and a folder needs no server.
A determined person could switch the feature on without an account. That costs us
nothing and exposes nobody's data, so nothing is built to prevent it.

## What phase 1 leaves out of the original H6 to H8, and why
| Left out | Why it isn't needed yet |
|---|---|
| Cloud projects, blobs, revisions, thinning, exports, restore rehearsal | Phase 2 |
| Email-link sign-in | See decision 1 |
| App Check and reCAPTCHA | Its job was to stop strangers being emailed. No emails are sent |
| Blocking functions (`services/accounts/`) | With the email provider off there is no password sign-in to refuse. Closing sign-up in a hurry is an Identity Platform setting in Terraform **[verify in B2]** |
| Account-deletion function | A user has one small profile document. The designer deletes it, then the account; the rules allow only the owner of each |
| Tagging usage events with a user ID | Off by default in the design; not needed to open |

So phase 1 adds **no new server code**: Identity Platform, one Firestore collection and its rules.

## Work orders (one PR each, `--base main`, merge commits)

### B1. Folders in the designer (`cli/src/core/project-fs`, `designer/`)
- `DirectoryProjectFileSystem` over the browser's folder API, passing the existing contract suite.
- Finds the project in the chosen folder or its `src/u8g2gl/`, by `findProject()`'s rule (shared, not copied).
- Reads only project files. Never writes outside the chosen folder.
- **Saving:** refused if the file changed on disk since it was read, with the designer's existing "keep mine / take theirs". Changes made by an IDE or git show up without a reload: the browser's folder observer where it exists, otherwise a check when the tab regains focus.
- **Generate** writes `generated/` as the CLI does: unchanged files untouched; only stale files carrying the GENERATED marker deleted; nothing written on an error. The write plan moves to core, so CLI and browser share it.
- **Newer project format:** opened read-only (Q12).
- "Reopen last folder": the folder's handle is kept in the browser, and the browser asks again. "Forget this folder" removes it.
- Behind a switch: on in dev, off in production until B5.
- *Done when:* the contract suite passes; tests on a real browser-held folder cover save, conflict, outside change, permission refused or withdrawn, and Generate equal to the CLI's byte for byte. The owner tries it on a real folder on dev.

### B2. Accounts: infrastructure (`infra/`, rules)
- Identity Platform with GitHub and Google, separately for dev and prod; allowed domains; the sign-up on/off setting.
- Firestore in London: `users/{uid}` only. Rules: you may read, write and delete only your own, with fixed fields and sizes. Emulator tests, including another user's document.
- **Kill switch:** step 2 also locks Firestore's rules, so the auto-stop covers the new service. Budgets stay at $50 and $15.
- Scheduled Firestore backups, defined in Terraform.
- *Done when:* Terraform and rules tests pass; the plan against dev is reviewed; the owner applies dev.

### B3. Sign-up in the designer (`designer/`)
- "Join the beta": GitHub, Google. One optional question ("What are you building on?") and a separate, unticked box for beta emails, as designed.
- Sign-in is a pop-up, so the open project stays in the tab. Then: "Save this project into a folder".
- Account panel: who you are, change the answers, sign out, delete my account.
- Google's sign-in code loads only when Join is chosen or a session exists. The existing test that the demo contacts nobody stays.
- *Done when:* emulator tests cover join, return, refusal, sign-out and deletion; the demo's first-visit size stays under its CI limit; it works on dev under the real security policy.

### B4. Arduino, end to end (H10)
- "New project in a folder": Arduino sketch or PlatformIO, the same files as `u8g2gl init`.
- The zip download offers a complete Arduino sketch with a short README naming the two libraries.
- CI compiles a sketch made by the hosted build for an ESP32, against the release's library ZIP. This is the owner's Q14 condition for opening the beta.

### B5. Open the beta
- Security policy widened to exactly the measured sign-in addresses.
- Drafts for the owner: terms of use, full privacy notice (accounts, the profile, "your project stays in your folder, on your machine"), record of processing.
- Landing page and "Keep this project" wording; a short "Work in your own folder" guide; the `[UD-2]` amendment in `ui_spec.md`; "Join the beta" switched on.
- Runbook: rotate the sign-in secrets, close sign-up, delete a user on request.
- *Done when:* the launch gate below is met.

## Order
B1 first: it is the riskiest and is useful to test alone. B2 beside it (no shared files).
Then B3, B4, B5 one at a time, because each changes the designer and bumps the CLI's PATCH.

## Launch gate
All five merged; on dev, the owner has joined with each provider, worked on a real folder and deleted an account; the kill-switch drill has been run with the Firestore lock; the notices and terms are approved; the Arduino compile job is green. Then the owner tags the next CLI beta and approves the production deploy.

## What the owner does
| When | What |
|---|---|
| Before B2 is applied | Create GitHub and Google sign-in apps, one of each for dev and prod (exact steps supplied); store the secrets as the README says |
| After B2 | Run the Terraform apply on dev, later prod |
| Before B5 merges | Review the notices and terms; confirm the ICO fee position now that accounts exist |
| To open | Run the drill, tag, approve the deploy |

## Cost
No fixed cost expected. Google's pricing page lists social sign-in as free up to 49,999 monthly active users. One small document per user should sit inside Firestore's free allowance **[verify at B2]**.

## Risks
| Risk | Answer |
|---|---|
| Damaging someone's real files | Refuse on any outside change; delete only marked generated files; tests on real folders; dev-only until B5 |
| The browser forgets permission between visits | Expected: one click to reopen. Persistent permission is a bonus, checked in B1 |
| Sign-in blocked by our strict security policy | Tried on dev in B3, not left for B5 |
| Chrome-only disappoints people | Said before sign-up; local designer and zips offered; phase 2 covers every browser |

## Decisions
1. **Sign in with GitHub and Google only at first (recommended).** Changes Q17, which also had email links. Dropping them removes spam-folder trouble, App Check, a server function, and losing the open project when the link opens elsewhere. Anyone with neither account can't join until email is added.
2. **Q14 stands:** the beta waits for the Arduino download (B4).

## Versions
B1, B3, B4 and B5 each bump the CLI's PATCH once. No runtime, schema, MINOR or MAJOR change.
