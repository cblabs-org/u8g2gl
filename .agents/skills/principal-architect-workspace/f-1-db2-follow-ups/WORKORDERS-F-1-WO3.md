---
name: f-1-wo3
description: Work Order 3 of F-1 — fix the causes of the intermittent tests; no retries, no longer timeouts
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect. Do not
change the design, create any branch beyond this one, push, or start other work.

**Parent project:** `f-1-db2-follow-ups` ([PROJECT.md](PROJECT.md)); plan [PLAN-F-1.md](PLAN-F-1.md).
Read PROJECT.md first: the owner's approval is in its status log (rule 00).

# Where you work

- **Worktree:** `../U8G2GL-f1`, branch `u8g2gl-f1/wo3-flakes`, stacked on WO2
  (`u8g2gl-f1/wo2-q16`, PR #91, CLI 0.41.0). Its first commit is these PA records. No upstream.
- **Boundary:** the tests below and their helpers; the product code they exercise **only** where
  the cause is a real bug in it (then say so plainly, fix it, and test the fix). Docs and ChangeLog
  if product code changes; a CLI patch version (0.41.1) only if generated output or the shipped
  CLI's behaviour changes. **Not touched:** `extern/`, the schema, the runtime, departures-board.
- **Same rules as WO1/WO2:** `npm ci` only; managed Emscripten; `git branch --show-current` before
  each commit; no pushing; one suite at a time; `u8g2gl-standards`; `check-home-paths`; Playwright
  headless, `--no-open`, never a window, editor, Finder or OS dialog; ports 5430–5439 for anything
  you start yourself.

# The tests

1. **`cli/test/node/design/sample-sets.test.ts`** — "reports an external edit, an added set and a
   removed one as events" failed intermittently in full CLI runs (WO1, WO2 verification), and
   passes alone.
2. **`designer/e2e/samples.spec.ts:448`** — "the conventional sets are offered … Alt+] / Alt+["
   timed out on CI once: after "Create the conventional sets", `samples/longest-plausible.json`
   never appeared (`session.read` threw ENOENT inside `expect.poll`) until the 10-minute limit.
3. **`cli/test/integration/generate.test.ts:165`** — calls `mkdtempSync` under `cli/tmp/` without
   creating it (line 114 does), so it fails on a fresh checkout until something else creates it.
4. **`designer/e2e/design-hidden.spec.ts:144`** — one canvas-pixel mismatch seen once by WO1's
   worker; passes alone.

For each: find the cause from the code (event ordering, a watcher's debounce, a write that isn't
awaited, a poll whose callback throws instead of returning, a shared directory, test order), and
fix the cause. **No retries, no longer timeouts, no `test.skip`.** If you cannot find a cause for
one, say what you ruled out and leave it unchanged.

**Proof:** reproduce each failure before fixing where you can (e.g. under load: the full suite,
or the test looped, or `--repeat-each`), then show it passing repeatedly after the fix (CLI test
looped 30 times within the full file's context; e2e tests `--repeat-each=10`). Then every suite
once, one at a time.

# Report

Tip commit; for each test the cause, the fix, the before/after evidence (or what you ruled out);
any product-code change; suite counts.
