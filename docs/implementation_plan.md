# U8G2GL — Implementation Plan

**Programme-level plan. Chief Architect tier.**

**Version**: 1.7
**Date**: September 2026
**Companion documents**: [design_spec.md](design_spec.md) (v0.3, what to build) · [concept.md](concept.md) (why)
**Programme workspace**: `.agents/skills/principal-architect-workspace/`

> This plan sequences the work. Where it and the spec disagree on *what* to build, the spec wins; on *where* and *in what order*, this plan wins.

---

## 1. Architectural Stance

### 1.1 The heritage constraint is rejected — [A-1]

`esp32-app-foundation/modules/U8G2Display/` contains a working widget layer inherited from departures-board: `IGfxWidget`, `DrawingPrimitives`, eight widgets, `IDisplayBoard`, `CarouselEngine`, six system boards.

**It is an integration reference, not an architectural basis.**

What it legitimately teaches: how a display module is shaped inside this framework — `library.json`, native-build exclusion, `web/` diagnostic assets, carousel and board lifecycle integration points, where adapters attach. That knowledge is valuable and should be reused.

What it must *not* do is set the architecture. Its widget model is a flat list of imperatively-driven objects with `setCoords`/`setVisible` and per-widget setters — the departures-board paradigm. Building U8G2GL as a binding-and-codegen veneer over that model would encode a design we are explicitly trying to move past, and would trade the programme's whole purpose for a shorter Phase 1.

> **Correction from v1.0 of this plan.** The previous revision treated the existing runtime as the foundation to build on and reduced the programme to "codegen over what exists". That was sunk-cost reasoning: *the code exists* is not an argument that *the design is right*. This revision plans the optimal architecture and treats migration as a separate, explicit concern.

### 1.2 The target: parallel LVGL 9's core decomposition — [A-2]

LVGL's core is a well-factored answer to the same problem, arrived at over a decade. The architecture should mirror its decomposition, diverging only where monochrome genuinely demands it.

| LVGL 9 core | U8G2GL equivalent | Status |
|---|---|---|
| `lv_obj` — base object | `u8g2gl_obj` — vptr, int16 coords, flags, parent index (~16 B) | **Adopt, reduced** |
| `lv_obj_class` — `base_class`, ctor/dtor, `event_cb`, property table | plain C++ inheritance + virtuals | **Reject the mechanism** — it hand-rolls in C what C++ gives natively ([D-3]) |
| `lv_obj_property` — generic get/set by ID | build-time `<api>` manifests ([D-17]) | **Withdrawn** — descriptor without dispatch; no runtime table |
| `lv_observer` — subjects and observers | subject system (§8) | **Adopt** |
| `lv_group` — encoder/keypad focus | focus group (§12.2) | **Adopt, and rename**: the spec's `<focus_ring>` is LVGL's group |
| `lv_obj_style` | reduced monochrome style set (§10) | **Adopt, reduced** |
| `lv_obj_event` | event dispatch | **Adopt, reduced** |
| `lv_obj_tree` — runtime parent/child | see [A-3] | **Diverge** |
| `lv_obj_pos` — runtime positioning | resolved at build time ([D-7]) | **Diverge** |
| `lv_refr` — dirty regions, partial render | full-frame redraw ([D-4]), frame gate ([D-15]) | **Diverge** |
| `layouts/` — flex, grid | none ([D-7]) | **Omit** |
| `lv_display` + `flush_cb` | U8G2 instance behind an adapter port | **Adapt** |
| `lv_indev` | `ButtonModule` / `EncoderModule` adapter | **Adapt** |

The divergences are all already-decided spec positions, and all trace to the same root: monochrome full-frame redraw with build-time layout. That coherence is a good sign the spec and this architecture agree.

### 1.3 Object tree: build-time hierarchy, flat runtime — [A-3]

The one genuinely open architectural question, and it should be settled before code.

LVGL keeps a real runtime tree — parent pointer plus child array per object — because it needs runtime layout, dirty-region invalidation, and dynamic add/remove. U8G2GL needs none of those ([D-4], [D-7]), but hierarchy still has to *mean* something: hiding a container must hide its children, and a child must clip to its parent.

**Proposal: a flat array of objects, each holding a parent index; no child lists.**

- Render walks the flat array in document order — cache-friendly, no traversal.
- Effective visibility = own flag AND all ancestors' flags, computed by walking *up* (depth is 2–4 in practice, and the walk is a handful of comparisons).
- Effective clip = intersection of ancestor bounds, same walk.
- Cost: one `uint8_t`/`uint16_t` per object, versus a child vector per node.

This keeps LVGL's hierarchy *semantics* while spending almost nothing. [D-18] later made it load-bearing rather than merely available: a composite is a real container object, and `parent_index_` is what its children hang from. It is the kind of decision that is nearly free now and expensive after fifty widgets exist — hence [PD-3] below.

---

### 1.4 The generator↔runtime contract is now written — [A-4]

§7 of this plan flagged PR-03 ∥ PR-04 as blocked on an unwritten contract: the generator emits code against an API the runtime defines, and neither could be specified without the other. That contract is now [design_spec.md §13](design_spec.md), written at Chief Architect tier because it is an interface between work packages, not an implementation detail to be discovered inside one.

Its load-bearing decision is [D-17]: widget properties are declared as **build-time `<api>` manifests** that the generator reads, not runtime property tables. LVGL needs `lv_obj_property` at runtime because its editor loads XML on-device; U8G2GL has no runtime XML, so it needs the descriptor without the dispatch. The consequence is that built-in and custom widgets become the same mechanism — the generator's widget knowledge is data, so adding a widget needs no generator release, and the Tier-4 custom-widget story stops being second-class.

§13 also settles what was previously implicit: identifier mangling and collision handling, the realisation rule ([D-18]), composite-expansion semantics, [A-3]'s flat object array with parent indices, byte-level determinism (no timestamps, so an unchanged project regenerates to an empty diff), and the boundary of what is never generated.

