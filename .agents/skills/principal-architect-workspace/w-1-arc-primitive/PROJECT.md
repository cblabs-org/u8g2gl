# W-1: `<u8g2gl_arc>` — the arc as a drawing primitive

**Status: COMPLETE 2026-12-24** (approved 2026-12-17). Merged as cblabs-org/u8g2gl#135.
**Base:** `main` @ `10d604bd` (S-1 merged): runtime 0.26.0, CLI 0.45.0, schema 0.7.
**Worktree:** `../U8G2GL-w1`, branch `u8g2gl-w1/wo1-draw-arc`.

## Why

U8G2 has had `drawArc()` since 2.35 (`u8g2_arc.c`, pinned 2.36.18), and U8G2GL exposes every
other U8G2 geometry call except it and `drawPolygon`. An arc is the one shape a dial, gauge
or ring can't be built from today: `segments` gives quarter circles only. W-2's widgets are
built on it.

## Owner decisions (chat, 2026-12-17)

1. "I think we should consider adding the drawArc as a primitive element TBH. We could then
   create guage, dials and arc widgets."
2. Angles follow LVGL / SVG / canvas: "We should stay consistent with LVGL, SVG and others.
   It's more like a standard." Degrees, 0 at 3 o'clock, increasing clockwise. No `rotation`.
3. Polygon is out: "Let's stick with the arc only for now."
4. Schema version: **no bump** — additive within the unreleased 0.7 (owner, 2026-12-17).

Approval: "Approved, proceed" (2026-12-17), recorded in the status log.

## The element

```xml
<u8g2gl_arc name="ring" x="32" y="32" radius="20"
            start_angle="135" end_angle="45" arc_width="3" />
```

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `x`, `y` | int | — | Centre |
| `radius` | int, required | — | Outer radius in pixels |
| `start_angle` | int | `0` | Degrees, 0 = 3 o'clock, clockwise |
| `end_angle` | int | `360` | Degrees; the arc runs clockwise from start to end |
| `arc_width` | int | `1` | Thickness, drawn inwards from `radius` |
| `bind_x`, `bind_y`, `bind_start_angle`, `bind_end_angle` | bind | — | `bind_end_angle` is what a value-driven arc needs |

Manifest metadata: `label="Arc"`, `category="Drawing"`, a one-line `description`, and an
`icon` from the vendored Lucide set (the PA picks it from what is vendored, as S-2 did).
Names match LVGL's draw-level arc (`lv_draw_arc_dsc_t.start_angle`/`end_angle`) and its
`arc_width` style.

## Work orders

| WO | Topic |
|---|---|
| WO1 | Runtime: `u8g2gl_draw_arc()`, the manifest, the U8G2 source lists, the stub, C++ tests |
| WO2 | CLI: drawn extent for a sweep, validation, fixture and goldens |
| WO3 | Designer: canvas outline, resize about the centre, angle handles, a scenario step |
| WO4 | Versions, ChangeLog, docs, readability review, PA verification |

## PA rulings

1. **Conversion to U8G2 (WO1).** U8G2's `drawArc` takes 0–255 per turn, 0 at 3 o'clock,
   **anticlockwise**. Our clockwise sweep `start → end` is U8G2's anticlockwise sweep from
   `u(end)` to `u(start)`, where `u(d) = (256 − round(d × 256 / 360)) mod 256`. Integer
   arithmetic only.
2. **Empty and full (WO1). The load-bearing rule.** U8G2 draws a **full circle** when its two
   angles are equal. So:
   - `start_angle == end_angle` (after normalising mod 360) draws **nothing**, as LVGL's
     `lv_draw_arc` does. A value-driven arc at 0% must be blank, not a ring.
   - A sweep of 360° or more draws the full circle.
   - **A non-zero sweep too small for U8G2's 1.4° step** converts to equal U8G2 angles and
     would draw a full circle. It draws nothing. A test pins this.
