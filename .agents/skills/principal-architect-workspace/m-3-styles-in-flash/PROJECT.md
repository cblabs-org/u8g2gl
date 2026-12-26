# M-3: styles in flash, and a guide to customising with C++

Plan: [PLAN-M-3.md](PLAN-M-3.md).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | Asked for by the owner, after the PA's measured prototype: "Yes plan it now, but I also want you to include documentation on how to customize the displays with c++ and the limitations of this and the workarounds." |
| 2026-12-25 | **Approved by the owner**, in their words: "Approve both PRs". This answered the PA's question "Approve M-3 as planned, both PRs?", put with the plan in this folder. |
| 2026-12-25 | **WO1 issued:** [WORKORDERS-M-3-WO1.md](WORKORDERS-M-3-WO1.md), from `main` @ `47785926`. WO2, the guide, is issued once WO1 is verified. |
| 2026-12-25 | **WO1 done by the worker, awaiting the PA's verification.** Runtime 0.29.10, CLI 0.47.21. Every element is 16 B smaller on a 32-bit target. No footprint app uses more RAM on any of the three boards; the new eight-screen app saves about 1.5 KB of RAM and 3.5 to 3.8 KB of flash. Smoke and hybrid gain 120 to 338 B of flash. #185's other half was kept: 1.4 to 2 KB less flash on that app. 1,755 frames of 30 projects are identical to `main`'s. Found outside the boundary and left: two rows of tutorial 1's table of generated files are out of date (`ui_fonts.cpp`, `ui_styles.cpp`). |
| 2026-12-25 | **WO1 verified by the PA.** On the worker's final commit: 1,021 C++ tests (1 skipped, 32-bit only), 4,458 CLI tests, 563 designer unit tests, lint, script tests and the document checks. After merging `main` (infrastructure files only) and correcting tutorial 1's file table: 41 style, focus and panel browser tests in Chromium, and the CLI's catalogue and architecture tests. With `arduino-cli` for ESP32, the departures example is 320 B of RAM and 860 B of flash smaller than on `main`; applying, changing and clearing a style compiles; `set_font()` on an element and a temporary style are refused with the intended messages. |
| 2026-12-25 | **WO1 moved to CLI 0.47.22**: cblabs-org/u8g2gl#192 merged first and took 0.47.21. `main` merged in; only `ChangeLog` conflicted. The CLI and designer suites were run again. |
| 2026-12-25 | **cblabs-org/u8g2gl#194's `cpp-tests` failed on Linux only**, at `FeatureLink.design/unused_style`: the test build compiled U8G2's fonts without a section each, so GNU ld kept every font. Firmware builds have the flag, and the departures ESP32 build holds only its own font. Flag added in `test/CMakeLists.txt`; reproduced and shown fixed with the ESP32 toolchain's GNU ld. |
| 2026-12-25 | **WO1 moved to CLI 0.47.23**: cblabs-org/u8g2gl#195 merged first and took 0.47.22. Only `ChangeLog` conflicted. |
| 2026-12-25 | **Three small fixes added to WO1's PR**, at the owner's suggestion: "want to include the other tweaks there too?", answering the PA's question whether to fix them. A new C++ widget's starter `.cpp` includes `U8g2lib.h`; the `padding` and `valign` help says which elements use them. |
