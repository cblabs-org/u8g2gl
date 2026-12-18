# Footprint results — raw (M-1 WO1)

Raw sizes from the reference builds in this folder ([README.md](README.md)).
Attribution to design_spec §18's lines (runtime core, element classes, fonts,
generated code, pools) is WO2's, from the linker maps; nothing here is
attributed.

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