3. **Thickness (WO1).** `arc_width` draws concentric arcs at `radius`, `radius − 1`, …,
   clamped to `radius`. U8G2's arc uses the Andres algorithm, whose concentric circles tile
   without gaps, so a thick arc should have no holes. **Measured, not assumed**: a real-U8G2
   pixel test sweeps widths 1–6 at several radii and asserts there are no holes. If the ends
   come out ragged, the PA reports before anything else is built.
4. **Coordinates (WO1).** Through `u8g2gl_coord.h` like the circle: the centre wraps
   explicitly, so an arc partly off-panel draws its visible part. Radius < 1 or width < 1 is
   a no-op, never a crash.
5. **U8G2 sources (WO1).** `u8g2_arc.c` is added to `WASM_U8G2_C_SOURCES`
   (`wasm/CMakeLists.txt`, which the designer's project Wasm also reads through
   `framework-sources.ts`), `U8G2GL_U8G2_BOUND_SOURCES` and `PARITY_U8G2_C_SOURCES`
   (`test/CMakeLists.txt`). The stub logs `drawArc`.
6. **Drawn extent (WO2).** §7 bounds-checks an element by what it actually draws. The
   extent of a literal sweep is the box of the pixels U8G2 plots. It is computed by an
   integer port of `u8g2_draw_arc` in `drawn-extent.ts`, so it is exact, not a
   floating-point estimate. A real-U8G2 sweep test (the `RealU8g2RoundedBoxBound`
   precedent) holds the port to the C code across angles and radii, so a U8G2 bump that
   moves a pixel fails the build. Like `segments`, the angles are a **drawing contract**
   named by attribute (`start_angle`/`end_angle`), never by tag ([D-17]).
   - A bound angle is unknown at build time, so the extent is the whole circle.
7. **Validation (WO2).**
   - A literal angle outside 0–360 is a diagnostic. A bound value is normalised at run
     time, as LVGL's `lv_arc_set_rotation` does.
   - `arc_width` must be at least 1 and at most `radius`.
   - Radius follows the circle's existing rules.
8. **Designer (WO3).** The palette and property panel come from the manifest. Code is needed for:
   - **The outline** is the drawn extent from ruling 6.
   - **Resize** treats the arc as a centre and a radius, like the circle
     (`shape-resize-rules.ts`). How an edge reached only by part of the radius rescales is
     a WO3 design point; it must keep the promise that the opposite edge stays put, and has
     its own unit tests.
   - **Angle handles**: one at each end of the arc. They are offered to any element whose
     manifest declares `start_angle`/`end_angle` with a centre and radius, never by tag
     ([D-17]). Dragging moves that end around the
     circle and writes `start_angle`/`end_angle` in whole degrees, as one undo stop. A
     bound angle refuses its handle, with the reason, as a bound `x` does.
   - **A scenario step** (S-1 harness) draws an arc and drags both handles through the UI
     alone ("UI complete for discovery").

9. **A full ring is U8G2's arc ring, not its circle (WO1, WO2). Added 2026-12-23.** The
   first draft expected 0 → 360 to set `drawCircle`'s pixels. It cannot: `drawArc` traces a
   different circle algorithm from `drawCircle`, and the two agree only at a few radii
   (2, 3, 5, 7, 10, 12, 15, 20 in 1–31). The worker measured this and stopped, rightly.
   A full sweep stays `drawArc(…, 0, 0)`, as ruling 2 says: one algorithm for every sweep,
   so 0 → 360 and 0 → 359 agree and a thick full ring keeps the no-holes result ruling 3
   relies on. Routing full sweeps to `drawCircle` was rejected for exactly that reason. The
   test asserts the complete `drawArc` ring. WO2's extent follows `u8g2_draw_arc`, not the
   circle; at width 1 a full sweep's box is still ±r.

## Boundary

- `src/draw/u8g2gl_draw.h`, `src/draw/u8g2gl_draw.cpp`
- `src/draw/u8g2gl_arc.xml`
- `wasm/CMakeLists.txt`, `test/CMakeLists.txt`, `test/stubs/U8g2lib.h`, `test/test_draw.cpp`, a
  new real-U8G2 arc test
