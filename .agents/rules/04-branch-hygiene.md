# Branch Hygiene

This rule exists because the same mistake has been made twice in this repository,
both times by an agent that believed it knew which branch it was on.

## Verify the branch before every commit

```bash
git branch --show-current
```

Run it. Do not infer the branch from what you did earlier in the session, and do
not trust a `git checkout` from twenty tool calls ago — a rebase, a worktree
operation, or another session sharing the checkout can move you without any
message that looks like a warning.

## A successful push proves nothing about your commits

```bash
git push origin main     # ← succeeds even when main has nothing new
```

`git push origin <branch>` pushes **that branch**, not your work. If your commits
landed somewhere else, this reports success and pushes an unchanged ref. The
confirmation is true and completely uninformative.

**Verify what you actually pushed:**

```bash
git log --oneline origin/main -3          # is my commit there?
git branch --contains <sha>               # where did it actually land?
```

## Re-verify after anything that moves HEAD

A `git rebase`, `git checkout`, `git switch`, worktree add or remove, or a
parallel session in the same checkout all move HEAD. **Both incidents here
followed exactly this shape:** a rebase or another session left HEAD on a feature
branch, subsequent documentation commits landed there, and `git push origin main`
confirmed success each time.

After any such operation, state the branch explicitly before continuing.

## One working tree, one owner

If another session or agent may be working in this checkout, do not assume you
own HEAD. Prefer `git worktree add` for parallel work — it makes the hazard
structurally impossible instead of something two parties must both remember.

Where a shared tree is unavoidable, verify the branch immediately before each
commit rather than once at the start.

## When you find work on the wrong branch

Do not panic and do not force-push. The commits exist; this is a placement
problem.

1. Check whether the strays reached the remote (`git log --oneline origin/<branch>`).
   If they did not, no force-push will be needed.
2. Confirm what the stray commits actually touch, so you know a cherry-pick is
   clean: `git diff --name-only <base>..<tip>`.
3. Cherry-pick onto the intended branch, verify, and push.
4. Restore the wrong branch with `git branch -f <branch> <original-tip>`.
5. Confirm the restored branch matches its remote.

Say plainly what happened. A quietly repaired mistake is one nobody can learn
from, and this rule exists only because the first incident was written down.

## Branches: what is where

| Branch | Holds | Changes when |
|---|---|---|
| **`main`** | The latest batch: on the dev sites, not yet released | The owner merges a batch from `next` |
| **`next`** | The batch being gathered, under the number after `main`'s | Each small pull request merges |
| **`phase-N`** | Finished projects of a phase being built early, while `next` finishes the one before | Each small pull request merges |

Work moves one way, one step at a time: `phase-N` → `next` → `main`. Only fixes
travel back: after a fix merges into `next`, merge `next` into `phase-N`, and on
into any phase branch stacked on that.

**Into `main`.** Every merge costs a full CI run and deploys the dev site, so it
is a deliberate step and always the owner's.

- Batch the tidy-ups and fixes in `next`, then take them to `main` in one pull
  request, with a new version number (`03-versioning.md`). Faults found on the dev
  sites or in a beta are fixed the same way, in the next batch.
- While `next` holds something `main` does not, keep a draft pull request open
  from `next` into `main`, titled `[DO NOT MERGE YET]`. It runs CI in the
  background after each merge into `next`. Nothing waits for it, but fix a
  failure there before the next project merges. For a release it is marked ready
  and needs a green run.
- We patch whatever is in production, until something newer replaces it there.
- An urgent patch, when `next` or `main` already holds the next phase, gets a branch
  `patch/X.Y` from the tag in production. It borrows the dev sites for testing, is
  tagged from its branch, and merges into `next` as well. The steps, and what is
  not built yet, are in `docs/release_strategy.md`.
- Never take a phase off the dev sites by reverting it on `main`. Git would treat
  it as already merged when it came back.

**Into `next` and `phase-N`.** Each roadmap project is its own small pull
request, and so is each fix. CI does not run on these, by the owner's decision
(2026-12-30), so run the full local suite once per project before it merges. A
phase branch gets its first full CI run only after it reaches `next`.

**Handover.** When the release in `next` is stable, `phase-N` merges into `next`
by pull request and is then deleted. A phase branch stacked on it carries on from
`next`; nothing is rebased.

### How many phases at once

| Stage | Limit |
|---|---|
| Finishing | One, in `next` |
| Building | One. Two if the first is finished, or if the second does not depend on it |
| Planning | Any number |