---

## 2. Programme Decisions Pending — human call required

### ~~PD-1~~ · Licence — **RESOLVED: MIT**

Matches U8G2's permissive posture (BSD-2-Clause) and LVGL's own licence. MIT flows cleanly into an Apache-2.0 consumer — foundation already carries seven MIT dependencies including LVGL itself, listed in `THIRD-PARTY-NOTICES.md`. No change needed to `LICENSE` or spec §22, which already say MIT.

> **Unrelated defect, surfaced not fixed:** `esp32-app-foundation/library.json` declares `"license": "CC-BY-NC-SA-4.0"` against an Apache-2.0 LICENSE and 120 Apache SPDX headers. That metadata currently advertises the framework as non-commercial.

### ~~PD-2~~ · CLI home — **RESOLVED: this repository, with the runtime**

Settled by the LVGL precedent (§3). U8G2GL ships the framework — runtime library *and* CLI — as an MIT project foundation consumes as a dependency, exactly as it consumes `lvgl/lvgl`. What lands upstream in foundation is the Apache-2.0 *integration module*, `modules/U8G2GLDisplay/`.

This is a stronger answer than the original question anticipated: it also corrects the PR ledger, which had wrongly placed the object model and widget set inside foundation.

**The three-way split, mirroring LVGL exactly:**

| Artefact | Lives in | Consumed as |
|---|---|---|
| Runtime C++ library | U8G2GL repo (MIT) | PlatformIO/CMake dependency, or git submodule during development |
| CLI / editor tooling | U8G2GL repo (MIT) | npm (`npx u8g2gl`) for release; git submodule while pre-1.0 |
| XML source + **generated code** | The **application** repo — `uidesign/<board>/u8g2gl/` | A local PlatformIO library, exactly as `lvglpro/` produces `UIDesign` |

Generated code is never published from U8G2GL; it belongs to the app that owns the screens, as LVGL Pro's output belongs to the app. **Release channel (VER-1, 2026-11-03):** the runtime and the CLI are released separately, by `runtime-v*` and `cli-v*` tags on `esp32-app-foundation`'s channel model (`-dev.N` → `-beta.N` → stable; `.agents/rules/03-versioning.md`). The runtime is consumed by pinning its tag in PlatformIO, and the CLI is published to npm: betas under the `beta` dist-tag, so `npx u8g2gl` only ever gets a stable release. The procedure is `docs/RELEASING.md`. A git submodule remains possible for either, but is no longer the release channel.

**The npm package is built, not yet published.** `npm pack` in `cli/` produces a package that does everything a checkout does: its `prepack` (`cli/scripts/stage-package.mjs`) refuses a dirty tree or an unpinned Emscripten, builds the framework editor Wasm, the production designer and the CLI from scratch, and stages `designer/` and `framework/` (the sources a project's Wasm builds compile, U8G2's `u8g2_fonts.c` included), each stamped with the CLI version and commit. The CLI's lookups prefer a staged copy whose stamp is their own version, and fall back to the source tree as before. `scripts/check-package.mjs` is the gate, locally and as CI's `package` job: it installs the tarball where no source tree is visible, with no registry access, and runs `validate`, `generate` and `design` on the departures fixture, including an `editor-wasm` build and a test run (about 15 MB packed, 54 MB installed, 751 files at CLI 0.15.1). Publishing and tagging remain the owner's (rules/03); the runtime still reaches firmware through PlatformIO, never npm.

### ~~PD-3~~ · Core object model — **RESOLVED**

**Ratified: LVGL-parallel decomposition, virtual base class, flat runtime array with parent index.**

#### What was corrected during the decision

[A-2] originally listed `lv_obj_property` as "Adopt". [D-17] superseded that — properties are build-time `<api>` manifests, and no runtime property table exists. That row is withdrawn.

More significantly, the reasoning was sharpened: **LVGL's `lv_obj_class` — `base_class`, constructor chaining, virtual `event_cb` — exists because LVGL is C and must hand-roll inheritance and dispatch.** [D-3] chose C++, which provides both natively. The stance is therefore: **adopt LVGL's decomposition — which concerns exist and how they separate — and reject its mechanisms wherever C++ or the generator supplies them more cheaply.** Mirroring `lv_obj_class` in C++ would be reimplementing inheritance on top of inheritance.

#### Why a virtual base rather than a monomorphic one

A fully monomorphic model was considered: the generator already emits concrete calls (§13.12 emits `bar_title.render(d)`, not a call through a base pointer), so `render`/`tick` could be non-virtual and inlinable, at roughly 12 bytes per object.

It was rejected because **it still needs dispatch for focus** — routing a press to whichever object holds it — and would have supplied that as a generated per-screen function-pointer table. That is a hand-rolled vtable: worse than the language's, and the same error as mirroring `lv_obj_class`, merely inverted. Once dispatch is needed anywhere, the built-in mechanism is cleaner and no more expensive.

#### Measured cost

| | Per object (32-bit) | 15-widget screen |
|---|---|---|
| `lv_obj_t` at LVGL defaults | ~44 B + heap-allocated `spec_attr` | ~660 B + heap |
| **U8G2GL `u8g2gl_obj`** — vptr 4, `int16` coords 8, flags 1, parent index 1, embedded style ~20 | **~36 B** *(corrected)* | **~540 B, no heap** |
| Monomorphic alternative (rejected) | ~12 B | ~180 B |

> **Correction, post-PR-01.** The ~16 B figure above was mine and was optimistic: I costed vptr, coords, flags and parent index but **omitted the style member entirely**. Measured on delivered code, `u8g2gl_obj` is 64 B on a 64-bit host (~48 B on 32-bit), of which the embedded `u8g2gl_style` is 40 B. With the packing fixes in WO6 it lands at **~36 B on 32-bit**, which is the honest target. It still beats `lv_obj_t`'s ~44 B with no heap allocation, so the decision stands — but the margin is thinner than stated and the figure is corrected here rather than left as a target the code cannot meet.
>
> A style *index* into a generated table would take this to ~17 B, and is recorded as deferred (§WO6 finding E) with a trigger: revisit if a project exceeds 50 objects, or if §18 flags style as material.

