# M-2: pay only for what you use

**Parent:** M-1 (memory evidence) and issue #114. **Base:** `main` @ `6d7dfd4a`.
**Worktree:** `../U8G2GL-m2`. **Plan:** [PLAN-M-2.md](PLAN-M-2.md). Four work orders, one PR each
to main, in order, merge commits.

## Owner approval

The owner asked, 2026-12-24:

> "ok - we shoudl add issue https://github.com/cblabs-org/u8g2gl/issues/114 and assess the impact
> on the label.  Label's are almost guaranteed to be in any design - so basic, and rarely will it
> use the advanced functionality, so a way to pare out functions that are not used when generating
> is a good idea.  Are there occasions when a user may reach into generated code and want to force
> inclusion even when not used in the design?"

The PA answered and asked "Plan this as a project covering the label and all of issue 114?":

> "Yes, plan it"

The PA put PLAN-M-2.md to the owner with its four PRs and asked "Do you approve M-2 as planned,
all four PRs?":

> "approved"

This approves the decomposition in PLAN-M-2.md: WO1 to WO4.

## Status log

| Date | Entry |
|---|---|
| 2026-12-24 | M-2 approved (above). WO1 issued: [WORKORDERS-M-2-WO1.md](WORKORDERS-M-2-WO1.md). |
| 2026-12-24 | WO1 implemented on `u8g2gl-m2/wo1-label-classes` and **stopped at a stop condition**: flash rises by 24 to 116 bytes in 7 of the 12 scenario builds, all of which link both label classes. It falls 1,624 to 1,868 in smoke, which scrolls nothing, and RAM falls in all 12. `RESULTS.md` and `footprint.json` still hold the figures from before, pending a decision. |
| 2026-12-24 | **WO1 reviewed by the PA** at `a79048af`; it had stopped at "a scenario's flash rises" (+24 to +116 bytes in 7 of 12 builds; RAM 112 to 208 lower in the same builds, and flash 1,624 to 1,868 lower where nothing scrolls). The PA accepts the rise: Amendment 1. Main (#148) merged in. |
| 2026-12-24 | Amendment 1 carried out: `footprint-attribute` counts a manifest's `<variant>` classes as element classes, the 18 envs are rebuilt on the merged tree and `RESULTS.md` and `footprint.json` regenerated, with the figures of the first build. |
| 2026-12-24 | Footprint measured again after main (#151, #152) was merged in, as runtime 0.29.4 and CLI 0.47.6. Against 0.29.3 built the same day, the split's own effect is RAM 112 to 208 bytes lower and flash -62 to +120 where both label classes are used, and RAM 16 and flash 1,612 to 1,852 lower where nothing scrolls. |
| 2026-12-24 | **WO1 verified by the PA.** Main merged again (#151 to #153); #153 took CLI 0.47.6, so WO1 ships as runtime 0.29.4, CLI 0.47.7. #153 changes only the designer, so the generator, its goldens and the footprint builds are unaffected; the footprint's CLI stamp was moved to 0.47.7 without rebuilding. |
| 2026-12-24 | WO1 merged as #155. WO2 issued: [WORKORDERS-M-2-WO2.md](WORKORDERS-M-2-WO2.md). The owner on RAM: "ram is more precious than flash, bytes matter in ram esp for the smaller devices." WO2 therefore may not raise RAM in any build. |
| 2026-12-24 | WO2 **stopped at a stop condition** before any runtime change, with only tests committed: `drawRFrame` at radius 0 matches `drawFrame` in colours 0 and 1 but never in xor, where it leaves the four corners alone and `drawFrame` inverts them (`test_square_frame.cpp`). Square borders in xor would change pixels, so design item 4 needs a decision. |
| 2026-12-24 | **WO2 stopped twice, rightly:** `drawFrame` and `drawRFrame` differ in xor, and the timer hook saves under 200 bytes. The PA confirmed the first in `u8g2_box.c` and `u8g2_circle.c`. **The owner chose, from the PA's options:** "Fill the corners (Recommended)" for square xor borders, and "Add it to this PR (Recommended)" for moving the rest of each screen's record to flash, which widens the approved WO2. The PA keeps the timer hook for its RAM. Amendment 1 issued. |
| 2026-12-24 | WO2 **implemented** under Amendment 1 as runtime 0.29.5, CLI 0.47.9. Against 0.29.4, RAM falls in all 12 scenario builds, by 32 to 136 bytes, and flash in all 12: by 1,860 to 2,760 where a design has no radius and no focus ring, by 90 to 184 in settings, which uses both. Descriptors are in flash on all three boards. The PA added, after a question from the owner, a tested route for C++ that changes a screen at run time: point it at an edited copy in RAM while it is not active. Awaiting review. |
| 2026-12-24 | **WO2 verified by the PA** with main (#156) merged in: ctest, the CLI suite and the static checks pass. ESP32 sketches: a one-label app links none of the three features (flash -2,200, RAM -56 against WO1), one using a timer and `set_radius()` links both, a screen pointed at an edited RAM copy compiles, and writing the generated descriptor does not. |
| 2026-12-24 | WO2 merged as #157, CI green. WO3 issued: [WORKORDERS-M-2-WO3.md](WORKORDERS-M-2-WO3.md). The PA extended the integer routine to the clock, the percentage bar and the log, which the plan had left on `snprintf`. |
| 2026-12-24 | WO3 **implemented** as runtime 0.29.6, CLI 0.47.10. Against 0.29.5, no build's RAM changes. Flash falls by 1,304 to 1,800 bytes in all four RP2040 scenarios, none of which links `snprintf` now, and by 24 to 304 in six of the eight ESP32 and ESP32-C3 ones; hybrid rises by 24 on both. The test suite now compiles its runtimes with `U8G2GL_DEBUG`, so an observer overflow still stops a test. Awaiting review. |
| 2026-12-24 | **WO3 verified by the PA:** ctest (971), the CLI suite and the static checks pass. ESP32 sketches: the one-label app loses another 532 bytes of flash at the same RAM; hand-written bindings with and without a format compile with no warnings, and the overflow text is in neither firmware. |
| 2026-12-24 | WO3 merged as #158, CI green. Offered simple number formats (such as `"%d°C"`) without `snprintf`, the owner decided: "No, let's leave that until we have a clear need for it." WO4 issued: [WORKORDERS-M-2-WO4.md](WORKORDERS-M-2-WO4.md). |
| 2026-12-24 | WO4 **stopped at a stop condition** before any code: an unused feature is already linked. On ESP32 a screen with three or more square `<u8g2gl_box>` elements links the rounded drawing, because GCC 14.4 at `-Os` stops inlining `u8g2gl_draw_box()` from the third call. In smoke plus three square boxes that is 1,580 bytes of flash; RAM is unchanged. ESP32-C3 and RP2040 are not affected, and neither is the host clang, so the planned host guard would pass on a Mac. Fixing it means changing `src/draw/u8g2gl_draw.h` or generated output, both outside the boundary. Needs a decision. |
| 2026-12-24 | The PA reproduced the finding, widened WO4 to fix it (a defect in WO2's approved outcome) and resumed the worker: Amendment 1 in [WORKORDERS-M-2-WO4.md](WORKORDERS-M-2-WO4.md). |
| 2026-12-24 | WO4 **implemented** under Amendment 1 as runtime 0.29.7, CLI 0.47.11. `generate` reports the five optional features with their causes; `test/feature_link/` links 32 programs and compares their symbols with one committed list, which the CLI's report is tested against too. The guard found a second trap of the same kind, fixed as small: Clang replaced the pointer to the rounded drawing with a direct call, so every Mac-built program linked it; the pointer is now `volatile`. Against 0.29.6, ESP32 flash rises by 4 to 8 bytes in the four scenarios and nothing else moves. Awaiting review. |
| 2026-12-25 | **WO4 verified by the PA:** ctest (1003, the 32 link programs included), the CLI suite (4,253) and the static checks pass. ESP32 with arduino-cli: twelve square boxes add 180 bytes of flash, no RAM and no rounded code. Building `test/xtensa` on 55.03.311 swapped the shared PlatformIO packages the 55.03.313 builds use, by download; one pin for both would stop that (follow-up). |
| 2026-12-25 | **M-2 finished:** WO4 merged as #159, CI green, issue #114 closed. Its follow-up, one ESP32 platform release for `test/xtensa` and `test/footprint`, was proposed to the owner as "a small fix I'd make first"; owner: "merged 159, proceed". Done by the PA on `u8g2gl-c4/one-esp32-platform`, with a test holding the pins equal. |
