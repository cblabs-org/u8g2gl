# E-8: hybrid widgets (layout + C++) and widget transparency

**Renamed from E-5 on 2026-12-10** (owner: "ok to rename"). E-5, E-6 and E-7 were already taken by
#59, #60 and #61. The branches keep their `u8g2gl-e5/` names, and the work orders say E-5.

**Status: APPROVED by the owner 2026-12-05 ("Approve as recommended"): Q1a, Q2a, Q3a and Q4a.**

**Plan:** [PLAN-E-5.md](PLAN-E-5.md). **Work orders:** [WORKORDERS-E-5.md](WORKORDERS-E-5.md).
**Base:** `origin/main` @ `66c7f1b`. Schema 0.7 (unreleased), runtime 0.18.0, CLI 0.31.0.

## Approved scope

- **Part A, transparency (all three kinds):**
  - the Explorer lists each widget's *Layout* (its `<view>`'s elements) and its *Source* (its
    `.hpp`, `.cpp` and other files, opening read-only);
  - kind badges;
  - a canvas banner for C++-only widgets;
  - shared C++ folders listed under Widgets.
- **Part B, hybrid widgets:**
  - a widget with both `<view>` and `extends` is built instead of refused, with no schema change;
  - **Q1a:** a generated base class (`<name>_view`) holds a typed pointer to every named element
    of the `<view>`, nested ones included, and the author's class derives from it;
  - a new `on_view_ready()` hook;
  - **Q2a:** the canvas runs the class over the layout, with a **Layout only** toggle;
  - **Q3a:** New widget… asks the kind and writes C++ stubs once;
  - a rename or removal lists the member's C++ uses first, and a C++ build error is a Problem at
    its line;
  - design_spec §6 makes the hybrid the canonical widget, with a worked example.
- **Q4a:** porting replica widgets to hybrids is a later step, after E-5 merges.
- **Versions:** runtime 0.19.0, CLI 0.32.0. The schema is unchanged.
- **Not in scope:** repeaters (Q-8); a hybrid's own `<focus_ring>`; run-time anchors; editing
  C++ in the designer; the replica; foundation.

## Status log

| Date | Event |
|---|---|
| 2026-12-05 | PA drafted E-5 at the owner's request: "I was actually thinking that we should have something a bit more like visual basic 6.0 … the canonical approach should be to have an initial view and then the c++ would modify, rezize, hide, animate and edit the properties", and "I'd also like to design in a bit more transparency into all the 3 types … it would be good to be able to view the c++ files instead and see how the widget is built. Same in the hybrid varieties." The owner then asked how Q3 works as the layout changes, and the PA added the answer to the plan. |
| 2026-12-05 | **Approved by the owner.** Asked "Approve E-5 with Q1a, Q2a, Q3a and Q4a?", the owner replied, in their own words: **"Approve as recommended"**. PA branched `u8g2gl-e5/wo1-transparency` from `origin/main` @ `66c7f1b` in `../U8G2GL-gdb1` (no upstream) and issued WO1–WO5: [WORKORDERS-E-5.md](WORKORDERS-E-5.md). |
| 2026-12-06 | **WO1 and WO2 done; the worker stopped before WO3** (`b48336b`, `4088b8b`): WO3 needs Emscripten, and the work order's source, departures-board's emsdk, was refused by the session's permission check (the work order also forbade touching departures-board). The owner ruled: "emscripten needs to be part of the u8g2gl installation I think. We should not be using one from elsewhere." The PA evaluated the options and recommended U8G2GL's managed toolchain as the only source (planned separately as T-1). The owner replied **"Yes, both"**, approving the download. PA ran `u8g2gl toolchain install --yes`: Emscripten 5.0.3 installed in the user cache, and `toolchain status` reports the managed install. Work orders revised to use only it. PA ruling: a named drawing element in a hybrid gets no member ([D-18]). Worker resumed for WO3–WO5. |
| 2026-12-08 | **WO1–WO5 verified by the PA** at `64d43ef`; open points ruled: a hybrid's `setter=` props are called (WO6), and the missing element-rename UI and stale-main review leftovers are accepted. |
| 2026-12-08 | **WO6 done (`9f397e6`) and E-5 verified by the PA**, one suite at a time with the managed Emscripten: CLI 3454, ctest 608, Wasm 9/9, designer unit 433, e2e 219, production 3/3, check-package PASS, home-path guard passes; modified goldens differ only in the runtime floor. PA accepted the worker's unrequested fix: Layout only drops a hybrid's own setter props (its base class has no setter for them). **Browser check** (status-bar fixture, PA port): Layout and Source groups, kind badge and C++ banner, View source read-only, Layout only shows the layout without the class's changes, `connected` prop listed, New widget… (layout + C++) writes stubs and builds clean. T-1 merged first (#74) and took CLI 0.32.0, so E-5 takes **0.33.0** when brought up to date with `main`. |
| 2026-12-10 | Asked "May I merge main into E-5, take CLI 0.33.0, re-verify, push and open its PR?", the owner replied: **"Yes, go ahead"**. PA merged `origin/main` @ `6d54cd5` (T-1) into `u8g2gl-e5/wo5-docs`: ChangeLog gains a cli v0.33.xx section, `app.tsx` keeps both dialogs. CLI 0.33.0; runtime 0.19.0 and schema 0.7 unchanged. |
| 2026-12-10 | **Merged tip verified by the PA.** The merge broke `build:e2e`: T-1 had replaced the e2e helper `emscriptenOnPath()` with `toolchainAvailable()`, which E-5's two new specs still imported. PA fixed it (`f81827b`). Then, one suite at a time with no Emscripten on `PATH`: CLI 3492, ctest 608, Wasm 9/9, designer unit 439, e2e 222, production 3/3, check-package PASS (`u8g2gl-0.33.0.tgz`), home-path guard passes, no golden changed against `main`. |
| 2026-12-10 | Asked to rename the project (proposed as E-6), the owner replied: **"ok to rename"**. E-6 and E-7 were taken (#60, #61), so PA named it **E-8**; PR #76 retitled. |
| 2026-12-10 | **Merged** by the owner: PR #76, merge commit `7fefb27`. Runtime 0.19.0, CLI 0.33.0 on `main`. Records folder renamed `e-8-hybrid-widgets`. |
