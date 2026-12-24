# A-1: Arduino IDE support

**Status: APPROVED by the owner 2026-12-18 ("Approve all three": D-1, A-1 and M-1 as planned, every decision as recommended).**

**Plan:** [PLAN-A-1.md](PLAN-A-1.md) (the Arduino addendum to D-1's plan).
**Base:** U8G2GL `origin/main` @ `10d604bd`.
**Source:** the owner, 2026-12-18: "can we make the tutorials work for arduino users too - since much of his userbase seems to be arduino based?". Settles design_spec Q-18.

## Approved scope

- **WO1:** how the generated capacities reach the runtime without build flags — options put to the owner as a decision **before any code**.
- **WO2:** a flattened Arduino ZIP library built by a script per release (Library Manager stays out of scope).
- **WO3:** `u8g2gl init` gets an Arduino option that lays the project out as a sketch, with a starter `.ino`.
- **WO4:** CI compiles a scenario's generated project with `arduino-cli` for an ESP32 (downloads of `arduino-cli` and the ESP32 core approved with the plan).
- Classic 8-bit AVR stays out of scope (design_spec D-1), stated up front in the docs.

## Status log

| Date | Event |
|---|---|
| 2026-12-18 | Plan drafted as D-1's Arduino addendum. |
| 2026-12-18 | **Approved.** Owner, verbatim: "Approve all three". WO1 (options) started by the PA. |
| 2026-12-18 | WO1 options written ([A-1-WO1-OPTIONS.md](A-1-WO1-OPTIONS.md)): only the binding pool in `src/u8g2gl_obj.cpp` needs the generated capacity inside the library; without the build flag it defaults to 256 × 28 B ≈ 7 KB on 32-bit ARM. |
| 2026-12-18 | **Decided.** Owner, verbatim: "Approve as recommended" — **option A** (the generated code owns the binding pool and hands it to the runtime at init), **Q2a** (a 16-slot built-in fallback pool for code that doesn't use the generator), **Q3: runtime 0.27.0**. WO1b issued. |
| 2026-12-18 | **WO1b verified by the PA** after merging main (#109, #110) and renumbering the CLI to **0.45.4**: ctest 796, Wasm pass, CLI 3,853 + lint, designer unit 500, e2e 259, production 3, scenarios 4/4, check-package PASS (u8g2gl-0.45.4). Runtime 0.27.0. |
| 2026-12-23 | **Next phase planned** ([PLAN-A-1-NEXT.md](PLAN-A-1-NEXT.md)) after the owner asked for "an arduino example first and a Platformio example second for builds" and shipped example source. WO2 (installable library ZIP), WO3a (sketch-layout memo), WO3 (`init --arduino`), shipped examples, WO4 (CI). The `arduino-cli` + ESP32 core download on this Mac is approved but deferred: owner "would like to download it on this mac BUT not right now" (low bandwidth). |
| 2026-12-23 | **Approved.** Owner, verbatim: "Approve as planned" — WO2 and WO3a start now, offline, with the `arduino-cli` checks deferred; Q2 `architectures=esp32,rp2040,mbed_rp2040`; Q3 examples numbered after the tutorials. WO2 issued; the PA writes WO3a. |
| 2026-12-23 | **WO2 verified by the PA** at `b0e392a3`: build-arduino-library tests 13/13, release-version 41/41, two ZIP builds identical (sha1 `3c6f7e19…`), host compile 19/19 units, `library.properties` read (names only, `architectures=esp32,rp2040,mbed_rp2040`, `depends=U8g2`), check-home-paths and check-source-headers clean, CLI 3,947/3,947, ctest 800/800 (1 skipped as usual). The worker departed from the text with reason: no header move (L-1b already put everything under `src/`), and `library.properties` is generated rather than committed. `arduino-cli` check deferred to a good connection. Versions runtime 0.28.2 / CLI 0.46.3 assume WO5b (0.28.1 / 0.46.2) merges first. |
| 2026-12-23 | **WO3a memo written by the PA** ([A-1-WO3a-LAYOUT-OPTIONS.md](A-1-WO3a-LAYOUT-OPTIONS.md)). The owner asked why the folder would be `src/` rather than `u8g2gl/`; the Arduino IDE compiles only the sketch root and `src/`, so the memo was revised to put the project in **`src/u8g2gl/`**. |
| 2026-12-23 | **Decided.** Owner, verbatim: "proceed", answering "go ahead with WO3 using the project in `src/u8g2gl/`, relative includes, and `init --arduino` and `--platformio`": **L1 (`src/u8g2gl/`), I1 (relative includes both ways), Q3 (`--arduino` and `--platformio`, plain `init` unchanged)**. WO3 issued. |
| 2026-12-24 | **Fallback pool revisited; Q2a reversed to Q2b.** Owner, verbatim: "ok - 450 bytes more RAM is a lot for a fall-back right?   Can we revist that decision please and look at efficiency options given the sensitity of our audience to memory usage." The PA measured it (448 B: 64% of the RAM U8G2GL adds to smoke, 15% of departures') and proposed removing it, with a helper for hand-written code, a debug-build message and docs, plus packing the binding descriptor and updating the published figures in the same PR, and a separate write-up of the label options. Owner, verbatim, to "Remove the built-in fallback pool completely?": "Yes, remove it". WO1c issued (runtime 0.29.2, CLI 0.47.3). |
| 2026-12-24 | **WO1c implemented** (worker; PA verification pending). No built-in pool; `U8G2GL_SET_BINDING_POOL(n)` for hand-written code; with no pool a bind returns `false`, and in a library built with `U8G2GL_DEBUG` (off by default, amendment 1) stops with a message naming the macro. A slot is 20 bytes on 32-bit, from 28. Footprint against 0.29.1, on the three boards: RAM down 448 to 584 B in every scenario, flash down 76 to 172 B. Runtime 0.29.2, CLI 0.47.3. |
| 2026-12-24 | **WO1c verified by the PA** at `f218ecdd`: diff reviewed; ctest 889 from a fresh build (1 skipped, 32-bit only), CLI suite 4,129/4,129, static checks clean. Real ESP32 builds with arduino-cli against the 0.29.2 ZIP, no warnings: a generated project (RAM 25,012), a hand-written sketch using `U8G2GL_SET_BINDING_POOL(4)`, and the generated project with `U8G2GL_DEBUG`, where the message is linked (it is absent without it). Nothing run on a board. **Finding, older than this change:** a sketch that includes `<u8g2gl.h>` without `<U8g2lib.h>` first fails with `'u8g2_uint_t' was not declared`, because the `__has_include` guard stops the Arduino IDE finding U8g2. |
