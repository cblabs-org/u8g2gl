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
| 2026-12-24 | **Deferred real builds done by the PA** at `a4928b16`. Owner, verbatim: "connection is good grab i tnow". The 1 GB core was already installed with the Arduino IDE (`arduino-cli` 1.6.0, `esp32:esp32` 3.3.8); only U8g2 2.36.18 and the library index were fetched, into the git-ignored `tmp/arduino-cli`. For `esp32:esp32:esp32`: HostSketch against `u8g2gl-runtime-0.29.0.zip` builds with no warnings; an `init --arduino` starter, with its display chosen and pins filled in, builds. An `init --platformio` starter builds through the MCP (55.03.313). Nothing flashed. **Finding, open:** with `--warnings all` the `.ino` starter gets four "redefined" warnings (`U8G2GL_MAX_*`), because it includes `<u8g2gl.h>` before the generated config; harmless, since only `.cpp` files use those macros. |
| 2026-12-24 | **Footprint re-measured** (18/18 envs build; baselines byte-identical to `test/footprint/RESULTS.md`). Every scenario uses 436–464 B more RAM, 448 B of it the 16-slot fallback pool decided on 2026-12-18 (`s_builtin_pool`, by `nm`), and 204–1560 B more flash. **Open:** `RESULTS.md` and `footprint.json` still hold the older figures. |
