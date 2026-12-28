# H-1 B3: sign in, account and the folder gate

**Parent:** H-1 hosted designer, beta phase 1 (`PLAN-H-1-BETA-PHASE-1.md`, B3).
**Approval:** `PROJECT.md` status log: phase 1's approval and the 2026-12-28 B3 entry. Verify it there.
**Branch:** `u8g2gl-h1/b3-sign-up`, already checked out in this worktree. Commit here. **Never push.**
**Version:** CLI 0.47.31, one bump, with its ChangeLog line. Runtime unchanged.

## What the author sees
1. **Signed out:** a **Sign in** button at the far right of the demo's top bar, always visible, at 1024 px
   too. "Join the beta" in the Generate, Save and Keep boxes opens the same box.
2. **The box:** "Continue with GitHub", "Continue with Google", one line on what an account is for (open and
   save your own folder; the project stays on your computer), and links to the privacy notice. One box for new
   and returning people. No email sign-in (it comes later).
3. **First time only,** after the provider returns and no profile exists: "What are you building on?"
   (optional, 200 characters), an **unticked** box for beta emails, and a required agreement to the terms.
   Leaving this step deletes the account just made, so nobody is kept who did not agree.
4. **Signed in:** the button becomes the person's initial (no remote picture: the policy allows no outside
   image). It opens the account panel: name, email, provider and everything `users/{uid}` holds; change the
   answers; turn emails off or on; **Sign out**; **Delete my account**.
5. **Folders:** offered only to someone signed in with a profile. Signed out, "Open a folder…" stays visible in
   the Project menu and opens the sign-in box.
6. The open project survives signing in: a pop-up, never a redirect.

## Rules
- **Where accounts exist:** one function replaces `foldersOffered()`: dev and local copies only. On any other
  host (production) the page is exactly as today: "coming soon", no Sign in button, no folders.
- **Settings:** fetched from the page's own `/__/firebase/init.json` when first needed, with `authDomain`
  replaced by the page's host. **Never commit the API key.** Tests supply their own settings.
- **Library:** `firebase` **13.5.1 exactly**, the version already locked in
  `infra/workload/tests/firestore-rules/`. Use `firebase/auth` and `firebase/firestore/lite` only. It is a
  chunk of its own, loaded only when the box is opened or a session is known to exist (a local flag holding no
  personal data). It must not reach the served designer or the npm package: add a check.
- **The demo contacts nobody:** the existing test stays, unchanged. The first-visit size limit is not raised.
- **Profile:** exactly the fields in `infra/workload/firestore.rules`. `createdAt` is the server's time;
  `emailConsentAt` is present only with consent. `termsVersion` is one constant, `draft-1`, until the owner
  approves the terms.
- **Sign out** also forgets the remembered folder. With unsaved changes it asks first.
- **Delete:** confirm in the page; sign in again if the provider requires it, **before** deleting anything;
  then the profile, then the account. A failure part-way says what is left and can be repeated. Works while
  sign-ups are closed.
- **Plain messages for:** pop-up blocked, pop-up closed (silent), offline, sign-ups closed, and the same email
  already used with the other provider (say which to use). No raw error code as the only words.
- **Usage events:** no identifier, provider or email in any. `join_beta_clicked` stays as it is.
- **Security policy:** `scripts/hosting/generate-firebase-json.mjs` gains an accounts option, **off** by
  default, adding only the origins the flow needs, each with its reason in a comment. List what was measured
  and what is taken from Google's documentation. Do not edit `.github/workflows/`: report the line to add.
- No analytics, remote fonts or images. No tokens in URLs or logs.

## Strict Boundary Box
May change: `designer/`, `scripts/hosting/generate-firebase-json.mjs` and its test, `cli/package.json` and its
lockfile (version), `ChangeLog`, `docs/ui_spec.md`, `docs/hosting_design.md` §8, tests.
May not: `infra/`, `.github/`, `services/`, `landing/`, `docs/hosting/`, `src/`, the project records.
If something needs a file outside this box, stop and report it.

## Tests
- Unit: the account state (signed out, needs a profile, signed in), every message, the delete order and its
  part-way failure.
- Browser, in Chromium, Firefox and WebKit, against a fake provider behind one interface: join, return,
  leaving the first step, refusal, sign out, deletion, the folder gate, the project surviving sign-in, the
  keyboard, 1024 px.
- **Emulator:** the real library against the Auth and Firestore emulators with the real rules. `firebase-tools`
  is in `scripts/hosting/deploy-tools`; the Firestore emulator jar and Java are already on this machine.
- Production host: no trace of sign-in, and no request leaves the page.
- Existing suites stay green; the tutorials' pictures are retaken only where the top bar shows.

## Safety
The repository is public. No personal email or home-folder path in any file. The only installs allowed are
`npm ci` and adding `firebase@13.5.1` to `designer/`. **Never sign in to, or write to, the real dev project.**
Never use port 5321. Stop only what you started.

## Done when
All of the above passes, commits are on the branch, and the report gives: what was run with its numbers, the
first-visit size before and after, the size of the sign-in chunk, the security-policy origins and how each was
established, the workflow line ops must add, and anything not tested.
