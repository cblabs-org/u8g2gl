# WORKORDER V-1 WO1: an allow-list for accounts on dev

Parent: V-1 (`PROJECT.md`, whose status log records the owner's approval). CLI 0.47.39. Branch `u8g2gl-v1/wo1-dev-allow-list`.

## Goal
On dev, only listed people can create an account or sign in. Prod stays open to everyone. Someone not listed is told so plainly.

## Build
1. **`services/account-gate/`**, a small Cloud Run service in the shape of `services/events` (same tooling and versions, its own lockfile): the Identity Platform blocking functions `beforeCreate` and `beforeSignIn` (`docs/hosting_design.md` 8.3).
   - Verify the signed JWT Identity Platform sends (signature against Google's published keys, issuer, audience, expiry) before trusting anything in it. Use `node:crypto`; add no runtime dependency.
   - The list comes from configuration given at start (the ops side holds it in Secret Manager). Entries are email addresses, compared trimmed and lower-cased. Count an address only if the provider verified it; find out what GitHub sends and say so.
   - A missing, empty or malformed list refuses everyone and says so in the log. Never fail open.
   - Never log an address, a name or a token. Never put a real address in the repository, tests included: use example.com.
2. **Designer:** a refusal by the gate must read as "accounts here are for invited people; the demo still works, and the live designer is open at design.u8g2gl.com", not as "could not start". Find the exact error the Firebase library gives for a blocking-function refusal from its source in `node_modules`, and tell it apart from a real internal error. Nobody refused may be left half signed in.
3. **Tests:** the service (good, expired, wrong-audience, wrong-key and unsigned tokens; listed, unlisted, unverified and missing address; bad list), and the designer's message in the unit and static suites.
4. **CI:** add the service's lint and tests beside the other services in `ci.yml`. If you add a job rather than steps, it must join `ci-gate`.
5. **Docs:** `docs/hosting_design.md` 8.3, and a section in this folder, `OPS-NOTES-WO1.md`: what ops must create, the environment variables, the triggers, how to add and remove a person, and what happens to someone removed who is still signed in.
6. Version files, `ChangeLog`.

## Strict boundary
Do not touch `infra/`, `scripts/hosting/`, the hosting or release workflows, `docs/hosting/`, the terms or the runtime. No real Google project, no sign-in, no deployment, no Docker. No downloads beyond `npm ci`; if a lockfile needs a package not already used in `services/`, stop and report. Do not push.

## Done
Service lint and tests, designer typecheck, unit and static suites, CLI suite and lint all pass, and `node scripts/check-home-paths.mjs` is clean. Never run the CLI suite beside the designer's unit suite (`docs/testing.md`). Commit in logical steps, then report what you did, what you could not test, and anything surprising.
