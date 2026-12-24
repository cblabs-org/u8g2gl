# L-1: A modular source layout, and standards that are enforced

**Status: COMPLETE 2026-12-23** (approved 2026-12-23, "Approved, proceed"; all three PRs merged). Open questions settled at the recommendations (below).
**Base:** `origin/main` @ `14dbccab` (runtime 0.27.1, CLI 0.45.5, schema 0.7).
**Worktrees (proposed):** `../U8G2GL-l1`, one branch per PR (below).

## Why

A code inspection by the owner (2026-12-22) raised two things:

1. **The runtime is flat.** 44 files and about 13k lines sit in two flat folders,
   `include/u8g2gl/` and `src/`. A newcomer cannot tell the frame engine from a widget
   from a time source without opening each file.
2. **The coding standards are applied unevenly.** `u8g2gl-standards` already asks for
   more than the foundation's style guide on documentation (`Purpose:`, function
   banners, why-comments). But **none of the 19 `.cpp` files has a summary of what it
   contains**, header export lists are allowed to be partial, the skill contradicts
   itself in places, and nothing checks any of it.

## Owner decisions (chat)

- 2026-12-22: "we should add some structure to this to help a developer coming to our
  repo to navigate it in a more modular way."
- 2026-12-22: "I basically like headers to be a summary of the functions in the coding
  file etc."
- 2026-12-23, on forwarding headers: **"We have no users on the system today - just us
  in our dev projects. Let's get it right now."** So this is a clean break: **no
  forwarding headers and no compatibility shims.** Our own dev projects regenerate.

## Target layout: LVGL's model

LVGL keeps each header next to its source in `src/<area>/`, one folder per widget, and
users include one umbrella header. U8G2GL adopts the same shape:

```
src/
  u8g2gl.h                 umbrella: the one header a hand-written sketch includes
  u8g2gl.cpp               library translation unit (as today)
  core/                    u8g2gl_core  u8g2gl_obj (+ u8g2gl_obj.xml)  u8g2gl_tree
                           u8g2gl_coord  u8g2gl_types  u8g2gl_config  u8g2gl_version
                           u8g2gl_helpers  u8g2gl_state_saver  u8g2gl_private.h (was _internal)
  style/                   u8g2gl_style
  binding/                 u8g2gl_subject  u8g2gl_rows
  time/                    u8g2gl_timer  u8g2gl_wall_clock
  input/                   u8g2gl_input
  draw/                    u8g2gl_draw + the primitive manifests (box, circle, ellipse,
                           hline, vline, line, pixel, triangle): [D-18]'s free functions
  widgets/<name>/          u8g2gl_<name>.h  .cpp  .xml, for label, button, switch,
                           progress_bar, clock, glyph, xbm
  editor/                  u8g2gl_editor (compiled only under U8G2GL_EDITOR)
```

`include/` goes away. Each file keeps its name, so a file's stem still matches its
class and its XML tag ([D-12]).

### Why this shape

- **A widget's code sits next to its manifest.** That is already the rule for a
  *project's* widgets ("a project class's header is `<tag>.hpp`, beside its manifest",
  §6.5, `screen-model.ts:343`). Framework widgets now follow the same rule.
- **The generator reads include paths from data.** Today it builds them from a naming
  convention (`` `u8g2gl/${manifest.name}.h` ``). Once each header sits beside its
  manifest, the manifest bundle records where it is, and the generator uses that.
  Element knowledge stays data ([D-17]), and a future move needs no generator change.
- **It closes [Q-18].** Arduino 1.5 compiles only `src/`, and §16 deferred the Arduino
  library because "the runtime's public headers live in `include/u8g2gl/`". With the
  headers in `src/`, that reason is gone. (The Arduino Library Manager itself stays
  out of scope, per `03-versioning.md`.)

### The umbrella header and generated code

