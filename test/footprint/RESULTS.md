# Footprint results — raw (M-1 WO1)

Raw sizes from the reference builds in this folder ([README.md](README.md)),
then (M-1 WO2, [Attribution](#attribution-m-1-wo2)) every byte U8G2GL adds put
on one of design_spec §18's lines, from the linker maps.

Measured 2026-12-25 on the M-3 WO1 change, which makes styles constants in
flash. Runtime 0.29.10, CLI 0.47.23, schema 0.7, U8G2 2.36.18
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
  departures and greenhouse.
- Sizes are bytes.

## ESP32 (`esp32dev`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32dev_baseline_ssd1306` | 1028 | 63971 | 158855 | 64848 | 17091 | 7672 | 1 | **305793** | **24764** | — | — | — |
| `esp32dev_baseline_ssd1322` | 1028 | 63971 | 161483 | 65104 | 17091 | 8728 | 1 | **308677** | **25820** | — | — | — |
| `esp32dev_smoke` | 1028 | 64235 | 165307 | 65228 | 17091 | 7832 | 1 | **312889** | **24924** | +7096 | +160 | baseline_ssd1306 |
| `esp32dev_departures` | 1028 | 64235 | 174079 | 65836 | 17091 | 10536 | 1 | **322269** | **27628** | +13592 | +1808 | baseline_ssd1322 |
| `esp32dev_settings` | 1028 | 64235 | 176207 | 66252 | 17107 | 8496 | 1 | **324829** | **25604** | +19036 | +840 | baseline_ssd1306 |
| `esp32dev_hybrid` | 1028 | 64235 | 168891 | 65664 | 17091 | 8280 | 1 | **316909** | **25372** | +11116 | +608 | baseline_ssd1306 |
| `esp32dev_greenhouse` | 1028 | 64235 | 186319 | 71344 | 17155 | 13112 | 1 | **340081** | **30268** | +31404 | +4448 | baseline_ssd1322 |

## ESP32-C3 (`esp32c3`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32c3_baseline_ssd1306` | 0 | 57586 | 194958 | 70156 | 7968 | 8344 | 0 | **330668** | **16312** | — | — | — |
| `esp32c3_baseline_ssd1322` | 0 | 57586 | 197928 | 70444 | 7968 | 9400 | 0 | **333926** | **17368** | — | — | — |
| `esp32c3_smoke` | 0 | 57586 | 201830 | 70488 | 7976 | 8504 | 0 | **337880** | **16480** | +7212 | +168 | baseline_ssd1306 |
| `esp32c3_departures` | 0 | 57586 | 211126 | 71096 | 7976 | 11208 | 0 | **347784** | **19184** | +13858 | +1816 | baseline_ssd1322 |
| `esp32c3_settings` | 0 | 57586 | 213610 | 71464 | 7992 | 9160 | 0 | **350652** | **17152** | +19984 | +840 | baseline_ssd1306 |
| `esp32c3_hybrid` | 0 | 57586 | 205680 | 70920 | 7976 | 8952 | 0 | **342162** | **16928** | +11494 | +616 | baseline_ssd1306 |
| `esp32c3_greenhouse` | 0 | 57586 | 227584 | 76528 | 8032 | 13784 | 0 | **369730** | **21816** | +35804 | +4448 | baseline_ssd1322 |

## RP2040 (`pico`)

| env | `.boot2` | `.text` | `.rodata` | `.ARM.exidx` | `.data` | `.bss` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `pico_baseline_ssd1306` | 256 | 40484 | 2172 | 0 | 4512 | 5712 | **47424** | **10224** | — | — | — |
| `pico_baseline_ssd1322` | 256 | 40548 | 2208 | 0 | 4512 | 6764 | **47524** | **11276** | — | — | — |
| `pico_smoke` | 256 | 46244 | 2400 | 0 | 4512 | 5860 | **53412** | **10372** | +5988 | +148 | baseline_ssd1306 |
| `pico_departures` | 256 | 51460 | 2688 | 0 | 4512 | 8572 | **58916** | **13084** | +11392 | +1808 | baseline_ssd1322 |
| `pico_settings` | 256 | 55420 | 3168 | 0 | 4528 | 6524 | **63372** | **11052** | +15948 | +828 | baseline_ssd1306 |
| `pico_hybrid` | 256 | 49336 | 2772 | 0 | 4512 | 6312 | **56876** | **10824** | +9452 | +600 | baseline_ssd1306 |
| `pico_greenhouse` | 256 | 63176 | 7712 | 0 | 4576 | 11136 | **75720** | **15712** | +28196 | +4436 | baseline_ssd1322 |

## Against runtime 0.29.9

`main` before the change (runtime 0.29.9, CLI 0.47.20), built on the same day
with the same packages. No baseline moved. Change in bytes, flash / RAM:

| | ESP32 | ESP32-C3 | RP2040 |
|---|---:|---:|---:|
| smoke | +144 / -8 | +146 / -24 | +120 / -12 |
| departures | -920 / -304 | -782 / -312 | -816 / -304 |
| settings | -608 / -296 | -312 / -304 | -472 / -296 |
| hybrid | +124 / -144 | +338 / -144 | +144 / -148 |
| greenhouse | -3832 / -1480 | -3764 / -1472 | -3492 / -1484 |

- **RAM falls with the number of elements:** 16 B each on every board, because an
  element holds two pointers in place of a style. Each named style's 20 B are in
  flash alone now, where they were in RAM and flash.
- **Flash falls where there are many elements** and rises by up to 338 B where
  there are few. Each element's setter calls became one, and its start values
  are no longer kept in flash. The code that reads a look and an applied style
  is paid once.
- **Moving the elements' constructors out of the headers** is part of this.
  Measured alone on greenhouse it is 2048 B less flash on ESP32, 1414 B on
  ESP32-C3 and 1752 B on RP2040. RAM moves by 4 to 8 B, which is where the
  linker puts its padding.

### What each optional feature costs

One label on smoke's panel, with and without each feature: 21 more programs,
built on the same boards and compilers and then deleted. Each figure is the
difference from the program without the feature. What each program held was
confirmed from the ELF's symbols (`nm`).
[Optional features](../../docs/reference/optional-features.md) explains them.
These are runtime 0.29.7's figures, not measured again since.

| Program | ESP32 Flash / RAM | ESP32-C3 | RP2040 |
|---|---:|---:|---:|
| One label bound to a string | 312745 / 24932 | 337734 / 16504 | 53292 / 10384 |
| + `long_mode="scroll_circular"` | +2196 / +16 | +2072 / +16 | +1824 / +16 |
| + `radius="2"` | +1672 / 0 | +1888 / 0 | +1376 / 0 |
| + a ring of one stop, its event and `ui_dispatch()` | +1720 / +40 | +1858 / +32 | +1288 / +36 |
| + a `u8g2gl_timer` started in `setup()` | +540 / +48 | +484 / +40 | +352 / +44 |
| One label bound to an int | 312969 / 24900 | 337914 / 16456 | 53452 / 10348 |
| + `bind_text_fmt="%d C"` | -228 / 0 | -166 / 0 | +1176 / 0 |

### What links `snprintf` on RP2040

Measured with M-2 WO3, whose change this was. No scenario binds text to an int,
so five more programs were built, on the same board and compiler and then deleted: one element each, before (0.29.5) and
after. RAM is the same before and after in every one.

| One element | Flash before | after | Δ | `snprintf` before | after |
|---|---:|---:|---:|---|---|
| Label, `bind_text(&value)` | 53132 | 51544 | -1588 | linked | **no** |
| Label, `bind_text(&value, "%d C")` | 53136 | 52728 | -408 | linked | linked |
| Clock | 53748 | 52600 | -1148 | linked | **no** |
| Progress bar with its percentage | 54148 | 52576 | -1572 | linked | **no** |
| Log, `println(value)` | 50076 | 50108 | +32 | no | no |

- "Linked" means `snprintf` and `_svfprintf_r` are in the ELF's symbol table
  (`arm-none-eabi-nm`). `vprintf` and `_vfprintf_r` are in every one of them,
  and in the baselines: Arduino-Pico links those itself.
- A format costs 1184 B here: the second row's flash after, less the first's.
- An Arduino log is a `Print`, whose own number code never used `snprintf`. The
  32 B are the destructor's, as in hybrid.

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
        -e esp32dev_greenhouse \
        -e esp32c3_baseline_ssd1306 -e esp32c3_baseline_ssd1322 \
        -e esp32c3_smoke -e esp32c3_departures -e esp32c3_settings -e esp32c3_hybrid \
        -e esp32c3_greenhouse \
        -e pico_baseline_ssd1306 -e pico_baseline_ssd1322 \
        -e pico_smoke -e pico_departures -e pico_settings -e pico_hybrid \
        -e pico_greenhouse

# Or, as on 2026-12-25, the PlatformIO MCP server's build_project on this
# folder with no environment, which runs the same 21 builds.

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
  (settings), 300 B (departures) and 620 B (greenhouse) on all three boards,
  hybrid declares none, and no pool of the runtime's is linked.
- **The figures are reproducible.** On 2026-12-18 a clean rebuild
  (`rm -rf .pio/build`) gave identical figures for the 12 ESP32 and RP2040 envs.
  On 2026-12-24 the six baselines came out identical to 2026-12-18's, and two
  clean builds of the M-2 WO1 change, before 0.29.3 was merged into it, gave
  identical figures for all 18 envs. On 2026-12-25 the six baselines were
  identical again.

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
  - `ui_style_*` and `ui_looks` → styles, constants in flash
  - `ui_rows_*` → collection storage
  - `ui_binding_pool` → binding pool
  - `ui_screen_*` → screen descriptors (the 8 B in RAM; the constant
    `ui_screen_*_desc` and `ui_screen_*_input` are generated code)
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
  as its initial image in flash. Screens are
  constant-initialised into `.data`, so each costs its size in flash too. Element
  objects were as well until runtime 0.29.10; a call sets each one up now.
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

| line | smoke | departures | settings | hybrid | greenhouse |
|---|---:|---:|---:|---:|---:|
| runtime core | 4466 | 5476 | 7175 | 5068 | 7603 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 716 | 0 |
| element class: u8g2gl_button | 0 | 0 | 701 | 0 | 701 |
| element class: u8g2gl_clock | 0 | 1452 | 0 | 0 | 1452 |
| element class: u8g2gl_label | 1019 | 1062 | 1074 | 1074 | 1074 |
| element class: u8g2gl_progress_bar | 0 | 0 | 989 | 0 | 989 |
| element class: u8g2gl_scroll_label | 0 | 1334 | 1334 | 1356 | 1334 |
| element class: u8g2gl_switch | 0 | 0 | 530 | 0 | 530 |
| element draw functions (u8g2gl_draw.cpp) | 106 | 142 | 411 | 106 | 252 |
| fonts (builtin) | 0 | 0 | 0 | 0 | 3228 |
| generated code | 371 | 1907 | 2354 | 1158 | 9713 |
| styles | 20 | 40 | 60 | 20 | 260 |
| RAM initial values (.data) | 8 | 8 | 24 | 8 | 64 |
| unattributed: U8G2 library code | 559 | 823 | 2603 | 640 | 2051 |
| unattributed: toolchain and framework | 376 | 1111 | 1303 | 723 | 1366 |
| unattributed: application (main.cpp) | 1 | 1 | 38 | 1 | 33 |
| unattributed: merged strings and constants | -10 | -4 | 131 | 13 | 336 |
| unattributed: alignment and padding | 180 | 240 | 309 | 233 | 418 |
| **Δ (measured)** | **7096** | **13592** | **19036** | **11116** | **31404** |

#### `esp32dev` — RAM

| line | smoke | departures | settings | hybrid | greenhouse |
|---|---:|---:|---:|---:|---:|
| element objects | 36 | 632 | 568 | 396 | 3028 |
| subject observer slots | 8 | 120 | 40 | 0 | 248 |
| binding pool | 20 | 300 | 100 | 0 | 620 |
| string storage | 33 | 494 | 0 | 0 | 165 |
| collection storage | 0 | 0 | 0 | 168 | 0 |
| other: subject state | 15 | 222 | 32 | 0 | 239 |
| other: screen descriptors | 8 | 8 | 24 | 8 | 64 |
| other: runtime state | 38 | 38 | 71 | 37 | 71 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 | 1 |
| unattributed: alignment and padding | 2 | -6 | 4 | -1 | 12 |
| **Δ (measured)** | **160** | **1808** | **840** | **608** | **4448** |

#### `esp32c3` — Flash

| line | smoke | departures | settings | hybrid | greenhouse |
|---|---:|---:|---:|---:|---:|
| runtime core | 4855 | 5912 | 7995 | 5552 | 8521 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 830 | 0 |
| element class: u8g2gl_button | 0 | 0 | 750 | 0 | 754 |
| element class: u8g2gl_clock | 0 | 1501 | 0 | 0 | 1503 |
| element class: u8g2gl_label | 1210 | 1246 | 1258 | 1252 | 1258 |
| element class: u8g2gl_progress_bar | 0 | 0 | 1096 | 0 | 1096 |
| element class: u8g2gl_scroll_label | 0 | 1367 | 1367 | 1377 | 1367 |
| element class: u8g2gl_switch | 0 | 0 | 650 | 0 | 650 |
| element draw functions (u8g2gl_draw.cpp) | 94 | 126 | 330 | 94 | 238 |
| fonts (builtin) | 0 | 0 | 0 | 0 | 3228 |
| generated code | 452 | 2802 | 3207 | 1644 | 13906 |
| styles | 20 | 40 | 60 | 20 | 260 |
| RAM initial values (.data) | 8 | 8 | 24 | 8 | 64 |
| unattributed: U8G2 library code | 546 | 832 | 3022 | 662 | 2474 |
| unattributed: toolchain and framework | 52 | 46 | 52 | 52 | 46 |
| unattributed: application (main.cpp) | -24 | -24 | 18 | -24 | 16 |
| unattributed: merged strings and constants | -8 | 0 | 148 | 24 | 408 |
| unattributed: alignment and padding | 7 | 2 | 7 | 3 | 15 |
| **Δ (measured)** | **7212** | **13858** | **19984** | **11494** | **35804** |

#### `esp32c3` — RAM

| line | smoke | departures | settings | hybrid | greenhouse |
|---|---:|---:|---:|---:|---:|
| element objects | 36 | 632 | 568 | 396 | 3028 |
| subject observer slots | 8 | 120 | 40 | 0 | 248 |
| binding pool | 20 | 300 | 100 | 0 | 620 |
| string storage | 33 | 494 | 0 | 0 | 165 |
| collection storage | 0 | 0 | 0 | 168 | 0 |
| other: subject state | 15 | 222 | 32 | 0 | 239 |
| other: screen descriptors | 8 | 8 | 24 | 8 | 64 |
| other: runtime state | 38 | 38 | 71 | 37 | 71 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 | 1 |
| unattributed: alignment and padding | 10 | 2 | 4 | 7 | 12 |
| **Δ (measured)** | **168** | **1816** | **840** | **616** | **4448** |

#### `pico` — Flash

| line | smoke | departures | settings | hybrid | greenhouse |
|---|---:|---:|---:|---:|---:|
| runtime core | 4062 | 4930 | 6424 | 4588 | 6840 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 674 | 0 |
| element class: u8g2gl_button | 0 | 0 | 648 | 0 | 648 |
| element class: u8g2gl_clock | 0 | 1262 | 0 | 0 | 1262 |
| element class: u8g2gl_label | 946 | 978 | 988 | 988 | 988 |
| element class: u8g2gl_progress_bar | 0 | 0 | 858 | 0 | 858 |
| element class: u8g2gl_scroll_label | 0 | 1290 | 1290 | 1298 | 1290 |
| element class: u8g2gl_switch | 0 | 0 | 540 | 0 | 540 |
| element draw functions (u8g2gl_draw.cpp) | 114 | 142 | 340 | 114 | 276 |
| fonts (builtin) | 0 | 0 | 0 | 0 | 3228 |
| generated code | 303 | 1956 | 2162 | 1107 | 9578 |
| styles | 20 | 40 | 60 | 20 | 260 |
| RAM initial values (.data) | 8 | 8 | 24 | 8 | 64 |
| unattributed: U8G2 library code | 502 | 742 | 2388 | 590 | 1896 |
| unattributed: toolchain and framework | 32 | 32 | 32 | 32 | 32 |
| unattributed: application (main.cpp) | 0 | 0 | 22 | 0 | 20 |
| unattributed: merged strings and constants | -6 | 2 | 135 | 17 | 342 |
| unattributed: alignment and padding | 7 | 10 | 37 | 16 | 74 |
| **Δ (measured)** | **5988** | **11392** | **15948** | **9452** | **28196** |

#### `pico` — RAM

| line | smoke | departures | settings | hybrid | greenhouse |
|---|---:|---:|---:|---:|---:|
| element objects | 36 | 632 | 568 | 396 | 3028 |
| subject observer slots | 8 | 120 | 40 | 0 | 248 |
| binding pool | 20 | 300 | 100 | 0 | 620 |
| string storage | 33 | 494 | 0 | 0 | 165 |
| collection storage | 0 | 0 | 0 | 168 | 0 |
| other: subject state | 15 | 222 | 32 | 0 | 239 |
| other: screen descriptors | 8 | 8 | 24 | 8 | 64 |
| other: runtime state | 38 | 38 | 71 | 37 | 71 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 | 1 |
| unattributed: alignment and padding | -10 | -6 | -8 | -9 | 0 |
| **Δ (measured)** | **148** | **1808** | **828** | **600** | **4436** |

### Why one label costs 6 to 7 KB

Smoke (one label bound to one string subject) adds 7.1 KB on ESP32, 7.2 KB on
ESP32-C3 and 6.0 KB on RP2040. design_spec §18's indicative example suggests
about 6 KB (runtime core 3.2 KB plus widgets 2.8 KB). The attribution explains
the gap.

**About 94% is fixed cost**, paid once per firmware (or once per element class
used). Only about 0.4 KB is per-use (ESP32: generated code 371 B, its style
20 B and the RAM initial values 8 B):

| Smoke, flash | ESP32 | ESP32-C3 | RP2040 | cost |
|---|---:|---:|---:|---|
| runtime core | 4466 | 4855 | 4062 | fixed |
| element class: u8g2gl_label | 1019 | 1210 | 946 | fixed, per class |
| element draw functions | 106 | 94 | 114 | fixed |
| **U8G2GL's own code** | **5591** | **6159** | **5122** | |
| U8G2 code only U8G2GL calls | 559 | 546 | 502 | fixed |
| toolchain and framework | 376 | 52 | 32 | fixed |
| merged strings and constants | -10 | -8 | -6 | mostly fixed |
| generated code, styles, RAM initial values | 399 | 480 | 331 | per use |
| application, padding | 181 | -17 | 7 | — |

1. **U8G2GL's own code is 5.1–6.2 KB**, against §18's 6 KB. The runtime core
   alone is 4.1–4.9 KB. By source file (ESP32):
   - `u8g2gl_obj.cpp` 2033 B;
   - `u8g2gl_core.cpp` 1181 B;
   - `u8g2gl_tree.cpp` 702 B;
   - `u8g2gl_subject.cpp` 284 B.

   Nothing of `u8g2gl_style.cpp`, `u8g2gl_input.cpp` or `u8g2gl_timer.cpp` is
   linked. Until runtime
   0.29.5 smoke carried 307 B and 198 B of them, though it uses neither.
2. **The label class is 0.9–1.2 KB**, and draws, aligns and shortens text. It was
   about 2 KB until runtime 0.29.4, when scrolling, which smoke does not use,
   moved to `u8g2gl_scroll_label` (about 1.3 KB, linked only by a design that
   scrolls a label).
3. **U8G2 code that only U8G2GL calls (about 0.55 KB)** has no line in §18 at
   all: UTF-8 text (`u8x8_utf8_next`, `u8g2_DrawUTF8`), the plain box and frame
   and clip windows. It was 1.7–2.2 KB until runtime 0.29.5, when the rounded
   boxes and the circle code they draw corners with became the cost of setting a
   radius.
4. **The toolchain line is now small on ESP32-C3 and RP2040**, and 0.4 KB on
   ESP32. Until runtime 0.29.6 it was 1.5 KB on RP2040, almost all of it newlib's
   `snprintf`, linked by any project with a text binding, even one that bound only
   strings. Now only a binding with a format, `u8g2gl_log::printf()` or the
   firmware itself links it. The observer pool's `assert()`, whose text was in the
   merged strings line, is gone too.

**RAM is per-use and small, as §18 expects.** Smoke adds 148–168 B:
- the label object, 36 B (the size probes' figure);
- the screen, 8 B;
- the binding pool, 20 B;
- the subject, 56 B: 8 B slot, 33 B string storage, 15 B state;
- runtime state, 38 B.

Element objects scale with the screen. Departures' 18 element objects are
632 B of RAM, and greenhouse's, on eight screens, 3028 B. Styles take none.

### Top 15 symbols U8G2GL adds, per board (smoke)

"Fixed" means paid once per firmware, or once per element class used. "Per
use" means it grows with screens and elements.

#### `esp32dev` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 310 | runtime core | fixed |
| 2 | `ui_handler(U8G2&)` | 258 | runtime core | fixed |
| 3 | `u8g2gl_label::render(U8G2&)` | 243 | element class: u8g2gl_label | fixed |
| 4 | `u8g2gl_obj::carry_descendants(long, long)` | 237 | runtime core | fixed |
| 5 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 191 | runtime core | fixed |
| 6 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 186 | runtime core | fixed |
| 7 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 183 | runtime core | fixed |
| 8 | `*fill* (padding)` | 180 | unattributed: alignment and padding | fixed |
| 9 | `u8x8_utf8_next` | 170 | unattributed: U8G2 library code | fixed |
| 10 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 154 | runtime core | fixed |
| 11 | `u8g2gl_label::render_dots(U8G2&, char const*, short, u8g2gl_style const&)` | 138 | element class: u8g2gl_label | fixed |
| 12 | `u8g2gl_rect_intersect(u8g2gl_rect const&, u8g2gl_rect const&)` | 138 | runtime core | fixed |
| 13 | `u8g2gl_set_binding_pool(u8g2gl_binding_slot*, unsigned int, unsigned char)` | 137 | runtime core | fixed |
| 14 | `u8g2_DrawFrame` | 122 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_obj::set_coords(short, short, short, short)` | 117 | runtime core | fixed |

#### `esp32c3` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 322 | runtime core | fixed |
| 2 | `u8g2gl_obj::carry_descendants(long, long)` | 270 | runtime core | fixed |
| 3 | `u8g2gl_label::render(U8G2&)` | 266 | element class: u8g2gl_label | fixed |
| 4 | `ui_handler(U8G2&)` | 252 | runtime core | fixed |
| 5 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 214 | runtime core | fixed |
| 6 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 210 | runtime core | fixed |
| 7 | `u8g2gl_label::render_dots(U8G2&, char const*, short, u8g2gl_style const&)` | 208 | element class: u8g2gl_label | fixed |
| 8 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 198 | runtime core | fixed |
| 9 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 180 | runtime core | fixed |
| 10 | `u8g2_DrawFrame` | 172 | unattributed: U8G2 library code | fixed |
| 11 | `u8g2gl_rect_intersect(u8g2gl_rect const&, u8g2gl_rect const&)` | 170 | runtime core | fixed |
| 12 | `u8g2gl_label::fit_dots(U8G2&, char const*)` | 168 | element class: u8g2gl_label | fixed |
| 13 | `u8g2gl_set_binding_pool(u8g2gl_binding_slot*, unsigned int, unsigned char)` | 162 | runtime core | fixed |
| 14 | `u8g2gl_label::draw_text(U8G2&, char const*, short, u8g2gl_style const&)` | 150 | element class: u8g2gl_label | fixed |
| 15 | `u8x8_utf8_next` | 142 | unattributed: U8G2 library code | fixed |

#### `pico` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 258 | runtime core | fixed |
| 2 | `u8g2gl_label::render(U8G2&)` | 222 | element class: u8g2gl_label | fixed |
| 3 | `u8g2gl_obj::carry_descendants(long, long)` | 220 | runtime core | fixed |
| 4 | `ui_handler(U8G2&)` | 196 | runtime core | fixed |
| 5 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 180 | runtime core | fixed |
| 6 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 164 | runtime core | fixed |
| 7 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 164 | runtime core | fixed |
| 8 | `u8g2gl_rect_intersect(u8g2gl_rect const&, u8g2gl_rect const&)` | 148 | runtime core | fixed |
| 9 | `u8g2_DrawFrame` | 132 | unattributed: U8G2 library code | fixed |
| 10 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 128 | runtime core | fixed |
| 11 | `u8x8_utf8_next` | 128 | unattributed: U8G2 library code | fixed |
| 12 | `u8g2gl_label::fit_dots(U8G2&, char const*)` | 124 | element class: u8g2gl_label | fixed |
| 13 | `u8g2gl_set_binding_pool(u8g2gl_binding_slot*, unsigned int, unsigned char)` | 124 | runtime core | fixed |
| 14 | `u8g2gl_label::render_dots(U8G2&, char const*, short, u8g2gl_style const&)` | 116 | element class: u8g2gl_label | fixed |
| 15 | `u8g2gl_obj::set_coords(short, short, short, short)` | 116 | runtime core | fixed |
