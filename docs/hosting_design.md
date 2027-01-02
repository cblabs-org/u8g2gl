# U8G2GL Hosted Designer: Hosting Design

**Status:** Demo phase implemented in the repository (H1–H5, H9a/H9c; offline-tested only, not
yet applied to real GCP or GitHub). Beta phase (H6–H8, H10) planned.
**Status, 2026-12-28:** the line above is the design's date. Since then the demo has gone live, and
**beta phase 1** is built: accounts, and a folder on the author's own computer (H-1 B2 to B5). Cloud
projects and email links are not. Sections 3, 4, 7, 8, 11.1 and 18 carry dated notes where what was
built differs from the design, which is otherwise kept as it was decided.
**Status, 2026-12-29 (1.0.0):** `runtime-v1.0.0` and `cli-v1.0.0` are live. `/` serves stable
`1.0.0` with no beta banner, and hosted accounts are no longer called a beta programme
(**"Create a free account"** / **"Create account"**). News and product-update emails may only go to
people whose profile record has `emailConsent == true` **and** `termsVersion` `"1"` or later.
**Date:** 2026-12-23.
**Scope:** a landing page and a hosted, no-install designer on the owner's domains, running on
Google Cloud.
**Out of scope:** the local designer (`npx u8g2gl design`), which is unchanged, and a hosted
C++ compile service, which is described only as a later stage (§17).

**Where this came from.** This document puts together:

- the hosted-designer assessment (session *Hosted designer: design and cost assessment*,
  2026-12-18), whose file was lost when its scratchpad was cleared;
- a review of IndexCreator, the owner's earlier Google Cloud application;
- the owner's rulings in chat on 2026-12-23, which are listed in §1.

Facts marked **[verify]** were not confirmed against a primary source and must be checked before
anything depends on them.

---

## 1. Summary

U8G2GL gets two websites on Google Cloud:

- **`u8g2gl.com`:** a landing page, which links to the documentation in the repository (§5.1).
- **`design.u8g2gl.com`:** the designer, as a static web app.

People reach the designer in two stages:

| Stage | Who | Sign-in | Where the project lives |
|---|---|---|---|
| **Demo** | The curious: a few minutes with a sample project or one of their own | None | **In memory only**, which the page states. Download a zip to keep it |
| **Account** | People who sign up to use it properly. Open sign-up on the live site | GitHub, Google or an email link (GitHub and Google live today) | **Chrome and Edge:** the user's own folder, edited directly. **Any browser:** cloud projects in their account (phase 2) |

The local designer stays the way to use **C++ widgets** and **Run**, which need a compiler.

**Owner rulings that shape this design (2026-12-23):**

| # | Ruling |
|---|---|
| R1 | Google Cloud is the platform, because it can carry the whole service as it grows. Cloudflare was considered and declined |
| R2 | There must be an **automatic kill switch** against runaway costs. Alerts come first, then an automatic stop |
| R3 | Keep the **layered split** between organisation and infrastructure admin and application deployment |
| R4 | **Everything is repeatable infrastructure as code.** Nothing is configured by hand |
| R5 | A **landing page**, with the designer on a separate path or subdomain. This design recommends the subdomain (§5) |
| R6 | **Accounts:** a two-stage path, demo then beta. Sign-in by GitHub, Google or email |
| R7 | **Open sign-up** for the beta to begin with |

**Running cost:** about **$3–6 a month** at launch, mostly the domains and DNS. It rises with use
to roughly **$4–7 a month** at 10,000 first visits and **$23–36** at 100,000 (§15), using the
measured 1.31 MB first visit. Each paid resource sits
behind a three-step kill switch (§14).

---

## 2. Goals and non-goals

**Goals**

1. Someone who has never installed Node.js sees U8G2GL working in seconds, and can design a
   screen for their own display.
2. People who want more can sign up, keep their work safely and use it seriously, without
   installing anything.
3. The owner learns who the signed-in users are and what they're building, with their consent.
4. The owner controls every deploy, every release and the costs.
5. The whole system can be rebuilt from the repository, apart from the few external inputs listed
   in §13.5.

**Non-goals**

- **Compiling C++ in the cloud.** That's a later stage (§17).
- **Organisations, teams, sharing with named people or a public gallery.** Each comes only when
  someone asks for it.
- **Replacing the local designer.**
- **Working offline (Q16, decided).** The hosted designer has no service worker and no offline
  mode. Anyone who wants to work locally installs the local designer (`npx u8g2gl design`), which
  runs entirely on their machine. Repeat visits stay cheap through permanent caching of hashed
  files, and a fix or the kill switch reaches every user on their next load.
- **Passwords**, which are blocked on the server (§8.4).
- **Hand-written passkeys.** They're deferred (§8.7).

---

## 3. What the designer needs today, and what a static site replaces it with

The local design server (`cli/src/node/design/design-server.ts`) provides these routes:

| Route | What it does | Hosted equivalent |
|---|---|---|
| `/api/files`, `/api/file` | List, read and write project files | A `ProjectFileSystem` per mode (§7) |
| `/api/events` | File-change events from the watcher | Demo: none needed. Folder mode: a "reload from disk" action, or Chrome's `FileSystemObserver` where it's available **[verify]** |
| `/api/editor-wasm/` | The project's editor Wasm | The **framework editor Wasm** as a static file. It draws every built-in element and layout-only widget (152 KB at the last build) |
| `/api/build/` | Builds a project's own Wasm with Emscripten (C++ widgets) | **None.** Hand off to the local designer (§4) |
| `/api/font/builtin` | Built-in U8G2 fonts | **Generated as static files at build time** |
| `/api/open`, `/api/reveal` | Open a file in the user's editor, or show it in Finder | **None.** Hidden in the hosted designer |
| `/api/test-run/*` | Run (a compiled harness) and its bug report | **None.** Run points to the local designer. The bug report becomes a pre-filled GitHub issue link |
| `/api/toolchain*` | Installs the managed Emscripten | **None** |

The validator, generator, font and image compilers and the display catalogue already run in the
browser, because the CLI is isomorphic. `InMemoryProjectFileSystem` already exists
(`cli/src/core/project-fs/`). There is no File System Access or browser-storage code yet.

**Built (H-1 B2 and B4, 2026-12-28), where it differs from the table:**

- `DirectoryProjectFileSystem` is the File System Access code.
- **File-change events** in a folder come from `FileSystemObserver` where the browser has it.
  Elsewhere, and as well, the designer looks again when its tab comes back into view. There is no
  "reload from disk" action to press.
- **Generate** writes into the folder, as the local designer does; the demo's gives a zip.

---

## 4. Capabilities by stage

| Capability | Demo | Account, Chrome or Edge | Account, Firefox or Safari | Local designer |
|---|---|---|---|---|
| Sample projects | ✅ | ✅ | ✅ | via `init` |
| New project, choose a display | ✅ | ✅ | ✅ | ✅ |
| Canvas, panel, palette, built-in widgets | ✅ | ✅ | ✅ | ✅ |
| Layout-only project widgets (no C++) | ✅ | ✅ | ✅ | ✅ |
| **C++ widgets on the canvas** | ❌ shown as placeholders, with "open in the local designer" | ❌ the same | ❌ the same | ✅ |
| **Run** | ❌ points to `npx` | ❌ points to `npx` | ❌ points to `npx` | ✅ |
| New project in the user's own folder, as an Arduino sketch or for PlatformIO | ❌ | ✅ writes what `init` writes (H-1 B4) | ❌ the browser can't open folders | `init --arduino` or `--platformio` |
| Generate C++ and download a zip | ✅ | ✅ | ✅ | writes `generated/` |
| Open a downloaded zip again | ✅ `?open=zip` (H4c) | ✅ | ✅ | unzip it, and open the folder |
| Download as an Arduino sketch | ✅ (H10, built as H-1 B4) | ✅ | ✅ | ✅ through `init`'s Arduino layout (A-1 WO3) |
| Keeps the project | ❌ in memory only, says so | ✅ the user's own folder | ✅ cloud project | ✅ the user's folder |
| Cloud projects | ❌ | ✅ optional | ✅ the way to keep work | ❌ not in H-1 (Q15); the hand-off's "Download project" moves work across |
| Works offline | ❌ | ❌ install the local designer (Q16) | ❌ the same | ✅ |

