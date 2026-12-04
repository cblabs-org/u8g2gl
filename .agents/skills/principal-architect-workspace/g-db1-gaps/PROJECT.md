# DB1-GAPS: the U8G2GL fixes that DB-1 asked for

**Status: APPROVED by the owner 2026-12-04 ("Approve as recommended"): Q1a, Q3a and Q4a.**

**Plan:** [PLAN-DB1-GAPS.md](PLAN-DB1-GAPS.md). **Work orders:** [WORKORDERS-DB1-GAPS.md](WORKORDERS-DB1-GAPS.md).
**Base:** `origin/main` @ `1aa8f5f` (E-4b merged). Schema 0.7 (unreleased), runtime 0.17.0, CLI 0.30.0.
**Source:** DB-1's gap report ([../db-1-departures-replica/PROJECT.md](../db-1-departures-replica/PROJECT.md),
and `docs/REPLICATION.md` in the departures-board replica).

## Approved scope

- **G3, the clock:** a time subject advances from its sample value with elapsed time, on the
  canvas and in Run, so the two agree. The freeze toggle pins t = 0. No decision was needed.
- **G13, sets fit screens (Q4a):**
  - a set fits a screen when it has rows for it, or when it names the screen in an optional
    `"screens": [...]`; a set with neither fits every screen;
  - the Data menu lists a screen's own sets first;
  - a screen with no set chosen opens on its first own set;
  - Run checks each screen against its own sets.
  - `samples/` is design-time only, so this is not a schema change.
- **G1, off-panel geometry (Q1a):** an element whose box runs past the panel is a **warning**,
  not an error. Drawing is clipped at the panel, and the element keeps its declared size.
- **G9, clipping (Q3a):** a new optional attribute `overflow="clip|visible"`, default `clip`.
  `visible` clips to the parent's clip instead of the element's own box. It is additive within
  schema 0.7 (unreleased), so it is not a schema bump.
- **Versions:** runtime 0.18.0, CLI 0.31.0. The goldens move only by the runtime floor
  (`03-versioning.md`).
- **Then DB-1** drops its workarounds (`box_height`, `wd_clock`'s clip escape, the clock's expected
  entries) and names the screens in its system sets. Its parity numbers must not move.
- **Not in scope:** gaps 5, 7, 14, 15 and 16; the legacy quirks; foundation.

## Status log

| Date | Event |
|---|---|
| 2026-12-02 | PA drafted DB1-GAPS from DB-1 stage 1's gap report, and revised it after stage 3 (G2 withdrawn). |
| 2026-12-03 | G13 added at the owner's request: asked "Add 'each sample set names its screens' to DB1-GAPS?", the owner replied **"Yes, add it"**. |
| 2026-12-04 | **Approved by the owner.** Asked "Approve DB1-GAPS with Q1a, Q3a and Q4a, to start after E-4b merges?", the owner replied, in their own words: **"Approve as recommended"**. E-4b had merged (PR #71, merge commit `1aa8f5f`). PA created the worktree `../U8G2GL-gdb1` on `u8g2gl-gdb1/wo1-clock` from `origin/main` @ `1aa8f5f` (no upstream), merged DB-1's PA records (`u8g2gl-db1/pa-records`), and issued WO1–WO4: [WORKORDERS-DB1-GAPS.md](WORKORDERS-DB1-GAPS.md). |
| 2026-12-04 | **WO1–WO4 done and verified by the PA** (`u8g2gl-gdb1/wo4-docs` @ `beddc71`). Suites one at a time: CLI 3389/3390 (`sample-sets.test.ts` failed under load, passed alone twice), ctest 595/595, Wasm 9/9, designer unit 411, e2e 206/207 (`performance.spec.ts:224` failed under load, passed alone twice), production 3/3, check-package PASS (`u8g2gl-0.31.0.tgz`), home-path guard passes. The 8 existing goldens changed only in the runtime floor (0.18.0); `overflow-project` is new. One finding, the PA's own wording: WO1b's "for the session" dropped the per-browser memory of the set choice. WO5 issued to restore it. |
| 2026-12-04 | **WO5 done and verified by the PA** (`9b55750`): the per-screen choice is remembered per browser under `u8g2gl.samples:<project>`. PA re-ran designer unit 412, e2e (two failures under load, `design-hidden.spec.ts:144` and webkit `editing.spec.ts:41`, each passing alone), production 3/3. **Browser check** on a copy of DB-1 (`c6a57ff`) served by this build: Bus opens on `busBoard`; the Data menu groups own sets and *Other sets*; SWR's seconds clock ticks on the canvas (01 → 03 in 2.2 s); SWR's choice survives a reload; Run gives **✓ parity · 220 cases** (322 before; 38 once DB-1's system sets name their screens). **Off-panel:** the SWR clock at height 16 validates with a warning (3 px past the bottom edge) and generates; the E-4b CLI rejects it. Noted for DB-1's follow-up: a set with no rows and no `screens` fits every screen, so SWR opens on `firmware-update-downloading` until DB-1's system sets are scoped. |
| 2026-12-04 | **Merged.** PR #72 merged into `main` as merge commit `bc2adc5` (parents `1aa8f5f`, `559b25d`), all eight CI checks green. U8G2GL's side of DB1-GAPS is complete. The plan's last step, DB-1 dropping its workarounds, is issued as DB-1 WO7: [../db-1-departures-replica/WORKORDER-DB-1-WO7.md](../db-1-departures-replica/WORKORDER-DB-1-WO7.md). |
