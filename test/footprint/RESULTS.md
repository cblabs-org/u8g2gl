# Footprint results — raw (M-1 WO1)

Raw sizes from the reference builds in this folder ([README.md](README.md)),
then (M-1 WO2, [Attribution](#attribution-m-1-wo2)) every byte U8G2GL adds put
on one of design_spec §18's lines, from the linker maps.

Measured 2026-12-24 on the A-1 WO1c change, which removes the runtime's
built-in binding pool and shrinks a binding slot from 28 to 20 bytes. Runtime
0.29.2, CLI 0.47.3, schema 0.7, U8G2 2.36.18 (`extern/u8g2`). The first figures
here were runtime 0.26.0's, of 2026-12-18.

## How to read the tables

- **Flash** and **RAM** are PlatformIO's own figures (its `Flash:` and `RAM:`
  lines), recomputed from the toolchain's `size -A -d` output with the
  section regexes the platform defines, and equal to what the build printed for
  every env:
  - ESP32 and ESP32-C3 (one platform, one regex): Flash = `.iram0.vectors` +
    `.iram0.text` + `.dram0.data` + `.flash.text` + `.flash.rodata`; RAM = `.dram0.data` + `.dram0.bss` +
    `.noinit`.
  - RP2040 (Arduino-Pico's regex): Flash = `.boot2` + `.text` + `.data` +
    `.rodata` + `.text.align` + `.ARM.exidx`; RAM = `.data` + `.bss` + `.noinit`.
- RAM is **static** RAM only: no heap, no stacks.
- **Δ** is the difference from the baseline for the scenario's panel (**vs**):
  `baseline_ssd1306` for smoke, settings and hybrid; `baseline_ssd1322` for
  departures.
- Sizes are bytes.

## ESP32 (`esp32dev`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32dev_baseline_ssd1306` | 1028 | 63971 | 158855 | 64848 | 17091 | 7672 | 1 | **305793** | **24764** | — | — | — |
| `esp32dev_baseline_ssd1322` | 1028 | 63971 | 161483 | 65104 | 17091 | 8728 | 1 | **308677** | **25820** | — | — | — |
| `esp32dev_smoke` | 1028 | 64235 | 169443 | 65744 | 17203 | 7800 | 1 | **317653** | **25004** | +11860 | +240 | baseline_ssd1306 |
| `esp32dev_departures` | 1028 | 64235 | 176139 | 66204 | 18227 | 9968 | 1 | **325833** | **28196** | +17156 | +2376 | baseline_ssd1322 |
| `esp32dev_settings` | 1028 | 64235 | 175883 | 66416 | 18227 | 7936 | 1 | **325789** | **26164** | +19996 | +1400 | baseline_ssd1306 |
| `esp32dev_hybrid` | 1028 | 64235 | 170471 | 65488 | 17779 | 7888 | 1 | **319001** | **25668** | +13208 | +904 | baseline_ssd1306 |

## ESP32-C3 (`esp32c3`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32c3_baseline_ssd1306` | 0 | 57586 | 194958 | 70156 | 7968 | 8344 | 0 | **330668** | **16312** | — | — | — |
| `esp32c3_baseline_ssd1322` | 0 | 57586 | 197928 | 70444 | 7968 | 9400 | 0 | **333926** | **17368** | — | — | — |
| `esp32c3_smoke` | 0 | 57586 | 206290 | 70992 | 8088 | 8480 | 0 | **342956** | **16568** | +12288 | +256 | baseline_ssd1306 |
| `esp32c3_departures` | 0 | 57662 | 213422 | 71464 | 9112 | 10632 | 0 | **351660** | **19744** | +17734 | +2376 | baseline_ssd1322 |
| `esp32c3_settings` | 0 | 57658 | 213028 | 71636 | 9104 | 8608 | 0 | **351426** | **17712** | +20758 | +1400 | baseline_ssd1306 |
| `esp32c3_hybrid` | 0 | 57598 | 207514 | 70736 | 8672 | 8552 | 0 | **344520** | **17224** | +13852 | +912 | baseline_ssd1306 |

## RP2040 (`pico`)

| env | `.boot2` | `.text` | `.rodata` | `.ARM.exidx` | `.data` | `.bss` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `pico_baseline_ssd1306` | 256 | 40484 | 2172 | 0 | 4512 | 5712 | **47424** | **10224** | — | — | — |
| `pico_baseline_ssd1322` | 256 | 40548 | 2208 | 0 | 4512 | 6764 | **47524** | **11276** | — | — | — |
| `pico_smoke` | 256 | 51232 | 2860 | 0 | 4624 | 5824 | **58972** | **10448** | +11548 | +224 | baseline_ssd1306 |
| `pico_departures` | 256 | 54604 | 3052 | 0 | 5648 | 7996 | **63560** | **13644** | +16036 | +2368 | baseline_ssd1322 |
| `pico_settings` | 256 | 56600 | 3368 | 0 | 5648 | 5956 | **65872** | **11604** | +18448 | +1380 | baseline_ssd1306 |
| `pico_hybrid` | 256 | 51964 | 2536 | 0 | 5200 | 5916 | **59956** | **11116** | +12532 | +892 | baseline_ssd1306 |

## Against runtime 0.29.1

The same tree before the change (`56b0c073`), built the same day with the same
toolchains. The six baselines did not move.

| | RAM: ESP32 | ESP32-C3 | RP2040 | Flash: ESP32 | ESP32-C3 | RP2040 |
|---|---:|---:|---:|---:|---:|---:|
| smoke | -456 | -448 | -464 | +84 | +130 | +92 |
| departures | -568 | -584 | -576 | +120 | +140 | +108 |
| settings | -472 | -488 | -480 | +96 | +136 | +112 |
| hybrid | -456 | -448 | -456 | -104 | -76 | -96 |

- **RAM:** 448 B is the built-in pool, 16 slots of 28 B; the rest is 8 B for each
  slot the document declares (15 in departures), and alignment.
- **Flash:** the code is smaller. What adds to it is the assert that names the
  missing line when something binds with no pool: 210 to 250 B of
  `u8g2gl_obj.cpp` on these compilers, compiled in because Arduino builds do not
  define `NDEBUG`. A build that does gets none of it. Hybrid binds nothing, so it
  links no binding code and shows the saving alone.

## Versions

| | ESP32 | ESP32-C3 | RP2040 |
|---|---|---|---|
| Platform | pioarduino `platform-espressif32` 55.03.313 (release zip) | pioarduino `platform-espressif32` 55.03.313 (release zip) | `maxgerhardt/platform-raspberrypi` 1.20.0+sha.`b106a27` |
| Core | `framework-arduinoespressif32` 3.3.13, `-libs` 5.5.0+sha.a45de8ccca1 (ESP-IDF 5.5) | `framework-arduinoespressif32` 3.3.13, `-libs` 5.5.0+sha.a45de8ccca1 (ESP-IDF 5.5) | `framework-arduinopico` 1.60400.0+sha.`5ff4b2e` (Arduino-Pico 6.4.0; the platform pins this commit) |
| Compiler | `xtensa-esp-elf-gcc` 14.4.0 (crosstool-NG esp-14.4.0_20261030) | `riscv32-esp-elf-gcc` 14.4.0 (crosstool-NG esp-14.4.0_20261030) | `arm-none-eabi-gcc` 16.1.0 (`toolchain-rp2040-earlephilhower` 5.160100.260719) |
| Size tool | `xtensa-esp32-elf-size` | `riscv32-esp-elf-size` | `arm-none-eabi-size` |
| Board | `esp32dev` | `esp32-c3-devkitm-1` | `pico` |
| Key flags | `-Os -ffunction-sections -fdata-sections`, `-std=gnu++2a` (last of the platform's two), `-fexceptions -fno-rtti` | `-Os -ffunction-sections -fdata-sections`, `-std=gnu++2a` (last of the platform's two), `-fexceptions -fno-rtti`, `-march=rv32imc_zicsr_zifencei` | `-Os -ffunction-sections -fdata-sections`, `-std=gnu++23`, `-fno-exceptions -fno-rtti`, `-mcpu=cortex-m0plus -mthumb` |

PlatformIO Core 6.2.0; Node 26.8.1 for the CLI.

The RP2040 platform's toolchain package is fetched through a moving
`toolchain-dummy` archive rather than a fixed version, so a later install may
bring a different compiler. Record its version with each measurement.

## Commands

From the repository root:

```sh
git submodule update --init --checkout extern/u8g2
(cd cli && npm ci && npm run build)
node scripts/footprint-generate.mjs

# 2026-12-24: footprint-attribute.mjs still reads these two headers from where
# they were before A-1 WO3, one folder up. Until it is updated:
for s in smoke departures settings hybrid; do
  cp test/footprint/generated/$s/generated/{u8g2gl_generated_config.h,ui.hpp} test/footprint/generated/$s/
done

cd test/footprint
pio run -e esp32dev_baseline_ssd1306 -e esp32dev_baseline_ssd1322 \
        -e esp32dev_smoke -e esp32dev_departures -e esp32dev_settings -e esp32dev_hybrid \
        -e esp32c3_baseline_ssd1306 -e esp32c3_baseline_ssd1322 \
        -e esp32c3_smoke -e esp32c3_departures -e esp32c3_settings -e esp32c3_hybrid \
        -e pico_baseline_ssd1306 -e pico_baseline_ssd1322 \
        -e pico_smoke -e pico_departures -e pico_settings -e pico_hybrid

# Or, as on 2026-12-24, the PlatformIO MCP server's build_project on this
# folder with no environment, which runs the same 18 builds.

# Per env, the figures above:
~/.platformio/packages/toolchain-xtensa-esp-elf/bin/xtensa-esp32-elf-size -A -d .pio/build/<env>/firmware.elf
~/.platformio/packages/toolchain-riscv32-esp/bin/riscv32-esp-elf-size -A -d .pio/build/<env>/firmware.elf
~/.platformio/packages/toolchain-rp2040-earlephilhower/bin/arm-none-eabi-size -A -d .pio/build/<env>/firmware.elf
```

The RP2040 platform was installed once with
`pio pkg install -g --platform "https://github.com/maxgerhardt/platform-raspberrypi.git#b106a2793bfc7d17ad6914f17bc8c8e2ddafb723"`;
the first `pico_*` build then fetched the Arduino-Pico core and its toolchain.
The first `esp32c3_*` build fetched `toolchain-riscv32-esp` 14.4.0+20261030
and, with it, the platform's RISC-V debugger `tool-riscv32-esp-elf-gdb`
17.1.0+20260402, which the platform installs for a RISC-V board. The build does
not use it.

## Checks

- **Every build was warning-free and downloaded nothing** in the timed runs below.
- **The pool is exactly the document's** in every scenario env:
  `ui_binding_pool`, in the generated `ui.cpp`, is 20 B (smoke), 100 B
  (settings) and 300 B (departures) on all three boards, hybrid declares none,
  and no pool of the runtime's is linked. The attribution script knows the pool
  by the name it had in the runtime, so the tables below show it as
  **other: generated data**.
- **The figures are reproducible.** On 2026-12-18 a clean rebuild
  (`rm -rf .pio/build`) gave identical figures for the 12 ESP32 and RP2040 envs.
  On 2026-12-24 the six baselines came out identical to 2026-12-18's.

## Build time

A clean build of the 12 ESP32 and RP2040 envs, with the platforms and packages already
installed, took **114 s** wall-clock (PlatformIO: 1 min 54 s; 422 s user CPU)
on a 15-core Apple M5 Pro. ESP32 envs take 10 to 18 s each, RP2040 6 to 8 s.
The six ESP32-C3 envs, built clean on their own once the toolchain was
installed, took **45 s** (PlatformIO: 44.7 s; 234 s user CPU), 5.5 to 9.7 s
each, so all 18 envs take about 2 min 40 s. (Timed 2026-12-18.) Most of it is compiling U8G2's
`csrc/` (131 C files) again for every env.

## Attribution (M-1 WO2)

`node scripts/footprint-attribute.mjs` reads each env's linker map
(`.pio/build/<env>/firmware.map`) beside its baseline's and puts every byte of
the scenario's Δ on one line. It writes the result, per board and scenario, to
[footprint.json](footprint.json), which is committed like a golden: sorted keys,
no paths, no timestamps. `--check` writes nothing and exits 1 if the file
would change. `--markdown` prints the tables below.

### How a byte gets its line

- **By object file first, then by demangled symbol.** A class's members and
  vtable go to that class wherever they were emitted, because inline and
  template members are often emitted in a generated unit.
  - **Element class lines** hold only the class's members and vtable.
  - **Free functions are runtime core**, wherever they live. For example,
    `u8g2gl_partial_refresh()` is in `u8g2gl_clock.cpp`, but the core calls
    it, so a project with no clock links it too.
  - **`u8g2gl_draw.cpp`**, the primitive elements' free functions, has its
    own line.
- **Generated data, by name:**
  - `ui_obj_*` → element objects
  - `ui_subject_*` → subjects
  - `ui_style_*` → styles
  - `ui_rows_*` → collection storage
  - `ui_screen_*` → screen descriptors
  - Generated functions and constant tables → generated code
- **Subjects are split** using the template arguments in the generated `ui.hpp`
  (`u8g2gl_subject.h`):
  - observer slots: `N × u8g2gl_observer`, two pointers, so 8 B on these
    32-bit targets;
  - string storage: `MaxLen + 1`;
  - the rest is the base class's state.

  The builds carry no debug information, so the 8 B slot size is taken from the
  struct, not measured. The script checks it: every subject of one kind must
  come out with the same state size, and on all three boards it does
  (string 15 B, int 12 B, bool 8 B, time 12 B).
- **Initialised data is counted twice, as PlatformIO counts it:** in RAM, and
  as its initial image in flash. Element objects, screen descriptors and styles
  are constant-initialised into `.data`, so each costs its size in flash too.
  That flash line is **RAM initial values (.data)**.
- **Merged strings and constants are measured, not apportioned.** The map
  lists a mergeable section (`.strN.M`, `.cstN`) at its size before merging,
  which overstated `.flash.rodata` by 47–54 KB on the ESP32 targets. Its real
  cost is what the output section holds beyond every other listed input. That
  figure is exact but cannot be split by owner, so it has its own
  `unattributed:` line. `footprint.json` records the pre-merge sizes by owner
  as context (`merged_inputs_listed_before_merging`).
- **What has no §18 line is named, never folded into another line:**
  - U8G2 library code that only U8G2GL calls;
  - toolchain and framework code (newlib, libgcc, Arduino core);
  - the difference between the scenario's and the baseline's `main.cpp`;
  - alignment and padding.

  A small negative figure on one of these lines is code or padding that moved
  between builds, not a cost.
- **Per board, the lines sum exactly to the measured Δ.** The script refuses
  to write otherwise, and it cross-checks every env's totals against
  `size -A -d`.

### Attribution tables

Bytes. A line absent from a board's table is zero in every scenario.

#### `esp32dev` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 5853 | 6315 | 7200 | 5608 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 638 |
| element class: u8g2gl_button | 0 | 0 | 657 | 0 |
| element class: u8g2gl_clock | 0 | 1464 | 0 | 0 |
| element class: u8g2gl_label | 2059 | 2089 | 2110 | 2132 |
| element class: u8g2gl_progress_bar | 0 | 0 | 945 | 0 |
| element class: u8g2gl_switch | 0 | 0 | 491 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 156 | 192 | 461 | 156 |
| generated code | 340 | 1805 | 2129 | 1020 |
| RAM initial values (.data) | 116 | 1140 | 1136 | 700 |
| unattributed: U8G2 library code | 1926 | 2085 | 2637 | 1926 |
| unattributed: toolchain and framework | 723 | 1319 | 1251 | 779 |
| unattributed: application (main.cpp) | 1 | 1 | 38 | 1 |
| unattributed: merged strings and constants | 480 | 491 | 626 | 16 |
| unattributed: alignment and padding | 206 | 255 | 315 | 232 |
| **Δ (measured)** | **11860** | **17156** | **19996** | **13208** |

#### `esp32dev` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 68 | 1128 | 952 | 652 |
| subject observer slots | 8 | 120 | 40 | 0 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 39 | 39 | 72 | 38 |
| other: generated data | 20 | 300 | 100 | 0 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 9 | 5 | 19 | -2 |
| **Δ (measured)** | **240** | **2376** | **1400** | **904** |

#### `esp32c3` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 6449 | 6985 | 7994 | 6157 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 736 |
| element class: u8g2gl_button | 0 | 0 | 684 | 0 |
| element class: u8g2gl_clock | 0 | 1521 | 0 | 0 |
| element class: u8g2gl_label | 2293 | 2317 | 2331 | 2343 |
| element class: u8g2gl_progress_bar | 0 | 0 | 1014 | 0 |
| element class: u8g2gl_switch | 0 | 0 | 618 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 178 | 210 | 412 | 178 |
| generated code | 392 | 2444 | 2715 | 1332 |
| RAM initial values (.data) | 116 | 1140 | 1136 | 700 |
| unattributed: U8G2 library code | 2328 | 2498 | 3046 | 2328 |
| unattributed: toolchain and framework | 52 | 122 | 124 | 64 |
| unattributed: application (main.cpp) | -24 | -24 | 18 | -24 |
| unattributed: merged strings and constants | 496 | 512 | 660 | 28 |
| unattributed: alignment and padding | 8 | 9 | 6 | 10 |
| **Δ (measured)** | **12288** | **17734** | **20758** | **13852** |

#### `esp32c3` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 68 | 1128 | 952 | 652 |
| subject observer slots | 8 | 120 | 40 | 0 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 39 | 39 | 72 | 38 |
| other: generated data | 20 | 300 | 100 | 0 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 25 | 5 | 19 | 6 |
| **Δ (measured)** | **256** | **2376** | **1400** | **912** |

#### `pico` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 5186 | 5608 | 6434 | 4946 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 592 |
| element class: u8g2gl_button | 0 | 0 | 614 | 0 |
| element class: u8g2gl_clock | 0 | 1284 | 0 | 0 |
| element class: u8g2gl_label | 1964 | 1988 | 2004 | 2012 |
| element class: u8g2gl_progress_bar | 0 | 0 | 836 | 0 |
| element class: u8g2gl_switch | 0 | 0 | 512 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 192 | 220 | 418 | 192 |
| generated code | 261 | 1808 | 1854 | 933 |
| RAM initial values (.data) | 116 | 1140 | 1136 | 700 |
| unattributed: U8G2 library code | 1780 | 1920 | 2412 | 1780 |
| unattributed: toolchain and framework | 1496 | 1496 | 1496 | 1360 |
| unattributed: application (main.cpp) | 0 | 0 | 22 | 0 |
| unattributed: merged strings and constants | 543 | 556 | 689 | 17 |
| unattributed: alignment and padding | 10 | 16 | 21 | 0 |
| **Δ (measured)** | **11548** | **16036** | **18448** | **12532** |

#### `pico` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 68 | 1128 | 952 | 652 |
| subject observer slots | 8 | 120 | 40 | 0 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 39 | 39 | 72 | 38 |
| other: generated data | 20 | 300 | 100 | 0 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | -7 | -3 | -1 | -14 |
| **Δ (measured)** | **224** | **2368** | **1380** | **892** |

### Why one label costs ~11 KB

Smoke (one label bound to one string subject) adds 11.9 KB on ESP32, 12.3 KB on
ESP32-C3 and 11.5 KB on RP2040. design_spec §18's indicative example suggests
about 6 KB (runtime core 3.2 KB plus widgets 2.8 KB). The attribution explains
the gap.

**About 94% is fixed cost**, paid once per firmware (or once per element class
used). Only about 0.4 KB is per-use (ESP32: generated code 340 B plus the RAM
initial values 116 B):

| Smoke, flash | ESP32 | ESP32-C3 | RP2040 | cost |
|---|---:|---:|---:|---|
| runtime core | 5853 | 6449 | 5186 | fixed |
| element class: u8g2gl_label | 2059 | 2293 | 1964 | fixed, per class |
| element draw functions | 156 | 178 | 192 | fixed |
| **U8G2GL's own code** | **8068** | **8920** | **7342** | |
| U8G2 code only U8G2GL calls | 1926 | 2328 | 1780 | fixed |
| toolchain and framework | 723 | 52 | 1496 | fixed |
| merged strings and constants | 480 | 496 | 543 | mostly fixed |
| generated code + RAM initial values | 456 | 508 | 377 | per use |
| application, padding | 207 | -16 | 10 | — |

1. **U8G2GL's own code is 7.3–8.9 KB**, against §18's 6 KB. The runtime core
   alone is 5.2–6.4 KB. By source file (ESP32):
   - `u8g2gl_obj.cpp` 2072 B;
   - `u8g2gl_core.cpp` 1417 B;
   - `u8g2gl_tree.cpp` 702 B;
   - `u8g2gl_input.cpp` 307 B;
   - `u8g2gl_style.cpp` 328 B;
   - `u8g2gl_subject.cpp` 302 B;
   - `u8g2gl_timer.cpp` 198 B;
   - `u8g2gl_partial_refresh()` (in `u8g2gl_clock.cpp`) 188 B.

   Input focus and timers are linked though smoke uses neither: `ui_handler()`
   runs the timers, and screen activation manages focus.
2. **The label class (about 2 KB) is mostly animation.**
   `u8g2gl_label::tick()` and `render_animation_update()` are the two largest
   U8G2GL symbols on every board (830–880 B together). They implement
   `long_mode` scrolling, which every label links whether or not it scrolls.
3. **U8G2 code that only U8G2GL calls (1.8–2.3 KB)** has no line in §18 at
   all:
   - rounded boxes and frames (`u8g2_DrawRBox`, `u8g2_DrawRFrame`), and the
     circle and disc code they draw corners with: about 1.1–1.2 KB, or
     1.3 KB with the plain box and frame (ESP32, RP2040). Every
     project pays them: the style-border outline (`draw_style_outline()` →
     `u8g2gl_draw_frame()`) and `u8g2gl_repaint_object()` →
     `u8g2gl_draw_box()` call the rounded variants, though smoke has no border
     and no radius;
   - UTF-8 text (`u8x8_utf8_next`, `u8g2_DrawUTF8`), clip windows and partial
     display updates.
4. **The toolchain line depends on the board.**
   - On RP2040 (1.5 KB) it is almost all newlib's `snprintf` (`nano-svfprintf`
     1136 B, `snprintf` 192 B). The only caller is `u8g2gl_obj::bound_text()`,
     which formats integer bindings, so any project with a text binding links
     it, even one that binds only strings.
   - `assert()` in `u8g2gl_add_observer_internal()` (`u8g2gl_subject.cpp`)
     links newlib's `__assert_func`, plus its message strings: about 200 B on
     RP2040. Arduino builds do not define `NDEBUG`. The one in
     `u8g2gl_allocate_binding()` (`u8g2gl_obj.cpp`) adds its own strings.
   - On ESP32 and ESP32-C3 the framework baseline already links printf and
     assert, so they cost nothing more there.

**RAM is per-use and small, as §18 expects.** Smoke adds 224–256 B:
- the label object, 68 B (the size probes' figure);
- the screen descriptor, 48 B;
- the binding pool, 20 B;
- the subject, 56 B: 8 B slot, 33 B string storage, 15 B state;
- runtime state, 39 B.

Element objects scale with the screen. Departures' 18 element objects are
1128 B of RAM, and because they are constant-initialised into `.data`, about
1.1 KB of flash as well.

### Top 15 symbols U8G2GL adds, per board (smoke)

"Fixed" means paid once per firmware, or once per element class used. "Per
use" means it grows with screens and elements.

#### `esp32dev` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_label::tick(unsigned long)` | 472 | element class: u8g2gl_label | fixed |
| 2 | `u8g2gl_label::render_animation_update(U8G2&, unsigned long)` | 355 | element class: u8g2gl_label | fixed |
| 3 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 310 | runtime core | fixed |
| 4 | `u8g2_DrawRFrame` | 258 | unattributed: U8G2 library code | fixed |
| 5 | `u8g2gl_label::render(U8G2&)` | 250 | element class: u8g2gl_label | fixed |
| 6 | `u8g2_DrawRBox` | 247 | unattributed: U8G2 library code | fixed |
| 7 | `ui_handler(U8G2&)` | 243 | runtime core | fixed |
| 8 | `u8g2gl_obj::carry_descendants(long, long)` | 237 | runtime core | fixed |
| 9 | `u8g2gl_repaint_object(U8G2&, u8g2gl_obj&)` | 236 | runtime core | fixed |
| 10 | `*fill* (padding)` | 206 | unattributed: alignment and padding | fixed |
| 11 | `u8g2gl_timer_handler(unsigned long)` | 198 | runtime core | fixed |
| 12 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 195 | runtime core | fixed |
| 13 | `u8g2gl_partial_refresh(U8G2&, int, int, int, int)` | 188 | runtime core | fixed |
| 14 | `u8g2_draw_disc_section` | 187 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 186 | runtime core | fixed |

#### `esp32c3` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_label::tick(unsigned long)` | 498 | element class: u8g2gl_label | fixed |
| 2 | `u8g2gl_label::render_animation_update(U8G2&, unsigned long)` | 382 | element class: u8g2gl_label | fixed |
| 3 | `u8g2_DrawRFrame` | 338 | unattributed: U8G2 library code | fixed |
| 4 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 322 | runtime core | fixed |
| 5 | `u8g2_DrawRBox` | 310 | unattributed: U8G2 library code | fixed |
| 6 | `u8g2_draw_disc_section` | 298 | unattributed: U8G2 library code | fixed |
| 7 | `u8g2gl_label::render(U8G2&)` | 286 | element class: u8g2gl_label | fixed |
| 8 | `u8g2gl_obj::carry_descendants(long, long)` | 270 | runtime core | fixed |
| 9 | `u8g2gl_repaint_object(U8G2&, u8g2gl_obj&)` | 270 | runtime core | fixed |
| 10 | `u8g2_draw_circle_section` | 258 | unattributed: U8G2 library code | fixed |
| 11 | `ui_handler(U8G2&)` | 236 | runtime core | fixed |
| 12 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 232 | runtime core | fixed |
| 13 | `u8g2gl_partial_refresh(U8G2&, int, int, int, int)` | 212 | runtime core | fixed |
| 14 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 210 | runtime core | fixed |
| 15 | `u8g2gl_timer_handler(unsigned long)` | 208 | runtime core | fixed |

#### `pico` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `.text in libc.a(libc_a-nano-svfprintf.o)` | 1136 | unattributed: toolchain and framework | fixed |
| 2 | `u8g2gl_label::render_animation_update(U8G2&, unsigned long)` | 448 | element class: u8g2gl_label | fixed |
| 3 | `u8g2gl_label::tick(unsigned long)` | 428 | element class: u8g2gl_label | fixed |
| 4 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 258 | runtime core | fixed |
| 5 | `u8g2_DrawRFrame` | 244 | unattributed: U8G2 library code | fixed |
| 6 | `u8g2gl_label::render(U8G2&)` | 238 | element class: u8g2gl_label | fixed |
| 7 | `u8g2_DrawRBox` | 236 | unattributed: U8G2 library code | fixed |
| 8 | `u8g2gl_repaint_object(U8G2&, u8g2gl_obj&)` | 228 | runtime core | fixed |
| 9 | `u8g2gl_obj::carry_descendants(long, long)` | 218 | runtime core | fixed |
| 10 | `.text in libc.a(libc_a-snprintf.o)` | 192 | unattributed: toolchain and framework | fixed |
| 11 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 192 | runtime core | fixed |
| 12 | `u8g2gl_timer_handler(unsigned long)` | 184 | runtime core | fixed |
| 13 | `ui_handler(U8G2&)` | 180 | runtime core | fixed |
| 14 | `u8g2_draw_disc_section` | 178 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 164 | runtime core | fixed |