The virtual base costs roughly **60 bytes of RAM per screen** over the monomorphic option, plus a few hundred bytes of flash for the vtables. It costs no ROM-ability: widgets carry mutable state (scroll offset, blink phase) and live in RAM regardless.

#### What the vptr does and does not buy

**Does:** polymorphic dispatch and generic traversal — framework-level `for each obj: tick()` rather than generated per-screen loops, uniform focus dispatch, and user code able to hold a `u8g2gl_obj*` meaningfully. This is also the part that is *structurally* hard to retrofit, which is the argument for paying now.

**Does not: dynamic object creation.** That additionally requires an allocator (a fixed pool, more likely than a heap, on these parts), a class registry to construct by type at runtime, a runtime property mechanism — [D-17] deliberately removed one — mutable object and parent arrays where §13.3 currently emits `static const`, and lifetime rules. The vptr is perhaps a tenth of that work.

All five are **additive later**. The model is therefore *ready for* dynamic creation, not *capable of* it, and the plan should not assume the capability exists until those pieces are built.

#### Object tree — flat array with parent index

| | Real tree (LVGL) | Flat array + parent index ✅ |
|---|---|---|
| Cost | Child vector per node: pointer, count, heap allocation | 1 byte per object |
| Render | Recursive pointer-chasing | Linear scan, cache-friendly; document order *is* draw order |
| "Iterate my children" | Cheap | Requires a scan |
| "Am I visible / what is my clip" | Walk up | Walk up — identical |
| Runtime restructuring | Supported | Not supported |

The deciding question is which direction traversal actually goes. Under [D-4] rendering follows document order and never needs "iterate my children"; it needs "am I visible" and "what is my clip", and **both walk upward**, over a depth of 2–4 in practice. The flat array serves the queries we make and declines to pay for those we do not.

---

### ~~PD-4~~ · Legacy migration — **RESOLVED: strangler-fig**

Build `modules/U8G2GLDisplay/` alongside the existing `modules/U8G2Display/`; migrate the six system boards one PR at a time; retire the legacy module once nothing depends on it. No flag day, and departures-board-v3 is never stranded on its pinned `framework.lock`.

Lower risk than when first posed, because [PD-2] moved the runtime out of foundation: what supersedes the legacy module is now a thin integration layer, not a whole framework.

#### Freeze policy — when the legacy module stops being maintained

Strangler-fig fails if both implementations stay live and drift. The transition is therefore dated to a landing, not left to judgement:

| Trigger | `modules/U8G2Display` status |
|---|---|
| Today, until the cut-over | **Active.** Normal maintenance |
| **The cut-over** (the held integration branch merges to foundation `main`) | **Frozen.** Correctness and security fixes only. No new features, no new boards, no new widgets. New work targets `modules/U8G2GLDisplay/` |
| PR-10 lands (remaining boards migrated) | **Deprecated.** Compiles, warns, scheduled for removal |
| departures-board-v3 advances `framework.lock` past PR-10 | **Removed** |

**Amended 2026-10-10 by the owner — [R10].** The trigger was "PR-05 lands". PR-05's foundation half is deliberately **held as a draft** rather than merged:

> *"We will continue to develop and merge in the u8g2gl repo as normal. I just don't want to destabilise the esp32-app-foundation until we are at a more mature stage."*

So the freeze now fires at the **cut-over**, not at PR-05, and `modules/U8G2Display` stays active on foundation `main` until then. Everywhere this plan says "PR-05 lands" as a dependency, read **"PR-05 verified on its branch"** — all four gate evidence sets exist there. The U8G2GL repository continues to merge normally.

The freeze is announced in the cut-over PR's description and enforced at review: a PR adding a feature to the legacy module is rejected and redirected. A bug fixed in both modules during the frozen window must reference the same issue in both commits, so divergence is visible in history rather than discovered later.

---

## 3. Repository Topology

**Settled by precedent — U8G2GL is a library foundation consumes, exactly as LVGL is.**

`modules/LVGLDisplay/library.json` declares `"lvgl/lvgl": "^9.5.0"` as an external dependency and `"UIDesign": "*"` for its generated UI. LVGL (MIT) already sits inside this Apache-2.0 project, listed in `THIRD-PARTY-NOTICES.md` alongside seven other MIT components. U8G2GL takes the same shape.

| Repository | Ships | Licence |
|---|---|---|
| **U8G2GL** (this repo) | **The framework** — runtime C++ library *and* host CLI, plus spec/concept/plan/workspace. Published for any U8G2 user, not only foundation users | MIT |
| **esp32-app-foundation** | **The integration module** — `modules/U8G2GLDisplay/`: adapter port, board/carousel lifecycle wiring, `uidesign/<board>/u8g2gl/`, web diagnostics. Declares `u8g2gl` as a dependency | Apache-2.0 |
| **departures-board-v3** | Downstream pathfinder. Pinned at `framework.lock` `f53cc1d7` | — |
| departures-board (v1) | Reference only — `layoutsim` Wasm harness, original widget designs | — |

The parallel is exact:

| LVGL | U8G2GL |
|---|---|
| `lvgl/lvgl` — MIT framework, external dependency | `u8g2gl` — MIT framework, external dependency |
| `modules/LVGLDisplay/` — Apache-2.0 integration | `modules/U8G2GLDisplay/` — Apache-2.0 integration |
| `uidesign/<board>/lvglpro/` → `UIDesign` lib | `uidesign/<board>/u8g2gl/` → generated UI lib |
| `lib_ignore = LVGLDisplay` per-board opt-out | same mechanism |

