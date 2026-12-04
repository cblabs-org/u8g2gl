# DB1-GAPS: the U8G2GL fixes that DB-1 asked for

**Status: APPROVED by the owner 2026-12-04 ("Approve as recommended"): Q1a, Q3a and Q4a.** On
2026-12-02 the owner said "Yes, start stage 2", on a reply that also asked for "a U8G2GL plan for
gaps 1, 2, 3 and 9". This is that plan. Project records: [PROJECT.md](PROJECT.md).

**Base:** `main` @ `1aa8f5f` (E-4b merged, PR #71). Schema 0.7 (unreleased), runtime 0.17.0,
CLI 0.30.0 after E-4b.

**Revised 2026-12-02, after DB-1 stage 3.** G2 (font height) is **withdrawn**: the firmware itself
sets U8G2's "all glyphs" reference height (`displayManager.cpp:100`, `setFontRefHeightAll()`), which
is exactly U8G2GL's behaviour. layoutsim doesn't set it, and DB-1's earlier widgets had matched
layoutsim instead. So Q2 is gone, and three gaps remain.

**Why these three:** all 14 departures-board screens now match the firmware, but DB-1's widgets
work around three U8G2GL behaviours: a `box_height` prop (now in four widgets), a clip escape,
and expected-difference entries for the clock. A real project would hit the same three.

**Revised 2026-12-03: G13 added at the owner's request.** Viewing the finished project, the
owner found the sample data "not working, nothing is flowing through". The cause was G13 (a set
fills only its own board's screens, and the designer doesn't say which) and G3 (the clock never
moves, on the canvas as well as in Run). Asked "Add 'each sample set names its screens' to
DB1-GAPS?", the owner replied **"Yes, add it"**.

| Gap | What happens today | Where it lives | Needs you? |
|---|---|---|---|
| **G1, off-panel geometry** | An element whose box runs past the panel is an **error** (ui_spec §15 makes the generator reject it). The legacy layouts do it on purpose: the SWR list at y 54 + 13, the SWR clock at y 51 + 16, and Default's message line. DB-1 cuts the height at the panel and adds a `box_height` prop. | validator (`validate-geometry.ts`), spec | **Yes**, it's a spec rule |
| **G3, the clock** | The frame clock (`u8g2gl_tick_now()`) moves, but a **time subject** stays at its sample value, on the canvas (the bridge's `host_time_subject`) and in Run. A clock never ticks while designing, and a seconds display can't be checked past 1 s. | `wasm/bridge.cpp`, `wasm/harness.cpp`, the test-run job | No: tooling only |
| **G13, which sets fit which screen** | Sample sets are project-wide. The Data menu offers all 22 on every screen and a screen opens on "no sample set", so the board looks empty, and the wrong board's set fills only the shared subjects. Run checks every screen × every set: 322 cases on DB-1, of which 38 are meaningful. | `samples/` format (design-time, not the schema), the designer's Data menu, Run | **Yes**, it's a file-format choice |
| **G9, clipping** | Every element is clipped to its own box before `render()` (§11.3). The firmware clock draws its digits past its box on Gadec and Replica, so `wd_clock` calls `setMaxClipWindow()` to escape. | runtime, schema | **Yes**, it's schema surface |

## The decisions

**Q1. Off-panel geometry (G1).**
- **Q1a (recommended):** a **warning**, not an error, when the element's box runs off the
  panel; drawing is clipped at the panel, and the element keeps its declared size, so widgets
  page, centre and clear by it. The designer shows the off-panel part hatched, as now, but
  as a warning. `box_height` then goes away from DB-1.
- **Q1b:** keep the error, and keep `box_height` in DB-1. A replica is the only case that
  needs it.

**Q3. Clipping (G9).**
- **Q3a (recommended):** a new optional attribute, `overflow="clip|visible"`, default `clip`.
  `visible` clips to the **parent's** clip instead of the element's own box, so an element can
  draw past itself but never past its container or the panel. Additive within 0.7 (unreleased), so a
  minor schema change inside 0.7, not a bump; the goldens are unchanged.
- **Q3b:** leave it. Widgets that need it escape the clip themselves, as `wd_clock` does.

**Q4. Which sets fit which screen (G13).**
- **Q4a (recommended): inferred, with an optional `screens` list.** A set fits a screen when it
  has rows for it. A set can also name its screens with an optional `"screens": [...]` in its
  JSON, which a set without rows (the system screens' sets) needs. A set that neither has rows
  nor names screens fits every screen, so existing projects behave as today.
  - **The Data menu** lists the screen's own sets first, then the rest under "Other sets".
  - **A screen with no set chosen** opens on its first own set, not "no sample set".
  - **Run** checks each screen against its own sets only: 38 cases on DB-1, not 322.

  `samples/` is outside the schema (never compiled), so this is a design-time format change, not
  a schema change.
- **Q4b:** the Data menu only, with no file change. The menu groups sets by inferred fit, but the
  system screens' sets, which have no rows, still show everywhere, and Run is unchanged.

**G3 needs no decision.** A time subject's sample value is the time at t = 0, and it advances with
the elapsed time:
- on the live canvas, as the bridge's time subject;
- in Run, through the host time function the wall clock reads.

The clock then ticks while designing, as on the device, and the canvas and Run agree, which is what
Run checks. The freeze toggle still pins t = 0.

## Work orders (one branch each, stacked from `main` after E-4b merges)

| WO | What | Done when |
|---|---|---|
| **WO1: the clock (G3)** | The bridge's time subject and the harness's host time both advance from the sample value with elapsed time. | A clock ticks on the canvas; a seconds clock passes Run after 1 s on a fixture; DB-1's clock entries can be deleted. |
| **WO1b: sets fit screens (G13)**, if Q4a | The optional `screens` list and its checks (an unknown screen is a Problem in the set), inference from rows, the grouped Data menu, the default set per screen, Run per screen's own sets. ui_spec §11 amended. | DB-1 opens every screen on a filled board; Run on DB-1 reports 38 cases at parity. |
| **WO2: off-panel geometry (G1)**, if Q1a | The validator's rule becomes a warning; the runtime and the scene clip at the panel; the designer shows it as a warning. ui_spec §15 and design_spec amended. | A fixture with an off-panel box validates with a warning and draws clipped; goldens unchanged. |
| **WO3: `overflow` (G9)**, if Q3a | A schema 0.7 addition, the parser, the generator (emitted only when not the default), the runtime (the clip scope takes the parent's clip for `visible`), the designer's field, the Wasm bridge. | Fixtures for each; goldens byte-identical; Wasm parity and ctest pass. |
| **WO4: docs, versions, review** | design_spec §11.3 and §15, ui_spec, ChangeLog. Runtime 0.18.0 (new behaviour), CLI 0.31.0, and the CLI patch bump rule (`03-versioning.md`) for the moved runtime floor. | — |

**Then DB-1** drops `box_height` and `wd_clock`'s clip escape, and its clock entries, and names the
screens in its system sets. Its parity numbers must not move.

**Not in this plan:** gap 5 (`<bdf>` outside the project) and gap 7 (several `<data>` per
element in a sample set), which are owner decisions with no workaround cost today; gaps 4 and 6
(tooling friction).

## Risks

- **G9 and the frame gate.** An element drawing past its box makes the dirty-region
  reasoning harder, but the runtime redraws the full frame ([D-4]), so this is only a
  rendering question. WO3 checks it with ctest.
- **G1 and capacity.** An off-panel element still counts towards the budget report; nothing
  changes there.
- **Order against E-4b.** E-4b touches the designer and the test-run job. This plan starts only
  after E-4b merges, to avoid conflicts.

## Status log

| Date | Event |
|---|---|
| 2026-12-02 | PA drafted DB1-GAPS from DB-1 stage 1's gap report. Q1–Q3 await the owner. Nothing is implemented. |
| 2026-12-02 | Revised after DB-1 stage 3: G2 and Q2 withdrawn (the firmware uses the all-glyph height too). Q1 and Q3 await the owner. |
| 2026-12-03 | G13 and Q4 added at the owner's request ("Yes, add it"); G3 widened to the canvas. Q1, Q3 and Q4 await the owner. |
| 2026-12-04 | **Approved by the owner.** Asked "Approve DB1-GAPS with Q1a, Q3a and Q4a, to start after E-4b merges?", the owner replied, in their own words: **"Approve as recommended"**. E-4b had merged (PR #71, merge commit `1aa8f5f`), so work starts. |
