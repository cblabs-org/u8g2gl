# Footprint reference builds

The builds M-1 measures U8G2GL's RAM and flash from. Each scenario's generated
code (`test/scenarios/<name>/project`) is linked with the runtime for a real
board, next to a **baseline** that links U8G2 and the same panel with no U8G2GL.
The difference from the baseline is what U8G2GL costs, so U8G2's own cost is
never claimed as ours.

The figures are in [RESULTS.md](RESULTS.md). These builds are compiled and
measured, never flashed.

[footprint.json](footprint.json) puts every byte U8G2GL adds on one of
design_spec §18's lines, per board and scenario. `scripts/footprint-attribute.mjs`
writes it from the linker maps (M-1 WO2). It is committed like a golden:
regenerating it after a rebuild with no change gives no diff.

## Envs

Three boards × seven builds = 21 envs, named `<board>_<build>`:

| Board | Prefix | Platform |
|---|---|---|
| ESP32 (Xtensa LX6) | `esp32dev_` | pioarduino 55.03.313 (Arduino-ESP32 3.3.13) |
| ESP32-C3 (RISC-V) | `esp32c3_` | pioarduino 55.03.313 (Arduino-ESP32 3.3.13) |
| RP2040 | `pico_` | maxgerhardt/platform-raspberrypi @ `b106a27`, Arduino-Pico core |

| Build | Panel | Compiles |
|---|---|---|
| `baseline_ssd1306` | SSD1306 128×64 HW I²C | U8G2, one `drawStr()` in `u8g2_font_6x10_tr` |
| `baseline_ssd1322` | SSD1322 256×64 HW SPI | U8G2, one `drawStr()` in `u8g2_font_6x10_tr` |
| `smoke` | SSD1306 | U8G2, the runtime, the generated code |
| `departures` | SSD1322 | the same |
| `settings` | SSD1306 | the same, and `ui_dispatch()` for its input |
| `hybrid` | SSD1306 | the same, and its `wd_zone_list` widget class |
| `greenhouse` | SSD1322 | the same as `settings`, for eight screens with four fonts and seven styles |

Each scenario is measured against the baseline for its own panel. Both
baselines draw in the font every scenario uses, so the font's table is counted
in the baseline, not against U8G2GL. `greenhouse` has three fonts more, whose
tables are in its figures.

## How it is built

- **U8G2 and the runtime are compiled from this tree as project sources**:
  U8G2 2.36.18 from `extern/u8g2` (`csrc/`, `cppsrc/`), and the runtime from
  `src/`. They are not PlatformIO libraries because the runtime's
  `library.json` depends on `olikraus/U8g2`, which PlatformIO would download
  from its registry. Here the U8G2 is exactly the one the repository pins.
- **`src_dir` is the repository root**, so every source an env compiles is
  under it and its objects land in that env's own `.pio/build/<env>/`. A source
  above `src_dir` would be compiled into a `.pio/<path>` that every env shares.
- **Nothing of a scenario's is on the include path.** Each `main.cpp`
  includes `../../generated/<scenario>/generated/ui.hpp` by its path, and the
  generated code and widget classes include each other relatively, as the
  Arduino IDE needs (design_spec §16). Only the runtime's `src/` and U8G2 are
  `-I` paths. The generated config is not named on the command line: it is
  optional, and `ui.cpp` sizes what the runtime allocates.
- **Each env keeps a linker map** at `.pio/build/<env>/firmware.map`.
- **Generated code is not committed here.** `scripts/footprint-generate.mjs`
  writes it to `generated/<scenario>/generated/`, beside a copy of the
  scenario's `widgets/`, which is git-ignored, using the CLI built in this
  tree.

## Running it

```sh
git submodule update --init --checkout extern/u8g2
(cd cli && npm ci && npm run build)
node scripts/footprint-generate.mjs
cd test/footprint && pio run -e esp32dev_smoke     # or omit -e for all 21
cd ../.. && node scripts/footprint-attribute.mjs   # needs all 21 built
```

`node scripts/footprint-attribute.mjs --check` writes nothing and exits 1 if
`footprint.json` is out of date. `--markdown` prints RESULTS.md's attribution
tables. Its tests need no build: `node --test scripts/footprint-attribute.test.mjs`.

The first build for each board installs what the pinned platform names for it,
such as the RISC-V toolchain for ESP32-C3. RESULTS.md lists the versions.