**Arduino users (Q14, decided): accounts do not open without a working Arduino
sketch download.** Arduino users are the main reason for the hosted designer, and until A-1's
flattened ZIP library exists (WO2) they have no runtime to compile against. "Working" is proven,
not assumed: CI downloads a sketch from the hosted build and compiles it with `arduino-cli` for an
ESP32 against that release's ZIP library, extending A-1 WO4's job. The sketch is the `.ino`, the
generated files in A-1 WO3's layout, and a short README naming the two libraries to install
(U8G2GL's ZIP and U8G2).

**Built 2026-12-28 (H-1 B4).** The Generate box offers the sketch, on the demo too. CI's
`designer-static` job downloads sketches from the static build in a browser, and
`sketches-arduino` compiles those zips, with only their pins filled in, for an ESP32 against the
ZIP library built from the same commit; one of them has a C++ widget. The README links to the
runtime's release, and a new PlatformIO project pins it, when the static build runs in a full
checkout with the CLI's release tag at HEAD and the runtime's tag at or before it. Any other build
links to the releases page and pins nothing.

**The hand-off to the local designer** is one designed screen, not an error. It says what the
user is missing (C++ widgets, Run), gives the `npx u8g2gl design` command for their project, and
offers a zip download of the project. A cloud project can be downloaded the same way.

**Accounts as opened (H-1 B5, 2026-12-28; 1.0.0, 2026-12-29).** The two account columns are true
today except for cloud projects. In Chrome and Edge an account keeps a project in the author's own
folder. In Firefox and Safari it keeps nothing yet: the designer says so before anyone signs up, and
the demo's zips and the local designer are the ways to keep work.

---

## 5. Addresses and sites

| Address | Firebase Hosting site | Serves |
|---|---|---|
| `u8g2gl.com` | `landing` | The landing page. It links to the documentation on GitHub (§5.1) |
| `u8g2gl.com/designer` | `landing` | Redirects to the designer |
| `design.u8g2gl.com` | `designer` | The designer. Stable at `/`, beta channel at `/beta/`, each release at `/vX.Y.Z/` |
| `www.u8g2gl.com`, `u8g2gl.org`, `www.u8g2gl.org` | `landing` | Redirect to `u8g2gl.com` |
| `dev.u8g2gl.com`, `design.dev.u8g2gl.com` | the same two sites, in the dev project | The development environment: every merge to `main` (Q6). Not for users |

### 5.1 Documentation

**Decided 2026-12-23 (owner, Q2): the documentation lives in one place, the repository.** User
docs stay as Markdown in `docs/`, written by D-1: the tutorials, the element reference and
getting started. They're reviewed in PRs, versioned with the code and checked in CI. Nobody edits
docs on the website.

- **For the beta**, the landing page links to the docs on GitHub. That costs nothing extra.
- **Later**, the same files may be published at `u8g2gl.com/docs/` by a static docs generator in
  the landing site's build. The likely trigger is tutorials that embed the live designer. The
  files don't move, so this changes nothing for anyone writing docs. Relative links must keep
  working in both places.
- **Only the user-facing docs are ever published.** The internal specs in `docs/` stay in the
  repository: `design_spec.md`, `ui_spec.md`, `ui_flows.md`, `implementation_plan.md`, this
  design, and `decisions/` and `research/`.

### 5.2 The designer's subdomain

**Why the designer gets its own subdomain:**

1. **Isolation.** Browser storage and sign-in state belong to an *origin*. On its own origin, no
   script on the landing page or the docs can reach users' projects or sessions. That includes any
   future embeds, analytics or newsletter forms.
2. **A strict security policy.** The designer's policy (§11.1) stays strict, whatever the landing
   page needs.
3. **Separate releases, rollback and kill switch.** The designer deploys from `cli-v*` tags. The
   landing page deploys from documentation changes. Either can be rolled back or disabled without
   touching the other.
4. **The sign-in handler on the app's own domain.** It avoids the third-party storage blocking
   that breaks redirect sign-ins (§8.5).
5. **Cleaner version addresses**, and an explicit statement of which domain must be kept for good
   (§16.4).

**Naming: `design.u8g2gl.com`** (owner, 2026-12-23, Q1). It matches the CLI's verb,
`npx u8g2gl design`. The name is permanent, because stored sessions and the sign-in
configuration tie the site to it.

**"Beta" now means the release channel.** Before `1.0.0`, this document distinguished the
*beta programme* (accounts) from the *beta release channel* (`/beta/`, `-beta.N` tags). As of
`1.0.0` (2026-12-29), accounts are simply **accounts** (**"Create a free account"**), `/` serves
stable `1.0.0` with no banner, and "beta" refers only to the beta release channel.

### 5.3 The landing page

**Decided 2026-12-23 (owner, Q3).** Plain static HTML and CSS, deployed from the repository to
the `landing` site. Drafted in H9a for the owner's review.

- **What U8G2GL is**, in one sentence, with a picture or short loop of a real screen on a real
  display.
- **Three ways in:**
  - **Try it now** opens the demo;
  - **Create a free account**;
  - **Use it locally** (`npx u8g2gl design`, then the docs).
- **Learn:** the tutorials, listed as D-1 delivers them. Each links to its page on GitHub (§5.1),
  and, once the demo exists, tutorials 1–3 also get a "Start in your browser" link into it (Q20). The
  four planned tutorials are first screen, departures board, settings menu, and a layout + C++
  widget. Only the fourth needs the local designer.
- **Proof:** photos of real hardware, and Arduino IDE support, which accounts opened with (Q14).
- **Analytics:** Google Analytics behind a consent banner (§9, Q7). Links into the designer carry
  campaign tags, so the designer's own events can attribute visits.
- **No embedded designer.** The demo is one click away. An embed would bring the designer's code
  and its security policy onto the landing origin, which the separate subdomain (§5.2) exists to
  avoid.

---

## 6. Architecture

```mermaid
graph TD
  subgraph Browser
    L[Landing page<br/>u8g2gl.com]
    D[Designer app<br/>design.u8g2gl.com]
    FS[(User's folder<br/>Chrome/Edge only)]
    MEM[(In-memory project<br/>demo)]
  end

  subgraph "GCP project: u8g2gl-web-prod (workload)"
    HL[Firebase Hosting site: landing]
    HD[Firebase Hosting site: designer]
    IP[Identity Platform<br/>GitHub · Google · email link]
    BF[Blocking functions<br/>beforeCreate · beforeSignIn]
    AC[App Check<br/>reCAPTCHA Enterprise]
    FSDB[(Firestore<br/>profiles, project index)]
    GCS[(Cloud Storage for Firebase<br/>project files)]
    EV[Events function<br/>aggregate, cookie-free]
    BQ[(BigQuery<br/>events)]
    ARC[(Release archive bucket)]
  end

  subgraph "GCP project: u8g2gl-ops (bootstrap)"
    ST[(Terraform state)]
    WIF[Workload Identity pool<br/>GitHub OIDC]
    BUD[Budgets + Pub/Sub]
    KS[Kill-switch functions]
    DNS[Cloud DNS zones<br/>u8g2gl.com · u8g2gl.org]
    BK[(Firestore backups)]
  end

  L --> HL
  D --> HD
  D --> MEM
  D --> FS
  D -- sign in, on demand --> IP
  IP --> BF
  D --> AC
  D --> FSDB
  D --> GCS
  D -- opt-in events --> EV --> BQ
  BUD --> KS
  KS -. disable site / lock rules / unlink billing .-> HD
  KS -.-> FSDB
  KS -.-> GCS
  FSDB -- scheduled export --> BK
```

**Region (Q10, decided):** everything that has a region goes in `europe-west2` (London):
Firestore, Cloud Storage, Cloud Run, the kill-switch functions and the BigQuery datasets. Keeping
stored data in the UK means no international transfer to explain for it. Firestore's location is
permanent once set. Firebase Hosting is a global CDN and has no region. Two stores have no region
choice, and the privacy notice names both: Identity Platform's account records **[verify where
they are held]**, and Google Analytics' own data before its export to BigQuery.

**What isn't here:** Next.js, App Hosting, Spanner, Developer Connect, KMS keys of your own, and
any server-side rendering. The designer is static files plus managed services.

---

## 7. Project storage

The designer already programs against one `ProjectFileSystem` interface. The hosted designer adds
two implementations and chooses one at run time.

| Implementation | Used in | Notes |
|---|---|---|
| `InMemoryProjectFileSystem` (exists) | Demo | Seeded from a bundled sample, from a zip the visitor opens, or created empty. The zip is chosen on a page of its own before the designer starts, so it is held in memory only and never stored. Lost on reload, and the page says so. The "Keep this project" button offers a zip download, or "Create a free account", which signs the user in and saves the project to their account |
| `DirectoryProjectFileSystem` (new) | Account, Chromium | File System Access API. The user picks a folder, and the designer reads and writes it in place, next to their firmware, git and IDE. The folder handle is stored in IndexedDB so it can be reopened. Chrome's persistent permission ("allow on every visit") avoids a prompt each session **[verify]** |
| `CloudProjectFileSystem` (new) | Account, any browser | The master copy is in the user's account. A local IndexedDB copy is only a **cache**, so if Safari deletes it after seven days without use, it reloads from the cloud |

