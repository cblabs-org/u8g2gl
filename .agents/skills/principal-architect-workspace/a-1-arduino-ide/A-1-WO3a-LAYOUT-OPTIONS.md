# A-1 WO3a: how a U8G2GL project sits inside an Arduino sketch

For the owner's decision before WO3's code. Written by the PA from the source, 2026-12-23.

## The constraint

The Arduino IDE compiles a sketch's **root folder** and its **`src/` folder, recursively**, and
nothing else. It has **no per-sketch include paths** (`-I`). PlatformIO compiles its project's
`src/` recursively too, and takes `-I` and `build_src_filter` from `platformio.ini`.

A U8G2GL project today:

```
u8g2gl.xml  globals.xml  screens/  widgets/<name>/{<name>.xml,.hpp,.cpp}  generated/
```

- `<output dir="generated">` in `u8g2gl.xml` says where `generate` writes. The `widgets/` folder
  is fixed.
- **The includes cross folders:**
  - a generated screen includes a C++ widget's class as `#include "wd_meter.hpp"`
    (`screen-model.ts`), which lives in `widgets/wd_meter/`;
  - the class, as scaffolded by New widget… (`designer/src/ui/new-widget.ts`), includes its
    generated base as `#include "wd_meter_view.hpp"`, which lives in `generated/`.
- Today both resolve only because PlatformIO is told `-I generated -I widgets/<name>`.
- Layout-only projects (no C++ widget) have no cross-folder include. Tutorial 1's project would
  work in a sketch today if its files were under `src/`.

## Where the project goes

**L1, recommended: the project lives in `src/u8g2gl/`.** (Revised after the owner asked why
not a folder named `u8g2gl/`: a top-level `u8g2gl/` folder isn't compiled by the Arduino IDE, but
`src/u8g2gl/` is, and it keeps the name and leaves the rest of `src/` for the user's own code.)

```
MyBoard/
  MyBoard.ino            ← Arduino; PlatformIO has platformio.ini + src/main.cpp instead
  src/
    u8g2gl/
      u8g2gl.xml  globals.xml  screens/  widgets/…  generated/
```

The runtime's own headers are included as `"u8g2gl/u8g2gl_obj.h"` and so on. A project folder
called `u8g2gl/` doesn't shadow them, because it holds no file of those names, so the compiler
falls through to the library. It's two different folders with the same name on the way to a
file, which is worth one sentence in the docs.

- **Both tools compile all of it** with no `build_src_filter`, because both compile `src/`
  recursively. The XML files sit there harmlessly: only C/C++ files are compiled.
- **The project format doesn't change.** It's an ordinary project whose root happens to be `src/`;
  `u8g2gl design src/u8g2gl`, `validate src/u8g2gl` and `generate src/u8g2gl` work as they do now.
- **The sketch includes one header:** `#include "src/u8g2gl/generated/ui.hpp"` (PlatformIO's `main.cpp`:
  `#include "u8g2gl/generated/ui.hpp"`).
- **Downside:** the designer and CLI are pointed at `src/u8g2gl/`, not the sketch folder. WO3 can make
  `u8g2gl design` (with no path) find `src/u8g2gl/u8g2gl.xml` when run from a sketch or PlatformIO
  folder, so users needn't remember it.

**L2, not recommended: the project stays at the sketch root,** with `<output dir="src/generated">`
and a new setting for where `widgets/` lives. That's a schema change (a new attribute), and it
splits the project across two places.

**L3, rejected: generate into one flat folder and copy the widget classes beside it.** The copies
drift from the files the author edits.

## How the cross-folder includes resolve without `-I`

**I1, recommended: relative includes, both ways.**
- **Generated code:** `generate` writes the class include as a path relative to the output
  folder, computed from the project (`#include "../widgets/wd_meter/wd_meter.hpp"` for the
  default layout).
- **The class:** New widget… scaffolds `#include "../../generated/wd_meter_view.hpp"`, computed
  the same way.
- **Validator:** a class whose include of its own view doesn't resolve gets a specific error
  naming the line to write. Today that's a compile error from deep in the generated code.
- **What changes:** this changes generated output, so it's a CLI PATCH with moved goldens. The
  existing fixtures' and scenarios' class files change one line each: a clean break, since there
  are no external users.
- **Benefit everywhere:** PlatformIO, CMake and the designer's editor build all stop needing
  `-I generated -I widgets/<name>`, so tutorial 4's `platformio.ini` loses a line.

**I2, not recommended: write each `<name>_view.hpp` into the widget's own folder,** so the class's
include doesn't change. That puts generated files outside the output folder. It breaks the rule
that generation writes only there ([D-11]), and complicates stale-file cleanup and the
"never edit generated files" rule.

## What `init` does

**Recommended:** keep plain `u8g2gl init <name>` as it is, with the project at the folder root,
for CMake and anything else. Add:
- **`u8g2gl init <name> --arduino`:** writes `<name>/<name>.ino` (a complete starter: tick
  callback, `ui_init`, activate the first screen, `ui_handler` in `loop()`) and the project under
  `<name>/src/u8g2gl/`;
- **`u8g2gl init <name> --platformio`:** writes `platformio.ini` (pinned pioarduino platform,
  `lib_deps` on U8G2GL), `src/main.cpp` with the same starter, and the project under `src/u8g2gl/`.

Both lay the project out the same way, so the tutorials' designer steps are identical for both
tracks. Only the first command differs.

## Decisions

- **Q1, where the project goes:** L1, in `src/u8g2gl/` (recommended), or L2.
- **Q2, includes:** I1, relative includes both ways (recommended), or I2.
- **Q3, `init`:** add `--arduino` and `--platformio`, leaving plain `init` unchanged
  (recommended); or make one of them the default.
- **Versions:** WO3 is a CLI PATCH (generated output and `init` change). No runtime change, no
  schema change, no MINOR.
