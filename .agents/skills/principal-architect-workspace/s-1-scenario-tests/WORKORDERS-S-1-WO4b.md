---
name: s-1-wo4b
description: Work Order 4b of S-1 — Layout only draws a layout + C++ widget's plain layout even when its instance has static children or sample-set data rows
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO4's scenario finishes after you, in its own worktree).

**Parent project:** `s-1-scenario-tests` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the
owner's approval of WO4b ("Yes, fix it") is the last row of its status log (rule 00), with the bug
it fixes in the row before.

**Read first:** `designer/src/canvas/layout-only.ts` (`layoutOnlyScene()`), its unit tests, and
its caller in `designer/src/pipeline/edit-loop.ts` (~line 746: the scene is applied, then
`applySampleData`, then `applyCollectionData` for the active set's `<data>` rows);
`wasm/bridge.cpp` `add_static_children()` (~line 747) and the collection-data apply; ui_spec's
Layout only text; `e2e/hybrid-widgets.spec.ts`, `hybrid-static.spec.ts`, `hybrid-data.spec.ts`
and the fixtures they load.

# Where you work

- **Worktree:** `../U8G2GL-s1wo4b`, branch `u8g2gl-s1/wo4b-layout-only`, from main (`1a3f28ff`),
  no upstream. `extern/u8g2` is checked out. Its first commit is these PA records.
- **Boundary:** designer `src/` and its tests; ui_spec text if Layout only's description needs a
  line; `cli/package.json` and lockfile version; the ChangeLog.
  - **Not touched:** the runtime, bridge, schema, generator, validator, CLI commands, the scenario
    harness and scenarios. If the fix needs any of those, stop and report.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- Install, commits, scratch, ports, headless browsers, managed Emscripten, FetchContent pointed at
  the main checkout's googletest with downloads off, `u8g2gl-standards`, `check-home-paths`, and
  **suites one at a time** with baselines first: as WO4a. Single-poll waits in new e2e.

# The change

Under Layout only, an instance rebuilt as its base class takes **none** of its class's inputs:

1. `layoutOnlyScene()` also removes the instance's `static_children` (as it already removes the
   class's own props and bindings).
2. The active sample set's `<data>` rows for those instances are not applied either. Filter them
   from what the edit loop passes to `applyCollectionData` when Layout only is on (keep rows for
   C++-only widgets, which Layout only does not rebuild). Choose the cleanest place (a sibling
   helper in `layout-only.ts` is the obvious one) and say why.
3. Turning Layout only off restores the full scene and rows, as today.

**Tests:**
- Unit: `layoutOnlyScene()` drops `static_children` from a rebuilt instance and leaves other
  elements' alone; the row filter drops only rebuilt instances' rows.
- e2e (fresh load): a layout + C++ widget instance with static children (and, if a fixture has
  one, a sample set with `<data>` rows) draws its plain layout with Layout only on — the canvas is
  not stale and the frame differs from the class's — and draws the class's result again when it's
  off. Show it failing on `1a3f28ff`.

**Version:** CLI 0.45.0, with a ChangeLog entry. Runtime and schema unchanged; no golden moves.

# Report

Tip commit; suite counts against baseline; where the row filter lives and why; the e2e's failure
on the old code; anything you stopped on.
