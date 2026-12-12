# DB-2: the departures board as U8G2GL's exemplar

**Status: APPROVED by the owner 2026-12-10 ("Approve as recommended"): Q1a, Q2a and Q3a.**
**WO1's additions A1–A3 approved by the owner 2026-12-10. WO1 issued:** [WORKORDERS-DB-2-WO1.md](WORKORDERS-DB-2-WO1.md).

**Plan:** [PLAN-DB-2.md](PLAN-DB-2.md).
**Base:**
- U8G2GL: `origin/main` @ `7fefb27` (E-8 merged). Schema 0.7 (unreleased), runtime 0.19.0,
  CLI 0.33.0. The `-Wtype-limits` fix (#77: runtime 0.19.1, CLI 0.33.1) is open; WO1 starts from
  `main` after it merges.
- The replica: departures-board `u8g2gl-db1/wo7-gaps-cleanup` @ `564c8e0`. Its checkout
  `../departures-board-db1` has one uncommitted change that is not the PA's
  (`screens/screen_nr_replica.xml`, row 0's columns, dated 2026-12-05). DB-2 works in its own
  worktree and leaves that file alone.

## Approved scope

- **Q1a, the quirks:** REPLICATION.md §4's recommendations.
  - **Fix:** 4, 7, 9, 11, 12, 21, 22, 23, 25, 27, 28, 30, 32, 33, 36, 37, 43.
  - **Keep:** 2, 6, 13, 17, 20, 26, 31, 35, 39, 42.
  - **Doesn't matter:** whatever the simplest U8G2GL build gives.
  - The board-code quirks (27, 30, 32, 33, 36, 37) are fixed in the sample sets.
- **Q2a:** the service list becomes layout + C++ now, its row a view the class repeats.
  Repeaters (Q-8) stay a later project.
- **Q3a:** the PA lists each work order's library additions, and the owner approves the list
  before that work order starts.
- **The ladder:** each widget moves to layout only, else layout + C++, else C++ only. A widget
  that needs C++ only because a built-in lacks a feature gets the feature in U8G2GL instead.
- **Licence:** departures-board content (CC BY-NC-SA) never enters U8G2GL (MIT). Library
  features are built and tested with U8G2GL's own fixtures.

## WO1's library additions (approved)

Found by reading the nine widgets against the built-ins on `main`:

| # | Addition | Kind | For | Why |
|---|---|---|---|---|
| A1 | `u8g2gl_label` `valign="top\|center\|bottom"`, default `center` | schema, additive | `wd_text` | The label always centres vertically; the board's text sits at the top of its box |
| A2 | `u8g2gl_progress_bar` `frame="true\|false"`, default `true`; unframed, the fill uses the whole box | schema, additive | `wd_progress_bar` (gap 15) | The built-in always frames; the board's bar is an unframed 2 px fill |
| A3 | A clip read/restore API: a scope object that narrows the clip and restores it on exit | runtime C++ only | the service list (Q2a), the formation, quirk 4 | Widgets read `u8g2_t`'s clip directly today (gap 8) |

**Not needed:** the clock. `u8g2gl_clock` already has the digit columns, the secondary font and
a steady seconds colon (quirk 20, keep). Quirk 17 (keep) is a box 1 px narrower, 21 is a wider
box, 22 and 28 are an explicit alignment, and `overflow="visible"` exists. So `wd_clock` should
become the built-in with no library change.

**Versions:** runtime 0.20.0 (new API), CLI 0.34.0 (new attributes); the goldens move only by
the runtime floor. Schema stays 0.7: both attributes are additive, and 0.7 is unreleased.
**Designer:** both attributes appear in the property panel (owner principle), with e2e coverage.

Anything else a later work order turns up is listed for the owner before that work order starts.

## Status log

| Date | Event |
|---|---|
| 2026-12-10 | The owner, on the 43 quirks: "in general we should try and do most of it in u8g2gl, and then it's ok to move into custom code int he widgets - ultimately I think this is a good test and exemplar of the power of the library (should this be done as part of the next phase?)". PA drafted DB-2. |
| 2026-12-10 | **Approved by the owner.** Asked "Approve DB-2 with Q1a, Q2a and Q3a, or discuss first?", the owner replied, in their own words: **"Approve as recommended"**. PA created the records branch `u8g2gl-db2/pa-records` (worktree `../U8G2GL-db2`) from `origin/main` @ `7fefb27`, and drafted WO1's additions (A1–A3) for the owner, per Q3a. |
| 2026-12-10 | **WO1's additions approved by the owner.** Asked "Approve WO1's additions A1–A3, or discuss first?", the owner replied, in their own words: **"ok approved the additions"**. PA issued WO1 ([WORKORDERS-DB-2-WO1.md](WORKORDERS-DB-2-WO1.md)), stacked on #77 (`u8g2gl-fix/type-limits` @ `950dcea`) because #77 had not yet merged, in the worktree `../U8G2GL-db2wo1`. |
| 2026-12-10 | **WO1 done and verified by the PA** (`u8g2gl-db2/wo1d-docs` @ `800c844`; wo1a `49e8bea`, wo1b `6298af8`, wo1c `330bc59`). Suites one at a time, managed Emscripten, no `em++` on `PATH`: CLI 3518, ctest 646, Wasm 9/9, designer unit 441, e2e 224, production 3/3, check-package PASS (`u8g2gl-0.34.0.tgz`), home-path guard passes. Generated firmware output moved only in the runtime floor (0.20.0); the 8 editor registries each gained one thunk per new prop. PA read `u8g2gl_get_clip()` against U8G2 2.36.18: it reads `clip_*`, the window as set, not the page's intersection (`user_*`), so restoring is correct in page-buffer mode. **Browser check** (a scratch copy of the `valign` fixture plus two bars, served by this build): the canvas draws top, centre and bottom; the panel's `valign` control moved a label and wrote `valign="bottom"`; the unframed 2 px bar draws its fill with no frame; the `frame` switch writes the attribute. Accepted the worker's nine choices, among them: `valign` is a label property, not a style; an unframed bar lets a style `border` outline it. |
| 2026-12-11 | **Owner merged #79 into #77's branch** (`b04ad1b`). PA found `valign` was a label-only property while `align` is a style property (PA's review missed it; the WO1 wording was ambiguous). Asked "Shall I make `valign` a style property in WO1 (PR #79), or leave it as it is?", the owner replied, in their own words: **"I already merged 79, and am doing tests on 77.  I suggest you stack the fix"**. PA cut `u8g2gl-db2/wo1e-valign-style` from `b04ad1b` and issued [WORKORDERS-DB-2-WO1e.md](WORKORDERS-DB-2-WO1e.md). |
| 2026-12-11 | **WO1e done (`2ed2bfb`) and verified by the PA**, suites one at a time with the managed Emscripten: CLI 3523, ctest 652, Wasm 9/9, designer unit 442, e2e 225, production 3/3, check-package PASS. Goldens moved: the `valign-project` fixture (a style, an own-wins label, a `style_valign` label) and the 8 editor registries (a `valign` thunk per class); no other firmware golden. **Browser check:** the label styled `valign="bottom"` sits at its box's bottom; its own `valign="top"` and `style_valign="top"` win. Cost: `u8g2gl_obj` 36 → 40 bytes on xtensa (style 16 → 20). Accepted the worker's choices, including `valign` declared on `u8g2gl_obj` like `align`, so every element accepts it and only the label draws by it. |
| 2026-12-11 | **Merged to main:** #78 (records, `026d3c8`) and #77 (the `-Wtype-limits` fix, carrying WO1 via #79; `908aeee`), both merge commits, main CI green. **#80 (WO1e) merged into #77's branch at 18:04 (`ccb1536`), after #77 had already merged to main at 12:02**, so WO1e was stranded off main. Asked "Open a PR to bring the valign style fix (#80) onto main?", the owner replied: **"Yes, open it"**. PA branched `u8g2gl-db2/wo1e-to-main` from `ccb1536` (no code change; merges into main cleanly) with this row. |
| 2026-12-11 | #81 merged to main (`a2cf432`): WO1 and WO1e are both on main. PA drafted WO2 (wd_text, wd_progress_bar, wd_clock to built-ins) and proposed A4 (label `dots` keeps whole glyphs and aligns the shortened text) as optional. The owner, in their own words: **"Don't assume that the original one we are replicating is completely accurate and perfect, we should not get too caught up with replicating every pixel.  In the end I suspect our implementation will be cleaner and more symmetric."** PA revised WO2: where a built-in differs from the board only by a pixel accident, the built-in wins and the difference is recorded, not reproduced. Quirks 6 and 17 (right-aligned text and clock end 1 px short) are dropped; the deliberate look is kept (2, 13, 20, 26, 31, 35); A4 is in. Asked "Approve the revised WO2, with A4?", the owner replied: **"Approve"**. PA issued WO2a ([WORKORDERS-DB-2-WO2a.md](WORKORDERS-DB-2-WO2a.md)); WO2b (departures-board) is issued after WO2a is verified. |
| 2026-12-11 | **WO2a done (`cb5b491`) and verified by the PA**, suites one at a time with the managed Emscripten, no `em++` on `PATH`: CLI 3523 (one failure in the full run, `sample-sets.test.ts` "reports an external edit…", a file-watcher test WO2a does not touch; it passed 3/3 alone), ctest 662, Wasm 9/9, designer unit 442, e2e 226, production 3/3, check-package PASS (`u8g2gl-0.35.0.tgz`). Goldens moved only in the runtime floor. Designer check on 5402: left, centred and right overflowing `dots` labels draw whole glyphs then "...", and the centred and right ones keep their first glyphs; a fitting label is unchanged. Accepted the worker's choices: a bounded 64-byte stack prefix (`U8G2GL_LABEL_DOTS_PREFIX_MAX`, a constexpr), the fit measured once per change. |
| 2026-12-11 | WO2a opened as #82. PA issued WO2b ([WORKORDERS-DB-2-WO2b.md](WORKORDERS-DB-2-WO2b.md)) under the owner's "Approve" of WO2: departures-board worktree `../departures-board-db2` on `u8g2gl-db2/wo2b-simple-widgets` from the DB-1 tip `564c8e0`, built against `../U8G2GL-db2wo2` (CLI 0.35.0). |
| 2026-12-11 | **WO2b done (departures-board `u8g2gl-db2/wo2b-simple-widgets` @ `b1ccb69`, pushed) and verified by the PA:** `parity.mjs --all --u8g2gl ../U8G2GL-db2wo2` with no `em++` on `PATH` gives 38 comparisons, 3214 frames, 0 unexplained, 16 probes at parity, exit 0; `validate` passes (the 5 known off-panel warnings). `wd_text`, `wd_progress_bar` (now a layout-only widget) and `wd_clock` are gone: 416 C++ lines → 0. Quirks 21, 22, 23, 28 fixed (probes `clock-box-quirk-21`, `plat-box-quirk-23`); 6 and 17 dropped; 18 accepted. Accepted the worker's open choices, including Gadec's 72 px clock box sharing rows 53–54 with the list (already shared; no pixel effect). For later: quirk 43 needs re-assessing in WO5 (the built-in clock never blanks its box); future departures-board worktrees also need `.pio/libdeps/esp32dev/{U8g2,ArduinoJson}` copied; the parity README's emsdk advice and stale mentions go in WO6. |
| 2026-12-11 | #82 merged to main (`6ba55fa`): WO2a is on main. PA drafted WO3 (weather and Wi-Fi icons as layout + C++ with A5, generated bindings). The owner, in their own words: **"Well I think the original design may have been to just pass the wifi object or the weather data object into the display wiget and let it handle the status.  I think in the new architecture they need to be properties passed in so that the widget does not have to understand the data source.  I think we need to review the abstractions and interfaces in these cases - wdyt?"** PA agreed and proposed display-level interfaces; the owner: **"Yes, redraw WO3"**. PA redrew WO3 ([PLAN-DB-2-WO3.md](PLAN-DB-2-WO3.md)): `weather_condition` (enum) + `weather_is_night`, `wifi_connected` + `wifi_signal` (0–4); provider translation is the application data layer's, written as a contract; U8G2GL additions A5 (generated bindings), A6 (enum subjects), A7 (glyph chosen by a subject, resolving Q-12). The owner, to "Approve the redrawn WO3 with A5, A6 and A7 as recommended?": **"Approve as recommended"** (Q1 signal level 0–4, Q2 enum subjects, Q3 A5–A7). PA issued WO3a ([WORKORDERS-DB-2-WO3a.md](WORKORDERS-DB-2-WO3a.md)): worktree `../U8G2GL-db2wo3` on `u8g2gl-db2/wo3a-interfaces` from `6ba55fa`; runtime 0.22.0, CLI 0.36.0, schema 0.7. Settled by the PA within A7: the glyph is placed in its box by `align`/`valign`, for `glyph` as well as `glyphs`. |
| 2026-12-11 | WO3a worker stopped on one A7 rule: "exactly one of `glyph` and `glyphs`" needs either new manifest vocabulary (owner decision, §1.5) or element names hardcoded in the validator (breaks [D-17]). **PA decision, narrowing its own work order, no new schema:** the rule is dropped. Precedence is documented instead: `glyphs` wins when set; with neither, the glyph draws nothing, as `glyph="0"` always has. A5, A6 and the rest of A7 stand; the worker continues with the release step. |
| 2026-12-12 | **WO3a done (`ebc1d63`) and verified by the PA**, suites one at a time with the managed Emscripten, no `em++` on `PATH`: ctest 682, Wasm 9/9, CLI lint clean and 3562, designer unit 444, e2e 229 + 1 failure (`design-hidden.spec.ts` "hiding is never an edit…", untouched by WO3a; it passed 3/3 alone), production 3/3, check-package PASS (`u8g2gl-0.36.0.tgz`). Home paths clean. Goldens: existing firmware goldens move only in the floor, except the hybrid fixture whose inputs A5 changed; editor registries list the glyph's new setters. Browser check on 5402 (scratch copy of the enum fixture; server stopped): boots on `clear` (sun glyph centred, "Dry" shown, "Rain" hidden); a new sample set with `weather` picked as `rain` from a choice list shows "Rain", hides "Dry", index 3, umbrella glyph; `none` draws no glyph; the saved set stores `"weather": "none"` by name; the glyph's property panel shows `glyph`, `glyphs`, `index` (noting its binding) and `bind_index`. Known designer gaps, predating WO3a: `<bind>` declarations and `bind_flag_if_*` directives are XML-only; listed for the owner with WO4's additions. |
| 2026-12-12 | WO3a opened as #83. PA issued WO3b ([WORKORDERS-DB-2-WO3b.md](WORKORDERS-DB-2-WO3b.md)) under the owner's "Approve as recommended" of WO3: departures-board worktree `../departures-board-db2`, new branch `u8g2gl-db2/wo3b-icons` from WO2b's tip `b1ccb69`, built against `../U8G2GL-db2wo3` (runtime 0.22.0, CLI 0.36.0). |
