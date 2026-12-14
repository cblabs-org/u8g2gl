---
name: f-1-wo4
description: Work Order 4 of F-1 — the parity probe cache sees the U8G2GL tree (departures-board)
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect. Do not
change the design, create any branch beyond the one named here, push, or start other work.

**Parent project:** U8G2GL's `f-1-db2-follow-ups`; read
`../U8G2GL-f1/.agents/skills/principal-architect-workspace/f-1-db2-follow-ups/PROJECT.md` first:
the owner's approval is in its status log (rule 00).

# Where you work

- **Checkout:** `../departures-board-db2` (clean, on `u8g2gl-db2/wo6b-exemplar` @ `496c005`).
  Create `u8g2gl-f1/wo4-parity-cache` from it, no upstream. Do not touch `../departures-board-db1`
  (the owner's uncommitted change) or any other checkout.
- **Boundary:** `uidesign/u8g2gl/tools/parity/` (parity.mjs, its README) and
  `uidesign/u8g2gl/docs/REPLICATION.md` only if it documents the flag. Nothing in U8G2GL.
- **Rules:** departures-board's `.agents/rules`; scratch in `.agents/tmp/`; repository-relative
  paths; U8G2GL's managed Emscripten only (never source departures-board's emsdk); fetch nothing.
- **Commits:** `git branch --show-current` as its own command before each; do not push.

# The change

`fingerprint()` (`tools/parity/parity.mjs`, the probe cache key) hashes the probe and the
project's sources but not the U8G2GL tree, so after the runtime changed one run reused stale
probe verdicts.

- Add to the key: the `--u8g2gl` tree's commit (`git rev-parse HEAD`) and the content of any
  uncommitted changes under `src/`, `include/`, `cli/src/` and `wasm/` (`git diff HEAD` on those
  paths, plus untracked files there). A tree that is not a git checkout: hash those directories'
  files instead.
- `--u8g2gl` becomes required: no default (today `../U8G2GL-db1cli`, too old). Without it, exit
  with a message that says what to pass.
- **Test** (a script under `tools/parity/` or a documented manual check, whichever the tool's
  existing tests use): an uncommitted one-line change to a runtime file in the U8G2GL tree changes
  the fingerprint, and reverting it restores it. Make that change in a scratch copy, never in
  another worktree.
- **Verify:** `node tools/parity/parity.mjs --all --u8g2gl ../../../U8G2GL-db2wo6` (read only) is
  at parity: 39 comparisons, 0 unexplained, 21 probes.

# Report

Tip commit, the test and its result, the parity run, anything you stopped on.