**Correction from v1.2.** The previous ledger placed PR-01 and PR-03 — the object model and widget set — inside foundation. That was wrong: it would have made the framework a foundation-internal feature rather than a library, contradicting [concept.md](concept.md)'s positioning and making it unusable by any U8G2 project that is not a foundation app. The runtime belongs in this repository with the CLI. What goes upstream is the *integration module*, which is what "pushing u8g2gl upstream" should mean.

Consequence for licensing: MIT is not merely acceptable here, it is the right choice — it matches U8G2's permissive posture (BSD-2-Clause), matches LVGL's own licence, and flows cleanly into an Apache-2.0 consumer. Foundation adds one row to `THIRD-PARTY-NOTICES.md`.

---

## 4. Dependency Graph

```
              ┌─────────────────────────────────┐
              │ PR-00  Spec: core object model  │   (U8G2GL)
              │        + ADR in foundation      │
              └────────────────┬────────────────┘
                               │  ratifies PD-3
              ┌────────────────┴────────────────┐
              ▼                                 ▼
  ┌─────────────────────────────┐  ┌──────────────────────────────┐
  │ PR-01  Core runtime:        │  │ PR-02  CLI + schema +        │
  │  obj, class, property table,│  │        display catalogue      │
  │  observer, frame gate       │  │        + validator            │
  └──────────────┬──────────────┘  └───────────────┬──────────────┘
                 │                                 │
                 ▼                                 │
  ┌─────────────────────────────┐                  │
  │ PR-03  Widget set on the    │                  │
  │        new object model     │                  │
  └──────────────┬──────────────┘                  │
                 ├─────────────────┬───────────────┘
                 ▼                 ▼
  ┌─────────────────────────┐  ┌──────────────────────────┐
  │ PR-06 Wasm preview +    │  │ PR-04  Generator XML→C++ │
  │       snapshot harness  │  └────────────┬─────────────┘
  └───────────┬─────────────┘               ▼
              │                 ┌──────────────────────────┐
              │                 │ PR-05  uidesign/ + build │
              │                 │        + first migration │
              │                 └────────────┬─────────────┘
              └──────────────┬───────────────┘
                             ▼
              ╔════════════════════════════════╗
              ║ PR-07  ★ GO / NO-GO GATE       ║
              ╚════════════════════════════════╝
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
  ┌────────────────────┐        ┌──────────────────────┐
  │ PR-08 Components,  │        │ PR-09 Focus group +  │
  │  custom widgets,   │        │  Button/Encoder indev│
  │  collections       │        └──────────────────────┘
  └────────────────────┘                    │
              └──────────────┬──────────────┘
                             ▼
              ┌──────────────────────────────┐
              │ PR-10  Retire U8G2Display    │
              ├──────────────────────────────┤
              │ PR-11  departures-board-v3   │
              └──────────────────────────────┘
```

---

## 5. Project Ledger

### Phase 0 — Architecture

| PR | Repo | Scope | Depends | Blocked by |
|---|---|---|---|---|
| **PR-00** | U8G2GL + foundation | Add the missing core-architecture section to the spec — object model, class system, property table, groups, [A-3] tree model. Land an ADR in `foundation/docs/developer/adr/`. Reconcile §20 phases and §22 licence | — | PD-1, PD-3 |

The spec as committed jumps from XML tags straight to widget behaviour and never defines an object model. That gap is invisible while the plan assumed legacy widgets and fatal now. **PR-00 is a genuine prerequisite, not documentation tidy-up.**

### Phase 1 — Prove the loop

