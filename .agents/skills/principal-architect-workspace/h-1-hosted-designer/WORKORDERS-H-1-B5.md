# H-1 B5: open the beta

**Parent:** H-1 hosted designer, beta phase 1 (`PLAN-H-1-BETA-PHASE-1.md`, B5).
**Approval:** `PROJECT.md` status log: phase 1's approval ("Approve as planned") and the 2026-12-28 B5 entry.
**Branch:** `u8g2gl-h1/b5-open-beta`, already checked out in this worktree. Commit here. **Never push.**
**Version:** CLI 0.47.37, one bump, with its ChangeLog line. Runtime and schema unchanged.

**This PR must not merge before `cli-v0.47.36-beta.1` is tagged, nor before the owner approves the terms.** Once
merged, the next CLI release shows Sign in on the live designer, so accounts must be on there first.

## 1. Accounts on the live designer
`accountsOffered()` is also true for `design.u8g2gl.com`, and nowhere else new. Its links lead to the live website.
Tests cover each host, and that a look-alike host gets none. Then every "coming soon" for the beta goes, with its
code if nothing uses it. Say what a self-hosted or unknown copy shows instead.
**A live site whose sign-in is not set up must fail politely**: today's message for an unreachable or unconfigured
sign-in service must say what still works (the demo and zips). Check it with `/__/firebase/init.json` missing.

## 2. The website
- The "Join the beta" card: a real link to the designer, tagged like the other `data-designer` links. It says what
  the beta gives today: open a folder on your own computer, save, and generate into it, in Chrome or Edge. It must
  not say "saved projects": we store none.
- Any other page, README line, `llms.txt`, or the brand plan that says the beta is closed or "coming soon".

## 3. "Work in your own folder"
`docs/hosted-folder.md` (or a better home beside the quickstart; say why), short, by the tutorials' style: what you
need, sign in, open or create a folder, save, generate, build in the Arduino IDE or PlatformIO, come back later,
sign out, delete the account. What leaves the computer (nothing from the folder). Keep a backup or use git. What to
do in Firefox and Safari. Every label and message quoted must be the designer's own: test the quotes as the
tutorials' anchors are tested, or by a unit test. Link it from the docs index, the quickstart and the designer
wherever folders are explained. No pictures of an account box with a real person in it.

## 4. The terms and the privacy notice
Only what opening changes: the sentences that say the beta is not open yet, the version and the dates, and anything
the code no longer does as described. Read both against the code (`designer/src/accounts/`, `infra/workload/`) and
report every mismatch. **Keep "Draft. Not reviewed by a lawyer." on both: only the owner removes it.** Rebuild both
pages. `TERMS_VERSION` becomes the version the terms name. Work out what happens to someone who agreed to `draft-1`:
the terms promise to ask again on a change that matters. If the designer cannot ask again, report it with the
smallest change that would, and do not build it.

## 5. The specs
The third amendment to `[UD-2]` in `ui_spec.md` (its table row and section), and `hosting_design.md` §3, §7, §8,
§11.1 and §18 where phase 1 differs from what they describe. Record what was built; keep the history.

## Boundary
`designer/`, `landing/`, `docs/` (of `docs/hosting/`, only the two notices), `README.md`, `cli/` for the version and
tests, `ChangeLog`. Not `infra/`, `.github/`, `scripts/hosting/`, or the runbook: list what ops must change.
Never contact the real `u8g2gl-dev` or `u8g2gl-prod`; emulators use `demo-` ids. Never commit an API key.

## Suites and report
CLI, lint, designer unit and typecheck, `build:static` with the static suite in three engines, the accounts emulator
suite, online scenarios, scripts, hosting and landing tests, `check-package`, reference, anchor and home-path checks.
Report results as printed, the full text you changed in the two notices, every mismatch found, what ops must do, a
picture of the website card, and anything not tested.
