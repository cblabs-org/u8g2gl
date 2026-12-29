# V-1: version 1.0.0, released quietly

Owner, 2026-12-29: "I am thinking we go a bit low key in the release. I think we want to get to the
stage where we have version 1.0.0 on prod and open to people to create accounts. Dev should probably
be the same until we do more dev and should be an allow-list of people who can use it (at least for accounts)."

State: main 23c0c3d6 = CLI 0.47.38 (#234 merged), runtime 0.29.10, schema 0.7. No 0.47.37 tag, and
none can be cut now: the tag core must match main. prod.tfvars has no enable_accounts yet.

## WO1  Dev allow-list
beforeCreate + beforeSignIn blocking function (hosting_design 8.3), a list held in Secret Manager, never in the
public repo. Off unless configured, so prod stays open. Clear refusal in the designer. Ops deploys.
Until then: allow_signups=false on dev. Existing accounts keep working.
## WO2  Last look before the promise
Review what 1.0 freezes (schema names, generated API, CLI flags and JSON, runtime public headers). Report first;
each breaking change is the owner's decision. Fix #214. Known: %f on int passes validate; long samples unreported.
## WO3  1.0.0
CLI, runtime, schema to 1.0(.0). 0.4-0.7 projects still accepted. Goldens, examples, tutorials, @beta commands,
README "in beta", site, sign-in text, terms and privacy (new terms version; owner approves; members re-asked).
Versioning rule and spec: what 1.x promises.
## Release (ops, owner approves)
runtime-v1.0.0-beta.1, cli-v1.0.0-beta.1 -> owner tests live sign-in, Arduino IDE, one board -> stable on the same commits.
No launch post. Out: cloud storage, emailed codes, Lopaka importer.

## Order, after the owner pasted the fork's order (2026-12-29; not an approval of code)
0. Quiet rehearsal release to prod with live accounts: 0.47.38-beta.1 (main; holds #233 and #234), not 0.47.37.
1. WO2 review -> owner's decisions -> breaking changes. WO1 dev allow-list alongside.
2. WO3 drop "beta", terms and privacy re-approved, members re-asked. 3. 1.0.0, all three, after a board run.