| PR | Repo | Scope | Depends | Blocked by |
|---|---|---|---|---|
| **PR-01** ✅ | **U8G2GL** | **MERGED (#1).** Runtime core: `u8g2gl_obj`, class system with `base_class`, `<api>` manifests ([D-17]), subject/observer, style, frame gate + `ui_handler()` deadlines ([D-15]). Native unit tests, no ESP32 required | PR-00 | — |
| **PR-02** ✅ | **U8G2GL** | **MERGED (#2).** CLI: schema, validator with §15 diagnostics, display catalogue from U8G2 ([D-14]), `find` modes (§5.2), `--json` ([D-16]) | — | — |
| **PR-03** ✅ | **U8G2GL** | **MERGED (#3).** Widget set on the object model: label, scrolling label, xbm, glyph, primitives, progress bar, clock. Each ships its `<api>` manifest. Also settled `[U-1]` element identity (ui_spec §16.1) | PR-01 | — |
| **PR-3R** ✅ | **U8G2GL** | **MERGED (#4).** **★ INTERIM — remediation.** Realigns merged PR-01/02/03 to [D-18], [D-19], [D-20], [D-21] and schema 0.4. Dirty-flag defect, per-axis geometry setters, `long_mode` absorbing `u8g2gl_scrolling_label`, manifest `draw=`/`animated`, composite schema merge, capacity generation groundwork, 0.3→0.4 refusal path. See `.agents/skills/principal-architect-workspace/REMEDIATION-D18.md` | PR-03 | — |
| **PR-04** | **U8G2GL** | Generator XML → C++ per §13: property emission, composite expansion, build-time layout ([D-7], [D-20]), identifier mangling, realisation ([D-18]), generated capacities ([D-21]) | **PR-3R** | — |
| **PR-04b** ✅ | **U8G2GL** | **MERGED (#8).** Font and image pipeline: `<bdf>` through `bdfconv` in Wasm ([Q-2]), PNG→XBM `<convert>`. Split out of PR-04, which refuses both with a named error. On the critical path: departures-board-v3's screens use custom BDF fonts, so PR-05 can't migrate a real board without it | PR-04 | — |
| **PR-05** | foundation | `modules/U8G2GLDisplay/` integration module + `uidesign/<board>/u8g2gl/` per the `lvglpro` precedent; PlatformIO dependency on `u8g2gl`; pre-build hook; `THIRD-PARTY-NOTICES.md` row; first system board migrated | PR-04, PR-04b, **PR-4R3** | — |
| **PR-06** | **U8G2GL** | Wasm preview + snapshot harness, ported from `departures-board/tools/layoutsim` | PR-03 | — |
| **PR-07** | foundation | **★ GATE** — §6 | PR-05 **verified on its branch** ([R10]), PR-06 | — |

### Phase 2 — Composition

| PR | Repo | Scope | Depends |
|---|---|---|---|
| **PR-08** | both | **Re-scoped 2026-09-13:** custom elements via `extends` (§6.5), collection API (§9). Composites (§6.4) are no longer here — PR-3R made a composite a `WidgetManifest` with a `view`, and PR-04 expands them (§13.6). **Plus E-D's requirement, below:** a declared-capacity collection is fillable by name through the editor registry — ✅ **delivered by E-3a** (2026-11-17): `<data>` in the manifest and the registry's fill entry (design_spec §6.5, §9.4). **✅ Delivered 2026-11-24 (PR-08):** named element handles `ui_<screen>_<element>` in `ui.hpp`; generated collection storage, sized per instance from §6.5's row encoding and handed over through `u8g2gl_obj::attach_rows()` and the new runtime type `u8g2gl_rows`, which closes [Q-19]; §18 reporting each instance's storage exactly, and the designer's RAM line; §9.2's generated collection facade `ui_<screen>_<element>_<data>`, which E-3b's test run now fills through. Runtime 0.16.0, CLI 0.27.0, schema still 0.7. **Deferred:** a composite with a C++ class of its own (`<view>` and `extends` together) stays refused, its message naming a later PR (ruling 6) | PR-07 |
| **PR-09** | U8G2GL | **Moved to U8G2GL and ✅ delivered 2026-11-26** (owner's approval: Q5a, Q6a, Q7; Q1a as clarified, Q2a–Q4a). Runtime: `u8g2gl_event_t`'s eight events and `ui_dispatch()`; the focus ring with `U8G2GL_FLAG_FOCUSED`, skipping hidden and disabled members, with `wrap`; `press`, `long_press` and input-only `value_changed`, a press toggling a focused switch and writing its bound subject; `<screen_load_event>` and `<screen_back_event>` on a fixed-depth stack (`U8G2GL_SCREEN_STACK_DEPTH`, 4); `<event_cb>` as `void cb(u8g2gl_obj&, u8g2gl_trigger_t)`; the §10 precedence fix and `focus_style` at run time; a button inverting when focused or styled `invert`. Generator: each screen's ring and event table, `ui_dispatch()` and the callbacks in `ui.hpp`, Pass 8's four refusals dropped, Pass 11's checks, §18's table lines. Editor: scene version 6, the bridge running the same dispatch, the designer authoring rings and events and previewing them on the canvas. Runtime 0.17.0, CLI 0.28.0, schema still 0.7. **For the cut-over (R10):** foundation's `ButtonModule` and `EncoderModule` call `ui_dispatch()` — a small item on the held stack, not part of this PR. **After PR-09:** the flow view (`[UD-7]`, F7) | PR-07 |
| **PR-08b** | U8G2GL | `<row>`/`<col>` stacking sugar (§7.2), *if real usage has shown the need* | PR-08 |

**A requirement for PR-08's bridge, crossing tracks.**

> **From E-D ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §9).** A declared-capacity collection (§9.2) must be **fillable by
> name** through the editor registry: a generated thunk, as `[UD-4]` already generates for
> construction and properties, that accepts rows for a named object. Without it, the designer
> cannot show sample data in any collection widget. LOOP-BUDGET F7 measured both of the
> departures board's service lists as blank. It is cheap to design in and expensive to add after
> PR-08's API is fixed.

✅ **Delivered by E-3a (2026-11-17).** A widget declares its rows with `<data>` (schema 0.7), the
editor registry generates a fill entry per `<data>` that calls the widget's own `begin()`, access
method and `commit()`, and the bridge's `applyCollectionData()` takes rows by element and data
name, checked against the declared fields and capacity (design_spec §6.5, §9.4, §13.7). The
departures board's service lists and train formation are filled this way in the Wasm parity
test. PR-08 then delivered the generated firmware API beside it (2026-11-24): the facade calls
the same widget methods with the same argument types, so the two routes cannot diverge.

### Editor track — design_spec §20 Phase 3

**Added 2026-09-13 by the Chief Architect.** Until today this ledger had no PR for
the editor, even though [design_spec.md §20](design_spec.md) Phase 3 calls it
"the programme's destination (§1.2), not an optional extra" and [ui_spec.md](ui_spec.md)
specifies it in full. PR-02's validator and PR-04's resolver were listed as inputs
to the editor, but nothing delivered the editor itself — so it would have been
deferred by omission, which the owner explicitly rejected.

**CA-1 resolved by the owner, 2026-10-05.** The track runs **after PR-07's
gate**: the XML-to-firmware path is verified first, and designer effort is not
spent on a foundation that has not passed. The designer is **browser-hosted with
no server component** — which is `[UD-2]`'s static mode, already specified — and
the served `npx u8g2gl design` fallback is **deferred** rather than dropped, on
§1.5's rule that omission is the default until someone asks for Safari.

*Superseded in sequencing, 2026-10-26.* The owner reversed it during E-D: **served mode is built
first, and static mode is deferred** (ui_spec `[UD-2]`, second amendment). The track still runs
after the gate.

**E-1 is decomposed into E-1a to E-1e** by E-D (PR #17), approved by the owner on 2026-10-26:
[EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) is the interaction design and
[E1-DECOMPOSITION.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/E1-DECOMPOSITION.md) gives each PR's boundary and acceptance criteria.
Two streams run in parallel. **The critical path is E-1a → E-1b → E-2**: the CST, then the parser
on it, then the canvas that edits through it. E-1c → E-1d → E-1e (the server, the project Wasm,
the shell) joins it at E-2.

| PR | Repo | Scope | Depends |
|---|---|---|---|
| **E-D** | U8G2GL | **Editor design.** Interaction and UX design against the settled architecture; decompose E-1 into real PRs with boundaries and acceptance criteria. Produces a design document, no code. ✅ **Done, #17** | **PR-07 (GO)** |
| **E-1a** | U8G2GL | CST with lossless round-trip and minimal-edit functions (`[UD-3]`), in `cli/src/core/cst/` | E-D |
| **E-1b** | U8G2GL | The parser on the CST; attribute ranges in every diagnostic, closing [Q-17]. Output byte-identical | E-1a |
| **E-1c** | U8G2GL | `u8g2gl design`: loopback server with a token, `ProjectFileSystem` (served and in-memory), watcher | E-D |
| **E-1d** | U8G2GL | Project editor Wasm: managed pinned Emscripten, a project-driven bridge (fixes LOOP-BUDGET F6), placeholders, build hash, Wasm CI | E-1c |
| **E-1e** | U8G2GL | The shell: Vite, React, Dockview, Monaco; live diagnostics; save and conflict handling; read-only canvas | E-1c, E-1d |
| **E-2** | U8G2GL | Canvas with direct manipulation; property panel and palette driven by `<api>` manifests ([D-17]). Needs PR-06's Wasm runtime ([UD-4]) ✅ **Done**, as E-2a to E-2d (#36 to #39) | E-1b, E-1e |
| **E-2T** | U8G2GL | Test run: firmware-target harness in Wasm, parity verdict against the live frame ✅ **Done**: Run (⌘↵) in the canvas toolbar, the parity corpus over every fixture project in CI | E-2 |
| **E-3** | U8G2GL | Sample data for binding preview and collections; screen navigation design. **E-3a ✅** (the data shape: `<data>`, static `<element>` children, the editor fill path); **E-3b ✅** (#66): sample sets in the designer and the per-set test run | E-2 · [U-6] closed by S1 |
| **E-4** | U8G2GL | **Designing and editing widgets** (ui_spec §7.2, the element context). A widget's manifest is edited on the canvas in a frame — each usage, or a free frame — drawn as a synthetic screen through the unchanged pipeline (`core/preview/`); *from prop* on every field; the `<api>` editor with rename across the project; New widget… in the Explorer. Frames are view state (Q1c); widgets with C++ edit only defaults and help (Q2a). CLI 0.29.0; runtime and schema unchanged. **E-4b delivered (2026-12-01):** saved frames in `samples/widget-previews.json` and the gallery (Q1b), collection rows in every frame (a usage's from the active sample set, with its static children), Run for a widget's frame or every gallery tile through the firmware harness, and overflow at the frame cap reported. CLI 0.30.0; runtime and schema unchanged. Extract to widget is later | E-3 |

**What runs where.** The per-edit loop runs in the browser: [D-10] made the CLI isomorphic, so
parse, validate, realise and check run client-side, and the editor Wasm renders the frame. E-D
measured it at 1.1 ms median and 1.9 ms worst on the departures screen in Chromium with Monaco
([LOOP-BUDGET.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/LOOP-BUDGET.md)). *Building firmware* stays PlatformIO in the user's own
toolchain.

*Corrected 2026-10-26 (E-D).* This paragraph said `[UD-4]`'s pre-built editor target "renders
arbitrary XML without a compiler". It does not: the prebuilt Wasm links the test fixture's
registry, fonts and images (LOOP-BUDGET F1), and a project's custom widgets are C++ that must be
compiled into it (G-PROBE-2). So `u8g2gl design` rebuilds a **per-project** editor Wasm when a
widget's C++ changes (2.7 s, about 1.1 s with an `-O1` link), outside the per-edit loop. The loop
is **edit → preview in-browser → generate → build locally**, with a widget rebuild only when
widget C++ changes.

**No serializer or CST module exists today** (verified on `main`, 2026-10-05, and again by E-D
on 2026-10-22). That is E-1a's job and it is correctly post-gate: `[UD-3]` makes round-trip
fidelity a parser contract rather than a schema property (ui_spec §15), so
nothing about it constrains a decision that would be expensive to reverse later.

*Naming: §20's "Phase 3" is this editor track. The Phase 3 heading below is this
ledger's consolidation phase. The labels are left as they are rather than
renumbered across three documents.*

### Phase 3 — Consolidation and stretch

| PR | Repo | Scope | Depends |
|---|---|---|---|
| **PR-10** | foundation | Migrate remaining system boards; retire `modules/U8G2Display` (PD-4 end state) | PR-08, PR-09 |
| **PR-11** | departures-board-v3 | Advance `framework.lock`; retarget the application board set | PR-10 |

---

## 6. The Gate — PR-07

**Target:** one existing system board, re-authored in XML on the new architecture. `DiagnosticsBoard` is the recommended candidate — real content, exercises labels and value binding, no downstream dependency — subject to the Tier-2 PA confirming on inspection.

**Pass requires all four:**

1. Renders **pixel-identically** to the legacy board, by automated diff — not by eye.
2. **The layout is wholly declarative, and the framework does not inflate authored code.** No positioning, typography or truncation decision remains in C++. Total authored code is compared against the legacy board with the growth **attributed by concern** — growth from the framework itself must be immaterial; growth from choices made independently of it is named and excluded rather than assumed.
3. Measured flash and RAM comfortable on `esp32dev` alongside WiFi and TLS ([D-1], §18, Q-4).
4. **The edit–regenerate–rebuild loop is not slower for any reason the framework controls.** The generator's own cost and the compile time are measured separately from the build system's. Growth attributable to U8G2GL must be immaterial; growth from the build tool's dependency resolution is named, quantified and attributed, not absorbed. The *designer's* loop — edit to pixels — is tested at **E-2**, under 16 ms, not here.

**Criterion 2 was rewritten on 2026-10-16, after it was measured and failed. The original wording and the reason for the change are recorded here rather than replaced, because a gate that quietly redefines a criterion it has failed is not a gate.**

It read: *"The XML is materially shorter and clearer than the C++ it replaces."* Measured in `pr-05-integration/C2-ANALYSIS.md`, which was commissioned to be able to fail and did: the XML replaced **24 legacy layout code lines and cost 18** — −25% on that concern, −7% on lines a reader actually reads, and **+46%** at PR-05's own commit. No framing of the two files produced a material shortening.

**It was the wrong question.** Brevity was never the point. U8G2GL exists to make displays designable — editable visually, then generated — on a runtime that costs nothing (§1.2, [concept.md §2.1](concept.md)). Against that purpose, authored code coming out **roughly level** is not a consolation but a result: a declarative layer a machine can read and write, costing the same lines as hand-written C++, is an abstraction that is free. C3's +568 B of flash says the same thing from the other side.

The failure was also predicted. **CA-2** (2026-10-05) recorded that every gate criterion was firmware-side and that criteria 2 and 4 would be judged against *hand-written* XML, which is the architecture's weakest case. The owner weighed that and chose to prove the foundation first. This is that choice's consequence arriving, not a defect in the work.

**What the new wording does and does not claim.** Both halves are measured today: the layout concern left C++ entirely (zero layout code lines remain in the migrated board), and authored code is 99 against legacy's 105 once WO2's testability refactor is attributed out. **Designability is deliberately not in the criterion** — there is no editor yet, so a criterion asserting it could not fail, and an unfalsifiable gate is worse than none. It is tested at **E-2**, as "under 16 ms from edit to pixels" (CA-1).

**The new first half is stricter than the old.** "Materially shorter" could be satisfied by a partial migration that left some coordinates in C++ and trimmed the rest; "wholly declarative" cannot — one surviving `y = 16` fails it. The second half demands the attribution be *shown*, because the raw totals do grow and only attribution makes them level; `C2-ANALYSIS.md` flags its own counterfactual as approximate, and that caveat travels with the number.

**Criterion 4 was rewritten on 2026-10-22, bringing §6 into line with a ruling already made on 2026-10-13. The original wording is kept here for the same reason criterion 2's is.**

It read: *"Edit → regenerate → rebuild faster in practice than editing C++ was."* On that text the criterion is **not met**.

**Two measurements bear on this, from different bases, and they must not be combined.** PR-07's Principal Architect found them conflated in an earlier draft of this note:

| Figure | Source | Basis | Runtime |
|---|---|---|---|
| **+6.2 s** per round (S0) | `device-measurements/EVIDENCE.md` §"Criterion 4" | wall clock, interleaved | 0.8.0 |
| **+4.99 s**, with a breakdown — generator 0.05 s, compilation faster | foundation `pr-u8g2gl-05/evidence/EVIDENCE.md` | **MCP task time** | 0.7.0 |

`device-measurements/EVIDENCE.md` states the caveat itself: *"Not comparable with the recorded +4.99 s in absolute terms. That figure was MCP task time."* The regression **reproduces** in both; its magnitude does not transfer between them. Cite each to its own source.

**What both agree on** is that the regression is structural to PlatformIO's default library finder: `lib_ldf_mode = chain` is worse, and `off` with an explicit `lib_deps` beats legacy but costs about 45 hand-kept lines and moves the image by ~430 B. Not adopted.

**On provenance.** The owner reframed this criterion's *substance* on 2026-10-13 — record the firmware loop's cost as the build tool's, move the design loop to **E-2** as "under 16 ms from edit to pixels" — and that ruling reached `PROGRAM.md` and `CONTEXT_BRIDGE.md` but, through a Chief Architect omission, never reached this section. **The wording above is not the owner's words from that ruling**; it was drafted by the Chief Architect, put to the owner verbatim, and approved by them on 2026-10-22:

> ok - land the replacement, then give me a short message to pass back to the pa.

That reply is quoted because every other ruling in this programme is recorded word for word, and a criterion that binds a stop-or-go decision should not be the exception. PR-07's Principal Architect noticed it was. Both dates matter: the decision is eight days older than the sentence that expresses it.

**What the new wording does not do is decide the verdict.** PR-07 measures criterion 4; this section does not pre-judge it, and an earlier draft of this note wrongly asserted that the migrated board satisfies it.

**The open question this wording leaves, which the gate must answer.** The three extra libraries PlatformIO scans are `u8g2gl`, `U8G2GLDisplay` and `U8G2GLUI` — **U8G2GL's own integration packaging.** So whether the framework "controls" that cost is exactly what decides this criterion, and the word is not defined here on purpose: it is the judgement, and resolving it in the spec to suit a pass would be the third amendment to this gate doing the gate's work for it. PR-07 must state the case both ways and the owner decides. It is the strongest argument against a pass, and the dossier is required to name it as such.

**The designer's loop is deliberately not tested here.** There is no editor, so a criterion asserting it could not fail, and an unfalsifiable gate is worse than none. That is E-2's job (CA-1).

## The verdict — GO, 2026-10-22

The owner, in full:

> Go

Given on PR-07's dossier (`pr-07-gate/GATE-DOSSIER.md`, PR #16) and its recommendation. **Criterion 1 met outright; criteria 2, 3 and 4 met-with-qualification; none not met.**

### Three conditions on post-gate work

1. The cut-over either removes the ~+5 s edit-loop cost or records the owner's acceptance of it.
2. **[Q-19] is resolved before any collection widget ships in foundation.** A collection widget costs 2,304 bytes per instance whatever `max_rows` declares, and §18 cannot see it. The departures probe used two. This is the condition to hold firmly: the others are measurement hygiene, this one is a silent cost inside the subsystem whose job is honest reporting (§1.3).
3. PR-10 reports criterion 2 **per board, with a stop tripwire on the second board** — which is where G-BOARDS' dropped measurement returns, and where a false "neutral" would be caught.

### What this GO rests on, and what it does not

**The decisive evidence was not a criterion.** The owner's reasoning: *"the side-project where the probe built the widgets and proved out a departures board is good enough… we could split hairs all the way, but we have something that works now."* G-PROBE-2 showed a real National Rail departures screen as 15 lines of XML plus two C++ widgets, with [Q-8] and [Q-15] left deferred.

That evidence carries weight **because it was not designed to pass.** It was commissioned able to fail, and the first probe did fail. A criterion that was reworded and then passed is weaker evidence than that, even where the rewording was right — and two of these four were reworded, which `GATE-DOSSIER.md` and `RECOMMENDATION.md` both state as the counter-case rather than hiding.

**What works is the firmware half.** There is no editor, no serializer, and E-2's "under 16 ms from edit to pixels" is a target, not a measurement. **So this GO means "the foundation holds; now build the thing it was for" — not "it is built."** Recorded explicitly because in six months "PR-07 passed" will be read more broadly than it should be, and **CA-2** predicted this gap on 2026-10-05: every criterion here is firmware-side, so a GO says nothing about the programme's stated purpose. The owner took that trade knowingly then and has now acted on it.

**The limitations it was given despite**, all stated beside the verdict rather than under it: criterion 2's non-inflation rests on **one board** (G-BOARDS dropped deliberately) and an uncompiled estimate; the migrated screen is **four static labels**, no animation and no conditional visibility; criterion 3 is **link-time only**, with no run-time heap measured alongside WiFi and TLS; and criterion 4 is met **only if "controls" excludes U8G2GL's own packaging**, which §6 leaves to the owner and the dossier argues both ways.

**Two rewordings were defensible. A third would not be.** That is the Principal Architect's position and the Chief Architect's.

---

**On failure, stop.** PR-01 through PR-06 leave the foundation with a clean object model, a subject system, a display catalogue, a Wasm preview and a pixel-regression harness — all additive, none dependent on the XML layer, and `modules/U8G2Display` still running untouched under PD-4's strangler-fig. That is what makes stopping cheap, and a gate nobody can afford to honour is not a gate.

**CA-2 resolved by the owner, 2026-10-05 — the four criteria stand and the gate stays firmware-side.** Equivalency is verified before any designer effort is spent. The Chief Architect's recommendation had been to add a fifth, editor-facing criterion; it is **declined**, and the reasoning is recorded here rather than dropped, because it names the one thing a GO will not tell us:

- A pass certifies the half U8G2GL shares with prior art — UiUiUi already does build-time monochrome layout ([concept.md §4.2](concept.md)). The differentiator, a visual designer over the same XML, goes unmeasured until after the stop-or-go.
- Criteria 2 and 4 are judged against **hand-written** XML, which is the weakest case the architecture has. With a designer, criterion 4 is not close; without one it is a genuine contest.

Against that: adding editor work before the gate is precisely what makes stopping expensive, and cheap stopping is the gate's entire value. The owner has weighed the two and chosen to prove the foundation first. **Reviewers at the gate should judge criteria 2 and 4 on their merits as written, and not discount them for the absence of a designer** — that trade was made deliberately and with the cost known.

---

## 7. Concurrency & Conflict Advisory

| Pair | Overlap | Guidance |
|---|---|---|
| PR-01 ∥ PR-02 | None — different repos | **Safe. Recommended** — the critical path |
| PR-3R → PR-04 | PR-04 consumes the schema model and manifests directly, so it must not start until PR-3R lands — otherwise the generator is written twice |
| PR-03 ∥ PR-04 | Contract dependency: PR-04 generates against PR-03's widget manifests | **Resolved.** The contract is now written — [design_spec.md §13](design_spec.md), normative, with [D-17] fixing the manifest mechanism. Both sides build against §13 rather than against each other, so they may proceed in parallel |
| PR-04 ∥ PR-06 | Both consume PR-03; different repos | Safe, same caveat |
| PR-08 ∥ PR-09 | Both touch `modules/U8G2GL` | **Conflict likely.** Serialise or split by directory |
| Any ∥ PR-10 | PR-10 deletes the legacy module | Strictly last |

---

## 8. Risk Register

| ID | Risk | Severity | Mitigation |
|---|---|---|---|
| R-1 | Two display modules coexisting confuses contributors and doubles maintenance | **High** | PD-4 strangler-fig with PR-10 as an explicit, scheduled retirement — not "someday" |
| R-2 | Rebuilding widgets loses hard-won behaviour from the legacy set (scroll timing, clock alignment, stipple fill) | **High** | PR-03 ports *behaviour* deliberately; PR-06's pixel snapshots make regressions visible |
| R-3 | Generated code harder to debug than the C++ it replaces | High | PR-07 criterion 2; stop is real |
| R-4 | Object model wrong in a way only discovered at PR-08 | Medium | PR-00 ratifies it against LVGL's proven decomposition before code |
| R-5 | Cross-repo drift between CLI and runtime | Medium | Generator version in generated files (§13.2); runtime rejects major mismatch (§16) |
| R-6 | `bdfconv` packaging (Q-2) blocks fonts | Medium | Wasm route proven by `layoutsim`; `<builtin>` needs no pipeline (§22.1) |
| R-7 | Downstream v3 stranded on the pinned lock | Medium | v3 only moves at PR-11; legacy module survives until PR-10 |
| R-8 | Schema frozen in PR-02 without editor needs, forcing a breaking 0.4 | **High** | Editor design ([ui_spec.md](ui_spec.md) §11) must land before PR-02 freezes the schema — round-trip fidelity and presentation metadata are editor-first requirements (§1.2) |

---

## 9. Immediate Next Actions

1. **Settle PD-1 (licence), PD-2 (CLI home), PD-3 (ratify the object model), PD-4 (migration strategy).** PD-3 is the substantive one — [A-2] and [A-3] in §1.
2. On PD-1 + PD-3, spawn the Tier-2 Principal Architect for **PR-00**.
3. PR-02 is independent of the architecture question and can start as soon as PD-1 and PD-2 land — worth running in parallel with PR-00 to keep the critical path short.

Programme state: `.agents/skills/principal-architect-workspace/PROGRAM.md` · PR graph: `PROGRAM-PLAN.md`
