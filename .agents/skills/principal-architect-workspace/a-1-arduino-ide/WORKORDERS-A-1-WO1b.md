---
name: a-1-wo1b
description: Work Order 1b of A-1 — the generated code owns the binding pool and hands it to the runtime at init, so no build flag is needed on any toolchain
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other work.

**Parent project:** `a-1-arduino-ide` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the
owner's decision (option A, Q2a, runtime 0.27.0) is the last row of its status log (rule 00).
Then read [A-1-WO1-OPTIONS.md](A-1-WO1-OPTIONS.md): it is the design you are implementing.

**Read first:** `include/u8g2gl/u8g2gl_config.h`; `src/u8g2gl_obj.cpp` (`u8g2gl_binding_desc`,
`s_binding_pool`, every loop over it, the per-object limit, ~lines 525–760); the generator's
emission of `ui.cpp` and the init function (`cli/src/core/generator/`); `wasm/bridge.cpp` (its note
on the binding pool, ~line 43) and how the editor builds; design_spec §13.7, §16 and §18;
`.agents/rules/03-versioning.md` (the runtime floor and the CLI bump it forces).

# Where you work

- **Worktree:** `../U8G2GL-a1`, branch `u8g2gl-a1/wo1-options` (from main `10d604bd`; its commits
  so far are PA records), no upstream. `extern/u8g2` is checked out.
- **Boundary:** the runtime (`include/`, `src/`) for the pool; the generator's emission of the pool
  and the init call; `wasm/` where the editor must set its pool; tests at every level; goldens that
  move because of this change; design_spec §13.7/§16/§18 text; versions (`library.json`,
  `CMakeLists.txt`, `u8g2gl_version.h`, `cli/package.json` + lockfile,
  `cli/src/data/runtime-version.json`) and the ChangeLog.
  - **Not touched:** the designer UI, the schema, the validator, other capacities (they are read in
    headers and already work), the scenario harness and scenarios except goldens that must move.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- `npm ci` from lockfiles only; only U8G2GL's managed Emscripten; FetchContent pointed at the main
  checkout's googletest with downloads off. Scratch in your session scratchpad or `tmp/`. Load
  `u8g2gl-standards`. `node scripts/check-home-paths.mjs` before each commit. **Suites one at a
  time**, baselines first. Headless only; ports 5430–5439. Verify the branch before every commit.
  Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other sessions/workers use `../U8G2GL-d1`, `../U8G2GL-m1`, `../U8G2GL-w1`, `../U8G2GL-w3` and
  `../U8G2GL-demo`: never touch them.

# The change

1. **Runtime.** A public, opaque, correctly aligned slot type (`u8g2gl_binding_slot`) whose size
   and alignment are `static_assert`ed against the private descriptor.
   `u8g2gl_set_binding_pool(u8g2gl_binding_slot* slots, size_t count, uint8_t per_obj_max)` sets
   the pool; call it before any binding (document what happens otherwise and test it). Until it is
   called, a **16-slot built-in pool** is used (Q2a), with the existing per-object default. Every
   loop and limit uses the active pool's count. Exhaustion still returns false, as today. No heap.
2. **Generator.** `ui.cpp` declares `static u8g2gl_binding_slot ui_binding_pool[N];` sized from the
   document's binding count (never 0-length: emit at least 1, or skip the call when there are no
   bindings, and say which) and calls `u8g2gl_set_binding_pool(...)` first in the init function.
   The generated config no longer needs to reach the runtime's compilation; keep
   `U8G2GL_GENERATED_CONFIG` working and harmless.
3. **Editor Wasm.** Sets its pool the same way, sized for the designer's worst case, so the canvas
   behaves as today.
4. **Tests.** Runtime: setting a pool, binding up to and past its count, the per-object limit, the
   16-slot fallback before a pool is set. Generator: the emitted pool size and call, for a project
   with bindings and one without. A compile test that a generated project builds and binds
   correctly **without** the `U8G2GL_GENERATED_CONFIG` define. Goldens move only for the pool and
   the version floor; explain every moved file.
5. **Docs.** design_spec §16: the "capacities must reach the runtime's own compilation" section
   becomes the new rule, and the build-flag table says the define is optional. §18's binding-pool
   line describes the generated pool.

**Versions:** runtime **0.27.0** (owner decision, Q3). The CLI takes its next unreleased PATCH
after D-1 WO1's 0.45.1, i.e. **0.45.2**, required anyway because the runtime floor moves; the PA
reconciles numbers at merge if main moves first. Schema unchanged.

# Report

What changed, the RAM a generated project now reserves for bindings versus before (departures
scenario, 32-bit), every suite's result, every moved golden and why, and anything you had to
decide.