**Accounts as built (H-1 B2 to B5, 2026-12-28; 1.0.0, 2026-12-29).** The first two are built, and the third is phase 2, with
all of §7.1 and the cloud half of §7.2. So, today:

- "Create a free account" signs the visitor in and saves nothing. The open project stays in the tab, and
  can be downloaded; a folder is opened or started next.
- A folder needs an account by the owner's choice (B1), not for any technical reason. **No file in it,
  and no name of one, is sent to the server.**
- The browser keeps only the last folder's handle, in IndexedDB, to offer **Reopen**. Signing out and
  **Forget this folder** both remove it.
- A project with a newer schema opens read-only, as §7.2 says. That is checked before every write,
  because git can bring a newer one at any time.

### 7.1 Cloud project layout

- **Firestore** `users/{uid}`: the profile (§8.8).
- **Firestore** `users/{uid}/projects/{projectId}`: name, display, created and updated times, the
  current revision number and the designer version that last wrote it.
- **Firestore** `users/{uid}/projects/{projectId}/revisions/{n}`: one document per revision,
  holding its manifest of files (path, size, SHA-256), its time, and an optional name the user
  gave it ("Save as version…").
- **Cloud Storage** `projects/{uid}/blobs/{sha256}`: the file contents, **stored by content
  hash** (Q11). A file that didn't change between revisions is stored once, so history costs
  almost nothing. Fonts and images can exceed Firestore's 1 MiB document limit, so file contents
  don't go in Firestore. Blobs are per user, never shared across users, so deleting an account
  stays simple and one user's files can't reveal anything about another's. Rules can't hash
  content, so the designer checks each blob's hash when it reads it.
- **Writes** upload only the blobs that aren't already stored, then add the revision document and
  advance the project's revision in one transaction that checks the expected previous revision.
  This gives users "restore a previous version" for free.
- **History (Q11, decided):** every revision is kept for 30 days. After that, one per day (the
  last of the day) is kept for a year. Named versions are kept for good. A scheduled function
  thins revisions on this rule, and a weekly clean-up removes blobs no revision references,
  after a 7-day grace period so an in-flight write is never caught. Both are Cloud Run functions
  and Cloud Scheduler jobs, defined in Terraform.
- **Conflicts** (one user, two tabs or two devices): the transaction fails, and the designer
  offers "reload theirs" or "keep mine as a copy". No merging.
- **Security rules** allow a user to read and write only `users/{uid}/**` and `projects/{uid}/**`,
  limit file sizes and counts per project, make blobs write-once (no overwrite) and revision
  documents immutable except for their name. Rules are deployed by Terraform
  (`google_firebaserules_*`) and tested in CI with the emulator.

### 7.2 Which versions may write

`/vX.Y.Z/` addresses serve every old release, on the same origin. An old designer must not
corrupt a project written by a newer one, by dropping what it doesn't understand.

**Rule (Q12, decided):** a designer may write a cloud project only if it is **at least as new as
the version that last wrote it**. Otherwise it opens the project read-only, with "Open in the
latest designer". Someone using a pinned version (for a tutorial, say) can still create and edit
their own projects with it; they just can't silently downgrade one a newer version touched.

- **Enforced in the security rules, not only in the designer.** Each project document stores
  `writerVersion` (the version string) and `writerRank`, the version's **rank** from the CLI's
  version module (`cli/src/core/version/semver.ts`, `toRank()`): a 15-digit decimal integer whose
  numeric order is SemVer's, channels included (`0.45.6-beta.2` → `4500064002`). The rules
  refuse an update whose `writerRank` is below the stored one, so even a modified old build can't
  downgrade a project. A project's data is only ever its own user's, so this guards against
  accidents, not an attacker.
- **The rank is computed only by the module**, never re-derived, because stored ranks can't be
  recomputed. Its channel digits (dev 2, beta 4, rc 6, stable 9) are permanent.
- **Untagged builds** on the dev site carry the committed core and rank as `-dev.1`. Dev has its
  own project and data (Q5), so this only orders dev builds among themselves.
- **Schema changes are covered too.** A newer schema always arrives with a newer designer, so the
  same rule stops an old one writing XML it doesn't understand.
- **Folder mode** has no server rules. There the designer reads `u8g2gl.xml`'s `schema` attribute
  and opens a project with a newer schema read-only, with the same message.

---

## 8. Identity

**What is built (H-1 B3, 2026-12-28; 1.0.0, 2026-12-29).** Accounts exist, for one purpose: opening a folder
on your own computer (B1). They were first on the development site and local copies only. Since
H-1 B5 they are on `design.u8g2gl.com` too (`designer/src/accounts/accounts-switch.ts`). As of
`1.0.0`, the UI calls them accounts (**"Create a free account"**, and **"Create account"** for the
first-time step), not a beta. A copy at any other address has none. Where this section differs from
the rest of §8, this is what is true now:

- **GitHub and Google only.** No email link (§8.6), so no App Check for it.
- **The designer does it all**, with Google's library (`firebase`, the auth and the smaller Firestore
  parts), in a script of its own that is fetched only when someone presses *Sign in* or has signed in
  in that browser before. A build fails if the library is anywhere else, or in the npm package.
- **No key in the repository.** The project's public settings come from `/__/firebase/init.json` on
  the page's own site, with the sign-in domain replaced by the page's own (§8.5).
- **There are no cloud projects yet**, so nothing is saved to an account. The open project is not
  touched by signing in, which is a pop-up.
- **The profile is `users/{uid}`**: when it was made, the version of the terms of service agreed to
  and when, the answer to "What are you building on?" if given, and consent to emails with its date.
  An account with no profile is someone who has not agreed; they see the first-time step, and leaving
  it deletes the account.
- **Deletion is done by the page**, not by a function (§8.9): a fresh sign-in if the last is more than
  a few minutes old, then the profile, then the account.
- **The response headers** allow Google only where accounts are on
  (`generate-firebase-json.mjs --accounts true`): `apis.google.com` for scripts, and
  `identitytoolkit`, `securetoken` and `firestore.googleapis.com` for connections. That is the
  measured list that §11.1 asks for. `npm run test:accounts` in `designer/` runs the real library
  under it, against Google's emulators.
- **A site whose sign-in is not set up says so** (B5), and that the demo and its zips still work. So a
  designer released before its environment is ready is a demo with a polite refusal, not a broken page.
- **A change of terms asks members again** (B6). A profile whose version is neither today's nor listed
  as still good is not a member's until they agree. Agreeing writes the version and its date, and
  nothing else; declining signs out and keeps the account. Who is asked is chosen beside
  `TERMS_VERSION`, in `designer/src/accounts/account-provider.ts`, and the unit tests fail until it is.
  When the terms change, the question about emails is asked again. **News and product-update emails
  may only go to people whose record has `emailConsent == true` AND `termsVersion` `"1"` or later.**
- **Not built:** the warning emails and the deletion of inactive accounts (§8.9). The first can fall
  due three years after accounts opened.

### 8.1 Provider

**Identity Platform**, the upgraded Firebase Auth. It is configured entirely through Terraform
(`google_identity_platform_config`, `google_identity_platform_default_supported_idp_config`),
and it supports blocking functions.

The free tier covers roughly the first 50,000 monthly active users **[verify current figures]**.
Anonymous sign-in isn't used, so anonymous users are not counted.

### 8.2 Sign-in methods

**Continue with GitHub · Continue with Google · Continue with email**

- **GitHub:** the audience lives there, and it's the natural route to saving to a Gist later.
- **Google:** one click for most people.
- **Email link (passwordless):** for anyone who won't use either. §8.6 covers its friction and
  deliverability.
- **Not used:** passwords, phone numbers and anonymous accounts.
- **Sign in with Apple (Q13, decided): not at launch.** It needs a $99-a-year Apple Developer
  account and a service ID, key and domain verification set up by hand on Apple's side. Apple
  requires it only in iOS apps that offer other social sign-ins, not on websites, and Apple users
  can sign in by email. Identity Platform takes it as one more provider, so it is added if beta
  users ask, with no change to existing accounts; its Apple-side setup then joins §13.5.

### 8.3 When sign-in happens

- **The demo never asks.** **Sign in** is always visible.
- **Download** in the demo has the zips and "Work in my own folder…", which takes an account *(1.2.3; it was "Keep this project")*. After
  sign-in, the in-memory project becomes the user's first cloud project, so nothing is lost.
- **Signing up** asks one optional question, "What are you building on?" (board, display, IDE),
  and asks for consent to U8G2GL news and product-update emails, separately and unticked. News may
  only go to people whose record has `emailConsent == true` **and** `termsVersion` `"1"` or later.
