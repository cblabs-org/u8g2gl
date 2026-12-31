# Release strategy

**Status: approved by the owner, 2026-12-31.** What is marked **Not built yet** is
decided but does not work that way today; [the list](#still-to-build) is at the end.

How a change gets from a branch to the people who use U8G2GL: which branch holds
what, what each version number means, and where each release goes.

This is the overview. The detail stays where it is:

- [Versioning policy](../.agents/rules/03-versioning.md): the full rules for numbers and tags.
- [Branch rules](../.agents/rules/04-branch-hygiene.md): the full rules for branches.
- [Releasing](RELEASING.md): the commands, step by step.
- [Hosting runbook](hosting/runbook.md): deploying, rolling back and recovering the sites.
- [Compatibility](reference/compatibility.md): what we promise users until 2.0.

## In short

1. Work gathers in `next`. A later phase built early gathers in its own branch.
2. The owner merges `next` into `main` as a deliberate batch, with **a new version
   number every time**. That runs the full CI and updates the dev sites.
3. The owner tries it on the dev sites, which carry a **pre-release banner**.
4. When it is good, the owner tags that commit as stable and approves it for
   production. To let outside testers in first, the owner tags it as a beta.

**Merging updates dev. Tagging offers a release. Approving publishes it.** Only
the owner does any of the three on `main`.

**Dev sees every `X.Y.Z`. Production sees every `X.Y`,** at whichever `Z` proves
good.

## What we release

Two components, versioned and tagged separately:

| Component | What it is | Its number is in | Now |
|---|---|---|---|
| **cli** | The `u8g2gl` command, the generator and the designer, including the online one | `cli/package.json` | 1.0.0 stable; 1.1.0 in `main`, not tagged |
| **runtime** | The C++ library that firmware is built with | `library.json`, `CMakeLists.txt` and `src/core/u8g2gl_version.h` | 1.0.0 stable |

The website has no version. It is published with each CLI release.

The **schema**, `schema="1.0"` in a project's XML, is a third number. It says
which elements and attributes exist, is never tagged, and changes only by the
owner's decision.

## Branches

```
project/2.1-colour ──► phase-2 ──► next ──► main ──► tags
fix/font-filters ────────────────► next
docs/roadmap ────────────────────► next
```

| Branch | Holds | Version | Merged by |
|---|---|---|---|
| `main` | The latest batch: on dev, not yet released | That batch's number | The owner, in batches |
| `next` | The batch being gathered | The number after `main`'s | Small pull requests |
| `phase-N` | A later phase built early, such as `phase-2` | That phase's version | Small pull requests |

- **Work moves one way,** towards `main`. Only fixes travel back: `next` is merged
  into `phase-N` after each fix.
- **Pull requests into `next` and `phase-N` get no CI,** so each project runs the
  full local tests first. A draft pull request from `next` into `main` runs CI in
  the background.
- **`phase-N` moves into `next` only when the release in front is stable** and no
  more fixes are planned for it. From then on, `next` means the new version.
- **Always a merge commit, never a squash.**

## Version numbers

```
cli-v1.1.2-beta.1
│    │ │ │  │   └─ the first beta of 1.1.2
│    │ │ │  └───── channel: dev, beta or rc; none means stable
│    │ │ └──────── PATCH: a batch merged into `main`
│    │ └────────── MINOR: a roadmap phase
│    └──────────── MAJOR: a break with what we promise users
└───────────────── component: cli or runtime
```

| Part | Goes up when | Who decides |
|---|---|---|
| **MAJOR** | We break a promise in [Compatibility](reference/compatibility.md) | The owner |
| **MINOR** | A roadmap phase reaches `main` | The owner |
| **PATCH** | Any other batch that changes what we ship reaches `main` | Follows from the batch |
| **`-beta.N`** | The same commit is tagged as a beta again. Rare, as each batch has its own number | The owner |

The number, such as `1.1.0`, is committed in the files. The channel, such as
`beta.1`, exists only in the tag. So making a beta stable is a new tag on the same
commit, and what ships is exactly the code that was tested.

### Planned numbers

| Release | CLI | Runtime | Schema |
|---|---|---|---|
| Phase 1, canvas essentials | 1.1.x | Stays 1.0.x | 1.0 |
| Phase 2, a fuller palette | 1.2.x, from 1.2.0 | 1.2.x, from 1.2.0 | 1.1 suggested, not decided |
| Later phases | Numbered by the order they ship, not their roadmap number | | |

The runtime skips 1.1, so that 1.2 means one phase in both components. Their PATCH
numbers may differ, because a component's number moves only when it changes.

### Every batch gets a new number

**Each merge of `next` into `main` raises the version, if it changes what we
ship.** We do not keep one number and count betas.

| Batch | Number |
|---|---|
| Phase 1, merged on 31 December | 1.1.0 |
| The font fixes, and whatever joins them | 1.1.1 |
| Fixes for faults found on dev | 1.1.2 |
| Phase 2 | 1.2.0 |
| Only documents, rules or tests | No change |

The first pull request into `next` after each merge raises the number, and the rest
of the batch keeps it. So `next` is always one ahead of `main`.

**Why this is better than counting betas:**

- One number means one build. The About box is right on dev without a tag, and
  a fault report says exactly what it was found in.
- CI refuses a batch that changes the generated C++ under the number `main` already
  has. With a new number each time, that never gets in the way.

**Dev sees every `X.Y.Z`; production sees every `X.Y`.** Each phase reaches
production, at the first number that proves good, so phase 1 may arrive as 1.1.2.
The numbers production skips are normal, and the ChangeLog still lists them.

Two exceptions are expected:

- **An urgent patch to production while dev has moved on to the next phase.**
  The dev sites are lent to the patch while it is tested, then go back to `main`
  ([how](#an-urgent-fix-to-a-released-version)).
- **A phase that is dropped, or that ships together with the next one.** Production
  then skips an `X.Y`. This is the owner's decision each time.

A runtime change raises the CLI too, because generated code names the runtime it
needs.

## Channels

| Channel | Means | Who tags | Where it goes |
|---|---|---|---|
| **dev** | A name for an unreleased commit, for a project that must pin one | Agents may, only before that version has a beta | Nowhere. It is only a tag |
| **beta** | A batch we want outside testers to try | The owner | The public beta channel, once approved |
| **rc** | A last check before stable. Optional | The owner | As beta |
| **stable** | Shipped | The owner | Everyone, once approved |

**A `dev` tag has nothing to do with the dev sites.** The names are unlucky: the
dev sites follow `main`, and no tag ever deploys to them.

### Dev first, and a public beta only when wanted

Every batch is tried on the dev sites, which need no tag. So a beta tag has one job:
**offering a build to outside testers.** Most batches go from dev straight to
stable.

- The public beta channel already exists: `design.u8g2gl.com/beta/` and npm's
  `beta`. Nothing on our site points to it.
- Packaging and publishing are tried for real only by a tag. Before a large release
  such as 1.2, publish a beta first.
- **Do not leave approval requests waiting.** GitHub keeps only one waiting
  production release per workflow, and a later one cancels it. Reject what you do
  not want.
- **A runtime tag cannot be held back.** PlatformIO fetches from GitHub, so anyone
  can pin a runtime beta as soon as its tag is pushed. Nobody gets it without
  asking for it by name.

### How you can tell a pre-release (**Not built yet**)

**Anything that is not a stable release says so, wherever it runs:** a banner across
the top of the designer, with its version and a feedback link.

| Where | Version shown | Banner |
|---|---|---|
| Dev sites | `1.1.1 pre-release` | Yes |
| `design.u8g2gl.com/beta/`, while a beta is newer than stable | `1.1.1-beta.1` | Yes |
| `npx u8g2gl@beta design`, on your own computer | `1.1.1-beta.1` | Yes |
| Any stable release | `1.1.1` | No |

The About box shows the same version, and the feedback link fills it into the
report. Much of this exists: the About box and Feedback already share the version,
and an unreleased build adds its commit. What is missing is the words "pre-release",
and the banner. Today's only banner is on the main address before a first stable
release, so it never appears now.

## Endpoints

### Sites

| Address | Shows | Updated by | Approval |
|---|---|---|---|
| `dev.u8g2gl.com` | Website, from `main` | Each merge into `main` | None |
| `design.dev.u8g2gl.com` | Designer, from `main` | Each merge into `main` | None |
| `u8g2gl.com` | Website | Any CLI beta, rc or stable tag | GitHub |
| `design.u8g2gl.com` | Designer, newest stable | A CLI stable tag | GitHub |
| `design.u8g2gl.com/beta/` | Newest beta or rc, or the stable release when none is newer | A CLI beta or rc tag | GitHub |
| `design.u8g2gl.com/v1.0.0/` | That release, kept for good | Its own tag | GitHub |
| `design.u8g2gl.com/v1.0/` | Newest stable 1.0.x | A CLI tag | GitHub |

- `www.u8g2gl.com`, `u8g2gl.org` and `www.u8g2gl.org` redirect to `u8g2gl.com`,
  and `u8g2gl.com/designer` redirects to the designer.
- **Approving any CLI release, even a beta, republishes the main website.** A part
  that must wait for a stable release is marked in its HTML and left out until
  then. `u8g2gl.com/agents.html` is held for a stable 1.1 this way.
- The dev sites are open to anyone with the address, and ask search engines not
  to list them. Creating an account there is limited to an allow-list.

### Packages

| Endpoint | Serves | Updated by | Approval |
|---|---|---|---|
| `npx u8g2gl` (npm `latest`) | Newest stable CLI | A CLI stable tag | GitHub, then passkey on npmjs.com |
| `npx u8g2gl@beta` (npm `beta`) | Last published beta | A CLI beta tag | GitHub, then passkey |
| PlatformIO, `…u8g2gl.git#runtime-v1.0.0` | That runtime | The tag itself | None: live when pushed |
| Arduino IDE | A ZIP on the GitHub release | A runtime tag, which drafts the release | The owner publishes the draft |

npm's `beta` is not moved by a stable release, so today it holds `1.0.0-beta.1`,
which is older than the stable 1.0.0. The runtime is not in PlatformIO's registry
or Arduino's Library Manager.

### Straight from `main`

`main` is ahead of what users have, from the moment a batch merges until it is
stable. Two things point users at `main` instead of at their release:

- **The documentation.** Documents travel with the code, through `next`, and that
  is right. The fault is in the links: the website, the designer's Help menu and
  the command line all open the documents on `main`. Today those describe 1.1.0,
  while users have 1.0.0.
- **The PlatformIO examples.** Their `platformio.ini` names the library with no
  version, so building one fetches the runtime from `main`. That does no harm in
  phase 1, which leaves the runtime alone. In phase 2 it would give people an
  untested runtime.

**Not built yet:** each release links to the documents at its own tag, so 1.0.0 opens
the 1.0.0 manual, and each example names a runtime release. Copies of 1.0.0 already
installed keep their old links; the address its messages print,
`u8g2gl.com/help`, can be pointed at the newest stable release for everyone.

## How a release runs

### A phase

1. Projects and fixes gather in `next`.
2. The draft pull request from `next` into `main` passes CI and is marked ready.
   The owner merges it, and the dev sites update.
3. Testing happens on the dev sites. Problems are fixed in `next`, and go out as the
   next batch, with the next number.
4. If outside testers are wanted, the owner tags a beta and approves it.
5. When a batch is good and `main`'s CI has passed, the owner tags its commit as
   stable, and approves npm and the sites. **If the runtime's version changed, its
   tag goes first,** because the CLI package pins it.

**npm goes before the sites when the website describes a new command,** as it does
in 1.1, so that the command exists when the page appears.

### An urgent fix to a released version

- **If `next` holds nothing newer,** it is an ordinary batch: fix in `next`, merge
  into `main`, tag the next PATCH.
- **If the next phase has already reached `next` or `main`,** the patch gets its own
  branch, and borrows the dev sites (**Not built yet**):

  1. Branch `patch/1.1` from the tag that is in production. Fix the fault there, with
     the next unused 1.1 number.
  2. Run the full CI on that branch.
  3. Deploy the branch to the dev sites, by hand. 1.2 leaves the dev sites, but
     **nothing is taken out of `main`**.
  4. Test it. When it is good, tag the branch as stable and approve it.
  5. Deploy `main` to the dev sites again, which brings 1.2 back.
  6. Merge `patch/1.1` into `next`, so the next phase has the fix.

  Hold merges into `main` during steps 3 and 4, because each one deploys `main` over
  the patch.

**Never withdraw a phase by reverting it on `main`.** Git would then treat the phase
as already merged, and it could not come back without reverting the revert.

This needs two small changes: the dev deploy has to accept a branch to build, and CI
has to run on `patch/` branches. The dev deploy would still start from `main`, the
only place the hosting accounts trust, so no permission changes.

### Which versions get fixes

**We patch whatever is in production, until something newer replaces it there.** The
version being finished on dev gets fixes as well, as ordinary batches.

| In production | On dev | We patch | No longer patched |
|---|---|---|---|
| 1.0 (now) | 1.1 | 1.0 if it cannot wait for 1.1, and 1.1 | |
| 1.1 | 1.1 | 1.1 | 1.0 |
| 1.1 | 1.2 | 1.1 if it cannot wait for 1.2, and 1.2 | 1.0 |
| 1.2 | 1.2 | 1.2 | 1.1 and 1.0 |

A patch takes the next unused number in its own `X.Y`. Someone on a replaced version
gets a fix by updating, which [Compatibility](reference/compatibility.md) promises
is safe within 1.x.

### If a release is bad

| Where | What to do |
|---|---|
| Sites | Roll back in the Firebase console. It is instant ([runbook](hosting/runbook.md#roll-back-a-release)) |
| npm | Point `latest` back at the last good version, then publish a fixed PATCH |
| Runtime | Tell people to pin the last good tag, then release a fixed PATCH |

**A published version is never replaced.** Its tag is never moved or reused, and npm
refuses a second package under the same number. The fix is always a new number.

## Who does what

| Action | Owner | Agents |
|---|---|---|
| Merge a pull request, into any branch | Yes | No |
| Set the files to a phase's version, once it has a number | Yes | Yes |
| Raise PATCH for a batch | Yes | Yes |
| Create a `dev` tag before a version has a beta | Yes | Yes |
| Create a beta, rc or stable tag | Yes | No |
| Choose a MINOR, MAJOR or schema number | Yes | No |
| Approve a deploy, publish to npm or publish a GitHub release | Yes | No |

## Worked example: 1.1

| Step | `main` and the dev sites | Production and npm `latest` |
|---|---|---|
| 31 December: phase 1 merged | 1.1.0 | 1.0.0 |
| The font fixes and others merge as a batch | 1.1.1 | 1.0.0 |
| Testing on dev finds a fault; the fix is the next batch | 1.1.2 | 1.0.0 |
| It is good: the owner tags `cli-v1.1.2` and approves | 1.1.2 | **1.1.2** |
| Later fixes, as one batch | 1.1.3 | 1.1.2 until 1.1.3 is stable |
| 1.1 is settled: `phase-2` merges into `next`, then a batch into `main` | 1.2.0 | 1.1.3 until a 1.2 is stable |

## Still to build

| What | When | Until then |
|---|---|---|
| The pre-release version, banner and feedback link | For 1.1 | Dev shows a plain number and its commit in the About box, and no banner |
| Documentation links that open the release's own documents | For 1.1 | Links open the documents on `main` |
| PlatformIO examples that name a runtime release | For 1.1 | Examples use the runtime on `main` |
| Deploying a chosen branch to the dev sites, and CI on `patch/` branches | Before phase 2 reaches `next` | An urgent patch cannot borrow the dev sites |

Practise the last one on the dev sites before it is needed.
