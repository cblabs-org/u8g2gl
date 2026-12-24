# Footprint results — raw (M-1 WO1)

Raw sizes from the reference builds in this folder ([README.md](README.md)),
then (M-1 WO2, [Attribution](#attribution-m-1-wo2)) every byte U8G2GL adds put
on one of design_spec §18's lines, from the linker maps.

Measured 2026-12-24 on the M-2 WO1 change, which gives a label that scrolls a
class of its own. Runtime 0.29.4, CLI 0.47.7, schema 0.7, U8G2 2.36.18
(`extern/u8g2`). The first figures here were runtime 0.26.0's, of 2026-12-18.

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
| `esp32dev_smoke` | 1028 | 64235 | 167691 | 65448 | 17187 | 7800 | 1 | **315589** | **24988** | +9796 | +224 | baseline_ssd1306 |
| `esp32dev_departures` | 1028 | 64235 | 176223 | 66044 | 18019 | 9968 | 1 | **325549** | **27988** | +16872 | +2168 | baseline_ssd1322 |
| `esp32dev_settings` | 1028 | 64235 | 175963 | 66268 | 18099 | 7936 | 1 | **325593** | **26036** | +19800 | +1272 | baseline_ssd1306 |
| `esp32dev_hybrid` | 1028 | 64235 | 170579 | 65568 | 17667 | 7888 | 1 | **319077** | **25556** | +13284 | +792 | baseline_ssd1306 |

## ESP32-C3 (`esp32c3`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32c3_baseline_ssd1306` | 0 | 57586 | 194958 | 70156 | 7968 | 8344 | 0 | **330668** | **16312** | — | — | — |
| `esp32c3_baseline_ssd1322` | 0 | 57586 | 197928 | 70444 | 7968 | 9400 | 0 | **333926** | **17368** | — | — | — |
| `esp32c3_smoke` | 0 | 57586 | 204422 | 70704 | 8072 | 8480 | 0 | **340784** | **16552** | +10116 | +240 | baseline_ssd1306 |
| `esp32c3_departures` | 0 | 57614 | 213448 | 71308 | 8904 | 10632 | 0 | **351274** | **19536** | +17348 | +2168 | baseline_ssd1322 |
| `esp32c3_settings` | 0 | 57626 | 213050 | 71484 | 8976 | 8608 | 0 | **351136** | **17584** | +20468 | +1272 | baseline_ssd1306 |
| `esp32c3_hybrid` | 0 | 57598 | 207582 | 70820 | 8560 | 8552 | 0 | **344560** | **17112** | +13892 | +800 | baseline_ssd1306 |

## RP2040 (`pico`)

| env | `.boot2` | `.text` | `.rodata` | `.ARM.exidx` | `.data` | `.bss` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `pico_baseline_ssd1306` | 256 | 40484 | 2172 | 0 | 4512 | 5712 | **47424** | **10224** | — | — | — |
| `pico_baseline_ssd1322` | 256 | 40548 | 2208 | 0 | 4512 | 6764 | **47524** | **11276** | — | — | — |
| `pico_smoke` | 256 | 49560 | 2640 | 0 | 4608 | 5824 | **57064** | **10432** | +9640 | +208 | baseline_ssd1306 |
| `pico_departures` | 256 | 54644 | 2904 | 0 | 5440 | 7996 | **63244** | **13436** | +15720 | +2160 | baseline_ssd1322 |
| `pico_settings` | 256 | 56640 | 3224 | 0 | 5520 | 5956 | **65640** | **11476** | +18216 | +1252 | baseline_ssd1306 |
| `pico_hybrid` | 256 | 52028 | 2620 | 0 | 5088 | 5916 | **59992** | **11004** | +12568 | +780 | baseline_ssd1306 |

## Against runtime 0.29.2

The figures committed here before. **This includes two changes:** 0.29.3, which
draws text one row higher (#151), and 0.29.4, the label split. The six
baselines did not move.

| | RAM: ESP32 | ESP32-C3 | RP2040 | Flash: ESP32 | ESP32-C3 | RP2040 |
|---|---:|---:|---:|---:|---:|---:|
| smoke | -16 | -16 | -16 | -1808 | -1896 | -1648 |
| departures | -208 | -208 | -208 | -12 | -110 | -56 |
| settings | -128 | -128 | -128 | +68 | -14 | +16 |
| hybrid | -112 | -112 | -112 | +76 | +40 | +36 |

### The label split alone: 0.29.4 against 0.29.3

0.29.3 is `origin/main` at `7548ca12`, built the same day with the same
toolchains. Its text change took 24 to 56 B of flash off every scenario, and no
RAM, so every byte of RAM saved is the split's.

| | RAM: ESP32 | ESP32-C3 | RP2040 | Flash: ESP32 | ESP32-C3 | RP2040 |
|---|---:|---:|---:|---:|---:|---:|
| smoke | -16 | -16 | -16 | -1784 | -1852 | -1612 |
| departures | -208 | -208 | -208 | +12 | -62 | -20 |
| settings | -128 | -128 | -128 | +120 | +32 | +60 |
| hybrid | -112 | -112 | -112 | +120 | +96 | +84 |

- **A design that scrolls nothing (smoke) links no scrolling code**, which saves
  1.6 to 1.9 KB of flash: the marquee, and the runtime and U8G2 code only it
  called. No symbol of `u8g2gl_scroll_label` is in its firmware.
- **A design with both kinds of label pays for two classes, so its flash can
  rise**: by 12 to 120 B in 7 of these 9 builds. The scroll label has a virtual
  table (72 B), destructors and overrides of its own beside the plain label's.
  This is the accepted price of the split.
- **RAM falls in every scenario:** 16 B for each label that does not scroll, from
  68 to 52 B. One that scrolls is still 68 B. The saving is in flash too, since
  objects are constant-initialised, and the flash figures above already include it.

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
  and no pool of the runtime's is linked.
- **The figures are reproducible.** On 2026-12-18 a clean rebuild
  (`rm -rf .pio/build`) gave identical figures for the 12 ESP32 and RP2040 envs.
  On 2026-12-24 the six baselines came out identical to 2026-12-18's, and two
  clean builds of the M-2 WO1 change, before 0.29.3 was merged into it, gave
  identical figures for all 18 envs.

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
    `u8g2gl_partial_refresh()` is in `u8g2gl_clock.cpp`, but a
    progress bar and a scrolling label call it too, so a project with no clock
    can link it.
  - **`u8g2gl_draw.cpp`**, the primitive elements' free functions, has its
    own line.
- **Generated data, by name:**
  - `ui_obj_*` → element objects
  - `ui_subject_*` → subjects
  - `ui_style_*` → styles
  - `ui_rows_*` → collection storage
  - `ui_binding_pool` → binding pool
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
| runtime core | 5318 | 6284 | 7169 | 5612 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 638 |
| element class: u8g2gl_button | 0 | 0 | 657 | 0 |
| element class: u8g2gl_clock | 0 | 1464 | 0 | 0 |
| element class: u8g2gl_label | 954 | 997 | 1009 | 1009 |
| element class: u8g2gl_progress_bar | 0 | 0 | 945 | 0 |
| element class: u8g2gl_scroll_label | 0 | 1294 | 1294 | 1316 |
| element class: u8g2gl_switch | 0 | 0 | 491 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 156 | 192 | 461 | 156 |
| generated code | 340 | 1812 | 2131 | 1025 |
| RAM initial values (.data) | 100 | 932 | 1008 | 588 |
| unattributed: U8G2 library code | 1811 | 2051 | 2603 | 1892 |
| unattributed: toolchain and framework | 656 | 1319 | 1267 | 787 |
| unattributed: application (main.cpp) | 1 | 1 | 38 | 1 |
| unattributed: merged strings and constants | 249 | 260 | 395 | 16 |
| unattributed: alignment and padding | 211 | 266 | 332 | 244 |
| **Δ (measured)** | **9796** | **16872** | **19800** | **13284** |

#### `esp32dev` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 52 | 920 | 824 | 540 |
| subject observer slots | 8 | 120 | 40 | 0 |
| binding pool | 20 | 300 | 100 | 0 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 39 | 39 | 72 | 38 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 9 | 5 | 19 | -2 |
| **Δ (measured)** | **224** | **2168** | **1272** | **792** |

#### `esp32c3` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 5827 | 6926 | 7933 | 6142 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 736 |
| element class: u8g2gl_button | 0 | 0 | 684 | 0 |
| element class: u8g2gl_clock | 0 | 1521 | 0 | 0 |
| element class: u8g2gl_label | 1136 | 1166 | 1178 | 1178 |
| element class: u8g2gl_progress_bar | 0 | 0 | 1014 | 0 |
| element class: u8g2gl_scroll_label | 0 | 1339 | 1339 | 1351 |
| element class: u8g2gl_switch | 0 | 0 | 618 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 178 | 210 | 412 | 178 |
| generated code | 392 | 2448 | 2719 | 1336 |
| RAM initial values (.data) | 100 | 932 | 1008 | 588 |
| unattributed: U8G2 library code | 2188 | 2474 | 3022 | 2304 |
| unattributed: toolchain and framework | 52 | 74 | 92 | 64 |
| unattributed: application (main.cpp) | -24 | -24 | 18 | -24 |
| unattributed: merged strings and constants | 260 | 276 | 424 | 28 |
| unattributed: alignment and padding | 7 | 6 | 7 | 11 |
| **Δ (measured)** | **10116** | **17348** | **20468** | **13892** |

#### `esp32c3` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 52 | 920 | 824 | 540 |
| subject observer slots | 8 | 120 | 40 | 0 |
| binding pool | 20 | 300 | 100 | 0 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 39 | 39 | 72 | 38 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 25 | 5 | 19 | 6 |
| **Δ (measured)** | **240** | **2168** | **1272** | **800** |

#### `pico` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 4712 | 5570 | 6396 | 4936 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 592 |
| element class: u8g2gl_button | 0 | 0 | 614 | 0 |
| element class: u8g2gl_clock | 0 | 1284 | 0 | 0 |
| element class: u8g2gl_label | 888 | 920 | 930 | 930 |
| element class: u8g2gl_progress_bar | 0 | 0 | 836 | 0 |
| element class: u8g2gl_scroll_label | 0 | 1254 | 1254 | 1262 |
| element class: u8g2gl_switch | 0 | 0 | 512 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 192 | 220 | 418 | 192 |
| generated code | 261 | 1808 | 1854 | 933 |
| RAM initial values (.data) | 100 | 932 | 1008 | 588 |
| unattributed: U8G2 library code | 1668 | 1896 | 2388 | 1756 |
| unattributed: toolchain and framework | 1496 | 1496 | 1496 | 1360 |
| unattributed: application (main.cpp) | 0 | 0 | 22 | 0 |
| unattributed: merged strings and constants | 313 | 326 | 459 | 17 |
| unattributed: alignment and padding | 10 | 14 | 29 | 2 |
| **Δ (measured)** | **9640** | **15720** | **18216** | **12568** |

#### `pico` — RAM

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| element objects | 52 | 920 | 824 | 540 |
| subject observer slots | 8 | 120 | 40 | 0 |
| binding pool | 20 | 300 | 100 | 0 |
| string storage | 33 | 494 | 0 | 0 |
| styles | 0 | 20 | 40 | 0 |
| collection storage | 0 | 0 | 0 | 168 |
| other: subject state | 15 | 222 | 32 | 0 |
| other: screen descriptors | 48 | 48 | 144 | 48 |
| other: runtime state | 39 | 39 | 72 | 38 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | -7 | -3 | -1 | -14 |
| **Δ (measured)** | **208** | **2160** | **1252** | **780** |

### Why one label costs ~10 KB

Smoke (one label bound to one string subject) adds 9.8 KB on ESP32, 10.1 KB on
ESP32-C3 and 9.6 KB on RP2040. design_spec §18's indicative example suggests
about 6 KB (runtime core 3.2 KB plus widgets 2.8 KB). The attribution explains
the gap.

**About 95% is fixed cost**, paid once per firmware (or once per element class
used). Only about 0.4 KB is per-use (ESP32: generated code 340 B plus the RAM
initial values 100 B):

| Smoke, flash | ESP32 | ESP32-C3 | RP2040 | cost |
|---|---:|---:|---:|---|
| runtime core | 5318 | 5827 | 4712 | fixed |
| element class: u8g2gl_label | 954 | 1136 | 888 | fixed, per class |
| element draw functions | 156 | 178 | 192 | fixed |
| **U8G2GL's own code** | **6428** | **7141** | **5792** | |
| U8G2 code only U8G2GL calls | 1811 | 2188 | 1668 | fixed |
| toolchain and framework | 656 | 52 | 1496 | fixed |
| merged strings and constants | 249 | 260 | 313 | mostly fixed |
| generated code + RAM initial values | 440 | 492 | 361 | per use |
| application, padding | 212 | -17 | 10 | — |

1. **U8G2GL's own code is 5.8–7.1 KB**, against §18's 6 KB. The runtime core
   alone is 4.7–5.8 KB. By source file (ESP32):
   - `u8g2gl_obj.cpp` 2037 B;
   - `u8g2gl_core.cpp` 1132 B;
   - `u8g2gl_tree.cpp` 702 B;
   - `u8g2gl_input.cpp` 307 B;
   - `u8g2gl_style.cpp` 328 B;
   - `u8g2gl_subject.cpp` 302 B;
   - `u8g2gl_timer.cpp` 198 B.

   Input focus and timers are linked though smoke uses neither: `ui_handler()`
   runs the timers, and screen activation manages focus.
2. **The label class is 0.9–1.1 KB**, and draws, aligns and shortens text. It was
   about 2 KB until runtime 0.29.4, when scrolling, which smoke does not use,
   moved to `u8g2gl_scroll_label` (about 1.3 KB, linked only by a design that
   scrolls a label).
3. **U8G2 code that only U8G2GL calls (1.7–2.2 KB)** has no line in §18 at
   all:
   - rounded boxes and frames (`u8g2_DrawRBox`, `u8g2_DrawRFrame`), and the
     circle and disc code they draw corners with: about 1.1–1.2 KB, or
     1.3 KB with the plain box and frame (ESP32, RP2040). Every
     project pays them: the style-border outline (`draw_style_outline()` →
     `u8g2gl_draw_frame()`) and the style background (`u8g2gl_obj` →
     `u8g2gl_draw_box()`) call the rounded variants, though smoke has no border
     and no radius;
   - UTF-8 text (`u8x8_utf8_next`, `u8g2_DrawUTF8`) and clip windows.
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

**RAM is per-use and small, as §18 expects.** Smoke adds 208–240 B:
- the label object, 52 B (the size probes' figure);
- the screen descriptor, 48 B;
- the binding pool, 20 B;
- the subject, 56 B: 8 B slot, 33 B string storage, 15 B state;
- runtime state, 39 B.

Element objects scale with the screen. Departures' 18 element objects are
920 B of RAM, and because they are constant-initialised into `.data`, 920 B of
flash as well.

### Top 15 symbols U8G2GL adds, per board (smoke)

"Fixed" means paid once per firmware, or once per element class used. "Per
use" means it grows with screens and elements.

#### `esp32dev` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 310 | runtime core | fixed |
| 2 | `u8g2_DrawRFrame` | 258 | unattributed: U8G2 library code | fixed |
| 3 | `u8g2_DrawRBox` | 247 | unattributed: U8G2 library code | fixed |
| 4 | `ui_handler(U8G2&)` | 243 | runtime core | fixed |
| 5 | `u8g2gl_obj::carry_descendants(long, long)` | 237 | runtime core | fixed |
| 6 | `u8g2gl_label::render(U8G2&)` | 227 | element class: u8g2gl_label | fixed |
| 7 | `*fill* (padding)` | 211 | unattributed: alignment and padding | fixed |
| 8 | `u8g2gl_timer_handler(unsigned long)` | 198 | runtime core | fixed |
| 9 | `u8g2_draw_disc_section` | 187 | unattributed: U8G2 library code | fixed |
| 10 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 187 | runtime core | fixed |
| 11 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 186 | runtime core | fixed |
| 12 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 183 | runtime core | fixed |
| 13 | `u8x8_utf8_next` | 170 | unattributed: U8G2 library code | fixed |
| 14 | `u8g2_draw_circle_section` | 159 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 154 | runtime core | fixed |

#### `esp32c3` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2_DrawRFrame` | 338 | unattributed: U8G2 library code | fixed |
| 2 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 322 | runtime core | fixed |
| 3 | `u8g2_DrawRBox` | 310 | unattributed: U8G2 library code | fixed |
| 4 | `u8g2_draw_disc_section` | 298 | unattributed: U8G2 library code | fixed |
| 5 | `u8g2gl_obj::carry_descendants(long, long)` | 270 | runtime core | fixed |
| 6 | `u8g2_draw_circle_section` | 258 | unattributed: U8G2 library code | fixed |
| 7 | `u8g2gl_label::render(U8G2&)` | 256 | element class: u8g2gl_label | fixed |
| 8 | `ui_handler(U8G2&)` | 236 | runtime core | fixed |
| 9 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 214 | runtime core | fixed |
| 10 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 210 | runtime core | fixed |
| 11 | `u8g2gl_timer_handler(unsigned long)` | 208 | runtime core | fixed |
| 12 | `u8g2gl_label::render_dots(U8G2&, char const*, short)` | 202 | element class: u8g2gl_label | fixed |
| 13 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 198 | runtime core | fixed |
| 14 | `u8g2_DrawCircle` | 192 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2_DrawDisc` | 192 | unattributed: U8G2 library code | fixed |

#### `pico` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `.text in libc.a(libc_a-nano-svfprintf.o)` | 1136 | unattributed: toolchain and framework | fixed |
| 2 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 258 | runtime core | fixed |
| 3 | `u8g2_DrawRFrame` | 244 | unattributed: U8G2 library code | fixed |
| 4 | `u8g2_DrawRBox` | 236 | unattributed: U8G2 library code | fixed |
| 5 | `u8g2gl_obj::carry_descendants(long, long)` | 218 | runtime core | fixed |
| 6 | `u8g2gl_label::render(U8G2&)` | 214 | element class: u8g2gl_label | fixed |
| 7 | `.text in libc.a(libc_a-snprintf.o)` | 192 | unattributed: toolchain and framework | fixed |
| 8 | `u8g2gl_timer_handler(unsigned long)` | 184 | runtime core | fixed |
| 9 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 180 | runtime core | fixed |
| 10 | `ui_handler(U8G2&)` | 180 | runtime core | fixed |
| 11 | `u8g2_draw_disc_section` | 178 | unattributed: U8G2 library code | fixed |
| 12 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 164 | runtime core | fixed |
| 13 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 164 | runtime core | fixed |
| 14 | `u8g2_draw_circle_section` | 154 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_rect_intersect(u8g2gl_rect const&, u8g2gl_rect const&)` | 148 | runtime core | fixed |
