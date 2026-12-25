# M-3: styles in flash, and a guide to customising with C++

Plan: [PLAN-M-3.md](PLAN-M-3.md).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | Asked for by the owner, after the PA's measured prototype: "Yes plan it now, but I also want you to include documentation on how to customize the displays with c++ and the limitations of this and the workarounds." |
| 2026-12-25 | **Approved by the owner**, in their words: "Approve both PRs". This answered the PA's question "Approve M-3 as planned, both PRs?", put with the plan in this folder. |
| 2026-12-25 | **WO1 issued:** [WORKORDERS-M-3-WO1.md](WORKORDERS-M-3-WO1.md), from `main` @ `47785926`. WO2, the guide, is issued once WO1 is verified. |
| 2026-12-25 | **WO1 done by the worker, awaiting the PA's verification.** Runtime 0.29.10, CLI 0.47.21. Every element is 16 B smaller on a 32-bit target. No footprint app uses more RAM on any of the three boards; the new eight-screen app saves about 1.5 KB of RAM and 3.5 to 3.8 KB of flash. Smoke and hybrid gain 120 to 338 B of flash. #185's other half was kept: 1.4 to 2 KB less flash on that app. 1,755 frames of 30 projects are identical to `main`'s. Found outside the boundary and left: two rows of tutorial 1's table of generated files are out of date (`ui_fonts.cpp`, `ui_styles.cpp`). |
