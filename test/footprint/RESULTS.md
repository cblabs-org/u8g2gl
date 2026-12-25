# Footprint results — raw (M-1 WO1)

Raw sizes from the reference builds in this folder ([README.md](README.md)),
then (M-1 WO2, [Attribution](#attribution-m-1-wo2)) every byte U8G2GL adds put
on one of design_spec §18's lines, from the linker maps.

Measured 2026-12-24 on the M-2 WO4 change, which keeps the rounded drawing out
of ESP32 firmware with many square boxes. Runtime 0.29.7, CLI 0.47.11, schema 0.7, U8G2 2.36.18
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
| `esp32dev_smoke` | 1028 | 64235 | 165163 | 65180 | 17139 | 7792 | 1 | **312745** | **24932** | +6952 | +168 | baseline_ssd1306 |
| `esp32dev_departures` | 1028 | 64235 | 174179 | 65776 | 17971 | 9960 | 1 | **323189** | **27932** | +14512 | +2112 | baseline_ssd1322 |
| `esp32dev_settings` | 1028 | 64235 | 176027 | 66176 | 17971 | 7928 | 1 | **325437** | **25900** | +19644 | +1136 | baseline_ssd1306 |
| `esp32dev_hybrid` | 1028 | 64235 | 168315 | 65572 | 17635 | 7880 | 1 | **316785** | **25516** | +10992 | +752 | baseline_ssd1306 |

## ESP32-C3 (`esp32c3`)

| env | `.iram0.vectors` | `.iram0.text` | `.flash.text` | `.flash.rodata` | `.dram0.data` | `.dram0.bss` | `.noinit` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `esp32c3_baseline_ssd1306` | 0 | 57586 | 194958 | 70156 | 7968 | 8344 | 0 | **330668** | **16312** | — | — | — |
| `esp32c3_baseline_ssd1322` | 0 | 57586 | 197928 | 70444 | 7968 | 9400 | 0 | **333926** | **17368** | — | — | — |
| `esp32c3_smoke` | 0 | 57586 | 201676 | 70440 | 8032 | 8472 | 0 | **337734** | **16504** | +7066 | +192 | baseline_ssd1306 |
| `esp32c3_departures` | 0 | 57606 | 211060 | 71036 | 8864 | 10632 | 0 | **348566** | **19496** | +14640 | +2128 | baseline_ssd1322 |
| `esp32c3_settings` | 0 | 57602 | 213126 | 71380 | 8856 | 8600 | 0 | **350964** | **17456** | +20296 | +1144 | baseline_ssd1306 |
| `esp32c3_hybrid` | 0 | 57598 | 204886 | 70820 | 8520 | 8552 | 0 | **341824** | **17072** | +11156 | +760 | baseline_ssd1306 |

## RP2040 (`pico`)

| env | `.boot2` | `.text` | `.rodata` | `.ARM.exidx` | `.data` | `.bss` | **Flash** | **RAM** | Δ Flash | Δ RAM | vs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `pico_baseline_ssd1306` | 256 | 40484 | 2172 | 0 | 4512 | 5712 | **47424** | **10224** | — | — | — |
| `pico_baseline_ssd1322` | 256 | 40548 | 2208 | 0 | 4512 | 6764 | **47524** | **11276** | — | — | — |
| `pico_smoke` | 256 | 46120 | 2356 | 0 | 4560 | 5824 | **53292** | **10384** | +5868 | +160 | baseline_ssd1306 |
| `pico_departures` | 256 | 51468 | 2616 | 0 | 5392 | 7996 | **59732** | **13388** | +12208 | +2112 | baseline_ssd1322 |
| `pico_settings` | 256 | 55128 | 3068 | 0 | 5392 | 5956 | **63844** | **11348** | +16420 | +1124 | baseline_ssd1306 |
| `pico_hybrid` | 256 | 48764 | 2656 | 0 | 5056 | 5916 | **56732** | **10972** | +9308 | +748 | baseline_ssd1306 |

## Against runtime 0.29.6

The figures committed here before, of the M-2 WO3 change. No build's RAM moved,
nor any of the six baselines, nor anything on ESP32-C3 or RP2040.

| Flash | ESP32 | ESP32-C3 | RP2040 |
|---|---:|---:|---:|
| smoke | +4 | 0 | 0 |
| departures | +8 | 0 | 0 |
| settings | +4 | 0 | 0 |
| hybrid | +4 | 0 | 0 |

- **ESP32 grows by one instruction, `memw`, and the padding after it.** The
  pointer to the rounded drawing is now `volatile`, so that no compiler replaces
  it with a direct call, and GCC for Xtensa puts `memw` before a volatile read.
- **No scenario shows what the change is for,** because none has three square
  boxes. Smoke with three added took 314,381 B on ESP32 before and 312,801 B
  after the first half of the change (1,580 B less, with the same RAM).

### What each optional feature costs

One label on smoke's panel, with and without each feature: 21 more programs,
built on the same boards and compilers and then deleted. Each figure is the
difference from the program without the feature. What each program held was
confirmed from the ELF's symbols (`nm`).
[Optional features](../../docs/reference/optional-features.md) explains them.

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
  as its initial image in flash. Element objects, screens and styles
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
| runtime core | 4378 | 5697 | 7263 | 4699 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 638 |
| element class: u8g2gl_button | 0 | 0 | 666 | 0 |
| element class: u8g2gl_clock | 0 | 1460 | 0 | 0 |
| element class: u8g2gl_label | 954 | 997 | 1009 | 1009 |
| element class: u8g2gl_progress_bar | 0 | 0 | 949 | 0 |
| element class: u8g2gl_scroll_label | 0 | 1294 | 1294 | 1316 |
| element class: u8g2gl_switch | 0 | 0 | 491 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 116 | 152 | 421 | 116 |
| generated code | 376 | 1848 | 2299 | 1061 |
| RAM initial values (.data) | 60 | 892 | 888 | 548 |
| unattributed: U8G2 library code | 559 | 823 | 2603 | 640 |
| unattributed: toolchain and framework | 336 | 1111 | 1267 | 703 |
| unattributed: application (main.cpp) | 1 | 1 | 38 | 1 |
| unattributed: merged strings and constants | -10 | -4 | 131 | 13 |
| unattributed: alignment and padding | 182 | 241 | 325 | 248 |
| **Δ (measured)** | **6952** | **14512** | **19644** | **10992** |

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
| other: screen descriptors | 8 | 8 | 24 | 8 |
| other: runtime state | 38 | 38 | 71 | 37 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | -6 | -10 | 4 | -1 |
| **Δ (measured)** | **168** | **2112** | **1136** | **752** |

#### `esp32c3` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 4783 | 6244 | 8071 | 5150 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 736 |
| element class: u8g2gl_button | 0 | 0 | 692 | 0 |
| element class: u8g2gl_clock | 0 | 1509 | 0 | 0 |
| element class: u8g2gl_label | 1128 | 1166 | 1178 | 1172 |
| element class: u8g2gl_progress_bar | 0 | 0 | 1026 | 0 |
| element class: u8g2gl_scroll_label | 0 | 1339 | 1339 | 1347 |
| element class: u8g2gl_switch | 0 | 0 | 618 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 94 | 126 | 330 | 94 |
| generated code | 428 | 2484 | 2887 | 1372 |
| RAM initial values (.data) | 60 | 892 | 888 | 548 |
| unattributed: U8G2 library code | 546 | 832 | 3022 | 662 |
| unattributed: toolchain and framework | 52 | 66 | 68 | 64 |
| unattributed: application (main.cpp) | -24 | -24 | 18 | -24 |
| unattributed: merged strings and constants | -8 | 0 | 148 | 24 |
| unattributed: alignment and padding | 7 | 6 | 11 | 11 |
| **Δ (measured)** | **7066** | **14640** | **20296** | **11156** |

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
| other: screen descriptors | 8 | 8 | 24 | 8 |
| other: runtime state | 38 | 38 | 71 | 37 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | 18 | 6 | 12 | 7 |
| **Δ (measured)** | **192** | **2128** | **1144** | **760** |

#### `pico` — Flash

| line | smoke | departures | settings | hybrid |
|---|---:|---:|---:|---:|
| runtime core | 3970 | 5088 | 6406 | 4240 |
| custom element class: wd_zone_list | 0 | 0 | 0 | 592 |
| element class: u8g2gl_button | 0 | 0 | 620 | 0 |
| element class: u8g2gl_clock | 0 | 1280 | 0 | 0 |
| element class: u8g2gl_label | 888 | 920 | 930 | 930 |
| element class: u8g2gl_progress_bar | 0 | 0 | 842 | 0 |
| element class: u8g2gl_scroll_label | 0 | 1254 | 1254 | 1262 |
| element class: u8g2gl_switch | 0 | 0 | 512 | 0 |
| element draw functions (u8g2gl_draw.cpp) | 120 | 148 | 346 | 120 |
| generated code | 297 | 1844 | 2022 | 969 |
| RAM initial values (.data) | 60 | 892 | 888 | 548 |
| unattributed: U8G2 library code | 502 | 742 | 2388 | 590 |
| unattributed: toolchain and framework | 32 | 32 | 32 | 32 |
| unattributed: application (main.cpp) | 0 | 0 | 22 | 0 |
| unattributed: merged strings and constants | -6 | 2 | 135 | 17 |
| unattributed: alignment and padding | 5 | 6 | 23 | 8 |
| **Δ (measured)** | **5868** | **12208** | **16420** | **9308** |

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
| other: screen descriptors | 8 | 8 | 24 | 8 |
| other: runtime state | 38 | 38 | 71 | 37 |
| unattributed: application (main.cpp) | 0 | 0 | 1 | 0 |
| unattributed: alignment and padding | -14 | -10 | -8 | -5 |
| **Δ (measured)** | **160** | **2112** | **1124** | **748** |

### Why one label costs 6 to 7 KB

Smoke (one label bound to one string subject) adds 6.9 KB on ESP32, 7.1 KB on
ESP32-C3 and 5.9 KB on RP2040. design_spec §18's indicative example suggests
about 6 KB (runtime core 3.2 KB plus widgets 2.8 KB). The attribution explains
the gap.

**About 94% is fixed cost**, paid once per firmware (or once per element class
used). Only about 0.4 KB is per-use (ESP32: generated code 376 B plus the RAM
initial values 60 B):

| Smoke, flash | ESP32 | ESP32-C3 | RP2040 | cost |
|---|---:|---:|---:|---|
| runtime core | 4378 | 4783 | 3970 | fixed |
| element class: u8g2gl_label | 954 | 1128 | 888 | fixed, per class |
| element draw functions | 113 | 94 | 120 | fixed |
| **U8G2GL's own code** | **5445** | **6005** | **4978** | |
| U8G2 code only U8G2GL calls | 559 | 546 | 502 | fixed |
| toolchain and framework | 336 | 52 | 32 | fixed |
| merged strings and constants | -10 | -8 | -6 | mostly fixed |
| generated code + RAM initial values | 436 | 488 | 357 | per use |
| application, padding | 182 | -17 | 5 | — |

1. **U8G2GL's own code is 5.0–6.0 KB**, against §18's 6 KB. The runtime core
   alone is 4.0–4.8 KB. By source file (ESP32):
   - `u8g2gl_obj.cpp` 1913 B;
   - `u8g2gl_core.cpp` 1176 B;
   - `u8g2gl_tree.cpp` 702 B;
   - `u8g2gl_subject.cpp` 284 B;
   - `u8g2gl_style.cpp` 37 B.

   Nothing of `u8g2gl_input.cpp` or `u8g2gl_timer.cpp` is linked. Until runtime
   0.29.5 smoke carried 307 B and 198 B of them, though it uses neither.
2. **The label class is 0.9–1.1 KB**, and draws, aligns and shortens text. It was
   about 2 KB until runtime 0.29.4, when scrolling, which smoke does not use,
   moved to `u8g2gl_scroll_label` (about 1.3 KB, linked only by a design that
   scrolls a label).
3. **U8G2 code that only U8G2GL calls (about 0.55 KB)** has no line in §18 at
   all: UTF-8 text (`u8x8_utf8_next`, `u8g2_DrawUTF8`), the plain box and frame
   and clip windows. It was 1.7–2.2 KB until runtime 0.29.5, when the rounded
   boxes and the circle code they draw corners with became the cost of setting a
   radius.
4. **The toolchain line is now small on ESP32-C3 and RP2040**, and 0.3 KB on
   ESP32. Until runtime 0.29.6 it was 1.5 KB on RP2040, almost all of it newlib's
   `snprintf`, linked by any project with a text binding, even one that bound only
   strings. Now only a binding with a format, `u8g2gl_log::printf()` or the
   firmware itself links it. The observer pool's `assert()`, whose text was in the
   merged strings line, is gone too.

**RAM is per-use and small, as §18 expects.** Smoke adds 160–192 B:
- the label object, 52 B (the size probes' figure);
- the screen, 8 B;
- the binding pool, 20 B;
- the subject, 56 B: 8 B slot, 33 B string storage, 15 B state;
- runtime state, 38 B.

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
| 2 | `ui_handler(U8G2&)` | 258 | runtime core | fixed |
| 3 | `u8g2gl_obj::carry_descendants(long, long)` | 241 | runtime core | fixed |
| 4 | `u8g2gl_label::render(U8G2&)` | 227 | element class: u8g2gl_label | fixed |
| 5 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 191 | runtime core | fixed |
| 6 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 186 | runtime core | fixed |
| 7 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 183 | runtime core | fixed |
| 8 | `*fill* (padding)` | 182 | unattributed: alignment and padding | fixed |
| 9 | `u8x8_utf8_next` | 170 | unattributed: U8G2 library code | fixed |
| 10 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 154 | runtime core | fixed |
| 11 | `u8g2gl_label::render_dots(U8G2&, char const*, short)` | 142 | element class: u8g2gl_label | fixed |
| 12 | `u8g2gl_rect_intersect(u8g2gl_rect const&, u8g2gl_rect const&)` | 138 | runtime core | fixed |
| 13 | `u8g2gl_set_binding_pool(u8g2gl_binding_slot*, unsigned int, unsigned char)` | 137 | runtime core | fixed |
| 14 | `u8g2_DrawFrame` | 122 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_obj::set_coords(short, short, short, short)` | 117 | runtime core | fixed |

#### `esp32c3` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 322 | runtime core | fixed |
| 2 | `u8g2gl_obj::carry_descendants(long, long)` | 270 | runtime core | fixed |
| 3 | `u8g2gl_label::render(U8G2&)` | 254 | element class: u8g2gl_label | fixed |
| 4 | `ui_handler(U8G2&)` | 252 | runtime core | fixed |
| 5 | `u8g2gl_render_object(U8G2&, u8g2gl_obj* const*, unsigned char const*, unsigned char)` | 214 | runtime core | fixed |
| 6 | `u8g2gl_obj::offer_child_event(u8g2gl_trigger_t)` | 210 | runtime core | fixed |
| 7 | `u8g2gl_label::render_dots(U8G2&, char const*, short)` | 202 | element class: u8g2gl_label | fixed |
| 8 | `u8g2gl_effective_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 196 | runtime core | fixed |
| 9 | `u8g2gl_state_saver::~u8g2gl_state_saver()` | 180 | runtime core | fixed |
| 10 | `u8g2_DrawFrame` | 172 | unattributed: U8G2 library code | fixed |
| 11 | `u8g2gl_rect_intersect(u8g2gl_rect const&, u8g2gl_rect const&)` | 170 | runtime core | fixed |
| 12 | `u8g2gl_label::fit_dots(U8G2&, char const*)` | 168 | element class: u8g2gl_label | fixed |
| 13 | `u8g2gl_set_binding_pool(u8g2gl_binding_slot*, unsigned int, unsigned char)` | 162 | runtime core | fixed |
| 14 | `u8x8_utf8_next` | 142 | unattributed: U8G2 library code | fixed |
| 15 | `u8g2gl_label::draw_text(U8G2&, char const*, short)` | 136 | element class: u8g2gl_label | fixed |

#### `pico` — top 15 symbols U8G2GL adds (smoke)

| # | symbol | bytes | line | cost |
|---:|---|---:|---|---|
| 1 | `u8g2gl_content_clip(u8g2gl_obj const* const*, unsigned char const*, unsigned char)` | 258 | runtime core | fixed |
| 2 | `u8g2gl_obj::carry_descendants(long, long)` | 220 | runtime core | fixed |
| 3 | `u8g2gl_label::render(U8G2&)` | 214 | element class: u8g2gl_label | fixed |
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
| 14 | `u8g2gl_obj::set_coords(short, short, short, short)` | 116 | runtime core | fixed |
| 15 | `u8g2gl_label::render_dots(U8G2&, char const*, short)` | 112 | element class: u8g2gl_label | fixed |