- **Open sign-up on the live site (R7).** It has no blocking functions, so anyone may join.
- **An allow-list on the development site (built 2026-12-29, V-1 WO1).** `services/account-gate` is a
  small Cloud Run service that Identity Platform asks twice, by its `beforeCreate` and `beforeSignIn`
  blocking functions: before an account is made, and before every sign-in. Only people on its list
  get a yes. The list is configuration, held in Secret Manager and never in the repository. Not
  running the service, with no triggers registered, is what makes a site open.
  - **It believes only Identity Platform.** Its address has to be public, so it checks each signed
    token: Google's published keys, the issuer (this project), the audience (this service) and the
    expiry.
  - **It never fails open.** With a missing, empty or malformed list it refuses everyone and logs an
    error. If it can't be reached, Identity Platform refuses the sign-in.
  - **An entry is an email address or `github:<account ID>`.** An address counts only if the provider
    verified it, or anyone could put an invited person's address on an account of their own. Firebase
    lists GitHub as an untrusted provider and doesn't count its addresses as verified, so people who use
    GitHub are listed by account ID. The ID is the number, never the handle, which can be given up and
    taken by a stranger.
  - **Each sign-in is judged by itself.** A verified, listed address lets in any provider linked to that
    account, because the project keeps one account to an address (§8.4). A GitHub ID lets in only a
    sign-in with GitHub: a listed GitHub account linked to an account doesn't admit a Google sign-in to it.
    The token's `sign_in_method` names the provider being used. The ID is in `raw_user_info` (GitHub's own
    details) and in the account's linked identities; if the two differ, neither counts.
  - **Nothing personal is logged:** codes only, never an address, an ID, a name or a token.
  - **The designer says why.** Google's library reports a refusal as `auth/internal-error`, the code
    it also uses when its own script is blocked, but keeps the service's message. The gate puts one
    fixed word in it, `U8G2GL_NOT_INVITED`, and the designer looks for that word. Nobody refused is
    left signed in.
  - **Taking someone off the list stops their next sign-in, not a session they already have.** Ending
    that means disabling or deleting their account.

### 8.4 Lessons carried over from IndexCreator

| IndexCreator practice | Here |
|---|---|
| A `beforeSignIn` blocking function that refuses password sign-ins (the "soft disable trap": hiding the field doesn't disable the API) | **Kept** |
| Email-enumeration protection | **Kept** |
| reCAPTCHA Enterprise on "send sign-in link" | **Kept, as App Check.** It stops the project being used to email strangers |
| Linking accounts that share an email, with a clear message when providers clash | **Kept** |
| Identifier-first screen with a server-side "identity orchestrator" | **Dropped.** With enumeration protection on, the browser can't ask which methods an email has, so this screen needs a server function to orchestrate it. Three buttons are simpler |
| Session-cookie API routes (Next.js) | **Dropped.** The designer is static, so it uses Firebase ID tokens on the client, and servers verify them |
| A hand-written passkey route | **Dropped.** It issued a sign-in token without verifying the passkey (§8.7) |
| Email action URL patched by script ("phantom key") | **Dropped.** Terraform can't set it, so the beta keeps Identity Platform's default sender and handler, with no patch (Q17, §8.6) |

### 8.5 Sign-in domain

Set `authDomain` to the designer's own domain, `design.u8g2gl.com`, where Firebase Hosting serves
`/__/auth/`. Redirect sign-ins whose handler sits on `*.firebaseapp.com` break in browsers that
block third-party storage (Safari, and increasingly Chrome). The authorised domains list holds
only the designer domain of that environment: `design.u8g2gl.com` in prod, and
`design.dev.u8g2gl.com` plus `localhost` in dev.

### 8.6 Email links

- **The sender, for the beta (Q17, decided): Firebase's default.** Identity Platform sends the
  sign-in emails itself, from its default `noreply@<project>.firebaseapp.com` address with its
  default templates. Nothing about the sender is configured, so nothing sits outside code.
  Terraform can't set a custom sender, templates or the email action URL (the provider's
  `google_identity_platform_config` has no email settings; only the REST API does), and
  IndexCreator's REST-patch workaround is exactly the hidden state this design avoids.
- **The cost of the default, accepted for the beta:** emails from `firebaseapp.com` are more
  likely to land in spam, and they don't carry the U8G2GL name in the address. So the sign-in
  screen puts **GitHub and Google first**, and after "Continue with email" says to check the spam
  folder. H6 measures delivery to Gmail, Outlook and iCloud before the beta opens.
- **The link domain** is `design.u8g2gl.com`, set in the client's `ActionCodeSettings`
  (`url` and `linkDomain`), which is code. IndexCreator's link-domain errors came from having no
  verified custom domain. H6 checks the default action handler works with no REST patch
  **[verify: IndexCreator patched the action URL against a "phantom key" problem it never
  documented]**.
- **Sending our own email comes later** (§17): when U8G2GL needs mail that Identity Platform can't
  send, or the beta shows the default landing in spam.
- **Opened on another device,** or in a mail app's built-in browser: the email stored when the
  link was sent is missing. Ask the user to confirm their email address, rather than failing.
- **Daily email-sending quotas** apply **[verify the figure]**. The budget alert and App Check
  limit abuse.

### 8.7 Passkeys

Deferred. IndexCreator's spec relied on a native `PasskeyAuthProvider` in "Firebase v11". No
official documentation of native passkey sign-in on the web for Firebase or Identity Platform was
found (December 2026). Add passkeys when Google ships them, or through a vetted library, never a
hand-written check.

### 8.8 What is stored about a user

| Data | Source | Why |
|---|---|---|
| User ID, provider, email, display name | Identity Platform | Signing in; contacting account holders with their consent (news only where `emailConsent == true` and `termsVersion` is `"1"` or later) |
| "What are you building on?" (optional) | Sign-up form | Understanding users |
| Email-consent flag and timestamp | Sign-up form | UK GDPR and PECR evidence |
| Created and last-seen dates | Identity Platform | Retention figures, and deleting inactive accounts |
| Cloud projects | The user | The service itself |

**Nothing else.** No IP addresses are kept beyond standard platform logs, and there's no
fingerprinting.

### 8.9 Account deletion

"Delete my account" in settings deletes the Identity Platform user. A function triggered by the
deletion removes `users/{uid}/**` and `projects/{uid}/**`. Backups (§16.2) age out within their
retention period, and the privacy notice says so.

**Inactive accounts (Q11, decided):** accounts and their projects are kept for as long as the
account exists. After **3 years with no sign-in**, the user is emailed twice, a month apart, and
the account is then deleted as above unless they sign in. A monthly scheduled function reads
last-sign-in times from Identity Platform, and needs our own email sending (§17), which must exist before the first warning is due, three years after accounts opened. Consent
to marketing or news email lapses separately: no news or marketing email goes to anyone unless their record has `emailConsent == true` **and** `termsVersion` `"1"` or later, and none goes to anyone who hasn't engaged in
2 years.

---

## 9. Understanding users

**Decided 2026-12-23 (owner, Q7): split by site.** Each site gets the analytics that suits it, and
the separate designer origin (§5.2) keeps the two apart.

| Intel | Where | Source | Consent |
|---|---|---|---|
| **Acquisition:** where visitors came from (referrer, campaign tags), country, device, returning visitors to the landing page | **Landing page** | **Google Analytics 4**, with a consent banner and Consent Mode | The banner; nothing is set before the visitor accepts |
| **Product funnel:** demo opened, sample chosen, project generated, hand-off to the local designer shown, "Create a free account" clicked, where people drop off | **Designer** | **Our own first-party events** (§9.1), carrying the referrer and campaign tags passed on from the landing page | Cookie-free, stores nothing on the device, no identifiers: a privacy-notice entry rather than consent **[verify under PECR]** |
| **Retention and who signed-in users are:** what they build, whether they return | Designer, accounts | Account profile and last-seen date | Given at sign-up |
| **A signed-in user's detailed journey** | Designer, accounts | Our events, tagged with the user ID | **Opt-in** in settings, off by default |
| **Anonymous return visits to the designer** *(optional)* | Designer | A random first-party visitor ID in local storage, with a clear opt-out | Allowed only if the Data (Use and Access) Act 2025's exemption for statistical analytics storage covers it **[verify before building]**. Otherwise left out |
| **Feedback** | — | Email to signed-in users | The separate email consent (`emailConsent == true` and `termsVersion` `"1"` or later) |

**Google Analytics never runs on the designer's origin.** The demo still never contacts Google,
and the designer's security policy (§11.1) allows no analytics origins. Links from the landing
page into the designer carry campaign tags in the URL, so the designer's events can attribute a
visit without sharing cookies or storage across origins.

### 9.1 The events endpoint

A small Cloud Run function behind the designer's own domain (a Hosting rewrite at
`/api/events`). It:

- accepts a **fixed list of event names** with a validated, size-limited payload;
- keeps **no IP address** and no user agent string. The browser family and screen size are sent
  as coarse values. Cloud Run's automatic request logs record both, so this service's are excluded
  from storage (added 2026-12-24, H4b);
