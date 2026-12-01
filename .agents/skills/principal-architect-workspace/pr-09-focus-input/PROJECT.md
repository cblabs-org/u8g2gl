# PR-09: focus, input dispatch and navigation (§12)

**Status: MERGED as #68 (`7b27de7`). Approved by the owner 2026-11-26 ("Approve as recommended"), as refreshed against
PR-08's merge.** It was approved in principle on 2026-11-24.

**Plan:** [REFRESH-PR-08-09.md](../pr-08-collection-api/REFRESH-PR-08-09.md), findings 6–12 and
decisions Q5a, Q6a and Q7; refreshed in [RESCOPE-PR-09.md](RESCOPE-PR-09.md), findings 1–11,
decisions Q1a (as clarified), Q2a, Q3a and Q4a, and PA rulings 1–7, which bind this PR.
**Work orders:** [WORKORDERS-PR-09.md](WORKORDERS-PR-09.md).
**Base:** `origin/main` @ `834dcfa` (the #67 merge). Schema 0.7 (unreleased), runtime 0.16.0, CLI 0.27.0.

## Approved scope

- **Q5a: a U8G2GL PR.**
  - **Runtime:** `ui_dispatch()` and the event set; the focus ring, skipping hidden and disabled
    elements, with `wrap`; the `press` and `long_press` triggers on focusable elements, and
    `value_changed` on any element; `<screen_load_event>`, `<screen_back_event>` (a fixed-depth
    stack, 4 by default, configurable) and `<event_cb>`; and `focus_style` applied at run time.
  - **The owed precedence fix:** `apply_style()` must stop a later style overwriting a property the
    element set itself (§10, ruled 2026-09-19).
  - **Generator and validator:** emitting all of the above, and dropping Pass 8's four PR-09
    refusals.
  - **Foundation:** the `ButtonModule` and `EncoderModule` wiring to `ui_dispatch()` is a small item
    on the held stack, for the cut-over (R10). It isn't part of this PR.
- **Q6a: the designer.**
  - **In PR-09:** a ring-membership marker on each element (refined by Q1a: membership is
    opt-in); the focus ring as an ordered, reorderable
    list, with `wrap`; each element's events in the property panel (the trigger, the target screen
    and the callback name); and a canvas preview of focus moving.
  - **After PR-09:** the flow view (`[UD-7]`, F7) stays the navigation design, planned when PR-09
    lands.
- **Q7:** runtime minor and CLI minor. No schema change is expected, because the vocabulary already
  parses; that gets re-checked when the work orders are drafted.

## Status log

| Date | Event |
|---|---|
| 2026-11-24 | **Approved in principle by the owner**, with PR-08 (see `../pr-08-collection-api/PROJECT.md`). Asked "Approve the refresh with Q1a–Q7 as recommended?", the owner replied, in their own words: **"Approve as recommended"**. No work orders yet, and no branch. |
| 2026-11-25 | PA refreshed PR-09 against `main` @ `834dcfa`, after #67 merged ([RESCOPE-PR-09.md](RESCOPE-PR-09.md)). The owner asked whether ring membership is optional; PA clarified Q1a (opt-in and author-curated, with a warning for a ring member that has no events and isn't a switch). |
| 2026-11-26 | **Approved by the owner.** Asked "Approve PR-09 with Q1a (as clarified) and Q2a–Q4a?", the owner replied, in their own words: **"Approve as recommended"**. That approves Q1a, Q2a (press toggles a focused switch and writes its bound subject; `value_changed` fires on input only), Q3a (a button inverts when focused or styled `invert`) and Q4a (the three loose ends go into WO4). PA checked schema 0.7 is still unreleased: `u8g2gl` isn't on npm and there's no schema tag. PA branched `u8g2gl-09/wo1-runtime` from `origin/main` @ `834dcfa` in `../U8G2GL-e4`. |
| 2026-11-26 | **PR-09 done** by the worker (`bd15c93` WO1, `6c00218` WO2, `6cf0c13` WO3, `f081178` and `ed3a760` WO4, `94e2537` report), after a usage-limit interruption. The PA snapshotted the uncommitted diff and resumed the same worker. Its deviations are accepted and listed in the report; the only file outside the Boundary is `.github/workflows/ci.yml`, which gains the new Wasm targets and the input-parity step. |
| 2026-11-26 | **PA verification found a defect:** the designer's Run reported a mismatch on every screen with a focus ring. The firmware focuses the first member on activate, but Run compared against the unfocused editing canvas: exactly 696 px on `display` and 936 on `settings`, the inverted buttons. The worker fixed it in `999cf2f`, with designer-unit, server-corpus and e2e regression tests, plus the `<focus_ring>` indentation nit. That was after a second interruption, handled the same way. |
| 2026-11-26 | **PR-09 verified by the PA** on `999cf2f`, suites one at a time: Wasm 8/8 (input parity 68 checks); host ctest 587/587; CLI 3319 + 2 vitest 5 s timeouts under load average about 10, both files passing alone (33/33); lint and typecheck clean; designer unit 358; e2e 172 + `drag-performance.spec.ts:189` (known flake), which passed 3/3 alone after `build:e2e`; production 3/3; goldens unchanged; check-package PASS at 0.28.0; home-path guard clean. **Built CLI:** each new error and warning fires on a broken copy. **Browser:** built a ring from empty and added a press callback with the panels only, and the XML on disk was exactly what the forms wrote, validating clean. The preview moved focus, toggled the bound switch with `on_wifi_changed` shown, loaded `display` and came back with focus restored, and stopping it restored the canvas and wrote nothing. Run reports "✓ parity · 2 cases" both fresh and after a preview, with the editing canvas unchanged. |
| 2026-11-26 | **Merged as #68** (`7b27de7`, merge commit). |
| 2026-11-26 | **Owner-reported designer fix.** The owner reported "The UI for adding call-backs is a bit ugly and goes off the screen off the boundary. Also we don't have any toot-tips for the focus ring field entries". PA reproduced both (the event table outgrows the property panel and scrolls it sideways; the row buttons are unstyled; `focus_style`, the event fields and the focus ring have no ⓘ help) and proposed a two-line event row, the shared row-button style, and ⓘ tooltips through the panel's existing tooltip. The owner replied, in their own words: **"68 is already merged, proceed to fix"**. PA branched `u8g2gl-09/fix-input-panel` from `origin/main` @ `7b27de7`; designer only, a follow-up PR. |
| 2026-11-26 | **Input-panel fix verified by the PA** (CLI 0.28.1): each event is two lines and the section fits the panel (scroll width = client width, every control inside it); the row buttons share the static-children style and carry titles; `focus_style`, trigger, action, target, the ring's members and `wrap` each open their help behind an ⓘ, checked in the browser on port 5401. CLI 3319 + the same 2 vitest 5 s load timeouts (load average about 14), both files passing alone (33/33); lint and typecheck clean; designer unit 358; e2e 174 (one new); production 3/3; home-path guard clean; check-package PASS. |
| 2026-11-27 | **Input-panel fix merged as #69** (`38a0adb`, merge commit). |