- A second phase branches from the first if it depends on it, and from `next` if
  it does not. Never stack more than two phase branches.
- Plans are documents and ship in nothing, so they merge into `next` at any time.
  Outline early, but write work orders just before the work starts: they name
  files and code that earlier phases will change.
- Version numbers follow the order phases ship, not their roadmap numbers.

### Branch names

| For | Name |
|---|---|
| A roadmap project | `project/<number>-<name>`, such as `project/2.1-colour` |
| A fix or tidy-up | `fix/<name>`, such as `fix/font-chooser` |
| An urgent patch to production | `patch/<X.Y>`, such as `patch/1.1` |
| Rules, plans and the roadmap | `docs/<name>`, such as `docs/phase-3-plan` |

Use the number in `ROADMAP.md`, not a code of your own. It is fixed once the
project starts, even if the roadmap is reordered. A project cannot be named
`phase-2/...`, because Git cannot hold that beside a branch called `phase-2`.

GitHub deletes a branch when a pull request from it merges. Only `next` is
protected from that, by a repository ruleset. A phase branch goes when its
handover pull request merges, so never open any other pull request from it. Move
fixes on to another phase branch with a direct merge.

## Never squash

**Every pull request is merged with a merge commit**, whatever branch it goes
into. Never squash, and never rebase-merge: both rewrite commits, which loses the
small pull requests from the record, makes the next merge from `next` conflict,
and can orphan a commit that something downstream pins. GitHub has both switched
off for this repository.

**If a squash ever becomes necessary**, stop and explain why, what it would lose
and what the alternatives are. Do it only with the owner's explicit permission,
given in chat for that one merge. Never turn the GitHub setting back on without
the same permission.

Tidying commits on your own branch before its pull request opens is fine.

## A downstream pin must be a tag

`esp32-app-foundation`'s held integration branch pins the U8G2GL runtime by
**git commit** — an intermediate work-order commit, not a release. A commit no
ref reaches is eventually collected, and a squash merge leaves a PR's
intermediate commits reachable from no ref at all, breaking a branch nobody is
currently looking at.

That is one reason squashing is never allowed (above).

### Under the release scheme, a pin is a tag

That is a policy, and a policy is a weak guarantee for something a build depends
on. **The robust fix is a tag**, which is a ref and is never collected, however
the PR that made the commit was merged. The release scheme
(`03-versioning.md`) makes this routine:

- **A downstream pin to an unreleased commit is a `dev` tag**, such as
  `runtime-v0.11.2-dev.1`. Agents create and push `dev` tags without asking, in
  a PATCH that has no beta, rc or stable tag yet; `node
  scripts/release-version.mjs next runtime dev` prints the next one.
- **A pin to a released commit is the release tag** (`runtime-v0.11.1-beta.1`,
  `runtime-v0.11.1`).
- **Never pin a bare SHA.** Tag the commit first, then pin the tag by name.

Tagging the commit makes it safe from collection. It does not lift the ban on
squashing, which is permanent.

### Where that stands: the pinned commit is tagged

The owner tagged foundation's pinned commit **`v0.7.0-integration`** (→
`82ec83f`). That tag predates the release scheme and is not in its shape, but it
is a ref, and it keeps the commit alive even if every PR were squashed. Check it
rather than trust this paragraph:

```bash
git rev-parse 'v0.7.0-integration^{commit}'      # 82ec83f…
git ls-remote --tags origin v0.7.0-integration   # the tag is on the remote
git merge-base --is-ancestor 82ec83f origin/main # exits 1 as of 2026-10-28
```

The last line matters: as of 2026-10-28 `82ec83f` is **not** an ancestor of
`main` at all. The merge-commit policy was never what protected this pin; the
tag is, and nothing else.

**What that changes:** this one pin no longer depends on how PRs are merged.
**What it does not** settle is any other bare-commit pin, and two remain
possible:

1. Foundation still names the bare SHA, not a tag, so nothing on its side says
   which ref keeps that commit alive: moving or deleting the tag would break it
   silently. Until it pins a tag by name, treat `v0.7.0-integration` as
   untouchable. Adding a scheme tag on the same commit (`runtime-v0.7.0-dev.1`,
   which an agent may create under `03-versioning.md`) touches nothing, and
   gives foundation a scheme-shaped name to repin to; repinning is foundation
   work.
2. The next pin — the cut-over on a newer runtime — must be a `dev` or release
   tag from the start.

So the order is: tag a commit before anything downstream pins it, and the
downstream pins the tag.
