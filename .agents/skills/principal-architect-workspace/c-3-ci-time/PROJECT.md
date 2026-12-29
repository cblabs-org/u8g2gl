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
| 2026-12-24 | WO1 done: `604b904b` (ci.yml `changes` job, gates, 4 e2e shards + `designer-e2e` summary; `scripts/ci-changes.mjs` and its test; docs/testing.md). Shard counts 72 / 63 / 63 / 65 = 263 (the suite now has 263, not 259), each test once (diffed against the unsharded `--list`); cross-browser tests in shard 4. Checks: ci-changes tests 18/18, `ci-changes --base origin/main` → true, check-home-paths (+self-test), check-source-headers (+tests), check-tutorial-anchors (+tests), workflow parsed with js-yaml. Not checked: a real Actions run. |
| 2026-12-24 | PA verified WO1 (ci-changes 18/18, decisions spot-checked, home paths and headers clean, shard lists cover all 263 tests once). PA fix: job gates use `${{ !cancelled() && … }}` instead of `always()`, so a cancelled run stops the heavy jobs; a bare `!` would be a YAML tag, hence the expression wrapper. The suite is 263 tests now, not the plan's 259. |
| 2026-12-24 | **#139 merged** at `88a4c026`. Its first run had one failure, the WebKit production-build editing test (typed before the double-click had selected the value); the owner chose not to fix it in C-3. **Probe PR #141 (draft, closed unmerged, branch deleted):** with one `.md` changed, cpp, wasm, the shards, scenarios, package and xtensa skipped and the `designer-e2e` summary passed; with one non-docs file added, every job started. **Open:** `designer-static` (H-1) has no docs-only skip. |
| 2026-12-24 | **The WebKit production editing test fixed** after it failed on #146 (and its re-run), #147 and main. Owner, verbatim: "Yes, fix it in its own small PR". Cause: Monaco counts two presses as a double click only within 400 ms of each other (`CLEAR_MOUSE_DOWN_COUNT_TIME`); on a slow runner the second came later, so nothing was selected and `4` was typed into `32`, giving `342`. The test now double-clicks until the number is really selected. Shown with a 600 ms stall between the clicks: old test 0/6 with CI's exact `342`, new test 6/6, over the three browsers. |
| 2026-12-29 | **Time limits, a retry and automatic cancelling.** Owner, verbatim: "Yes, add them". On #241 one browser-test shard took 65 minutes and another run's took 22. Cause, from both logs: the 140 MB of Ubuntu packages Playwright's browsers need came from the runner's mirror at 40 and 175 KB/s (58 and 13 minutes); the browsers themselves took 15 s. Of 122 recent installs the median is 35 s and 90% are under 50 s. `scripts/install-test-browsers.sh` stops a try after 3 minutes and goes on from archive.ubuntu.com. |
