# A-1 next: the Arduino IDE library, the sketch layout, and shipped examples

Owner, 2026-12-23: "Tutorial 1 and the rest of them should do an arduino example first and a
Platformio example second for builds. Should we ship the source code for them too so people can
open the code and see it?" Then: download arduino-cli and the ESP32 core on this Mac, "BUT not
right now" (low bandwidth); "do the planning for the development and move on".

Done in A-1: WO1/WO1b, the generated binding pool (#112), so capacities need no build flag.

## What I checked in the source

1. **Headers live in `include/u8g2gl/`, sources in `src/`.** Arduino's library format compiles
   and puts on the include path only `src/`. The runtime includes its own headers as
   `"u8g2gl/u8g2gl_obj.h"`, so a flattened copy with `src/u8g2gl/*.h` beside `src/*.cpp` works
   unchanged.
2. **The runtime needs C++17** (`if constexpr` in `u8g2gl_editor.h` and `u8g2gl_rows.h`). The
   ESP32 Arduino core 3.x and the RP2040 cores compile C++17 or later; classic AVR's default
   doesn't. `library.json` says `"platforms": "*"`. So `library.properties` should name its
   architectures, and an AVR user should get a clear "not supported" rather than a C++ error.
3. **Generated code and widget classes include each other across folders.** The generated
   `wd_meter_view.hpp` (in `generated/`) includes nothing from `widgets/`, but generated `ui.hpp`/
   screens include `"wd_meter.hpp"` (in `widgets/wd_meter/`), and the class includes
   `"wd_meter_view.hpp"` (in `generated/`). PlatformIO makes that work with
   `-I generated -I widgets/<name>`; the Arduino IDE has no `-I`. It compiles a sketch's root
   and its `src/` folder recursively, and nothing else. **This is the one real design question.**
4. **U8g2 is a dependency.** `library.properties` can say `depends=U8g2`; the IDE resolves that
   when installing from Library Manager, not from a ZIP. A ZIP user installs U8g2 from Library
   Manager first, and the docs say so.

## Work orders

| WO | What | Needs the download? |
|---|---|---|
| **WO2** | **The installable Arduino library.** A script (`scripts/build-arduino-library.mjs`) that writes a flattened library from the working tree: `library.properties` (name, version from the runtime's files, `depends=U8g2`, explicit `architectures`), `src/` with the headers under `src/u8g2gl/`, `examples/`, LICENSE and notices; manifests and dev files left out. It zips it as `u8g2gl-runtime-<version>.zip`. `release-version.mjs check` also checks `library.properties`'s version. Tests: the ZIP's layout, and a host compile of the flattened `src/` with only that folder on the include path (the Arduino rule). | Final check only: one `arduino-cli compile` of a sketch against the ZIP |
| **WO3a** | **Options memo, before code: the sketch layout.** How a project's generated code and widget classes sit inside a sketch so the IDE compiles them with no `-I`. Options I'd expect: (A) the generator emits **relative** includes between `generated/` and `widgets/`, and an Arduino-layout project keeps both under the sketch's `src/` (this would also drop PlatformIO's `-I` flags); (B) an Arduino layout generates into one flat `src/u8g2gl_ui/` folder with the widget classes alongside; (C) keep `-I` and tell Arduino users to copy files (rejected in advance: copies drift). For your decision. | No |
| **WO3** | **`u8g2gl init --arduino`** (or a target option) that lays out a sketch the IDE opens directly: `<name>/<name>.ino` (a starter that sets the tick, calls `ui_init`, activates the first screen, and runs `ui_handler` in `loop()`), the project files, and the generated code where the chosen option puts it. `display --snippet` gains the same complete `setup()`/`loop()` (WO4's finding 5). The designer works on an Arduino-layout project unchanged. | Final check only |
| **WO5x** | **Shipped examples.** `examples/01_FirstScreen/` … `04_LayoutCppWidget/`, one per tutorial: the `.ino`, the U8G2GL project files and the committed generated code, so each opens in the Arduino IDE (File › Examples › U8G2GL once installed), builds with PlatformIO, and opens in the designer. A check that each example's project files equal its scenario's end state, and that its generated code is current (as the reference pages are). | PlatformIO builds and `arduino-cli` builds, at the end |
| **WO4** | **CI.** A job that installs `arduino-cli` and the ESP32 core (cached), builds the ZIP and compiles every example with it; and a job that builds every example with PlatformIO, on the pinned pioarduino platform. | GitHub's network, not this Mac's |

Then, in D-1: every tutorial's "Run it on your board" becomes **Arduino IDE first, PlatformIO
second**, each a short "open the example, or do it in your own project", with the code read from
the example rather than pasted in full.

## Offline now, downloads later

- **Now, no downloads:** WO2 (all but its final `arduino-cli` check), WO3a (the memo), then WO3
  once you've chosen, and WO5x's files and consistency check. Verification on this Mac uses host
  compiles that follow the Arduino IDE's include rules; that's a strong check of the layout but
  not of the IDE itself.
- **When you're on a good connection:** download `arduino-cli` and the ESP32 core (~1 GB) here;
  run the deferred `arduino-cli` checks for WO2, WO3 and the examples; the PlatformIO example
  builds (U8g2 2.36.18 from the registry); then WO4 in CI.
- D-1 WO5 keeps going meanwhile on its step text and vignettes, with every board section held.

## Versions

- WO2 ships `library.properties` with the runtime, so it's a runtime PATCH. WO5b is taking
  runtime 0.28.1; whichever of the two merges second takes the next PATCH.
- WO3 changes generated output if it changes includes (option A), so it's a CLI PATCH and its
  goldens move, explained in its PR.
- No MINOR bump, no schema change. If WO3a's chosen option changes the project file layout, I'll
  bring that back to you before code.

## Decisions

- **Q1:** go ahead with WO2 and WO3a now, offline, with the `arduino-cli` checks deferred until
  you're on a good connection (recommended).
- **Q2:** `library.properties` `architectures=esp32,rp2040,mbed_rp2040` to start, the boards the
  tutorials and M-1 cover, with STM32 added once someone builds it (recommended); or `*`.
- **Q3:** the examples are numbered after the tutorials (`01_FirstScreen` …), so the Examples
  menu reads in tutorial order (recommended).