`u8g2gl.h` is for hand-written code. **Generated code keeps naming exact headers.**
`ui-hpp.ts` deliberately avoids including every widget ("so a project's umbrella header
does not pull in every widget in the framework"). That was a decision, and this project
does not reverse it. Generated units name exact headers: `core/u8g2gl_core.h` for
infrastructure, and the path the manifest bundle records for each widget.

## PRs and work orders

Three PRs, in this order, so each file's history is churned once:

| PR | Branch | WOs | Ships | Versions |
|---|---|---|---|---|
| **L-1a** Standards | `u8g2gl-l1/a-standards` | WO1, WO2 | Agent files, a check script (report-only in CI) | None: ships in neither component |
| **L-1b** Layout | `u8g2gl-l1/b-layout` | WO3, WO4, WO5, WO6 | The move, generator include paths, [D-23] | Runtime and CLI (Q2) |
| **L-1c** Backfill | `u8g2gl-l1/c-backfill` | WO7, WO8 | Comment-only changes; the check becomes a failing gate | Neither, if comment-only (verified) |

Details are in [WORKORDERS.md](WORKORDERS.md).

## Open questions for the owner

1. **The include root.** The recommendation is LVGL's: paths from `src/` (`#include
   "widgets/label/u8g2gl_label.h"`, `#include "u8g2gl.h"`). The `u8g2gl_` prefix on
   every filename already prevents collisions. The alternative keeps a namespace folder
   (`src/u8g2gl/widgets/label/...`, included as `"u8g2gl/widgets/label/..."`). It reads
   more clearly in a consumer's code, at the cost of one extra folder level everywhere.
2. **Versions.** Every include path changes, so this is a breaking change to the
   runtime's interface. **Proposed: MINOR on both components, runtime 0.28.0 and
   CLI 0.46.0.** A MINOR bump is the owner's call (rule 03). Under PATCH it would be
   0.27.2 and 0.45.6. The schema does not change.
3. **Order against W-1 and W-3.** Both are approved and have worktrees, but each holds
   only its plan commit (6 days old), and both will add runtime files. **Recommended:
   L-1b lands first,** and the PA updates W-1's and W-3's work orders to the new paths
   before they start. Otherwise L-1b rebases over two new widgets.

## Out of scope

- **`test/`'s layout** (60 flat `test_*.cpp` files). A real follow-up, but separate.
- **The CLI's layout.** It is already structured (`core/validator`, `generator/emit`,
  ...).
- **Historical records.** About 139 files under
  `.agents/skills/principal-architect-workspace/` cite the old paths. They are history
  and are not rewritten.
- **Foundation's integration branch.** It pins a runtime tag, so it cannot break until
  it repins, and then it regenerates. Repinning is foundation work ([R10]).
- **The C++ naming scheme.** The LVGL-style names are deliberate ([D-12], [D-13]), so
  the foundation's PascalCase and `_member` are not imported.

## Status log

- 2026-12-22: Owner raised layout and standards in a code inspection.
- 2026-12-23: Owner: clean break, no forwarding headers ("Let's get it right now").
  This draft was written.
- 2026-12-23: **Owner approved the decomposition: "Approved, proceed"**, in answer to
  "Do you approve this three-PR breakdown, with my recommendations on the three open
  questions?" Settled: Q1 include root is `src/` (LVGL form, no `u8g2gl/` level); Q2 MINOR
  on both, runtime 0.28.0 and CLI 0.46.0; Q3 L-1b lands before W-1 and W-3 start.
- 2026-12-23: L-1a merged as cblabs-org/u8g2gl#118 (merge commit).
- 2026-12-23: L-1b merged as cblabs-org/u8g2gl#120 (merge commit `76e41d98`).
- 2026-12-23: Owner: "#120 is merged, proceed with L-1c". L-1c built on `main` at
  `4bb612f9`: 156 findings closed in 35 files, comment-only (proof: WORKORDERS.md, WO7), and the CI
  step now fails on any finding.
- 2026-12-23: L-1c merged as cblabs-org/u8g2gl#123 (merge commit `da57f5ee`). The header
  check finds nothing in the 45 runtime files of merged `main`. **L-1 complete.**
- 2026-12-24: A fault L-1b left, found by the W-1 and W-3 workers. It rewrote the include
  lines of `test/xtensa/ctl_corpus`, a frozen copy of generated code paired with the frozen
  runtime in `test/xtensa_control`. CI's positive control then failed on a missing header
  before reaching the overload ambiguity it exists to catch, and stayed green because the step
  only asked for a failure. Fixed in cblabs-org/u8g2gl#133 (merge commit `1e883b02`):
  - every corpus file restored to its frozen state at `e492f996`, which also undid stamps from
    the schema 0.5–0.7 sweeps that had tripped its schema guard first;
  - the CI step now requires the ambiguity error by name;
  - a README beside the corpus says it is frozen, and why sweeps must skip it.
