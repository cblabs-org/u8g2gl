# Footprint results — raw (M-1 WO1)

Raw sizes from the reference builds in this folder ([README.md](README.md)),
then (M-1 WO2, [Attribution](#attribution-m-1-wo2)) every byte U8G2GL adds put
on one of design_spec §18's lines, from the linker maps.

Measured 2026-12-18 at `b8fba725` (the branch's base, `main` @ `10d604bd`, plus
the M-1 records). Runtime 0.26.0, CLI 0.45.0, schema 0.7, U8G2 2.36.18
(`extern/u8g2`).

## How to read the tables

- **Flash** and **RAM** are PlatformIO's own figures (its `Flash:` and `RAM:`
  lines), recomputed from the toolchain's `size -A -d` output with the
  section regexes the platform defines, and equal to what `pio run` printed for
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
| `esp32dev_smoke` | 1028 | 64235 | 169127 | 65504 | 17203 | 7792 | 1 | **317097** | **24996** | +11304 | +232 | baseline_ssd1306 |
| `esp32dev_departures` | 1028 | 64235 | 175847 | 65948 | 18227 | 10072 | 1 | **325285** | **28300** | +16608 | +2480 | baseline_ssd1322 |
| `esp32dev_settings` | 1028 | 64235 | 174447 | 66160 | 18227 | 7960 | 1 | **324097** | **26188** | +18304 | +1424 | baseline_ssd1306 |
| `esp32dev_hybrid` | 1028 | 64235 | 170363 | 65472 | 17779 | 7904 | 1 | **318877** | **25684** | +13084 | +920 | baseline_ssd1306 |

## ESP32-C3 (`esp32c3`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32c3_baseline_ssd1306` | 0 | 57586 | 194958 | 70156 | 7968 | 8344 | 0 | **330668** | **16312** | — | — | — |
| `esp32c3_baseline_ssd1322` | 0 | 57586 | 197928 | 70444 | 7968 | 9400 | 0 | **333926** | **17368** | — | — | — |
| `esp32c3_smoke` | 0 | 57586 | 205898 | 70744 | 8088 | 8464 | 0 | **342316** | **16552** | +11648 | +240 | baseline_ssd1306 |
| `esp32c3_departures` | 0 | 57662 | 213116 | 71208 | 9112 | 10752 | 0 | **351098** | **19864** | +17172 | +2496 | baseline_ssd1322 |
| `esp32c3_settings` | 0 | 57658 | 211792 | 71372 | 9104 | 8632 | 0 | **349926** | **17736** | +19258 | +1424 | baseline_ssd1306 |
| `esp32c3_hybrid` | 0 | 57598 | 207346 | 70720 | 8672 | 8576 | 0 | **344336** | **17248** | +13668 | +936 | baseline_ssd1306 |

## RP2040 (`pico`)

| env | `.boot2` | `.text` | `.rodata` | `.ARM.exidx` | `.data` | `.bss` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `pico_baseline_ssd1306` | 256 | 40484 | 2172 | 0 | 4512 | 5712 | **47424** | **10224** | — | — | — |
| `pico_baseline_ssd1322` | 256 | 40548 | 2208 | 0 | 4512 | 6764 | **47524** | **11276** | — | — | — |
| `pico_smoke` | 256 | 50888 | 2612 | 0 | 4624 | 5824 | **58380** | **10448** | +10956 | +224 | baseline_ssd1306 |
| `pico_departures` | 256 | 54332 | 2800 | 0 | 5648 | 8108 | **63036** | **13756** | +15512 | +2480 | baseline_ssd1322 |
| `pico_settings` | 256 | 55464 | 3112 | 0 | 5648 | 5988 | **64480** | **11636** | +17056 | +1412 | baseline_ssd1306 |
| `pico_hybrid` | 256 | 51828 | 2520 | 0 | 5200 | 5936 | **59804** | **11136** | +12380 | +912 | baseline_ssd1306 |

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

cd test/footprint
pio run -e esp32dev_baseline_ssd1306 -e esp32dev_baseline_ssd1322 \
        -e esp32dev_smoke -e esp32dev_departures -e esp32dev_settings -e esp32dev_hybrid \
        -e esp32c3_baseline_ssd1306 -e esp32c3_baseline_ssd1322 \
        -e esp32c3_smoke -e esp32c3_departures -e esp32c3_settings -e esp32c3_hybrid \
        -e pico_baseline_ssd1306 -e pico_baseline_ssd1322 \
        -e pico_smoke -e pico_departures -e pico_settings -e pico_hybrid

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
- **The generated capacities reached the runtime** in every scenario env:
  `s_binding_pool` is 28 B (smoke, hybrid), 140 B (settings) and 420 B
  (departures) on all three boards, not the 6144 B the defaults give.
- **The figures are reproducible.** A clean rebuild (`rm -rf .pio/build`) gave
  identical figures for the 12 ESP32 and RP2040 envs. The ESP32-C3 figures
  are from a clean build, and equal what `pio run` printed for each env.

## Build time

A clean build of the 12 ESP32 and RP2040 envs, with the platforms and packages already
installed, took **114 s** wall-clock (PlatformIO: 1 min 54 s; 422 s user CPU)
on a 15-core Apple M5 Pro. ESP32 envs take 10 to 18 s each, RP2040 6 to 8 s.
The six ESP32-C3 envs, built clean on their own once the toolchain was
installed, took **45 s** (PlatformIO: 44.7 s; 234 s user CPU), 5.5 to 9.7 s
each, so all 18 envs take about 2 min 40 s. Most of it is compiling U8G2's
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
| runtime core | 5558 | 6075 | 6957 | 5508 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 630 |
| element class: u8g2gl_button | 0 | 0 | 681 | 0 |
| element class: u8g2gl_clock | 0 | 1456 | 0 | 0 |
| element class: u8g2gl_label | 2051 | 2081 | 2102 | 2124 |
| element class: u8g2gl_progress_bar | 0 | 0 | 933 | 0 |
| element class: u8g2gl_switch | 0 | 0 | 459 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 156 | 192 | 172 | 156 |
| generated code | 327 | 1792 | 2092 | 1020 |
| RAM initial values (.data) | 116 | 1140 | 1136 | 700 |
| unattributed: U8G2 library code | 1926 | 2085 | 1926 | 1926 |
| unattributed: toolchain and framework | 719 | 1295 | 1123 | 775 |
| unattributed: application (main.cpp) | 1 | 1 | 38 | 1 |
| unattributed: merged strings and constants | 241 | 252 | 387 | 16 |
| unattributed: alignment and padding | 209 | 239 | 298 | 228 |
| **Δ (measured)** | **11304** | **16608** | **18304** | **13084** |

#### `esp32dev` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 68 | 1128 | 952 | 652 |
| subject observer slots | 8 | 120 | 40 | 0 |
| binding pool | 28 | 420 | 140 | 28 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 30 | 30 | 63 | 30 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 2 | -2 | 12 | -6 |
| **Δ (measured)** | **232** | **2480** | **1424** | **920** |

#### `esp32c3` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 6097 | 6727 | 7772 | 6013 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 728 |
| element class: u8g2gl_button | 0 | 0 | 708 | 0 |
| element class: u8g2gl_clock | 0 | 1501 | 0 | 0 |
| element class: u8g2gl_label | 2261 | 2293 | 2301 | 2311 |
| element class: u8g2gl_progress_bar | 0 | 0 | 1004 | 0 |
| element class: u8g2gl_switch | 0 | 0 | 580 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 178 | 210 | 192 | 178 |
| generated code | 376 | 2428 | 2673 | 1332 |
| RAM initial values (.data) | 116 | 1140 | 1136 | 700 |
| unattributed: U8G2 library code | 2328 | 2498 | 2328 | 2328 |
| unattributed: toolchain and framework | 52 | 122 | 124 | 64 |
| unattributed: application (main.cpp) | -24 | -24 | 18 | -24 |
| unattributed: merged strings and constants | 252 | 268 | 416 | 28 |
| unattributed: alignment and padding | 12 | 9 | 6 | 10 |
| **Δ (measured)** | **11648** | **17172** | **19258** | **13668** |

#### `esp32c3` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 68 | 1128 | 952 | 652 |
| subject observer slots | 8 | 120 | 40 | 0 |
| binding pool | 28 | 420 | 140 | 28 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 30 | 30 | 63 | 30 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 10 | 14 | 12 | 10 |
| **Δ (measured)** | **240** | **2496** | **1424** | **936** |

#### `pico` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 4860 | 5364 | 6190 | 4822 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 584 |
| element class: u8g2gl_button | 0 | 0 | 638 | 0 |
| element class: u8g2gl_clock | 0 | 1272 | 0 | 0 |
| element class: u8g2gl_label | 1948 | 1972 | 1988 | 1996 |
| element class: u8g2gl_progress_bar | 0 | 0 | 828 | 0 |
| element class: u8g2gl_switch | 0 | 0 | 484 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 192 | 220 | 206 | 192 |
| generated code | 245 | 1792 | 1814 | 933 |
| RAM initial values (.data) | 116 | 1140 | 1136 | 700 |
| unattributed: U8G2 library code | 1780 | 1920 | 1780 | 1780 |
| unattributed: toolchain and framework | 1496 | 1496 | 1496 | 1360 |
| unattributed: application (main.cpp) | 0 | 0 | 22 | 0 |
| unattributed: merged strings and constants | 305 | 318 | 451 | 17 |
| unattributed: alignment and padding | 14 | 18 | 23 | -4 |
| **Δ (measured)** | **10956** | **15512** | **17056** | **12380** |

#### `pico` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 68 | 1128 | 952 | 652 |
| subject observer slots | 8 | 120 | 40 | 0 |
| binding pool | 28 | 420 | 140 | 28 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 30 | 30 | 63 | 30 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | -6 | -2 | 0 | -14 |
| **Δ (measured)** | **224** | **2480** | **1412** | **912** |

### Why one label costs ~11 KB

Smoke (one label bound to one string subject) adds 11.3 KB on ESP32, 11.6 KB on
ESP32-C3 and 11.0 KB on RP2040. design_spec §18's indicative example suggests
about 6 KB (runtime core 3.2 KB plus widgets 2.8 KB). The attribution explains
the gap.

**About 94% is fixed cost**, paid once per firmware (or once per element class
used). Only about 0.4 KB is per-use (ESP32: generated code 327 B plus the RAM
initial values 116 B):

| Smoke, flash | ESP32 | ESP32-C3 | RP2040 | cost |
|---|---:|---:|---:|---|
| runtime core | 5558 | 6097 | 4860 | fixed |
| element class: u8g2gl_label | 2051 | 2261 | 1948 | fixed, per class |
| element draw functions | 156 | 178 | 192 | fixed |
| **U8G2GL's own code** | **7765** | **8536** | **7000** | |
| U8G2 code only U8G2GL calls | 1926 | 2328 | 1780 | fixed |
| toolchain and framework | 719 | 52 | 1496 | fixed |
| merged strings and constants | 241 | 252 | 305 | mostly fixed |
| generated code + RAM initial values | 443 | 492 | 361 | per use |
| application, padding | 210 | -12 | 14 | — |

1. **U8G2GL's own code is 7.0–8.5 KB**, against §18's 6 KB. The runtime core
   alone is 4.9–6.1 KB. By source file (ESP32):
   - `u8g2gl_obj.cpp` 1781 B;
   - `u8g2gl_core.cpp` 1539 B;
   - `u8g2gl_tree.cpp` 702 B;
   - `u8g2gl_input.cpp` 353 B;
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
     RP2040. Arduino builds do not define `NDEBUG`.
   - On ESP32 and ESP32-C3 the framework baseline already links printf and
     assert, so they cost nothing more there.

**RAM is per-use and small, as §18 expects.** Smoke adds 224–240 B:
- the label object, 68 B (the size probes' figure);
- the screen descriptor, 48 B;
- the binding pool, 28 B;
- the subject, 56 B: 8 B slot, 33 B string storage, 15 B state;
- runtime state, 30 B.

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
| 5 | `u8g2_DrawRBox` | 247 | unattributed: U8G2 library code | fixed |
| 6 | `u8g2gl_label::render(U8G2&)` | 246 | element class: u8g2gl_label | fixed |
| 7 | `ui_handler(U8G2&)` | 243 | runtime core | fixed |
| 8 | `u8g2gl_obj::carry_descendants(long, long)` | 241 | runtime core | fixed |
| 9 | `u8g2gl_repaint_object(U8G2&, u8g2gl_obj&)` | 236 | runtime core | fixed |
| 10 | `*fill* (padding)` | 209 | unattributed: alignment and padding | fixed |
| 11 | `u8g2gl_timer_handler(unsigned long)` | 198 | runtime core | fixed |
| 12 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 195 | runtime core | fixed |
| 13 | `u8g2gl_partial_refresh(U8G2&, int, int, int, int)` | 188 | runtime core | fixed |
| 14 | `u8g2_draw_disc_section` | 187 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 186 | runtime core | fixed |

#### `esp32c3` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_label::tick(unsigned long)` | 496 | element class: u8g2gl_label | fixed |
| 2 | `u8g2gl_label::render_animation_update(U8G2&, unsigned long)` | 380 | element class: u8g2gl_label | fixed |
| 3 | `u8g2_DrawRFrame` | 338 | unattributed: U8G2 library code | fixed |
| 4 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 322 | runtime core | fixed |
| 5 | `u8g2_DrawRBox` | 310 | unattributed: U8G2 library code | fixed |
| 6 | `u8g2_draw_disc_section` | 298 | unattributed: U8G2 library code | fixed |
| 7 | `u8g2gl_repaint_object(U8G2&, u8g2gl_obj&)` | 276 | runtime core | fixed |
| 8 | `u8g2gl_label::render(U8G2&)` | 272 | element class: u8g2gl_label | fixed |
| 9 | `u8g2gl_obj::carry_descendants(long, long)` | 270 | runtime core | fixed |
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
| 6 | `u8g2_DrawRBox` | 236 | unattributed: U8G2 library code | fixed |
| 7 | `u8g2gl_repaint_object(U8G2&, u8g2gl_obj&)` | 228 | runtime core | fixed |
| 8 | `u8g2gl_label::render(U8G2&)` | 226 | element class: u8g2gl_label | fixed |
| 9 | `u8g2gl_obj::carry_descendants(long, long)` | 218 | runtime core | fixed |
| 10 | `.text in libc.a(libc_a-snprintf.o)` | 192 | unattributed: toolchain and framework | fixed |
| 11 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 192 | runtime core | fixed |
| 12 | `u8g2gl_timer_handler(unsigned long)` | 184 | runtime core | fixed |
| 13 | `ui_handler(U8G2&)` | 180 | runtime core | fixed |
| 14 | `u8g2_draw_disc_section` | 178 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 164 | runtime core | fixed |
