# Ops notes for V-1 WO1: the account gate on dev

What the ops side needs in order to run `services/account-gate`. Dev only: prod gets no service and no
triggers, which is what keeps it open. Nothing here has been deployed or tried against a real project.
The design is in `docs/hosting_design.md` 8.3.

## Before switching it on: GitHub accounts stop working on dev

An address counts only if the provider verified it, and Firebase never counts a GitHub address as
verified ([Users in Firebase projects](https://firebase.google.com/docs/auth/users), "Verified email
addresses": GitHub is an untrusted provider). So **nobody can sign in to dev with GitHub, listed or
not**, including people who already have a GitHub account there. They stay signed in where they are, and
are refused at their next sign-in.

They should use **Continue with Google**, with a Google account at the listed address. By Firebase's
documentation, Google then replaces GitHub on the same account, so the profile stays. The same page names
Google as trusted "for @gmail.com addresses", so try a Google account at another domain before relying on
one. The refusal's log code says which it was: `unverified-address` or `not-listed`.

## What to create

| Thing | Setting |
|---|---|
| Image | `services/account-gate`, by its `cloudbuild.yaml`, as for `events`. No runtime npm packages |
| Runtime service account | Its own, with `roles/secretmanager.secretAccessor` on the one secret and nothing else |
| Secret | The list, for example `account-gate-allowed-emails` |
| Cloud Run service | `account-gate`, `europe-west2`, ingress all, port 8080, timeout 10 s, at most 1 instance |
| Invoker | `allUsers` as `roles/run.invoker`. The Firebase CLI does the same for its own blocking functions. The token check is what protects it |
| Triggers | `beforeCreate` and `beforeSignIn`, below |

- **Identity Platform waits 7 seconds in all**, a cold start included. Give it a whole CPU with start-up
  boost, not the 0.167 that `events` has, and leave concurrency above 1. If the first sign-in after a
  quiet spell fails, set one minimum instance.
- **Outbound access** to `www.googleapis.com` is needed, for Google's public keys.
- **Leave it out of the "Function requests" alert** (`infra/bootstrap/cost_control.tf`). That alert switches
  the designer off, and today it counts every Cloud Run service but `events`. This address is public too, so
  a stranger flooding it could take the dev site down. Give it an alert that only emails, as `events` has.
  Its one instance is what limits its cost; a flood could still block sign-in on dev while it lasts.

## Environment variables

| Name | Value | If wrong |
|---|---|---|
| `GATE_PROJECT_ID` | The dev project's ID (not its number) | Missing: it won't start. Wrong: every token is `wrong-issuer` |
| `GATE_AUDIENCE` | The trigger address, exactly as registered | Missing: it won't start. Wrong: `wrong-audience`, and the log line gives the address to use |
| `GATE_ALLOWED_EMAILS` | From the secret: addresses, one per line or with commas | Everyone is refused, and the log says `missing`, `empty` or `malformed`, with the entry's number |

One bad entry spoils the whole list, on purpose. There are no wildcards, domains or comments. Capitals and
surrounding spaces don't matter.

## Triggers

Register the **same address** for both events: the service's own, `https://` with no path and no final
slash, and the same text as `GATE_AUDIENCE`. In Terraform that is the `blocking_functions` block of
`google_identity_platform_config` (`infra/workload/auth.tf`), dev only. Forward no credentials (access, ID
or refresh token): the gate doesn't read them.

**Order matters.**

- **On:** deploy the service with its list, and check for `account gate listening` with no `bad-list` error.
  Then register the triggers.
- **Off:** remove the triggers first, then the service. A trigger with nothing behind it stops everyone
  signing in.

**Check it afterwards** with a listed Google account (gets in), one that isn't listed (reads "Accounts here
are for invited people"), and the log. Two things rest on Google's documentation and Admin SDK, not on a
live test: that the token's audience is the registered address, and that the refusal's message reaches the
browser. If someone refused reads "Sign-in couldn't start" instead, look at the gate's log: the gate is
failing or its message was not passed on.

## Add someone

1. Add a version of the secret with the whole new list.
2. Deploy a new revision that uses that version. The list is read only at start.
3. Look for a `bad-list` error in the new revision's log.
4. Tell them to use **Continue with Google**, with that address.

## Remove someone

1. Take them off the list and deploy, as above. That stops new sign-ins.
2. **If they are signed in, they stay signed in**, in each browser where they are, until step 3: the gate is
   asked at a sign-in, not when a session is renewed.
3. Disable or delete their account in Identity Platform. Their browser holds a token that lasts up to an
   hour; after that it can't be renewed.
4. When deleting, also delete `users/{uid}` in Firestore, which holds their answers.

**Someone removed may not be able to delete their own account.** The designer asks for a fresh sign-in if
the last is more than about four minutes old, and the gate refuses it. So treat a removal as a request to
delete, or delete when asked at the privacy address.

## The log

| Code | Meaning |
|---|---|
| `not-listed`, `unverified-address`, `no-address` | Someone was refused, and why. Never who |
| `bad-list` (error) | The list can't be used, so everyone is refused |
| `no-keys` (error) | Google's keys couldn't be fetched, so nobody can sign in |
| `wrong-issuer`, `wrong-audience` | `GATE_PROJECT_ID` or `GATE_AUDIENCE` is wrong, or a stranger is trying tokens |
| `expired`, `bad-signature`, `unknown-key` and other token codes | Not from Identity Platform. At most one line a minute for each code |

An alert on severity `ERROR` for this service covers the two that matter. To find out whom a refusal was
about, ask them: the log can't say.

## Older designers

A released designer from before 0.47.39 reads a refusal as "Sign-in couldn't start", which blames an ad
blocker. It refuses just the same.
