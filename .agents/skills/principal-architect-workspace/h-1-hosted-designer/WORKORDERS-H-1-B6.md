# H-1 B6: ask members again when the terms change

**Parent:** H-1 hosted designer, after beta phase 1. **Approval:** `PROJECT.md` status log, 2026-12-28 B6 entry.
**Branch:** `u8g2gl-h1/b6-terms-changed`, already checked out in this worktree. Commit here. **Never push.**
**Version:** CLI 0.47.38, one bump, with its ChangeLog line. Runtime and schema unchanged.
**Must not merge before `cli-v0.47.37-beta.1` is tagged:** the tag's core must match the files on main.

## Why
The terms say: "If a change matters to you as an account holder, we will ask you to agree to it when you next sign in."
Today someone who agreed to an older version is a member for ever and is never asked.

## What it does
- A member whose `termsVersion` is not one we still accept is asked, on signing in and on a later visit while still
  signed in. Until they agree they are not a member: folders wait, and the demo and zips work as for anyone.
- The step says that the terms have changed, says in a sentence or two what changed, links to the terms and the
  privacy notice, and has an unticked box to agree. It asks nothing else, and keeps their other answers as they are.
- **Agreeing** updates only the version and the date, then carries on with what they were doing, a folder included.
- **Not agreeing** signs them out. **It never deletes the account**, unlike leaving the first-time step. They can also
  delete the account from there, by the same confirmed path as today.
- Closing the box or the tab changes nothing: they are asked next time. Offline or a failed write says so and loses
  nothing. Two tabs, and an agreement made in the other one, behave.

## Which changes ask
One place, beside `TERMS_VERSION`: the versions still good without asking (for a typing fix), and the sentence on what
changed. The default is to ask: forgetting to list a version must ask, not stay silent. `draft-1` is not listed. The
comment at the top of `terms-of-service.md` says what to do for a change that matters and one that doesn't. Tests fail if the
document's version moves and nobody has chosen.

## Boundary
`designer/`, the comment in `docs/hosting/terms-of-service.md` (**not the terms' text, which the owner approved**), other
docs outside `docs/hosting/` that describe accounts, `cli/` version files, `ChangeLog`. The database rules already allow
the update: prove it on the emulator, and change nothing in `infra/`. Stop and report if more is needed.

## Tests
Unit for every state and path above; the static suite with the fake accounts in three engines; the emulator suite for a
member moved to an old version: asked, agrees, only the two fields changed; and one who declines still has an account.
Keyboard and focus as in the other boxes. The first-visit size limit holds, with nothing of sign-in fetched unasked.

## Suites and report
CLI, lint, unit, typecheck, static in three engines, accounts emulator, online scenarios, scripts, landing and hosting,
`check-package`, home paths. Results as printed, the wording used, pictures of the step, and anything not tested.
