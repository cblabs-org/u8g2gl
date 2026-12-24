# C-3: CI time (selective heavy jobs, sharded e2e)

**Parent:** none; raised by the owner while #132 was in CI. **Base:** `main` @ `11a4336f`.
**Worktree:** `../U8G2GL-c3`. **Branch:** `u8g2gl-c3/wo1-selective-ci`. One work order (WO1),
one PR to main, merge commit. CI only: no runtime or CLI file changes, so no version bump.

## Owner approval

The owner asked, 2026-12-24:

> "One of the CI tests (e2e one) takes about 40 mins now.  Yet it triggers when we update docs.
> Should we be thinking about running that more selectively? and of ao, how do we beat do that?"

The PA proposed skipping the heavy jobs on docs-only changes, fail-safe, and splitting the e2e
job. The owner answered:

> "Yes, plan it with both parts"

The PA measured #132's run (Chromium 255 tests, 17.3 min; Firefox and WebKit 2 tests each), so
the split became 4 Chromium shards, and put the plan (`PLAN-C-3.md`) to the owner, including a
throwaway draft PR on cblabs-org/u8g2gl to prove the docs-only skip, closed unmerged. The owner
answered:

> "approved as plans"

All given 2026-12-24.

## Status log

| Date | Entry |
|---|---|
| 2026-12-24 | Owner approved C-3 as planned (above), test PR included. WO1 issued. |
