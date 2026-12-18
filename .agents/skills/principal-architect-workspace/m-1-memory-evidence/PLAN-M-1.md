# M-1: Memory evidence — measured RAM and flash, before the beta

Owner, 2026-12-18: "Approved Add a memory-measurement project (M-1) alongside A-1".

Why: the U8G2 community's first question is RAM and flash. Today `generate`'s budget
(design_spec §18) prints "unmeasured" for everything except the framebuffer and
string storage, and §18 calls real numbers a Phase 1 deliverable that never landed.

## Facts at the start (measured 2026-12-18, clang size probes)

| | 32-bit ARM | AVR | 64-bit host |
|---|---|---|---|
| `u8g2gl_obj` (every element) | 40 B | 31 B | 56 B |
| `u8g2gl_label` | 68 B | 57 B | 88 B |
| observer slot | 8 B | 4 B | — |

Binding pool default: 32 objects × 8 bindings = 256 slots (~30 B each on 32-bit,
~8 KB) whenever the generated config does not reach the runtime's own build — the
Arduino IDE case, which A-1 fixes.

## Work orders

| WO | What |
|---|---|
| WO1 | **Reference builds.** A `test/footprint/` PlatformIO project that builds each scenario's generated code (smoke, departures, settings, hybrid) plus an empty baseline (U8G2 + display, no U8G2GL) for: `esp32dev` (Arduino), `esp32-c3` (RISC-V), and RP2040 (Arduino-Pico). The U8G2GL cost is the difference from the baseline, so U8G2's own cost is never claimed as ours. |
| WO2 | **Read the linker maps.** A script attributes flash and RAM by object file and symbol to the §18 lines (runtime core, each element class, fonts, generated code, pools), and writes `test/footprint/footprint.json`, committed like a golden. |
| WO3 | **`generate` reports measured figures.** The budget uses the committed per-target table for runtime class sizes and per-slot costs, labelled "measured on <target>, runtime <version>", and keeps "unmeasured" only where nothing honest can be said (application code, custom classes). design_spec §13.7 currently forbids the generator assuming runtime sizes; this WO proposes the amendment (measured, versioned, per-target table) for your approval rather than assuming it. |
| WO4 | **CI keeps it honest.** The xtensa job rebuilds the footprint project and fails if a figure moves by more than a threshold without `footprint.json` being updated, so a size regression shows up in review. |
| WO5 | **Two more checks the analysis asked for:** a build against U8G2 2.37.1 (we pin 2.36.18; `^2.36.18` already admits 2.37), and one AVR build that records why a Uno-class board doesn't fit (the numbers for the docs, not support). |
| WO6 | **The published table:** a "Memory" page in the docs and the README table (small 128×64 screen; the departures board), each figure with its board, U8G2 version and runtime version. |

## Decisions

- **Q1, boards:** ESP32 (classic), ESP32-C3 and RP2040 (recommended). RP2040 needs
  the PlatformIO RP2040 platform and Arduino-Pico core downloaded, locally and in
  CI — needs your OK. ESP32 and AVR are already installed here.
- **Q2, the §13.7 amendment:** let `generate` report sizes from a committed,
  measured, per-target table (recommended), or keep `generate` as it is and
  publish measured figures only in the docs.
- **Q3, U8G2 2.37.1:** if it builds and the tests pass, move the pin to 2.37.1 in
  M-1 (recommended), or only record that it works.

No product behaviour changes, except `generate`'s report text (a CLI patch bump if
Q2 is yes) and the U8G2 pin (runtime patch bump if Q3 is yes).

## Order with A-1 and D-1

A-1 and M-1 run side by side (different files). D-1's WO1–WO3 (reference,
screenshot harness) can run now; its tutorials' hardware sections and the README's
memory table wait for A-1 and M-1.