- `cli/src/core/resolver/`, `cli/src/core/validator/`, `cli/src/data/manifests.json`, CLI fixtures and goldens
- `designer/src/editing/`, the canvas outline code, designer unit, e2e and scenario tests
- Version files, `ChangeLog`, design_spec §6.2, §7.2 and Appendix A, ui_spec's status column

## Acceptance

- Real U8G2 renders 0°, 90°, 180° and 270° where the convention says: 90° is straight down.
- An empty sweep, a sub-step sweep and a 0 → 360 sweep draw nothing, nothing and a full ring.
- A thick arc has no holes (ruling 3).
- The CLI extent equals the real-U8G2 pixel box across the sweep test.
- A quarter arc in a panel corner validates; the same arc moved 1 px out does not.
- The suites run one at a time and are reported with counts: ctest, Wasm, CLI, designer
  unit, e2e, scenarios, `check-package`.
- No golden moves except version stamps and the new fixture.
- The xtensa cross-compile passes.

## Versions (rule 03)

Runtime minor, for the new public API. CLI minor. Goldens move in their stamp lines, and
the PA checks that by diff. A `ChangeLog` entry names U8G2 2.36.18. Schema: unchanged (owner).

## Status log

| Date | Entry |
|---|---|
| 2026-12-17 | Drafted from the owner's chat decisions. Awaiting approval. |
| 2026-12-17 | Owner, verbatim: "Approved, proceed" — answering the PA's question "Do you approve the W-1, W-2 and W-3 work-order breakdowns as drafted, with no schema bump and `bind_line` on the log?". This covers the decomposition, the `W-` ids, no schema bump (0.7 unreleased: no `runtime-v*`/`cli-v*` tag on `origin`) and `bind_line`. |
| 2026-12-17 | S-1 merged (#106, #107; `main` @ `10d604bd`). Owner, verbatim: "Wait for S-1", then "proceed". No `runtime-v*`/`cli-v*` tag on `origin`, so schema 0.7 is still unreleased and no bump stands. PA created worktree `../U8G2GL-w1` from `10d604bd` with `extern/u8g2` at 2.36.18; these records are its first commit. Worker spawned on WO1–WO4. |
| 2026-12-23 | PA moved this plan's paths to the [D-23] layout after L-1b (cblabs-org/u8g2gl#120) merged, as L-1's Q3 ruling directs, and rebased its branch onto `main` @ `6b818075` (after #122 and #123). No design change. |
| 2026-12-23 | Worker stopped in WO1: the order's "0 → 360 sets the same pixels as `drawCircle`" is false in U8G2 2.36.18. PA ruling 9: keep `drawArc` for full sweeps and test against its own ring. A correction to an acceptance test; behaviour as rulings 2–3 already specify. No design change. |
| 2026-12-23 | Worker stopped in WO3: the designer's browser tests need Playwright 1.64.0's browsers, which were not installed. Owner, verbatim: "proceed", answering "Shall I download the four Playwright browser builds from cdn.playwright.dev into ~/Library/Caches/ms-playwright, then resume both workers?" PA installed them (about 1.2 GB on disk). |
| 2026-12-24 | Worker finished WO1–WO4 (completion report: WORKORDERS.md). PA reran C++, CLI, lint, type check and the header check, and generated the arc fixture through the built CLI: all as reported. |
| 2026-12-24 | Owner, verbatim: "Yes, proceed", answering "Shall I fix the positive control, then push the W-1 and W-3 branches and open those three PRs against main in that order?" |
| 2026-12-24 | PA merged `main` into the branch twice (A-1 WO2/WO3, then D-1 WO5c). Conflicts were version lines only, and 0.29.0 and 0.47.0 stayed the next MINOR; refreshes after each left an empty diff. PA added the arc's reference page: `gen-reference` requires one validated example per built-in, and the worker had not run that check. PA then reran every suite, designer and ESP32 included, all passing. |
| 2026-12-24 | Merged as cblabs-org/u8g2gl#135 (merge commit `11a4336f`), after #133. Runtime 0.29.0, CLI 0.47.0. **W-1 complete.** |