- stores campaign tags only from an **allow-list**, and anything else as `other`, because a tag is
  text a stranger controls (added 2026-12-24, H4b);
- is **rate-limited**, with a capped instance count and a native spend cap;
- requires an **App Check token only from signed-in users**. App Check's reCAPTCHA contacts
  Google, so demo events rely on rate limits and validation instead;
- writes to **BigQuery**, where events are kept indefinitely and identifiers are stripped after
  13 months (§9.2).

This fixes IndexCreator's open logging endpoint, which wrote whatever it received.

### 9.2 Retention

**Decided 2026-12-23 (owner, Q8): nothing is deleted. Identifiers are stripped, and the history
is kept.** Storage costs pennies a month at this volume, and the long-term history is the point.

| Data | Personal data? | Rule |
|---|---|---|
| Designer events with no identifiers | No, as designed | Kept indefinitely |
| Signed-in users' events tagged with their user ID (opt-in) | Yes | The user ID is removed after 13 months, so the event joins the anonymous history. Removed at once if the account is deleted |
| The optional anonymous visitor ID | Yes (a persistent pseudonymous ID) | Removed after 13 months |
| **Google Analytics:** its free daily export to BigQuery | Yes (Google Analytics' pseudonymous visitor ID) | Kept indefinitely in our dataset, with its ID column removed after 13 months. Its own retention setting is 14 months, which affects only its Explorations reports |

- **A scheduled BigQuery job** does the stripping and the deletion on account deletion. It is
  defined in Terraform and tested on the dev dataset.
- **The anonymous events must stay coarse,** so they can't be combined to re-identify anyone:
  no timestamps finer than the hour, no free text, no project names, and coarse browser and
  screen values. Adding a field to an event is reviewed against this rule.

### 9.3 Reporting

A Looker Studio dashboard that reads Google Analytics (acquisition) and BigQuery (funnel and
signed-in users). It is shared with the owner only.

---

## 10. Privacy and compliance

**The promise, by stage, stated in the designer and in the privacy notice:**

- **Demo:** "Nothing is kept. This project lives only in this tab, until you download it." The bar says it in short, *Only in this tab*, with the whole as its tooltip *(1.2.3)*.
- **Signed in with a folder:** "Your project stays in your folder, on your machine."
- **Signed in with cloud projects:** "Your project is stored in your U8G2GL account, in London, until
  you delete it."

**The data controller is the owner personally.** CB Labs is not a legal entity. *Amended 2026-12-28
(owner):* nor is it a trading name, only the name of the owner's GitHub organisation for public
projects, so the notices name the owner as an individual, by GitHub handle with a link, and the privacy notice gives the full
name once. They give a dedicated contact address on the project's domain, such as `privacy@u8g2gl.com` through
the Workspace domain alias (§13.5), never a personal address. The ICO's register of fee payers is
public and shows the payer's address, so if the fee applies the owner may want a business
address rather than a home one.

**What is needed, and when (Q19, decided): drafted for the owner's review, in two stages.**

- **Before the demo goes live** (in H9a, with the landing page): a **privacy and cookie notice** for both sites. The
  landing page runs Google Analytics behind a consent banner from the first day, and the designer
  sends cookie-free events, so this cannot wait for the beta. It covers the two kinds of analytics
  (§9), that the designer sets no cookies, that demo projects never leave the browser, Google as
  the processor, and how to contact the owner.
- **Before the beta opens** (in H8): the **full privacy notice**, adding accounts and the data
  inventory (§8.8), the profile question and its consent, cloud projects, purposes and legal
  basis, retention (below), the London region (§6) and account deletion (§8.9); a short **terms
  of use** covering the service as offered and acceptable use; and a **record of processing**,
  kept in the repository with this design.
- **The ICO data-protection fee:** an individual processing personal data for a service like this
  is likely to owe it, at the lowest tier. The owner confirms with the ICO's self-assessment
  before the demo goes live **[verify the exemption and the fee]**.
- **Legal review is the owner's call.** The drafts follow the ICO's guidance in plain English,
  and each PR states whether a lawyer has reviewed it.

**Retention:**

| Data | Kept for |
|---|---|
| Accounts and their projects | Until the user deletes the account. After 3 years with no sign-in, two warning emails a month apart, then deletion (§8.9) |
| Old project revisions | Every revision for 30 days, then one a day for a year. Named versions for as long as the project exists (§7.1) |
| Events (ours, and the Google Analytics export) | Indefinitely. Identifiers (user ID, visitor ID, Google Analytics' pseudonymous ID) are removed after 13 months, or at once when an account is deleted (§9.2) |
| Backups | 30 days |

---

## 11. Security

### 11.1 Response headers (Firebase Hosting, `firebase.json` generated in CI)

**The designer site:**

```
Content-Security-Policy:
  default-src 'none';
  script-src 'self' 'wasm-unsafe-eval' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/;
  style-src 'self' 'unsafe-inline';            # Monaco injects styles [verify; remove if possible]
  worker-src 'self' blob:;                     # Monaco workers [verify]
  connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com
              https://firestore.googleapis.com https://firebasestorage.googleapis.com
              https://content-firebaseappcheck.googleapis.com;
  frame-src 'self' https://www.google.com/recaptcha/;
  img-src 'self' data: blob:;
  font-src 'self';
  base-uri 'none'; form-action 'self'; frame-ancestors 'none';
  upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Cross-Origin-Opener-Policy: same-origin-allow-popups      # sign-in pop-ups
```

The exact list of Google endpoints is to be measured in the hardening work order, not copied from
here.

**What is sent (H-1 B3 and B5, 2026-12-28).** `scripts/hosting/generate-firebase-json.mjs` is the
list, and its tests hold it to the block above minus every outside source. With `--accounts true` it
adds only what signing in was measured to need: `https://apis.google.com` in `script-src`, and
`identitytoolkit`, `securetoken` and `firestore.googleapis.com` in `connect-src`. Compared with the
block above there is no reCAPTCHA and no App Check, because there is no email link, and no Cloud
Storage, because there are no cloud projects. Sign-in's own frame is on the page's own domain (§8.5),
so `frame-src` stays `'self'`. Production must be deployed with `--accounts true` for accounts to
work; without it, sign-in can't start and the designer says so.

**Demo users never contact Google.** The Firebase SDK is loaded only when someone chooses to sign
in, or when a signed-in session already exists. The policy allows those endpoints, but the demo
code path never calls them. CI tests this by loading the demo and asserting that no request
leaves the site's origin.

**The landing site** gets its own, looser policy, set when its content is designed. It allows
Google Analytics and its consent tooling (Q7), which the designer's policy never does.

### 11.2 Threats and mitigations

| Threat | Mitigation |
|---|---|
| Bandwidth abuse runs up the Hosting bill | Immutable, permanently cached hashed files, a CI bundle-size limit, and the kill-switch ladder (§14) |
| Abuse of sign-up or email sending | App Check, enumeration protection, Identity Platform quotas, and the blocking function's single control point |
| One user reading another's projects | Firestore and Storage rules keyed by user ID, tested in CI with the emulator, and never bypassed by a server |
| Storage abuse (large uploads) | Rules limit file size, file count and project count per user, plus a budget alert on storage |
| Supply chain (npm dependencies) | Locked dependencies, `npm ci`, a review of dependency changes, and no third-party scripts at run time |
| A compromised deploy pipeline | Workload Identity Federation limited to this repository, release tags and an environment that needs the owner's approval. The deploy account can't touch the ops project, budgets or the kill switch |
| Script injection in the designer | The strict policy above, and no `eval` beyond Wasm compilation |
| Sign-in token theft | Short-lived ID tokens, sign-in limited to authorised domains, and no tokens in URLs |
| A stale old version corrupting data | The version-write rule (§7.2) |
| Domain takeover after shutdown | Keep both domains registered for at least 3 years after any shutdown (§16.4) |

---

## 12. Releases and versioning

This follows `.agents/rules/03-versioning.md`. **The hosted designer carries the CLI's version**,
and there is no new tag prefix.

| Tag | Deploys to | Approval |
|---|---|---|
| `cli-vX.Y.Z` (stable) | `design.u8g2gl.com/` and `/vX.Y.Z/` | The owner, in the GitHub `production` environment |
| `cli-vX.Y.Z-beta.N`, `-rc.N` | `/beta/` and `/vX.Y.Z-beta.N/` | The owner |
| `cli-vX.Y.Z-dev.N` | **Not deployed.** `dev` tags stay downstream pins (`03-versioning.md`) | — |
| Any merge to `main` | **Dev:** both sites, automatically. **Prod:** nothing. The prod landing site deploys with each `cli-v*` release, because the prod deploy account trusts only release tags (H1) | Dev: none (Q6) |

**How a release is built:**

1. CI checks out the tag and runs `release-version.mjs check <tag>`.
2. It builds the packed CLI artefact for that tag, as `npm pack` would. The framework editor Wasm
   and its loader are taken **from that artefact** and compared byte for byte. The static
   designer's JavaScript is built from the same tagged commit, because the npm package carries the
   local designer, not the static build, and adding the static build would enlarge every
   install (decided at H5, 2026-12-24).
3. It adds the generated static fonts, the samples and the headers, and **uploads the bundle to
   the release archive bucket** under its version.
4. It assembles the site from the archive: every kept version under `/vX.Y.Z/`, the current stable
   at `/` and the current beta at `/beta/`. Firebase Hosting deploys are whole-site snapshots and
   upload only changed files, so earlier versions cost almost nothing to redeploy.
5. It **rehearses** the release: the assembled site is served by the Firebase Hosting emulator
   with the real generated headers and smoke-tested. Then it waits for the owner's approval to
   deploy to production, and smoke-tests prod. There is no separate dev deploy of a release: the
   dev account trusts only `main`, which has already deployed the tagged commit's code to dev, and
   loosening that trust rule would let a tag reach dev with a prod-shaped identity (decided at H5,
   2026-12-24).

**Rollback:** redeploy an earlier release from the archive. Firebase Hosting's own release
history gives an instant rollback as well.

**Before the first stable tag (Q9, decided):** no `cli-v*` tag of any channel exists today (the
CLI is 0.45.5).

- Until a stable `cli-v*` tag exists, `/` serves the **latest beta release**, with a slim banner:
  "Beta: things may change. Report a problem". `/beta/` serves the same build.
- When the first stable tag is deployed, `/` switches to it automatically, and the banner goes.
  `/beta/` keeps following the beta channel.
- *2026-12-31:* the deploy no longer adds a banner. Any build that is not a stable release shows
  its own, at every address and on people's own computers (ui_spec §6).
- Nothing deploys to production until the owner creates the first beta tag,
  `cli-v<next>-beta.1`, when H-1's demo is ready. Dev already receives every merge to `main` (Q6).

**Version addresses:** each release at `/vX.Y.Z/`, and `/vX.Y/` for the newest release in each
minor version (Q12, decided). A tutorial can then link to "the designer it was written for" and
still get that minor's fixes. The aliases are extra paths in the site assembly and cost nothing.

---

## 13. Infrastructure as code

### 13.1 Layers (R3, R4)

| Layer | Terraform root | Run by | Holds |
|---|---|---|---|
| **Bootstrap** | `infra/bootstrap/` | The owner, with their own credentials | The **U8G2GL folder**; the **ops project**; the Terraform **state bucket**; the **workload projects** (dev, prod) and their billing link; the **Workload Identity pool** and provider for GitHub; the **deploy service account** for each workload project; **Cloud DNS** zones and records for both domains; **budgets, Pub/Sub topics and the kill-switch functions**; the **backup bucket**; **GitHub** settings (the `production` environment, its required reviewer, the rule that only release tags may deploy) through the GitHub provider |
| **Workload** | `infra/workload/` (one root, one state per environment) | **The owner, with their own credentials** (decided at H5, 2026-12-24). CI deploys only Hosting releases and never applies Terraform, so the deploy accounts hold no Terraform roles | Firebase project and both Hosting sites, with custom domains; Identity Platform configuration and providers; blocking functions; App Check; Firestore, Storage and their rules; the events function and BigQuery dataset; the release archive bucket; monitoring and uptime checks |

**Where it lives (Q18, decided):** a `u8g2gl` folder under the Google Cloud organisation that
comes with the owner's Google Workspace, holding three projects: `u8g2gl-ops` (state, budgets,
kill switch, DNS, backups), `u8g2gl-prod` and `u8g2gl-dev`. Project IDs are global, so a short
suffix is added if one is taken; the bootstrap takes the IDs as variables. The folder keeps
U8G2GL apart from the owner's other applications, and organisation policies can be applied to it
alone. Each deploy service account is granted roles on **its own workload project only**, never
on the folder or the organisation. The bootstrap creates the folder and the projects with the
owner's credentials, which need Folder Creator and Project Creator on the organisation: a
one-time grant the owner makes as Workspace super-admin, listed in §13.5.

**The deploy account can't change the bootstrap layer.** Budgets, the kill switch, DNS and the
deployment identity itself are beyond its reach, so a bad deploy can't disable its own cost
protection. A later infrastructure layer for the compile service is added when that service is
(§17).

### 13.2 State

- The bootstrap root's first run uses local state. It creates the state bucket, then moves the
  state into it with `terraform init -migrate-state`. That is Terraform's standard route; no
  script renames `backend.tf`.
- The bucket uses Google-managed encryption, versioning and uniform access. A KMS key of our own
  adds cost and an ordering problem, and buys nothing here.

### 13.3 Drift detection

A scheduled CI job runs `terraform plan -detailed-exitcode` on each root, read-only, and fails if
anything changed outside code. The bootstrap plan runs with a read-only identity.

### 13.4 What IndexCreator did that this design does not

- the self-healing discovery;
- the menu-driven "cockpit";
- fixed 90-second waits (use `time_sleep` or retries only where a resource needs one);
- the Developer Connect GitHub App, because deploys come from GitHub Actions instead;
- secrets seeded by script, apart from the one listed in §13.5;
- ignored local plans, state and zips in the tree.

### 13.5 External inputs (the only things not created by code)

| Input | Why it can't be code | Where it's recorded |
|---|---|---|
| The billing account | Can't be created by Terraform | Bootstrap variable |
| The domain registrations (`u8g2gl.com`, `u8g2gl.org`) | The registrar | Bootstrap README. The registrar's name servers are pointed at Cloud DNS once, a step listed in the README |
| The GitHub OAuth apps, **one per environment** (Q5) (client ID and secret) | The Terraform GitHub provider can't create OAuth apps | ID as a variable; the secret goes into Secret Manager, as a documented one-time step |
| The Google OAuth client, if Identity Platform needs one beyond its default | **[verify]** | As for the GitHub OAuth app |
| The owner's Folder Creator and Project Creator roles on the organisation (Q18) | Granting the bootstrap's own runner its rights can't be done by the bootstrap | Bootstrap README, as a one-time step with the exact `gcloud` commands |
| `u8g2gl.com` as a domain alias in the owner's Google Workspace | Added in the Workspace admin console | Bootstrap README. Its verification TXT, MX, SPF and DMARC records are in Cloud DNS, managed by the bootstrap root like every other record |
| The native spend cap on the kill-switch and events functions (§14) | The pinned Google provider (6.50.0) has no `spendCap` field (found in H1b) | Bootstrap README, as a console step. Set it generously: a cap the kill switch reaches would pause the kill switch. Move it into Terraform when the provider supports it |
| The Firebase Terms of Service acceptance for a new project | **[verify whether Terraform's `google_firebase_project` covers it]** | Bootstrap README |

### 13.6 Environments

| Environment | Projects | Deployed from |
|---|---|---|
| dev | `u8g2gl-dev` | Every merge to `main`, automatically (Q6). Served at `design.dev.u8g2gl.com` and `dev.u8g2gl.com` |
| prod | `u8g2gl-prod` | Release tags, with the owner's approval |

Both sit in the `u8g2gl` folder beside `u8g2gl-ops` (Q18). Project IDs must be globally unique, so the final IDs are bootstrap variables.

---

## 14. Cost control: the kill-switch ladder (R2)

The budgets and the kill switch live in the **ops project**, triggered through Pub/Sub. Each
workload project has its own budget.

| Step | Trigger | Action | Reversible |
|---|---|---|---|
| **1. Alert** | Budget at 50%, 90% and 100% of the monthly figure; Cloud Monitoring traffic alerts | Email the owner | — |
| **2. Targeted stop** | Budget at 120%, **or** a usage alert (Hosting bytes sent, Storage bytes, function calls) past its threshold | **Hosting:** publish a `SITE_DISABLE` release of the `designer` site; the landing page stays up to explain. **Firestore:** release rules that refuse every client, in one step; the data is untouched. **Storage** (with cloud projects): the same. **Functions:** cap instances at 0 | Yes: redeploy the site, and re-apply `infra/workload` to put the rules back |
| **3. Last resort** | Budget at 200% | **Unlink billing from that workload project only.** Everything in it stops, but the ops project, the backups and the other environment don't | Mostly. Re-link billing. Google may delete resources if billing stays off **[verify the timing]**, which is why backups are kept in the ops project |

Budget data can arrive hours late, which is why step 2 also listens to near-real-time usage
metrics. **H1b found** that Firebase Hosting's `network/sent_bytes_count` does reach Cloud
Monitoring, but Google doesn't document its delay. The Hosting usage alert is on by default
(`enable_hosting_usage_alert`), and the dev drill measures it; if it proves no faster than the
budget, the switch turns it off and step 2 for Hosting is budget-driven only **[measure in the
drill]**.

**Native spend caps** (generally available from October 2026) cover only Cloud Run, Cloud Run
functions, the Gemini API and Vertex AI. They're used for the events function now and the compile
service later. Firebase Hosting, Firestore and Storage are not covered, hence the functions above. The cap itself is a console step for now (§13.5).

**The events endpoint is left out of the function-request usage alert** (added 2026-12-24, H4b). It
is public, so a cheap flood of requests to it could otherwise trigger step 2 and take the designer
offline. Its cost is bounded by its instance limit, its rate limit and the spend cap instead, and
its own alert only sends email.

**Thresholds (decided 2026-12-23, owner, Q4; dev raised from $10 to $15 on 2026-12-24):** they are
there to prevent catastrophic costs, so no limit is set close to expected spending. A native spend
cap is set at the whole monthly budget.

| | Prod | Dev |
|---|---|---|
| Monthly budget | $50 | $15 |
| Step 1: alerts | $25, $45, $50 (50%, 90%, 100%) | $7.50, $13.50, $15 |
| Step 2: targeted stop | $60 (120%) | $18 |
| Step 3: unlink billing from that project | $100 (200%) | $30 |

Budget data arrives late, so the actual spend when a step fires can run a few hours past its
figure. Revisit the figures after the first month of real data.

---

## 15. Cost estimate

Monthly, in US dollars, before taxes. All figures are **[verify]** against the pricing pages
before money is spent. **A first visit is about 1.31 MB** (1,305,632 bytes Brotli, measured
2027-01-01; 1,202,350 when H3 first measured it). A repeat visit is about 82 KB at most, and fonts
load only when a project uses them. CI fails the build above 1,500,000 bytes, so this figure can
only grow past that by a deliberate decision. The owner raised it from 1,300,000 on 2027-01-01 to
leave room for features still to come: 200 kB more for each first visit is about 3 cents for 1,000
of them. At the limit, the transfer below would be about $0.75 and $21.

| Item | Launch (≈1,000 visits) | 10,000 first visits | 100,000 first visits |
|---|---|---|---|
| Domains (two, spread monthly) | $2–4 | $2–4 | $2–4 |
| Cloud DNS (two zones, queries) | ~$0.50 | ~$0.60 | ~$1 |
| Firebase Hosting transfer (10 GB free, then $0.15/GB) | $0 | ~$0.50 | ~$18 |
| Identity Platform (free up to ~50,000 active users) | $0 | $0 | $0 |
| Firestore and Storage (free tiers, then small) | $0 | <$1 | $1–5 |
| Functions and BigQuery (events, blocking, kill switch) | $0 | <$1 | $1–5 |
| Email sending | $0 | $0 | **[verify]** |
| **Total** | **≈$3–6** | **≈$4–7** | **≈$23–36** |

The free tiers are per billing account. If the owner's other projects share the billing account
and already use the free tier, costs come earlier.

---

## 16. Operations

### 16.1 Monitoring

- Uptime checks on `/` for both sites, and on the sign-in handler.
- Alerts on function errors.
- A dashboard for traffic, sign-ups, storage and spend.

All of it is in Terraform.

### 16.2 Backups

A scheduled Firestore export, plus versioning on the Storage bucket, copied to the ops project's
backup bucket and kept for 30 days. The restore procedure is tested once before the beta opens.

### 16.3 Incidents

A short runbook in the repository:
- what each kill-switch step does;
- how to restore after one fires;
- how to roll back a release;
- how to rotate the GitHub OAuth secret.

### 16.4 Shutting down

1. Replace the designer with a page that points to `npx u8g2gl design`, and email account holders with
   at least 60 days' notice and a "download all my projects" export.
2. Delete user data at the end of the notice period.
3. Keep both domains registered, with DNS serving the notice page, for **at least 3 years**.
   Origin-bound sessions and links on the web would otherwise pass to whoever registers the
   domain next.

---

## 17. Later stages (not designed here)

| Stage | What it adds | Notes |
|---|---|---|
| **Compile service** | C++ widgets on the hosted canvas, possibly Run | Cloud Run with the gVisor sandbox, per-request isolation, no network access from builds, time and memory limits, a native spend cap, App Check and per-user quotas (signed-in users only). A cold project build is about 5 s locally; cold starts add 20–40 s. Its own workload project and infrastructure layer |
| Sharing | Read-only share links, then named collaborators | Start with `#` links that carry the project in the URL, which need no server |
| Passkeys | Faster sign-in | When native support exists (§8.7) |
| Local designer ↔ account | `npx u8g2gl design` reaches cloud projects | **Q15, decided: not in H-1.** If beta users ask, start with one-off "Import from my account" and "Save to my account", not continuous sync: the local designer edits a real folder, usually under git, and two masters would conflict. Sign-in from `localhost` needs a device-code or loopback OAuth flow and its own allowed domains, a second sign-in path to secure |
| Gallery | Public projects | Moderation needed, so only if asked for |
| Waitlist | Gated sign-up | A configuration change in `beforeCreate` (§8.3) |
| Our own email sending | Sign-in emails from a U8G2GL address, account warnings (§8.9), announcements with consent | Not for the beta (Q17). Options when it's needed: Amazon SES (an official Terraform provider, pennies a month, but an AWS account), Postmark (about $15 a month, partly in code), or relaying through the owner's Google Workspace now that `u8g2gl.com` is its domain alias **[verify Workspace's sending limits for automated mail]**. Must exist before Q11's first inactive-account warning is due |

---

## 18. Effect on existing decisions and plans

| Decision or plan | Effect |
|---|---|
| ui_spec `[UD-2]` (served first, static deferred) | **Needs a third amendment**, recording the owner's reopening (about 2026-12-18) and this design. Served mode is unchanged. Static mode becomes the hosted designer, with real folders in Chromium and cloud projects in all browsers. *Amended 2026-12-28 (H-1 B5), as built: the demo and folders. Cloud projects are phase 2* |
| `[UD-2]`'s original "Static: Chromium only" | Superseded. The demo and cloud projects work in every browser; only folder mode is Chromium-only. *2026-12-28: with cloud projects not built, keeping work in another browser means a zip or the local designer* |
| D-1 documentation | The landing page's Learn section lists the tutorials (§5.3). **Q20, decided:** D-1 stays local-first now, starting each tutorial with `npx u8g2gl init` and `design`, because that is what exists; its one change now is that each tutorial's **opening step is self-contained** (get a designer open with a new project), so a hosted start can be swapped in without rewriting the rest. When the demo exists, H9b gives tutorials 1–3 a "Start in your browser" route **alongside** the local one, makes each finished project a demo sample, and runs the tutorial scenarios against the static build in CI as well. Tutorial 4 (a layout + C++ widget) stays local-only and says why. The README gets a "Try it in your browser" link |
| A-1 Arduino IDE support | **Gates the beta programme (Q14).** WO2 (the ZIP library) and WO3 (the sketch layout) must land before H10, and the beta opens only once CI compiles a sketch downloaded from the hosted build (WO4's job, extended). *Met 2026-12-28 (H-1 B4), §4* |
| `.agents/rules/03-versioning.md` | No change. The hosted designer reuses `cli-v*` tags. A short note says deploys follow tags |
| "Agents never deploy" | Unchanged. Deploys run only in CI, with the owner's approval. Agents never hold deploy credentials, and no long-lived credential exists |
| IndexCreator | Nothing is reused as code. The patterns are reused as listed in §8.4 and §13.4 |

---

## 19. Open questions

Each has a recommendation, for review together.

| # | Question | Recommendation |
|---|---|---|
| Q1 | Designer subdomain: `design.` or `designer.`? | ✅ **Decided 2026-12-23 (owner): `design.u8g2gl.com`** |
| Q2 | Where the documentation lives | ✅ **Decided 2026-12-23 (owner): in the repository only.** For the beta, the landing page links to it on GitHub. Publishing the same files at `u8g2gl.com/docs/` comes later (§5.1) |
| Q3 | Landing page content and look | ✅ **Decided 2026-12-23 (owner):** a simple static page drafted in H9a for the owner's review. "Try it now" opens the demo, with "Join the beta" and "Use it locally" alongside. A **Learn** section lists the tutorials as D-1 delivers them. No embedded designer (§5.3) |
| Q4 | Kill-switch figures: the monthly budget, and the step 2 and step 3 multipliers | ✅ **Decided 2026-12-23 (owner): prod $50 a month, dev $10; dev raised to $15 on 2026-12-24.** Limits guard against catastrophic costs and are not set close to expected spending. Alerts at 50%, 90% and 100%, step 2 at 120%, step 3 at 200% (§14). Revisit after a month of real data |
| Q5 | Identity in dev: separate providers and OAuth apps for dev? | ✅ **Decided 2026-12-23 (owner): separate.** Dev has its own GitHub OAuth app, Google OAuth credentials and Identity Platform configuration, in the dev project. A dev build can never sign anyone in to prod data |
| Q6 | What deploys to dev, and with what approval? | ✅ **Decided 2026-12-23 (owner):** every merge to `main` deploys both sites to dev automatically. Prod deploys only with the owner's approval: the designer from release tags, the landing page from `main`. Dev addresses are `design.dev.u8g2gl.com` and `dev.u8g2gl.com` |
| Q7 | Analytics | ✅ **Decided 2026-12-23 (owner): split by site (§9).** Google Analytics with a consent banner on the landing page; our own first-party events in the designer; retention through beta accounts. An optional anonymous visitor ID in the designer only if the law allows it **[verify]** |
| Q8 | How long events are kept | ✅ **Decided 2026-12-23 (owner): indefinitely, with identifiers stripped after 13 months** (§9.2). Google Analytics is exported to BigQuery under the same rule |
| Q9 | What `/` serves before the first stable release, and when the first beta tag is created | ✅ **Decided 2026-12-23 (owner):** `/` serves the latest beta release with a banner until the first stable tag, then switches automatically. The owner creates `cli-v<next>-beta.1` when H-1's demo is ready (§12) |
| Q10 | Region for data | ✅ **Decided 2026-12-23 (owner):** `europe-west2` (London) for everything that has a region (§6) |
| Q11 | Retention: inactive accounts, and old project revisions | ✅ **Decided 2026-12-23 (owner):** accounts kept while they exist; after 3 years with no sign-in, two warnings a month apart, then deletion (§8.9). Files stored by content hash; every revision for 30 days, then one a day for a year, named versions for good (§7.1) |
| Q12 | Old versions: which may write cloud projects; and `/vX.Y/` aliases? | ✅ **Decided 2026-12-23 (owner):** a designer writes a cloud project only if its version rank is at least the last writer's, enforced in the Firestore rules; folder mode opens a newer schema read-only. `/vX.Y/` aliases kept (§7.2, §12) |
| Q13 | Sign in with Apple | ✅ **Decided 2026-12-23 (owner):** not at launch; added only if beta users ask (§8.2) |
| Q14 | Does the beta wait for A-1's Arduino sketch export? | ✅ **Decided 2026-12-23 (owner):** yes. The beta programme does not open without a working Arduino sketch download (H10, after A-1 WO2 and WO3), proven by CI compiling a downloaded sketch with `arduino-cli`. The demo may go live sooner (§4, §20) |
| Q15 | Should the local designer sign in to the account and sync cloud projects? | ✅ **Decided 2026-12-23 (owner):** not in H-1. A later project if beta users ask, starting with one-off import and save rather than sync (§17) |
| Q16 | Offline use (a service worker) for folder mode | ✅ **Decided 2026-12-23 (owner):** no. Anyone who wants to work locally installs the local designer; the hosted designer has no service worker (§2) |
| Q17 | Whether Terraform can set the email action URL, and the custom email sender | ✅ **Checked and decided 2026-12-23 (owner):** Terraform can't (only the REST API can). The beta uses Firebase's default sender and templates, with GitHub and Google offered first; our own email sending is a later stage (§8.6, §17) |
| Q18 | Project naming and the folder: `u8g2gl` folder under the owner's organisation, or no organisation? | ✅ **Decided 2026-12-23 (owner):** a `u8g2gl` folder under the Workspace's organisation, holding `u8g2gl-ops`, `u8g2gl-prod` and `u8g2gl-dev`; deploy accounts have roles on their own project only (§13.1) |
| Q19 | Terms of use and privacy notice: written by the owner, or drafted for review? | ✅ **Decided 2026-12-23 (owner):** drafted for the owner's review: the privacy and cookie notice before the demo (H9a), the terms, full notice and record of processing before the beta (H8). The controller is the owner as an individual; CB Labs is not a legal entity (§10) |
| Q20 | Tutorials and the hosted designer (agreed with D-1, which is writing them) | ✅ **Decided 2026-12-23 (owner):** local-first now, with each tutorial's opening step self-contained (asked of D-1). Once the demo exists, tutorials 1–3 add "Start in your browser" alongside the local start, their finished projects become demo samples, and their scenarios also run against the static build (H9b). Tutorial 4 stays local (§18) |

---

## 20. Outline of the implementation plan (for the next stage)

**Superseded by the H-1 plan**, [`PLAN-H-1.md`](../.agents/skills/principal-architect-workspace/h-1-hosted-designer/PLAN-H-1.md),
which keeps these numbers and splits four of them: H1b (cost control), H4b (events), H9a (the
landing page and its notice) and H9b (docs and specs). The outline below is kept as the design
left it.

| WO | Topic | Depends on |
|---|---|---|
| H1 | **Bootstrap layer:** folder, ops project, state, WIF, deploy accounts, Cloud DNS, budgets and the kill-switch functions (all three steps, tested against a dev project), GitHub environment settings, drift-check job | — |
| H2 | **Workload layer:** Firebase project, both Hosting sites and custom domains, headers, archive bucket, monitoring | H1 |
| H3 | **Static designer build:** a static build target from the packed CLI artefact, static built-in fonts, hiding server-only features, the hand-off screen, bundled samples, measured bundle size with a CI limit | — (can run alongside H1) |
| H4 | **Demo mode:** in-memory projects, the "nothing is kept" messaging, zip download, cookie-free events through the endpoint, the landing page's consent banner, and the privacy and cookie notice (Q19) | H3, and H2 for the endpoint |
| H5 | **Release pipeline:** tag-driven builds, the archive, site assembly, the dev then approval then prod flow, rollback | H2, H3 |
| H6 | **Identity:** Identity Platform, the three providers, blocking functions, App Check, the sign-in screens, the profile question and consent, account deletion | H2 |
| H7 | **Project storage:** `DirectoryProjectFileSystem` (Chromium), `CloudProjectFileSystem` with Firestore and Storage, the rules and their emulator tests, conflict handling, backups | H6 |
| H8 | **Hardening and launch readiness:** security policy measured and tightened, a test that the demo makes no outside requests, the full privacy notice, the terms of use and the record of processing (Q19), the runbook, a restore test, an end-to-end kill-switch drill | All |
| H9 | **Docs and specs:** the `[UD-2]` amendment, the landing page content, and the tutorials' browser route: "Start in your browser" for tutorials 1–3, their finished projects as demo samples, and their scenarios run against the static build (Q20) | Q3; the tutorial parts need H3 and H4 |
| H10 | **Download as an Arduino sketch** (built as H-1 B4, 2026-12-28; §4): the `.ino`, the generated files in A-1 WO3's layout and a README naming the libraries; a CI job that downloads them from the static build of the same commit and compiles them with `arduino-cli` for an ESP32 against that commit's ZIP library | H3, A-1 WO2 and WO3 |

H3 and H1 can start in parallel. The demo (H1 to H5) can launch before the beta programme (H6 to
H8 and H10), if the owner wants the demo public sooner. **The beta programme opens only when H10's
compile job passes (Q14).**

---

## 21. Sources

**Earlier work**

- Hosted-designer assessment, session *Hosted designer: design and cost assessment*, 2026-12-18
  (summaries in its transcript).
- IndexCreator repository: `Docs/SystemDesign/Subsystem7IdentityAndAuth_v2.md`,
  `Docs/SystemDesign/InfrastructureDesign.md`,
  `Docs/Architecture/CostSafetyAndHydrationManual.md`, `terraform/modules/auth/main.tf`,
  `terraform/infrastructure/billing_killer.tf`.

**Google Cloud and Firebase**

- [Manage spend cap budgets](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)
- [Cloud Billing release notes](https://docs.cloud.google.com/billing/docs/release-notes)
- [Firebase Hosting releases API (`SITE_DISABLE`)](https://firebase.google.com/docs/reference/hosting/rest/v1beta1/sites.releases)
- [Identity Platform pricing](https://cloud.google.com/identity-platform/pricing)
- [Firebase Authentication docs](https://firebase.google.com/docs/auth.md)

**Passkeys**

- [CIAM Compass: Firebase Auth review](https://guptadeepak.com/ciam-compass/vendors/firebase-auth/)
- [firebase-ios-sdk PR #12733: Passkey support](https://www.github.com/firebase/firebase-ios-sdk/pull/12733)

**Safari storage**

- [WebKit bug 209501](https://bugs.webkit.org/show_bug.cgi?id=209501)
- [WebKit bug 237350](https://bugs.webkit.org/show_bug.cgi?id=237350)
- [WebKit bug 232302](https://bugs.webkit.org/show_bug.cgi?id=232302)

**Cloudflare** (considered and declined)

- [Workers static assets: billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations)
